-- Local Supabase only (never production): RLS/RPC checks for the ride demo.
-- Run: psql -h 127.0.0.1 -p <local db port> -U postgres -d postgres -f scripts/ride-demo/ride_demo_local_test.sql
-- One transaction, rolled back; every row of the result must be t.
\set ON_ERROR_STOP 0
begin;
insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) values
 ('00000000-0000-0000-0000-00000000a0a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','p@t.local',now(),now()),
 ('00000000-0000-0000-0000-00000000d0d1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','d@t.local',now(),now()),
 ('00000000-0000-0000-0000-00000000e0e1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','o@t.local',now(),now());
create temp table r(name text, ok boolean); grant all on r to public;
create temp table ids(k text, v uuid); grant all on ids to public;
set local role authenticated;
-- passenger
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-00000000a0a1","role":"authenticated"}',true);
insert into ids select 'trip', public.ride_demo_request('ride','car',3.134,101.686,'Pickup',3.158,101.712,'KLCC','[]'::jsonb,null,9,10);
savepoint s1; select count(*) from public.ride_demo_trips; rollback to s1;
insert into r select 'T1 no direct table access', not has_table_privilege('authenticated','public.ride_demo_trips','select') and not has_table_privilege('anon','public.ride_demo_trips','select');
insert into r select 'T2 passenger sees own trip requested', (select status='requested' and driver_vehicle is null from public.ride_demo_my_trip((select v from ids where k='trip')));
-- driver offline sees nothing; online sees the request without passenger id
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-00000000d0d1","role":"authenticated"}',true);
insert into r select 'T3 offline driver sees no requests', (select count(*)=0 from public.ride_demo_open_requests(3.13,101.68));
select public.ride_demo_set_driver(true,'Perodua Bezza','VDE 1234',4::smallint);
insert into r select 'T4 online driver sees the request nearby', (select count(*)=1 from public.ride_demo_open_requests(3.13,101.68));
insert into r select 'T5 request rows carry no passenger id', not exists (select 1 from information_schema.routines rt join information_schema.parameters pa on pa.specific_name=rt.specific_name where rt.routine_name='ride_demo_open_requests' and pa.parameter_name ilike '%passenger%');
insert into r select 'T6 far driver does not see it', (select count(*)=0 from public.ride_demo_open_requests(5.4,100.3));
-- other user online cannot win after driver accepts
insert into r select 'T7 driver accepts', public.ride_demo_accept((select v from ids where k='trip'));
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-00000000e0e1","role":"authenticated"}',true);
select public.ride_demo_set_driver(true,'Myvi','ABC 1',4::smallint);
insert into r select 'T8 second driver cannot take it', not public.ride_demo_accept((select v from ids where k='trip'));
insert into r select 'T9 other user cannot read the trip', (select count(*)=0 from public.ride_demo_my_trip((select v from ids where k='trip')));
-- driver position reaches the passenger
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-00000000d0d1","role":"authenticated"}',true);
select public.ride_demo_driver_ping(3.130,101.680,90);
insert into r select 'T10 invalid jump accepted→completed refused', not public.ride_demo_advance((select v from ids where k='trip'),'completed');
insert into r select 'T11 driver trip shows destination', (select dest_name='KLCC' and status='accepted' from public.ride_demo_driver_trip());
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-00000000a0a1","role":"authenticated"}',true);
insert into r select 'T12 passenger sees driver car and position', (select driver_plate='VDE 1234' and driver_lat=3.130 and status='accepted' from public.ride_demo_my_trip((select v from ids where k='trip')));
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-00000000d0d1","role":"authenticated"}',true);
insert into r select 'T13 arrived → in trip → completed', public.ride_demo_advance((select v from ids where k='trip'),'arrived') and public.ride_demo_advance((select v from ids where k='trip'),'in_trip') and public.ride_demo_advance((select v from ids where k='trip'),'completed');
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-00000000a0a1","role":"authenticated"}',true);
insert into r select 'T14 cannot cancel a completed trip', not public.ride_demo_cancel((select v from ids where k='trip'));
-- tour + one open booking at a time
insert into ids select 'tour1', public.ride_demo_request('tour','xl',3.134,101.686,'Hotel',null,null,null,'[{"name":"Batu Caves","lat":3.237,"lng":101.684},{"name":"KLCC","lat":3.158,"lng":101.712}]'::jsonb,6::smallint,330,330);
insert into ids select 'tour2', public.ride_demo_request('tour','car',3.134,101.686,'Hotel',null,null,null,'[]'::jsonb,4::smallint,160,160);
insert into r select 'T15 a new booking cancels the open one', (select status='cancelled' from public.ride_demo_my_trip((select v from ids where k='tour1'))) and (select status='requested' from public.ride_demo_my_trip((select v from ids where k='tour2')));
savepoint s2;
insert into ids select 'bad', public.ride_demo_request('ride','car',3.1,101.6,'x',null,null,null,'[]'::jsonb,null,1,1);
rollback to s2;
insert into r select 'T16 a ride without destination is refused', not exists (select 1 from ids where k='bad');
reset role;
-- driver gives back an accepted trip
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-00000000d0d1","role":"authenticated"}',true);
select public.ride_demo_accept((select v from ids where k='tour2'));
insert into r select 'T17 driver can give the trip back', public.ride_demo_advance((select v from ids where k='tour2'),'requested');
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-00000000a0a1","role":"authenticated"}',true);
insert into r select 'T18 passenger cancels an open booking', public.ride_demo_cancel((select v from ids where k='tour2'));
reset role;
set local role anon;
savepoint s3; select public.ride_demo_open_requests(3.1,101.6); rollback to s3;
reset role;
insert into r select 'T19 anon cannot call the functions', not has_function_privilege('anon','public.ride_demo_open_requests(double precision,double precision)','execute');
select name, ok from r order by name;
rollback;
