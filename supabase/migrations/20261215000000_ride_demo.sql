-- JalanGo Ride DEMO (phase 2): a real, testable booking flow between two
-- phones, for investor demos only. Additive.
--
-- Not a live service: no payment, no real fares, and every screen says
-- DEMO. A real operation needs a company and an APAD intermediation licence.
--
-- Privacy (after the P0 fix): the tables have NO client privileges at all.
-- Everything goes through the functions below, which return only what each
-- side needs: drivers never see a passenger's account id, and passengers
-- never see the driver's. Positions are polled; nothing is published on
-- Realtime. Trips older than 30 days are deleted when a new trip is made.

create table public.ride_demo_drivers (
  user_id     uuid primary key references public.users (id) on delete cascade,
  online      boolean not null default false,
  vehicle     text not null default 'Kereta demo' check (char_length(vehicle) between 2 and 60),
  plate       text not null default 'DEMO' check (char_length(plate) between 2 and 16),
  seats       smallint not null default 4 check (seats in (4, 6)),
  latitude    double precision check (latitude is null or latitude between 0.8 and 7.5),
  longitude   double precision check (longitude is null or longitude between 99.5 and 119.5),
  heading     real,
  position_at timestamptz,
  updated_at  timestamptz not null default now()
);

create table public.ride_demo_trips (
  id           uuid primary key default gen_random_uuid(),
  kind         text not null check (kind in ('ride', 'tour')),
  passenger_id uuid not null references public.users (id) on delete cascade,
  driver_id    uuid references public.users (id) on delete set null,
  ride_class   text not null default 'car' check (ride_class in ('car', 'xl')),
  pickup_lat   double precision not null check (pickup_lat between 0.8 and 7.5),
  pickup_lng   double precision not null check (pickup_lng between 99.5 and 119.5),
  pickup_name  text check (pickup_name is null or char_length(pickup_name) <= 120),
  dest_lat     double precision check (dest_lat is null or dest_lat between 0.8 and 7.5),
  dest_lng     double precision check (dest_lng is null or dest_lng between 99.5 and 119.5),
  dest_name    text check (dest_name is null or char_length(dest_name) <= 120),
  -- tour stops: [{ "name": text, "lat": number, "lng": number }], at most 10
  stops        jsonb not null default '[]'::jsonb check (jsonb_typeof(stops) = 'array' and jsonb_array_length(stops) <= 10),
  hours        smallint check (hours is null or hours between 1 and 12),
  fare_min     numeric(8, 2) check (fare_min is null or fare_min between 0 and 5000),
  fare_max     numeric(8, 2) check (fare_max is null or fare_max between 0 and 5000),
  status       text not null default 'requested' check (status in ('requested', 'accepted', 'arrived', 'in_trip', 'completed', 'cancelled')),
  created_at   timestamptz not null default now(),
  accepted_at  timestamptz,
  arrived_at   timestamptz,
  started_at   timestamptz,
  ended_at     timestamptz,
  updated_at   timestamptz not null default now(),
  check ((kind = 'ride' and dest_lat is not null and dest_lng is not null) or (kind = 'tour' and hours is not null))
);

create index ride_demo_trips_open_idx on public.ride_demo_trips (created_at) where status = 'requested';
create index ride_demo_trips_passenger_idx on public.ride_demo_trips (passenger_id, created_at desc);
create index ride_demo_trips_driver_idx on public.ride_demo_trips (driver_id) where driver_id is not null;

alter table public.ride_demo_drivers enable row level security;
alter table public.ride_demo_trips enable row level security;
-- No policies and no privileges: only the functions below (security definer) touch these tables.
revoke all on public.ride_demo_drivers from public, anon, authenticated;
revoke all on public.ride_demo_trips from public, anon, authenticated;

-- A request is open for 30 minutes; after that it is treated as expired.
create or replace function public.ride_demo_open_window() returns interval language sql immutable as $$ select interval '30 minutes' $$;

-- ─── Passenger ────────────────────────────────────────────────────────────

create or replace function public.ride_demo_request(
  p_kind text, p_class text,
  p_pickup_lat double precision, p_pickup_lng double precision, p_pickup_name text,
  p_dest_lat double precision, p_dest_lng double precision, p_dest_name text,
  p_stops jsonb, p_hours smallint, p_fare_min numeric, p_fare_max numeric
) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_id uuid;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if public.is_banned() then raise exception 'Your account is suspended (banned).' using errcode = '42501'; end if;
  if (select count(*) from public.ride_demo_trips where passenger_id = uid and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many demo bookings today.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  -- one open booking at a time: an older open one is cancelled
  update public.ride_demo_trips set status = 'cancelled', ended_at = now(), updated_at = now()
  where passenger_id = uid and status in ('requested', 'accepted', 'arrived', 'in_trip');
  -- housekeeping: demo trips are kept 30 days
  delete from public.ride_demo_trips where created_at < now() - interval '30 days';

  insert into public.ride_demo_trips (kind, passenger_id, ride_class, pickup_lat, pickup_lng, pickup_name, dest_lat, dest_lng, dest_name, stops, hours, fare_min, fare_max)
  values (p_kind, uid, coalesce(p_class, 'car'), p_pickup_lat, p_pickup_lng, left(p_pickup_name, 120), p_dest_lat, p_dest_lng, left(p_dest_name, 120),
          coalesce(p_stops, '[]'::jsonb), p_hours, p_fare_min, p_fare_max)
  returning id into v_id;
  return v_id;
end;
$$;

/** The passenger's own trip, with the driver's car and position (never the driver's account id). */
create or replace function public.ride_demo_my_trip(p_id uuid)
returns table (
  id uuid, kind text, status text, expired boolean, ride_class text,
  pickup_lat double precision, pickup_lng double precision, pickup_name text,
  dest_lat double precision, dest_lng double precision, dest_name text,
  stops jsonb, hours smallint, fare_min numeric, fare_max numeric,
  driver_vehicle text, driver_plate text, driver_lat double precision, driver_lng double precision, driver_heading real, driver_position_at timestamptz,
  created_at timestamptz, accepted_at timestamptz, arrived_at timestamptz, started_at timestamptz, ended_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.kind, t.status, (t.status = 'requested' and t.created_at < now() - public.ride_demo_open_window()), t.ride_class,
         t.pickup_lat, t.pickup_lng, t.pickup_name, t.dest_lat, t.dest_lng, t.dest_name,
         t.stops, t.hours, t.fare_min, t.fare_max,
         d.vehicle, d.plate, d.latitude, d.longitude, d.heading, d.position_at,
         t.created_at, t.accepted_at, t.arrived_at, t.started_at, t.ended_at
  from public.ride_demo_trips t
  left join public.ride_demo_drivers d on d.user_id = t.driver_id
  where t.id = p_id and t.passenger_id = (select auth.uid())
$$;

create or replace function public.ride_demo_cancel(p_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); n int;
begin
  update public.ride_demo_trips set status = 'cancelled', ended_at = now(), updated_at = now()
  where id = p_id and passenger_id = uid and status in ('requested', 'accepted', 'arrived');
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- ─── Driver ───────────────────────────────────────────────────────────────

create or replace function public.ride_demo_set_driver(p_online boolean, p_vehicle text, p_plate text, p_seats smallint)
returns void
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid());
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if public.is_banned() then raise exception 'Your account is suspended (banned).' using errcode = '42501'; end if;
  insert into public.ride_demo_drivers (user_id, online, vehicle, plate, seats, updated_at)
  values (uid, p_online, coalesce(nullif(trim(p_vehicle), ''), 'Kereta demo'), upper(coalesce(nullif(trim(p_plate), ''), 'DEMO')), coalesce(p_seats, 4), now())
  on conflict (user_id) do update set online = excluded.online, vehicle = excluded.vehicle, plate = excluded.plate, seats = excluded.seats, updated_at = now(),
    -- going offline forgets the last position
    latitude = case when excluded.online then public.ride_demo_drivers.latitude end,
    longitude = case when excluded.online then public.ride_demo_drivers.longitude end,
    position_at = case when excluded.online then public.ride_demo_drivers.position_at end;
end;
$$;

create or replace function public.ride_demo_my_driver()
returns table (online boolean, vehicle text, plate text, seats smallint)
language sql stable security definer set search_path = ''
as $$ select online, vehicle, plate, seats from public.ride_demo_drivers where user_id = (select auth.uid()) $$;

create or replace function public.ride_demo_driver_ping(p_lat double precision, p_lng double precision, p_heading real)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  update public.ride_demo_drivers
  set latitude = p_lat, longitude = p_lng, heading = p_heading, position_at = now(), updated_at = now()
  where user_id = (select auth.uid()) and online;
end;
$$;

/** Open requests near an online driver (30 km, last 30 minutes): no passenger account id. */
create or replace function public.ride_demo_open_requests(p_lat double precision, p_lng double precision)
returns table (
  id uuid, kind text, ride_class text,
  pickup_lat double precision, pickup_lng double precision, pickup_name text,
  dest_lat double precision, dest_lng double precision, dest_name text,
  stop_count int, hours smallint, fare_min numeric, fare_max numeric, created_at timestamptz, distance_m double precision
)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.kind, t.ride_class, t.pickup_lat, t.pickup_lng, t.pickup_name, t.dest_lat, t.dest_lng, t.dest_name,
         jsonb_array_length(t.stops), t.hours, t.fare_min, t.fare_max, t.created_at,
         6371000 * 2 * asin(sqrt(power(sin(radians(t.pickup_lat - p_lat) / 2), 2) + cos(radians(p_lat)) * cos(radians(t.pickup_lat)) * power(sin(radians(t.pickup_lng - p_lng) / 2), 2))) as distance_m
  from public.ride_demo_trips t
  where exists (select 1 from public.ride_demo_drivers d where d.user_id = (select auth.uid()) and d.online)
    and t.status = 'requested'
    and t.created_at > now() - public.ride_demo_open_window()
    and t.passenger_id <> (select auth.uid())
    and abs(t.pickup_lat - p_lat) < 0.3 and abs(t.pickup_lng - p_lng) < 0.3
  order by distance_m
  limit 20
$$;

create or replace function public.ride_demo_accept(p_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); n int;
begin
  if not exists (select 1 from public.ride_demo_drivers where user_id = uid and online) then
    raise exception 'Go online as a demo driver first.' using errcode = 'P0001', hint = 'offline';
  end if;
  if exists (select 1 from public.ride_demo_trips where driver_id = uid and status in ('accepted', 'arrived', 'in_trip')) then
    raise exception 'Finish your current trip first.' using errcode = 'P0001', hint = 'busy';
  end if;
  update public.ride_demo_trips set driver_id = uid, status = 'accepted', accepted_at = now(), updated_at = now()
  where id = p_id and status = 'requested' and driver_id is null and passenger_id <> uid
    and created_at > now() - public.ride_demo_open_window();
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

/** The driver's current trip (the whole route the driver needs; no passenger account id). */
create or replace function public.ride_demo_driver_trip()
returns table (
  id uuid, kind text, status text, ride_class text,
  pickup_lat double precision, pickup_lng double precision, pickup_name text,
  dest_lat double precision, dest_lng double precision, dest_name text,
  stops jsonb, hours smallint, fare_min numeric, fare_max numeric, accepted_at timestamptz, started_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select id, kind, status, ride_class, pickup_lat, pickup_lng, pickup_name, dest_lat, dest_lng, dest_name, stops, hours, fare_min, fare_max, accepted_at, started_at
  from public.ride_demo_trips
  where driver_id = (select auth.uid()) and status in ('accepted', 'arrived', 'in_trip')
  order by accepted_at desc
  limit 1
$$;

/** Driver moves the trip on: accepted → arrived → in_trip → completed; or gives it back ('requested'). */
create or replace function public.ride_demo_advance(p_id uuid, p_status text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); n int;
begin
  if p_status = 'requested' then
    update public.ride_demo_trips set status = 'requested', driver_id = null, accepted_at = null, created_at = now(), updated_at = now()
    where id = p_id and driver_id = uid and status = 'accepted';
  else
    update public.ride_demo_trips
    set status = p_status, updated_at = now(),
        arrived_at = case when p_status = 'arrived' then now() else arrived_at end,
        started_at = case when p_status = 'in_trip' then now() else started_at end,
        ended_at = case when p_status = 'completed' then now() else ended_at end
    where id = p_id and driver_id = uid
      and ((status = 'accepted' and p_status = 'arrived') or (status = 'arrived' and p_status = 'in_trip') or (status = 'in_trip' and p_status = 'completed'));
  end if;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- Only signed-in users may call these; nobody calls the window helper directly.
revoke execute on function public.ride_demo_open_window() from public, anon;
revoke execute on function public.ride_demo_request(text, text, double precision, double precision, text, double precision, double precision, text, jsonb, smallint, numeric, numeric) from public, anon;
revoke execute on function public.ride_demo_my_trip(uuid) from public, anon;
revoke execute on function public.ride_demo_cancel(uuid) from public, anon;
revoke execute on function public.ride_demo_set_driver(boolean, text, text, smallint) from public, anon;
revoke execute on function public.ride_demo_my_driver() from public, anon;
revoke execute on function public.ride_demo_driver_ping(double precision, double precision, real) from public, anon;
revoke execute on function public.ride_demo_open_requests(double precision, double precision) from public, anon;
revoke execute on function public.ride_demo_accept(uuid) from public, anon;
revoke execute on function public.ride_demo_driver_trip() from public, anon;
revoke execute on function public.ride_demo_advance(uuid, text) from public, anon;
grant execute on function public.ride_demo_open_window() to authenticated;
grant execute on function public.ride_demo_request(text, text, double precision, double precision, text, double precision, double precision, text, jsonb, smallint, numeric, numeric) to authenticated;
grant execute on function public.ride_demo_my_trip(uuid) to authenticated;
grant execute on function public.ride_demo_cancel(uuid) to authenticated;
grant execute on function public.ride_demo_set_driver(boolean, text, text, smallint) to authenticated;
grant execute on function public.ride_demo_my_driver() to authenticated;
grant execute on function public.ride_demo_driver_ping(double precision, double precision, real) to authenticated;
grant execute on function public.ride_demo_open_requests(double precision, double precision) to authenticated;
grant execute on function public.ride_demo_accept(uuid) to authenticated;
grant execute on function public.ride_demo_driver_trip() to authenticated;
grant execute on function public.ride_demo_advance(uuid, text) to authenticated;
