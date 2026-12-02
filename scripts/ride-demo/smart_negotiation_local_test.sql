-- Local Supabase only (never production): checks for smart_negotiation.
-- Run: psql -h 127.0.0.1 -p <local db port> -U postgres -d postgres -f scripts/ride-demo/smart_negotiation_local_test.sql
-- One transaction, rolled back; every row must be t.
\set ON_ERROR_STOP 0
begin;
update public.ride_demo_drivers set online = false;
insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at)
select ('00000000-0000-0000-0000-0000000002'||x)::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',x||'@sn.local',now(),now()
from unnest(array['a1','d1','d2','d3','e1']) x;
create temp table r(name text, ok boolean); grant all on r to public;
create temp table ids(k text, v uuid); grant all on ids to public;
create or replace function pg_temp.as_user(x text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000002'||x,'role','authenticated')::text, true) $$;
create or replace function pg_temp.uid(x text) returns uuid language sql as $$ select ('00000000-0000-0000-0000-0000000002'||x)::uuid $$;
-- runs a statement; returns 'ok' or the error's hint (else its message); the error is rolled back
create or replace function pg_temp.try(q text) returns text language plpgsql as $$
declare h text; m text;
begin
  execute q;
  return 'ok';
exception when others then
  get stacked diagnostics h = pg_exception_hint, m = message_text;
  return coalesce(nullif(h, ''), m);
end $$;
create or replace function pg_temp.v(k text) returns uuid language sql as $$ select v from ids where ids.k = $1 $$;

-- drivers: d1 sedan near, d2 sedan farther, d3 MPV
set local role authenticated;
select pg_temp.as_user('d1'); select public.ride_demo_set_driver_v2(true,'Myvi','VAA 1','sedan',null); select public.ride_demo_driver_ping(3.130,101.686,0);
select pg_temp.as_user('d2'); select public.ride_demo_set_driver_v2(true,'Bezza','VBB 2','sedan',null); select public.ride_demo_driver_ping(3.100,101.686,0);
select pg_temp.as_user('d3'); select public.ride_demo_set_driver_v2(true,'Alza','VCC 3','mpv',null); select public.ride_demo_driver_ping(3.134,101.686,0);

-- only the server can create quotes
select pg_temp.as_user('a1');
insert into r select 'N01 signed-in users cannot create quotes', pg_temp.try($q$select public.ride_demo_quote_create(pg_temp.uid('a1'), '{"service_type":"p2p","pickup_lat":3.134,"pickup_lng":101.686,"dest_lat":3.9,"dest_lng":101.9,"distance_m":1}')$q$) <> 'ok';

-- the server's quote: 100 km, 85 min, toll RM12.50 → sedan 3 + 80 + 17 = RM100
set local role service_role;
insert into ids select 'q1', (public.ride_demo_quote_create(pg_temp.uid('a1'),
  '{"service_type":"p2p","pickup_lat":3.134,"pickup_lng":101.686,"dest_lat":3.9,"dest_lng":101.9,"distance_m":100000,"duration_s":5100,"toll_amount":12.5}') ->> 'quote_id')::uuid;
insert into r select 'N02 quote: sedan RM100 recommended, RM70–RM150 bounds',
  (select (x->>'recommended')::numeric = 100 and (x->>'floor')::numeric = 70 and (x->>'ceiling')::numeric = 150
   from public.ride_demo_quotes q, lateral (select jsonb_array_elements(public.ride_demo_quote_create(pg_temp.uid('e1'), jsonb_build_object('service_type','p2p','pickup_lat',3.134,'pickup_lng',101.686,'dest_lat',3.9,'dest_lng',101.9,'distance_m',100000,'duration_s',5100)) -> 'prices') x) p
   where q.id = pg_temp.v('q1') and x->>'code' = 'sedan');
insert into ids select 'q_e1', id from public.ride_demo_quotes where user_id = pg_temp.uid('e1') order by created_at desc limit 1;

set local role authenticated;
select pg_temp.as_user('e1');
insert into r select 'N03 someone else''s quote is refused', pg_temp.try(format($q$select public.ride_demo_request_v3('{"quote_id":"%s","category":"sedan"}')$q$, pg_temp.v('q1'))) = 'quote_missing';
select pg_temp.as_user('a1');
insert into r select 'N04 offer below the floor is refused', pg_temp.try(format($q$select public.ride_demo_request_v3('{"quote_id":"%s","category":"sedan","offer":60}')$q$, pg_temp.v('q1'))) = 'fare_out_of_range';
-- the phone's distance is ignored: the fare comes from the quote
insert into ids select 't1', public.ride_demo_request_v3(jsonb_build_object('quote_id', pg_temp.v('q1'), 'category', 'sedan', 'offer', 85, 'distance_m', 0, 'duration_s', 0, 'pickup_name', 'Hotel', 'dest_name', 'Genting'));
set local role postgres;
insert into r select 'N05 booking: recommended RM100, opening offer RM85, toll RM12.50',
  (select negotiation and recommended_fare = 100 and passenger_offer = 85 and fare_min = 85 and toll_amount = 12.5 and distance_m = 100000 from public.ride_demo_trips where id = pg_temp.v('t1'));
set local role authenticated; select pg_temp.as_user('a1');
insert into r select 'N06 a quote can be used once', pg_temp.try(format($q$select public.ride_demo_request_v3('{"quote_id":"%s","category":"sedan"}')$q$, pg_temp.v('q1'))) = 'quote_used';

-- dispatch: the nearest sedan driver gets the passenger's offer for 45 s
select pg_temp.as_user('d1');
insert into r select 'N07 driver sees the passenger''s RM85 (round 1, 45 s)',
  (select count(*) = 1 and bool_and(offer_by = 'passenger' and offer_amount = 85 and offer_round = 1 and recommended_fare = 100
     and offer_expires_at > now() + interval '40 seconds' and offer_expires_at <= now() + interval '46 seconds') from public.ride_demo_my_offers_v2());
insert into ids select 'o1', offer_id from public.ride_demo_my_offers_v2();
select pg_temp.as_user('d2');
insert into r select 'N08 another driver cannot answer', pg_temp.try(format($q$select public.ride_demo_fare_accept('%s','%s')$q$, pg_temp.v('t1'), pg_temp.v('o1'))) = 'Not your booking.';
select pg_temp.as_user('a1');
insert into r select 'N09 passenger cannot accept their own offer', pg_temp.try(format($q$select public.ride_demo_fare_accept('%s','%s')$q$, pg_temp.v('t1'), pg_temp.v('o1'))) = 'not_your_turn';
select pg_temp.as_user('d1');
insert into r select 'N10 counter above the ceiling is refused', pg_temp.try(format($q$select public.ride_demo_fare_counter('%s','%s',200)$q$, pg_temp.v('t1'), pg_temp.v('o1'))) = 'fare_out_of_range';
insert into ids select 'o2', public.ride_demo_fare_counter(pg_temp.v('t1'), pg_temp.v('o1'), 95);
insert into r select 'N11 driver counters RM95', pg_temp.v('o2') is not null;
insert into r select 'N12 the old offer is stale', pg_temp.try(format($q$select public.ride_demo_fare_accept('%s','%s')$q$, pg_temp.v('t1'), pg_temp.v('o1'))) = 'stale';
insert into r select 'N13 driver cannot answer their own counter', pg_temp.try(format($q$select public.ride_demo_fare_accept('%s','%s')$q$, pg_temp.v('t1'), pg_temp.v('o2'))) = 'not_your_turn';
select pg_temp.as_user('a1');
insert into r select 'N14 passenger sees RM95 from the driver',
  (select (n->'current'->>'by') = 'driver' and (n->'current'->>'amount')::numeric = 95 from (select public.ride_demo_negotiation(pg_temp.v('t1')) n) x);
insert into ids select 'o3', public.ride_demo_fare_counter(pg_temp.v('t1'), pg_temp.v('o2'), 90);
select pg_temp.as_user('d1');
insert into r select 'N15 driver accepts RM90', public.ride_demo_fare_accept(pg_temp.v('t1'), pg_temp.v('o3'));
insert into r select 'N16 a second accept is refused', pg_temp.try(format($q$select public.ride_demo_fare_accept('%s','%s')$q$, pg_temp.v('t1'), pg_temp.v('o3'))) = 'closed';
set local role postgres;
insert into r select 'N17 locked: RM90, commission 9% = RM8.10 (toll excluded), driver RM81.90',
  (select status = 'accepted' and driver_id = pg_temp.uid('d1') and agreed_fare = 90 and commission_amount = 8.10 and driver_net = 81.90
     and fare_min = 90 and fare_max = 90 and toll_amount = 12.5 from public.ride_demo_trips where id = pg_temp.v('t1'));
insert into r select 'N18 history: P85 countered, D95 countered, P90 accepted',
  (select string_agg(by_role || ':' || amount::int || ':' || status, ',' order by created_at) = 'passenger:85:countered,driver:95:countered,passenger:90:accepted'
   from public.ride_demo_fare_offers where trip_id = pg_temp.v('t1'));
insert into r select 'N19 the agreed fare cannot be changed', pg_temp.try(format($q$update public.ride_demo_trips set agreed_fare = 50 where id = '%s'$q$, pg_temp.v('t1'))) = 'fare_locked';
insert into r select 'N20 nor the commission', pg_temp.try(format($q$update public.ride_demo_trips set commission_amount = 0 where id = '%s'$q$, pg_temp.v('t1'))) = 'fare_locked';
set local role authenticated; select pg_temp.as_user('a1');
insert into r select 'N21 passenger view: agreed RM90, toll, no account ids',
  (select (n->>'agreed_fare')::numeric = 90 and (n->>'toll_amount')::numeric = 12.5 and jsonb_array_length(n->'history') = 3
     and position(pg_temp.uid('d1')::text in n::text) = 0 from (select public.ride_demo_negotiation(pg_temp.v('t1')) n) x);
select pg_temp.as_user('e1');
insert into r select 'N22 others see nothing', public.ride_demo_negotiation(pg_temp.v('t1')) is null;

-- second booking (e1): d1 is busy, d3 is an MPV, so d2 gets it; rounds run out
insert into ids select 't2', public.ride_demo_request_v3(jsonb_build_object('quote_id', pg_temp.v('q_e1'), 'category', 'sedan'));
select pg_temp.as_user('d2');
insert into ids select 'p1', offer_id from public.ride_demo_my_offers_v2() where id = pg_temp.v('t2');
insert into r select 'N23 opening offer = recommended when the passenger accepts it', (select offer_amount = 100 from public.ride_demo_my_offers_v2() where id = pg_temp.v('t2'));
insert into ids select 'p2', public.ride_demo_fare_counter(pg_temp.v('t2'), pg_temp.v('p1'), 120);
select pg_temp.as_user('e1'); insert into ids select 'p3', public.ride_demo_fare_counter(pg_temp.v('t2'), pg_temp.v('p2'), 105);
select pg_temp.as_user('d2'); insert into ids select 'p4', public.ride_demo_fare_counter(pg_temp.v('t2'), pg_temp.v('p3'), 115);
select pg_temp.as_user('e1');
insert into r select 'N24 no counter after the last round', pg_temp.try(format($q$select public.ride_demo_fare_counter('%s','%s',110)$q$, pg_temp.v('t2'), pg_temp.v('p4'))) = 'max_rounds';
insert into r select 'N25 passenger rejects the driver''s last offer', public.ride_demo_fare_reject(pg_temp.v('t2'), pg_temp.v('p4'));
select pg_temp.as_user('d2');
insert into r select 'N26 the rejected driver is not asked again', (select count(*) = 0 from public.ride_demo_my_offers_v2());
set local role postgres;
insert into r select 'N27 back to the passenger''s opening offer', (select offered_to is null and fare_min = 100 and pg_temp.uid('d2') = any (declined) from public.ride_demo_trips where id = pg_temp.v('t2'));

-- d3 switches to sedan; lets the passenger's turn lapse
set local role authenticated;
select pg_temp.as_user('d3'); select public.ride_demo_set_driver_v2(true,'Vios','VCC 3','sedan',null); select public.ride_demo_driver_ping(3.120,101.686,0);
insert into ids select 'x1', offer_id from public.ride_demo_my_offers_v2() where id = pg_temp.v('t2');
insert into ids select 'x2', public.ride_demo_fare_counter(pg_temp.v('t2'), pg_temp.v('x1'), 110);
set local role postgres;
update public.ride_demo_fare_offers set expires_at = now() - interval '1 second' where id = pg_temp.v('x2');
update public.ride_demo_trips set offer_expires_at = now() - interval '1 second' where id = pg_temp.v('t2');
set local role authenticated; select pg_temp.as_user('e1');
insert into r select 'N28 an expired offer cannot be accepted', pg_temp.try(format($q$select public.ride_demo_fare_accept('%s','%s')$q$, pg_temp.v('t2'), pg_temp.v('x2'))) = 'expired';
select pg_temp.as_user('d3');
insert into r select 'N29 a lapsed counter: that driver is not asked again', (select count(*) = 0 from public.ride_demo_my_offers_v2());
set local role postgres;
insert into r select 'N30 the lapsed offer is marked expired', (select status = 'expired' from public.ride_demo_fare_offers where id = pg_temp.v('x2'));

-- d1 releases the agreed booking: it is cancelled, not re-opened at another price
set local role authenticated; select pg_temp.as_user('d1');
insert into r select 'N31 releasing an agreed booking cancels it', public.ride_demo_advance(pg_temp.v('t1'), 'requested');
set local role postgres;
insert into r select 'N31b status cancelled, fare unchanged', (select status = 'cancelled' and agreed_fare = 90 from public.ride_demo_trips where id = pg_temp.v('t1'));
-- older driver app: accept_v2 accepts the passenger's open offer
set local role authenticated; select pg_temp.as_user('d1');
insert into r select 'N32 older app: accept_v2 takes the passenger''s offer', (select count(*) = 1 from public.ride_demo_my_offers() where id = pg_temp.v('t2'))
  and public.ride_demo_accept_v2(pg_temp.v('t2'));
set local role postgres;
insert into r select 'N33 locked at the opening offer RM100', (select status = 'accepted' and agreed_fare = 100 and commission_amount = 9 from public.ride_demo_trips where id = pg_temp.v('t2'));
insert into r select 'N34 one open offer per booking', pg_temp.try(format($q$insert into public.ride_demo_fare_offers (trip_id, by_role, amount, round) values ('%1$s','passenger',10,1); insert into public.ride_demo_fare_offers (trip_id, by_role, amount, round) values ('%1$s','passenger',11,1)$q$, pg_temp.v('t2'))) <> 'ok';

-- hourly and multi-stop quotes
set local role service_role;
insert into r select 'N35 hourly: 6 h sedan RM240, MPV RM330',
  (select bool_and(case x->>'code' when 'sedan' then (x->>'recommended')::numeric = 240 when 'mpv' then (x->>'recommended')::numeric = 330 else true end)
   from jsonb_array_elements(public.ride_demo_quote_create(pg_temp.uid('a1'), '{"service_type":"hourly","pickup_lat":3.134,"pickup_lng":101.686,"stops":[{"lat":3.2,"lng":101.7}],"hours":6}') -> 'prices') x);
insert into ids select 'qm', (public.ride_demo_quote_create(pg_temp.uid('a1'),
  '{"service_type":"multi","pickup_lat":3.134,"pickup_lng":101.686,"dest_lat":3.3,"dest_lng":101.8,"stops":[{"lat":3.2,"lng":101.7},{"lat":3.3,"lng":101.8}],"distance_m":30000,"duration_s":2400}') ->> 'quote_id')::uuid;
set local role authenticated; select pg_temp.as_user('a1');
insert into ids select 'tm', public.ride_demo_request_v3(jsonb_build_object('quote_id', pg_temp.v('qm'), 'category', 'sedan', 'stop_names', jsonb_build_array('Batu Caves'), 'stops', jsonb_build_array(jsonb_build_object('name','Elsewhere','lat',1.5,'lng',103.7))));
set local role postgres;
insert into r select 'N36 stops come from the quote, named by the passenger',
  (select stops->0->>'name' = 'Batu Caves' and (stops->0->>'lat')::float = 3.2 and stops->1->>'name' = 'Hentian 2' and jsonb_array_length(stops) = 2 from public.ride_demo_trips where id = pg_temp.v('tm'));

-- privileges
insert into r select 'N37 anon cannot call negotiation functions',
  not has_function_privilege('anon','public.ride_demo_request_v3(jsonb)','execute') and not has_function_privilege('anon','public.ride_demo_negotiation(uuid)','execute')
  and not has_function_privilege('anon','public.ride_demo_fare_counter(uuid, uuid, numeric)','execute');
insert into r select 'N38 internals are not callable by users',
  not has_function_privilege('authenticated','public.ride_demo_quote_create(uuid, jsonb)','execute') and not has_function_privilege('authenticated','public.ride_demo_lock_fare(uuid, uuid)','execute')
  and not has_function_privilege('authenticated','public.ride_demo_dispatch()','execute') and has_function_privilege('service_role','public.ride_demo_quote_create(uuid, jsonb)','execute');
insert into r select 'N39 no client access to quotes and offers',
  not has_table_privilege('authenticated','public.ride_demo_quotes','select') and not has_table_privilege('authenticated','public.ride_demo_fare_offers','select')
  and not has_table_privilege('anon','public.ride_demo_fare_offers','select');
insert into r select 'N40 rules are public to read, admin to edit', has_table_privilege('anon','public.ride_pricing_rules','select') and not has_table_privilege('anon','public.ride_pricing_rules','update');
select name, ok from r order by name;
rollback;
