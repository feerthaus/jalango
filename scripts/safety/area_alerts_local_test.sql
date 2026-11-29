-- Local Supabase only (never production): RLS and trigger checks for area alerts.
-- Run: psql -h 127.0.0.1 -p <local db port> -U postgres -d postgres -f scripts/safety/area_alerts_local_test.sql
-- Everything runs in one transaction and is rolled back; every row of the result must be t.
\set ON_ERROR_STOP 0
begin;
insert into auth.users (id, instance_id, aud, role, email, raw_user_meta_data, created_at, updated_at)
values ('00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','adm@test.local','{}',now(),now()),
       ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-000000000000','authenticated','authenticated','u1@test.local','{}',now(),now()),
       ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-000000000000','authenticated','authenticated','u2@test.local','{}',now(),now());
insert into public.users (id,email) select x, x::text||'@t.local' from unnest(array['00000000-0000-0000-0000-0000000000a1','00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000b2']::uuid[]) x on conflict do nothing;
insert into public.admins (user_id) values ('00000000-0000-0000-0000-0000000000a1');
create temp table r(name text, ok boolean);
grant all on r to public;

-- T1 admin with aal2 inserts; counters forced to 0
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal2"}',true);
insert into public.area_alerts (id, kind,title_ms,latitude,longitude,radius_m,source_name,source_date,confirm_count) values ('00000000-0000-0000-0000-00000000aaa1','blackspot','Test Karak',3.33,101.85,3000,'Test',current_date,99);
insert into public.area_alerts (id, kind,title_ms,latitude,longitude,source_name,source_date,valid_until) values ('00000000-0000-0000-0000-00000000aaa2','incident','Expired one',3.1,101.7,'Test',current_date, now()-interval '1 day');
insert into r select 'T1 admin insert, counter forced 0', (select confirm_count=0 from public.area_alerts where id='00000000-0000-0000-0000-00000000aaa1');
-- T2 admin with aal1 cannot insert
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated","aal":"aal1"}',true);
savepoint s; 
insert into public.area_alerts (kind,title_ms,latitude,longitude,source_name,source_date) values ('blackspot','aal1 try',3.3,101.8,'x',current_date);
rollback to s;
insert into r select 'T2 admin aal1 cannot insert', (select count(*)=0 from public.area_alerts where title_ms='aal1 try');
-- T3 normal user cannot insert
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated","aal":"aal1"}',true);
savepoint s2;
insert into public.area_alerts (kind,title_ms,latitude,longitude,source_name,source_date) values ('blackspot','user try',3.3,101.8,'x',current_date);
rollback to s2;
insert into r select 'T3 user cannot insert', true where not exists (select 1 from public.area_alerts where title_ms='user try');
-- T4 user sees active only, not expired
insert into r select 'T4 user sees active, not expired', (select count(*) from public.area_alerts where id in ('00000000-0000-0000-0000-00000000aaa1','00000000-0000-0000-0000-00000000aaa2'))=1;
-- T5 user cannot change counters
update public.area_alerts set confirm_count=50 where id='00000000-0000-0000-0000-00000000aaa1';
-- T6 user votes yes
insert into public.area_alert_votes (alert_id, vote) values ('00000000-0000-0000-0000-00000000aaa1', 1);
-- T7 user cannot vote as someone else
savepoint s3;
insert into public.area_alert_votes (alert_id, user_id, vote) values ('00000000-0000-0000-0000-00000000aaa1','00000000-0000-0000-0000-0000000000b2', -1);
rollback to s3;
-- u2 votes no
select set_config('request.jwt.claims','{"sub":"00000000-0000-0000-0000-0000000000b2","role":"authenticated","aal":"aal1"}',true);
insert into public.area_alert_votes (alert_id, vote) values ('00000000-0000-0000-0000-00000000aaa1', -1);
insert into r select 'T8 u2 sees only own vote', (select count(*) from public.area_alert_votes)=1;
-- change vote
update public.area_alert_votes set vote=1 where alert_id='00000000-0000-0000-0000-00000000aaa1';
reset role;
insert into r select 'T5 user cannot change counters (yes=2 no=0 after votes)', (select confirm_count=2 and deny_count=0 and last_confirmed_at is not null from public.area_alerts where id='00000000-0000-0000-0000-00000000aaa1');
insert into r select 'T7 no vote as someone else', (select count(*)=2 from public.area_alert_votes where alert_id='00000000-0000-0000-0000-00000000aaa1');
-- T9 anon can read alert, not votes
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
insert into r select 'T9 anon reads active alert', (select count(*)=1 from public.area_alerts);
savepoint s4;
select count(*) from public.area_alert_votes;
rollback to s4;
reset role;
insert into r select 'T10 anon has no select on votes', not has_table_privilege('anon','public.area_alert_votes','select');
-- T11 five "no" hide it
insert into auth.users (id, instance_id, aud, role, email, created_at, updated_at) select ('00000000-0000-0000-0000-0000000000c'||g)::uuid,'00000000-0000-0000-0000-000000000000','authenticated','authenticated','c'||g||'@t.local',now(),now() from generate_series(1,5) g;
insert into public.users (id,email) select ('00000000-0000-0000-0000-0000000000c'||g)::uuid, 'c'||g||'@t.local' from generate_series(1,5) g on conflict do nothing;
insert into public.area_alert_votes (alert_id,user_id,vote) select '00000000-0000-0000-0000-00000000aaa1', ('00000000-0000-0000-0000-0000000000c'||g)::uuid, -1 from generate_series(1,5) g;
insert into r select 'T11 5 no > 2x yes hides alert', (select status='hidden' and deny_count=5 from public.area_alerts where id='00000000-0000-0000-0000-00000000aaa1');
-- T12 votes on hidden alert refused
savepoint s5;
insert into public.area_alert_votes (alert_id,user_id,vote) values ('00000000-0000-0000-0000-00000000aaa1','00000000-0000-0000-0000-0000000000a1',1);
rollback to s5;
insert into r select 'T12 no vote on hidden alert', (select count(*)=7 from public.area_alert_votes);
select name, ok from r order by name;
rollback;
