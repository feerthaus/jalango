-- JalanGo Ride pilot R5 (safety) + R6 (admin operations). Additive.
--
-- R5  * Incidents: the passenger or the driver of a booking can report an
--       incident (SOS, safety, harassment, accident, vehicle, payment, other)
--       with an optional note and their approximate position (≈11 m). Admins
--       (2FA) see and close them; nobody else can read them. Kept for safety
--       records even after the booking itself is deleted (30 days).
--     * Two-way rating: the driver rates the passenger after a trip.
-- R6  * Live operations for admins: online drivers and open bookings on a map,
--       offer a waiting booking to a chosen driver (the driver still accepts),
--       take a driver offline.

-- ─── R5: incidents ──────────────────────────────────────────────────────────
create table public.ride_incidents (
  id             uuid primary key default gen_random_uuid(),
  trip_id        uuid references public.ride_demo_trips (id) on delete set null,
  reporter_id    uuid references public.users (id) on delete set null,
  reporter_role  text not null check (reporter_role in ('passenger', 'driver')),
  kind           text not null check (kind in ('sos', 'safety', 'harassment', 'accident', 'vehicle', 'payment', 'other')),
  note           text check (note is null or char_length(note) <= 500),
  latitude       double precision check (latitude is null or latitude between 0.8 and 7.5),
  longitude      double precision check (longitude is null or longitude between 99.5 and 119.5),
  -- snapshot so the record still means something after the booking is gone
  driver_application_id uuid references public.ride_driver_applications (id) on delete set null,
  vehicle        text,
  plate          text,
  pickup_name    text,
  dest_name      text,
  status         text not null default 'open' check (status in ('open', 'handled')),
  admin_note     text check (admin_note is null or char_length(admin_note) <= 500),
  handled_at     timestamptz,
  created_at     timestamptz not null default now()
);
create index ride_incidents_open_idx on public.ride_incidents (status, created_at desc);
alter table public.ride_incidents enable row level security;
revoke all on public.ride_incidents from public, anon, authenticated;

create or replace function public.ride_report_incident(p_trip uuid, p_kind text, p_note text, p_lat double precision, p_lng double precision)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); tr public.ride_demo_trips; v_role text; v_app uuid; d public.ride_demo_drivers; v_id uuid;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if p_kind not in ('sos', 'safety', 'harassment', 'accident', 'vehicle', 'payment', 'other') then
    raise exception 'Unknown kind.' using errcode = 'P0001', hint = 'invalid';
  end if;
  select t.* into tr from public.ride_demo_trips t where t.id = p_trip;
  if tr.id is null then raise exception 'Booking not found.' using errcode = 'P0001'; end if;
  v_role := case when tr.passenger_id = uid then 'passenger' when tr.driver_id = uid then 'driver' end;
  if v_role is null then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if (select count(*) from public.ride_incidents where reporter_id = uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'Too many reports today.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  select a.id into v_app from public.ride_driver_applications a where a.user_id = tr.driver_id;
  select x.* into d from public.ride_demo_drivers x where x.user_id = tr.driver_id;
  insert into public.ride_incidents (trip_id, reporter_id, reporter_role, kind, note, latitude, longitude,
                                     driver_application_id, vehicle, plate, pickup_name, dest_name)
  values (p_trip, uid, v_role, p_kind, nullif(left(trim(coalesce(p_note, '')), 500), ''),
          case when p_lat between 0.8 and 7.5 then round(p_lat::numeric, 4)::double precision end,
          case when p_lng between 99.5 and 119.5 then round(p_lng::numeric, 4)::double precision end,
          v_app, d.vehicle, d.plate, tr.pickup_name, tr.dest_name)
  returning id into v_id;
  return v_id;
end;
$$;

create or replace function public.admin_ride_incidents()
returns table (id uuid, trip_id uuid, reporter_role text, kind text, note text, latitude double precision, longitude double precision,
               driver_name text, driver_phone text, vehicle text, plate text, pickup_name text, dest_name text,
               status text, admin_note text, handled_at timestamptz, created_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  return query
    select i.id, i.trip_id, i.reporter_role, i.kind, i.note, i.latitude, i.longitude,
           a.full_name, a.phone, i.vehicle, i.plate, i.pickup_name, i.dest_name,
           i.status, i.admin_note, i.handled_at, i.created_at
    from public.ride_incidents i
    left join public.ride_driver_applications a on a.id = i.driver_application_id
    order by (i.status = 'open') desc, (i.kind = 'sos') desc, i.created_at desc
    limit 200;
end;
$$;

create or replace function public.admin_handle_incident(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  if nullif(trim(coalesce(p_note, '')), '') is null then raise exception 'Write what was done.' using errcode = 'P0001', hint = 'invalid'; end if;
  update public.ride_incidents set status = 'handled', admin_note = left(trim(p_note), 500), handled_at = now() where id = p_id;
  insert into public.admin_actions (admin_id, action, target_type, target_id, note)
  values ((select auth.uid()), 'incident_handled', 'ride_incident', p_id, left(trim(p_note), 500));
end;
$$;

-- ─── R5: the driver rates the passenger ────────────────────────────────────
alter table public.ride_demo_trips add column if not exists passenger_rating smallint check (passenger_rating is null or passenger_rating between 1 and 5);

create or replace function public.ride_rate_passenger(p_trip uuid, p_stars smallint) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  if p_stars not between 1 and 5 then raise exception 'Stars 1 to 5.' using errcode = 'P0001', hint = 'invalid'; end if;
  update public.ride_demo_trips set passenger_rating = p_stars, updated_at = now()
  where id = p_trip and driver_id = (select auth.uid()) and status = 'completed';
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- ─── R6: live operations ───────────────────────────────────────────────────
/** Admin: online drivers (with position) and open bookings, for the operations map. No passenger account ids. */
create or replace function public.admin_ride_live()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'drivers', coalesce((
      select jsonb_agg(jsonb_build_object(
        'application_id', a.id, 'name', coalesce(a.full_name, 'Pemandu demo'), 'phone', a.phone, 'approved', a.status = 'approved',
        'vehicle', d.vehicle, 'plate', d.plate, 'category', d.category_code,
        'lat', d.latitude, 'lng', d.longitude, 'position_at', d.position_at,
        'busy', exists (select 1 from public.ride_demo_trips b where b.driver_id = d.user_id and b.status in ('accepted', 'arrived', 'in_trip')))
        order by d.position_at desc nulls last)
      from public.ride_demo_drivers d
      left join public.ride_driver_applications a on a.user_id = d.user_id
      where d.online), '[]'::jsonb),
    'trips', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'status', t.status, 'service_type', t.service_type, 'category', t.category_code,
        'pickup_name', t.pickup_name, 'pickup_lat', t.pickup_lat, 'pickup_lng', t.pickup_lng,
        'dest_name', t.dest_name, 'fare', coalesce(t.agreed_fare, t.fare_max), 'created_at', t.created_at, 'scheduled_at', t.scheduled_at,
        'driver_name', (select a.full_name from public.ride_driver_applications a where a.user_id = t.driver_id),
        'driver_plate', (select x.plate from public.ride_demo_drivers x where x.user_id = t.driver_id),
        'offered_to', (select coalesce(a.full_name, x.plate) from public.ride_demo_drivers x left join public.ride_driver_applications a on a.user_id = x.user_id where x.user_id = t.offered_to),
        'offer_expires_at', t.offer_expires_at)
        order by t.created_at desc)
      from public.ride_demo_trips t
      where t.status in ('requested', 'accepted', 'arrived', 'in_trip') and t.created_at > now() - interval '1 day'), '[]'::jsonb),
    'incidents_open', (select count(*) from public.ride_incidents where status = 'open'));
end;
$$;

/** Admin: offer a waiting booking to a chosen online, free driver for 60 s (the driver still accepts or declines). */
create or replace function public.admin_assign_trip(p_trip uuid, p_application uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_driver uuid; tr public.ride_demo_trips;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  select user_id into v_driver from public.ride_driver_applications where id = p_application;
  if v_driver is null then raise exception 'Driver not found.' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.ride_demo_drivers d where d.user_id = v_driver and d.online) then
    raise exception 'The driver is offline.' using errcode = 'P0001', hint = 'offline';
  end if;
  if exists (select 1 from public.ride_demo_trips b where b.driver_id = v_driver and b.status in ('accepted', 'arrived', 'in_trip')) then
    raise exception 'The driver is on another trip.' using errcode = 'P0001', hint = 'busy';
  end if;
  select t.* into tr from public.ride_demo_trips t where t.id = p_trip for update;
  if tr.id is null or tr.status <> 'requested' then raise exception 'The booking is no longer waiting.' using errcode = 'P0001', hint = 'closed'; end if;
  if tr.passenger_id = v_driver then raise exception 'That is the passenger.' using errcode = 'P0001'; end if;
  update public.ride_demo_trips
  set offered_to = v_driver, offer_expires_at = now() + interval '60 seconds',
      declined = array_remove(declined, v_driver), updated_at = now()
  where id = p_trip;
  insert into public.admin_actions (admin_id, action, target_type, target_id, note)
  values ((select auth.uid()), 'trip_offered', 'ride_trip', p_trip, p_application::text);
end;
$$;

/** Admin: take a driver offline at once (e.g. after an incident). */
create or replace function public.admin_driver_offline(p_application uuid) returns void
language plpgsql security definer set search_path = ''
as $$
declare v_driver uuid;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  select user_id into v_driver from public.ride_driver_applications where id = p_application;
  update public.ride_demo_drivers set online = false, latitude = null, longitude = null, position_at = null, updated_at = now()
  where user_id = v_driver and online;
  insert into public.admin_actions (admin_id, action, target_type, target_id) values ((select auth.uid()), 'driver_offline', 'ride_driver', p_application);
end;
$$;

-- Admin notification counts: + open ride incidents ('ride' = pilot applications + incidents)
create or replace function public.admin_counts()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then return null; end if;
  select jsonb_build_object(
    'operators', (
      select count(*) from public.operators o
      where o.status = 'pending'
         or (o.kind = 'food' and o.halal_verified_at is null and exists (
               select 1 from public.operator_documents d where d.operator_id = o.id and d.kind = 'halal_jakim'))
    ),
    'listings', (
      select count(*) from public.listings l
      where l.status = 'pending'
         or (l.status in ('live', 'paused') and exists (
               select 1 from public.listing_photos p where p.listing_id = l.id and p.status = 'pending'))
    ),
    'flags', (select count(*) from (select distinct content_type, content_id from public.content_flags where status = 'open') f),
    'photos', (select count(*) from public.accident_records where photo_status = 'pending'),
    'feedback', (select count(*) from public.feedback where status = 'new'),
    'search', (select count(*) from public.search_misses where status = 'open' and (reports > 0 or no_results >= 3)),
    'drivers', (select count(*) from public.ride_driver_applications where status = 'pending'),
    'incidents', (select count(*) from public.ride_incidents where status = 'open')
  ) into result;
  return result || jsonb_build_object(
    'ride', (result->>'drivers')::int + (result->>'incidents')::int,
    'total',
    (result->>'operators')::int + (result->>'listings')::int + (result->>'flags')::int + (result->>'photos')::int
    + (result->>'feedback')::int + (result->>'search')::int + (result->>'drivers')::int + (result->>'incidents')::int);
end;
$$;

revoke execute on function public.ride_report_incident(uuid, text, text, double precision, double precision) from public, anon;
grant execute on function public.ride_report_incident(uuid, text, text, double precision, double precision) to authenticated;
revoke execute on function public.admin_ride_incidents() from public, anon;
grant execute on function public.admin_ride_incidents() to authenticated;
revoke execute on function public.admin_handle_incident(uuid, text) from public, anon;
grant execute on function public.admin_handle_incident(uuid, text) to authenticated;
revoke execute on function public.ride_rate_passenger(uuid, smallint) from public, anon;
grant execute on function public.ride_rate_passenger(uuid, smallint) to authenticated;
revoke execute on function public.admin_ride_live() from public, anon;
grant execute on function public.admin_ride_live() to authenticated;
revoke execute on function public.admin_assign_trip(uuid, uuid) from public, anon;
grant execute on function public.admin_assign_trip(uuid, uuid) to authenticated;
revoke execute on function public.admin_driver_offline(uuid) from public, anon;
grant execute on function public.admin_driver_offline(uuid) to authenticated;
revoke execute on function public.admin_counts() from public, anon;
grant execute on function public.admin_counts() to authenticated;
