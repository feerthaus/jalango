-- Local Supabase only (never production): checks for tourist_mobility_m1.
-- Run: psql -h 127.0.0.1 -p <local db port> -U postgres -d postgres -f scripts/ride-demo/tourist_mobility_local_test.sql
-- One transaction, rolled back; every row must be t.
\set ON_ERROR_STOP 0
begin;
-- other local demo drivers (e.g. from a browser test) would win the dispatch; take them offline (rolled back)
update public.ride_demo_drivers set online = false;
insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) select ('00000000-0000-0000-0000-0000000001'||x)::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated',x||'@tm.local',now(),now() from unnest(array['a1','d1','d2','d3','e1']) x;
create temp table r(name text, ok boolean); grant all on r to public;
create temp table ids(k text, v uuid); grant all on ids to public;
create or replace function pg_temp.as_user(x text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub','00000000-0000-0000-0000-0000000001'||x,'role','authenticated')::text, true) $$;
set local role anon;
insert into r select 'T01 anon reads active categories', (select count(*)=5 from public.vehicle_categories);
reset role;
set local role authenticated;
select pg_temp.as_user('a1');
savepoint s; insert into public.vehicle_categories (code,name_ms,name_en,seats,base,per_km,per_min,per_hour,min_fare) values ('hack','x1','x1',4,0,0,0,0,0); rollback to s;
insert into r select 'T02 non-admin cannot add categories', not exists (select 1 from public.vehicle_categories where code='hack');
-- drivers online with positions
select pg_temp.as_user('d1'); select public.ride_demo_set_driver_v2(true,'Myvi','VAA 1','sedan','Syarikat Demo Sdn Bhd'); select public.ride_demo_driver_ping(3.130,101.686,0);
select pg_temp.as_user('d2'); select public.ride_demo_set_driver_v2(true,'Bezza','VBB 2','sedan',null); select public.ride_demo_driver_ping(3.100,101.686,0);
select pg_temp.as_user('d3'); select public.ride_demo_set_driver_v2(true,'Alza','VCC 3','mpv',null); select public.ride_demo_driver_ping(3.134,101.686,0);
-- passenger books (fare sent by the client is ignored: computed from the category)
select pg_temp.as_user('a1');
insert into ids select 'p2p', public.ride_demo_request_v2('{"service_type":"p2p","category":"sedan","pickup_lat":3.134,"pickup_lng":101.686,"pickup_name":"Hotel","dest_lat":3.158,"dest_lng":101.712,"dest_name":"KLCC","distance_m":4600,"duration_s":840,"fare_min":1,"fare_max":1}'::jsonb);
insert into r select 'T03 fare computed on the server (RM9.00–10.00)', (select fare_min=9.0 and fare_max=10.0 from public.ride_demo_my_trip_v2((select v from ids where k='p2p')));
insert into r select 'T04 passenger gets a 4-digit PIN', (select pin ~ '^[0-9]{4}$' from public.ride_demo_my_trip_v2((select v from ids where k='p2p')));
-- dispatch: nearest sedan (d1) gets the offer, whoever polls
select pg_temp.as_user('d2');
insert into r select 'T05 farther driver gets no offer', (select count(*)=0 from public.ride_demo_my_offers());
select pg_temp.as_user('d3');
insert into r select 'T06 other category gets no offer', (select count(*)=0 from public.ride_demo_my_offers());
select pg_temp.as_user('d1');
insert into r select 'T07 nearest matching driver gets the offer (20 s)', (select count(*)=1 and max(offer_expires_at) <= now() + interval '21 seconds' from public.ride_demo_my_offers());
select pg_temp.as_user('d2');
insert into r select 'T08 v1 accept cannot take a v2 booking', not public.ride_demo_accept((select v from ids where k='p2p'));
insert into r select 'T09 driver without the offer cannot accept', not public.ride_demo_accept_v2((select v from ids where k='p2p'));
select pg_temp.as_user('d1');
insert into r select 'T10 decline', public.ride_demo_decline((select v from ids where k='p2p'));
select pg_temp.as_user('d2');
insert into r select 'T11 next nearest driver gets it after a decline', (select count(*)=1 from public.ride_demo_my_offers());
insert into r select 'T12 offered driver accepts', public.ride_demo_accept_v2((select v from ids where k='p2p'));
select pg_temp.as_user('a1');
insert into r select 'T13 passenger sees car, no driver account id', (select driver_plate='VBB 2' and status='accepted' from public.ride_demo_my_trip_v2((select v from ids where k='p2p')))
  and not exists (select 1 from information_schema.parameters pa join information_schema.routines rt on rt.specific_name=pa.specific_name where rt.routine_name='ride_demo_my_trip_v2' and pa.parameter_name ilike '%driver_id%');
select pg_temp.as_user('d2');
select public.ride_demo_advance((select v from ids where k='p2p'),'arrived');
insert into r select 'T14 cannot start without PIN (v1 advance)', not public.ride_demo_advance((select v from ids where k='p2p'),'in_trip');
insert into r select 'T15 wrong PIN refused', not public.ride_demo_start_with_pin((select v from ids where k='p2p'),'xxxx');
reset role;
insert into ids select 'pin', null; update ids set k = (select pin from public.ride_demo_trips where id=(select v from ids where k='p2p')) where k='pin';
set local role authenticated; select pg_temp.as_user('d2');
insert into r select 'T16 right PIN starts the trip', public.ride_demo_start_with_pin((select v from ids where k='p2p'),(select k from ids where v is null));
insert into r select 'T17 finish', public.ride_demo_advance((select v from ids where k='p2p'),'completed');
select pg_temp.as_user('e1');
insert into r select 'T18 others cannot rate', not public.ride_demo_rate((select v from ids where k='p2p'),5::smallint);
select pg_temp.as_user('a1');
insert into r select 'T19 passenger rates 1–5 only', public.ride_demo_rate((select v from ids where k='p2p'),5::smallint) and not public.ride_demo_rate((select v from ids where k='p2p'),9::smallint);
insert into r select 'T20 passenger history', (select count(*)=1 from public.ride_demo_my_history());
select pg_temp.as_user('d2');
insert into r select 'T21 driver history and rating', (select count(*)=1 from public.ride_demo_driver_history()) and (select rating=5 and completed=1 from public.ride_demo_my_driver_v2());
select pg_temp.as_user('d1');
insert into r select 'T22 other driver history empty', (select count(*)=0 from public.ride_demo_driver_history());
-- scheduled booking is not dispatched early; hourly fare
select pg_temp.as_user('a1');
insert into ids select 'sched', public.ride_demo_request_v2(json_build_object('service_type','airport','category','mpv','pickup_lat',3.134,'pickup_lng',101.686,'pickup_name','Hotel','dest_lat',2.745,'dest_lng',101.707,'dest_name','KLIA T1','distance_m',55000,'duration_s',3000,'flight_no','mh 123','luggage',3,'scheduled_at',(now()+interval '2 days')::text)::jsonb);
insert into r select 'T23 scheduled booking waits (not offered)', (select searching_for='scheduled' and flight_no='MH123' from public.ride_demo_my_trip_v2((select v from ids where k='sched')));
select pg_temp.as_user('d3');
insert into r select 'T24 no early offer for a scheduled booking', (select count(*)=0 from public.ride_demo_my_offers());
select pg_temp.as_user('a1');
insert into ids select 'hourly', public.ride_demo_request_v2('{"service_type":"hourly","category":"van10","pickup_lat":3.134,"pickup_lng":101.686,"pickup_name":"Hotel","hours":6,"stops":[{"name":"Batu Caves","lat":3.237,"lng":101.684}]}'::jsonb);
insert into r select 'T25 hourly fare = hours × rate (6 × RM85)', (select fare_min=round(510*0.93*2)/2 and fare_max=round(510*1.07*2)/2 from public.ride_demo_my_trip_v2((select v from ids where k='hourly')));
insert into r select 'T26 new booking cancelled the scheduled one', (select status='cancelled' from public.ride_demo_my_trip_v2((select v from ids where k='sched')));
savepoint s2; select public.ride_demo_request_v2('{"service_type":"p2p","category":"nope","pickup_lat":3.1,"pickup_lng":101.6}'::jsonb); rollback to s2;
set local role postgres;
-- offer expiry moves to the next driver
update public.ride_demo_trips set status='requested', category_code='sedan', offered_to='00000000-0000-0000-0000-0000000001d1', offer_expires_at=now()-interval '1 second', declined='{}' where id=(select v from ids where k='hourly');
set local role authenticated; select pg_temp.as_user('d2');
insert into r select 'T28 a poll by another driver runs dispatch (nothing for d2)', (select count(*)=0 from public.ride_demo_my_offers());
set local role postgres;
insert into r select 'T28b expired offer re-offered to the nearest driver', (select offered_to='00000000-0000-0000-0000-0000000001d1' and offer_expires_at > now() from public.ride_demo_trips where id=(select v from ids where k='hourly'));
insert into r select 'T29 anon cannot call v2 functions', not has_function_privilege('anon','public.ride_demo_my_offers()','execute') and not has_function_privilege('anon','public.ride_demo_request_v2(jsonb)','execute');
insert into r select 'T30 no client access to trip table', not has_table_privilege('authenticated','public.ride_demo_trips','select');
select name, ok from r order by name;
rollback;
