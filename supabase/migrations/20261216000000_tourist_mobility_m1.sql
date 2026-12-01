-- JalanGo Tourist Mobility, Investor Demo 2.0 (step 1). Additive.
--
-- Owner's decisions (1 Dec 2026): tourist-first; all tourist segments
-- (airport transfer, point-to-point, hourly / private tour, multi-destination);
-- vehicle categories are data, not hard-coded; drivers can be independent or
-- belong to an operator. Still a DEMO: no payment, every screen says DEMO.
--
-- Privacy as before: the trip and driver tables have no client privileges;
-- everything goes through security-definer functions that never return the
-- other side's account id. Vehicle categories are public configuration.

-- ─── Vehicle categories (configuration; admins edit, everyone reads) ───────
create table public.vehicle_categories (
  code       text primary key check (code ~ '^[a-z0-9_]{2,24}$'),
  name_ms    text not null check (char_length(name_ms) between 2 and 40),
  name_en    text not null check (char_length(name_en) between 2 and 40),
  seats      smallint not null check (seats between 1 and 60),
  luggage    smallint not null default 2 check (luggage between 0 and 60),
  -- vehicle features, e.g. {premium}, {wheelchair}: about the car, never the passenger
  features   text[] not null default '{}',
  base       numeric(8, 2) not null check (base >= 0),
  per_km     numeric(8, 2) not null check (per_km >= 0),
  per_min    numeric(8, 2) not null check (per_min >= 0),
  per_hour   numeric(8, 2) not null check (per_hour >= 0),
  min_fare   numeric(8, 2) not null check (min_fare >= 0),
  sort       smallint not null default 100,
  active     boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.vehicle_categories enable row level security;
create policy "vehicle categories: public read active" on public.vehicle_categories for select to anon, authenticated using (active);
create policy "vehicle categories: admins read all" on public.vehicle_categories for select to authenticated using (public.is_admin());
create policy "vehicle categories: admins add" on public.vehicle_categories for insert to authenticated with check (public.is_admin());
create policy "vehicle categories: admins edit" on public.vehicle_categories for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.vehicle_categories from anon, authenticated;
grant select on public.vehicle_categories to anon, authenticated;
grant insert, update on public.vehicle_categories to authenticated;

-- Demo rates (illustrative, not a tariff). Admins can change them.
insert into public.vehicle_categories (code, name_ms, name_en, seats, luggage, features, base, per_km, per_min, per_hour, min_fare, sort) values
  ('sedan',      'Sedan',          'Sedan',             4, 2,  '{}',             3.00, 0.80, 0.20, 40, 6,  10),
  ('mpv',        'MPV',            'MPV',               6, 4,  '{}',             4.00, 1.10, 0.25, 55, 9,  20),
  ('van10',      'Van 10 orang',   'Van (10 seats)',   10, 8,  '{}',             8.00, 1.60, 0.30, 85, 18, 30),
  ('premium',    'Premium',        'Premium',           4, 3,  '{premium}',      8.00, 1.80, 0.35, 95, 20, 40),
  ('wheelchair', 'Mesra OKU',      'Wheelchair-friendly', 4, 2, '{wheelchair}',  4.00, 1.00, 0.25, 55, 9,  50)
on conflict (code) do nothing;

-- ─── Drivers: category and operator name (demo) ────────────────────────────
alter table public.ride_demo_drivers add column if not exists category_code text references public.vehicle_categories (code);
alter table public.ride_demo_drivers add column if not exists operator_name text check (operator_name is null or char_length(operator_name) between 2 and 80);

-- ─── Trips: service type, category, schedule, airport details, PIN, dispatch, rating ─
alter table public.ride_demo_trips add column if not exists service_type text not null default 'p2p' check (service_type in ('airport', 'p2p', 'hourly', 'multi'));
alter table public.ride_demo_trips add column if not exists category_code text references public.vehicle_categories (code);
alter table public.ride_demo_trips add column if not exists scheduled_at timestamptz;
alter table public.ride_demo_trips add column if not exists flight_no text check (flight_no is null or flight_no ~ '^[A-Z0-9]{2,8}$');
alter table public.ride_demo_trips add column if not exists luggage smallint check (luggage is null or luggage between 0 and 60);
alter table public.ride_demo_trips add column if not exists distance_m integer check (distance_m is null or distance_m between 0 and 2000000);
alter table public.ride_demo_trips add column if not exists duration_s integer check (duration_s is null or duration_s between 0 and 200000);
alter table public.ride_demo_trips add column if not exists pin text check (pin is null or pin ~ '^[0-9]{4}$');
alter table public.ride_demo_trips add column if not exists offered_to uuid references public.users (id) on delete set null;
alter table public.ride_demo_trips add column if not exists offer_expires_at timestamptz;
alter table public.ride_demo_trips add column if not exists declined uuid[] not null default '{}';
alter table public.ride_demo_trips add column if not exists rating smallint check (rating is null or rating between 1 and 5);

-- A request is dispatched from 30 minutes before its time (now, if not scheduled) and stays open 30 minutes after.
create or replace function public.ride_demo_due(p_created timestamptz, p_scheduled timestamptz) returns boolean
language sql stable as $$
  select now() >= coalesce(p_scheduled, p_created) - interval '30 minutes'
     and now() <= coalesce(p_scheduled, p_created) + interval '30 minutes'
$$;

-- ─── Passenger ─────────────────────────────────────────────────────────────

/** Book (v2). The fare is computed here from the category, not trusted from the client. */
create or replace function public.ride_demo_request_v2(p jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  st text := p ->> 'service_type';
  cat public.vehicle_categories;
  v_hours smallint := nullif(p ->> 'hours', '')::smallint;
  v_dist integer := least(greatest(coalesce((p ->> 'distance_m')::integer, 0), 0), 2000000);
  v_dur integer := least(greatest(coalesce((p ->> 'duration_s')::integer, 0), 0), 200000);
  v_sched timestamptz := nullif(p ->> 'scheduled_at', '')::timestamptz;
  v_fare numeric;
  v_id uuid;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if public.is_banned() then raise exception 'Your account is suspended (banned).' using errcode = '42501'; end if;
  if st is null or st not in ('airport', 'p2p', 'hourly', 'multi') then raise exception 'Unknown service.' using errcode = 'P0001'; end if;
  select * into cat from public.vehicle_categories where code = p ->> 'category' and active;
  if cat.code is null then raise exception 'Unknown vehicle category.' using errcode = 'P0001'; end if;
  if v_sched is not null and (v_sched < now() - interval '5 minutes' or v_sched > now() + interval '14 days') then
    raise exception 'Pick a time within the next 14 days.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.ride_demo_trips where passenger_id = uid and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many demo bookings today.' using errcode = 'P0001', hint = 'rate_limited';
  end if;

  v_fare := case when st = 'hourly'
    then greatest(cat.min_fare, coalesce(v_hours, 1) * cat.per_hour)
    else greatest(cat.min_fare, cat.base + v_dist / 1000.0 * cat.per_km + v_dur / 60.0 * cat.per_min) end;

  update public.ride_demo_trips set status = 'cancelled', ended_at = now(), updated_at = now()
  where passenger_id = uid and status in ('requested', 'accepted', 'arrived', 'in_trip');
  delete from public.ride_demo_trips where created_at < now() - interval '30 days';

  insert into public.ride_demo_trips (
    kind, service_type, passenger_id, ride_class, category_code,
    pickup_lat, pickup_lng, pickup_name, dest_lat, dest_lng, dest_name, stops, hours,
    scheduled_at, flight_no, luggage, distance_m, duration_s, fare_min, fare_max, pin
  ) values (
    case when st = 'hourly' then 'tour' else 'ride' end, st, uid, case when cat.seats > 4 then 'xl' else 'car' end, cat.code,
    (p ->> 'pickup_lat')::double precision, (p ->> 'pickup_lng')::double precision, left(p ->> 'pickup_name', 120),
    nullif(p ->> 'dest_lat', '')::double precision, nullif(p ->> 'dest_lng', '')::double precision, left(p ->> 'dest_name', 120),
    coalesce(p -> 'stops', '[]'::jsonb), case when st = 'hourly' then coalesce(v_hours, 1) end,
    v_sched, nullif(upper(regexp_replace(coalesce(p ->> 'flight_no', ''), '\s', '', 'g')), ''), nullif(p ->> 'luggage', '')::smallint,
    v_dist, v_dur, round(v_fare * 0.93 * 2) / 2, round(v_fare * 1.07 * 2) / 2,
    lpad((floor(random() * 10000))::int::text, 4, '0')
  ) returning id into v_id;
  return v_id;
end;
$$;

/** The passenger's trip (v2): PIN, category, operator and the driver's rating; never the driver's account id. */
create or replace function public.ride_demo_my_trip_v2(p_id uuid)
returns table (
  id uuid, service_type text, status text, expired boolean, searching_for text,
  category_code text, category_name_ms text, category_name_en text,
  pickup_lat double precision, pickup_lng double precision, pickup_name text,
  dest_lat double precision, dest_lng double precision, dest_name text,
  stops jsonb, hours smallint, scheduled_at timestamptz, flight_no text, luggage smallint,
  fare_min numeric, fare_max numeric, pin text, rating smallint,
  driver_vehicle text, driver_plate text, driver_operator text, driver_rating numeric, driver_trips bigint,
  driver_lat double precision, driver_lng double precision, driver_heading real, driver_position_at timestamptz,
  created_at timestamptz, accepted_at timestamptz, arrived_at timestamptz, started_at timestamptz, ended_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select t.id, t.service_type, t.status,
         (t.status = 'requested' and now() > coalesce(t.scheduled_at, t.created_at) + interval '30 minutes'),
         case when t.status <> 'requested' then null
              when not public.ride_demo_due(t.created_at, t.scheduled_at) then 'scheduled'
              when t.offered_to is not null and t.offer_expires_at > now() then 'offered'
              else 'searching' end,
         t.category_code, c.name_ms, c.name_en,
         t.pickup_lat, t.pickup_lng, t.pickup_name, t.dest_lat, t.dest_lng, t.dest_name,
         t.stops, t.hours, t.scheduled_at, t.flight_no, t.luggage,
         t.fare_min, t.fare_max, t.pin, t.rating,
         d.vehicle, d.plate, d.operator_name,
         (select round(avg(x.rating)::numeric, 1) from public.ride_demo_trips x where x.driver_id = t.driver_id and x.rating is not null),
         (select count(*) from public.ride_demo_trips x where x.driver_id = t.driver_id and x.status = 'completed'),
         d.latitude, d.longitude, d.heading, d.position_at,
         t.created_at, t.accepted_at, t.arrived_at, t.started_at, t.ended_at
  from public.ride_demo_trips t
  left join public.vehicle_categories c on c.code = t.category_code
  left join public.ride_demo_drivers d on d.user_id = t.driver_id
  where t.id = p_id and t.passenger_id = (select auth.uid())
$$;

create or replace function public.ride_demo_my_history()
returns table (id uuid, service_type text, status text, category_code text, pickup_name text, dest_name text, stops jsonb, hours smallint,
               fare_min numeric, fare_max numeric, rating smallint, created_at timestamptz, ended_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select id, service_type, status, category_code, pickup_name, dest_name, stops, hours, fare_min, fare_max, rating, created_at, ended_at
  from public.ride_demo_trips where passenger_id = (select auth.uid())
  order by created_at desc limit 20
$$;

create or replace function public.ride_demo_rate(p_id uuid, p_stars smallint) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  if p_stars is null or p_stars < 1 or p_stars > 5 then return false; end if;
  update public.ride_demo_trips set rating = p_stars, updated_at = now()
  where id = p_id and passenger_id = (select auth.uid()) and status = 'completed';
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- ─── Driver ────────────────────────────────────────────────────────────────

create or replace function public.ride_demo_set_driver_v2(p_online boolean, p_vehicle text, p_plate text, p_category text, p_operator text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); cat public.vehicle_categories;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if public.is_banned() then raise exception 'Your account is suspended (banned).' using errcode = '42501'; end if;
  select * into cat from public.vehicle_categories where code = p_category and active;
  if cat.code is null then raise exception 'Unknown vehicle category.' using errcode = 'P0001'; end if;
  insert into public.ride_demo_drivers (user_id, online, vehicle, plate, seats, category_code, operator_name, updated_at)
  values (uid, p_online, coalesce(nullif(trim(p_vehicle), ''), 'Kereta demo'), upper(coalesce(nullif(trim(p_plate), ''), 'DEMO')),
          case when cat.seats > 4 then 6 else 4 end, cat.code, nullif(trim(p_operator), ''), now())
  on conflict (user_id) do update set online = excluded.online, vehicle = excluded.vehicle, plate = excluded.plate, seats = excluded.seats,
    category_code = excluded.category_code, operator_name = excluded.operator_name, updated_at = now(),
    latitude = case when excluded.online then public.ride_demo_drivers.latitude end,
    longitude = case when excluded.online then public.ride_demo_drivers.longitude end,
    position_at = case when excluded.online then public.ride_demo_drivers.position_at end;
end;
$$;

create or replace function public.ride_demo_my_driver_v2()
returns table (online boolean, vehicle text, plate text, category_code text, operator_name text, rating numeric, completed bigint)
language sql stable security definer set search_path = ''
as $$
  select d.online, d.vehicle, d.plate, d.category_code, d.operator_name,
         (select round(avg(x.rating)::numeric, 1) from public.ride_demo_trips x where x.driver_id = d.user_id and x.rating is not null),
         (select count(*) from public.ride_demo_trips x where x.driver_id = d.user_id and x.status = 'completed')
  from public.ride_demo_drivers d where d.user_id = (select auth.uid())
$$;

/**
 * Smart dispatch (demo): each due request is offered to ONE driver at a time,
 * the nearest online driver of the right category within 30 km who is free,
 * has a fresh position and hasn't declined it; the offer lasts 20 s, then the
 * next driver. Run whenever a driver polls (no scheduler needed for a demo).
 * Returns the offers for the calling driver.
 */
create or replace function public.ride_demo_my_offers()
returns table (
  id uuid, service_type text, category_code text,
  pickup_lat double precision, pickup_lng double precision, pickup_name text,
  dest_lat double precision, dest_lng double precision, dest_name text,
  stop_count int, hours smallint, scheduled_at timestamptz, flight_no text, luggage smallint,
  fare_min numeric, fare_max numeric, offer_expires_at timestamptz, distance_m double precision
)
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); r record; best uuid;
begin
  if not exists (select 1 from public.ride_demo_drivers where user_id = uid and online) then return; end if;
  for r in
    select t.id, t.pickup_lat, t.pickup_lng, t.category_code, t.declined, t.passenger_id
    from public.ride_demo_trips t
    where t.status = 'requested' and t.category_code is not null
      and public.ride_demo_due(t.created_at, t.scheduled_at)
      and (t.offered_to is null or t.offer_expires_at <= now())
    order by coalesce(t.scheduled_at, t.created_at)
    limit 50
    for update skip locked
  loop
    select d.user_id into best
    from public.ride_demo_drivers d
    where d.online and d.category_code = r.category_code
      and d.position_at > now() - interval '2 minutes'
      and d.user_id <> r.passenger_id
      and not (d.user_id = any (r.declined))
      and not exists (select 1 from public.ride_demo_trips b where b.driver_id = d.user_id and b.status in ('accepted', 'arrived', 'in_trip'))
      and abs(d.latitude - r.pickup_lat) < 0.3 and abs(d.longitude - r.pickup_lng) < 0.3
    order by power(d.latitude - r.pickup_lat, 2) + power((d.longitude - r.pickup_lng) * cos(radians(r.pickup_lat)), 2)
    limit 1;
    update public.ride_demo_trips
    set offered_to = best, offer_expires_at = case when best is null then null else now() + interval '20 seconds' end, updated_at = now()
    where ride_demo_trips.id = r.id;
  end loop;

  return query
  select t.id, t.service_type, t.category_code, t.pickup_lat, t.pickup_lng, t.pickup_name, t.dest_lat, t.dest_lng, t.dest_name,
         jsonb_array_length(t.stops), t.hours, t.scheduled_at, t.flight_no, t.luggage, t.fare_min, t.fare_max, t.offer_expires_at,
         6371000 * 2 * asin(sqrt(power(sin(radians(t.pickup_lat - d.latitude) / 2), 2) + cos(radians(d.latitude)) * cos(radians(t.pickup_lat)) * power(sin(radians(t.pickup_lng - d.longitude) / 2), 2)))
  from public.ride_demo_trips t
  join public.ride_demo_drivers d on d.user_id = uid
  where t.status = 'requested' and t.offered_to = uid and t.offer_expires_at > now();
end;
$$;

create or replace function public.ride_demo_decline(p_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); n int;
begin
  update public.ride_demo_trips set declined = array_append(declined, uid), offered_to = null, offer_expires_at = null, updated_at = now()
  where id = p_id and offered_to = uid and status = 'requested';
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

/** Accept (v2): only the driver this trip is offered to, before the offer runs out. */
create or replace function public.ride_demo_accept_v2(p_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); n int;
begin
  if exists (select 1 from public.ride_demo_trips where driver_id = uid and status in ('accepted', 'arrived', 'in_trip')) then
    raise exception 'Finish your current trip first.' using errcode = 'P0001', hint = 'busy';
  end if;
  update public.ride_demo_trips
  set driver_id = uid, status = 'accepted', accepted_at = now(), offered_to = null, offer_expires_at = null, updated_at = now()
  where id = p_id and status = 'requested' and offered_to = uid and offer_expires_at > now();
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

create or replace function public.ride_demo_driver_trip_v2()
returns table (
  id uuid, service_type text, status text, category_code text,
  pickup_lat double precision, pickup_lng double precision, pickup_name text,
  dest_lat double precision, dest_lng double precision, dest_name text,
  stops jsonb, hours smallint, scheduled_at timestamptz, flight_no text, luggage smallint,
  fare_min numeric, fare_max numeric, accepted_at timestamptz, started_at timestamptz
)
language sql stable security definer set search_path = ''
as $$
  select id, service_type, status, category_code, pickup_lat, pickup_lng, pickup_name, dest_lat, dest_lng, dest_name,
         stops, hours, scheduled_at, flight_no, luggage, fare_min, fare_max, accepted_at, started_at
  from public.ride_demo_trips
  where driver_id = (select auth.uid()) and status in ('accepted', 'arrived', 'in_trip')
  order by accepted_at desc limit 1
$$;

/** Start only with the passenger's 4-digit PIN (they show it on their phone). */
create or replace function public.ride_demo_start_with_pin(p_id uuid, p_pin text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare n int;
begin
  update public.ride_demo_trips set status = 'in_trip', started_at = now(), updated_at = now()
  where id = p_id and driver_id = (select auth.uid()) and status = 'arrived' and pin = p_pin;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

create or replace function public.ride_demo_driver_history()
returns table (id uuid, service_type text, status text, category_code text, pickup_name text, dest_name text, hours smallint,
               fare_min numeric, fare_max numeric, rating smallint, accepted_at timestamptz, ended_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select id, service_type, status, category_code, pickup_name, dest_name, hours, fare_min, fare_max, rating, accepted_at, ended_at
  from public.ride_demo_trips where driver_id = (select auth.uid())
  order by accepted_at desc nulls last limit 30
$$;

-- In_trip must now go through the PIN: the v1 advance may no longer jump arrived → in_trip.
create or replace function public.ride_demo_advance(p_id uuid, p_status text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); n int;
begin
  if p_status = 'requested' then
    update public.ride_demo_trips set status = 'requested', driver_id = null, accepted_at = null,
      declined = array_append(declined, uid), offered_to = null, offer_expires_at = null, updated_at = now()
    where id = p_id and driver_id = uid and status = 'accepted';
  else
    update public.ride_demo_trips
    set status = p_status, updated_at = now(),
        arrived_at = case when p_status = 'arrived' then now() else arrived_at end,
        started_at = case when p_status = 'in_trip' then now() else started_at end,
        ended_at = case when p_status = 'completed' then now() else ended_at end
    where id = p_id and driver_id = uid
      and ((status = 'accepted' and p_status = 'arrived')
        -- v1 bookings have no PIN and may still start this way; v2 bookings must use the PIN
        or (status = 'arrived' and p_status = 'in_trip' and pin is null)
        or (status = 'in_trip' and p_status = 'completed'));
  end if;
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- Privileges: signed-in users only
do $$
declare f text;
begin
  foreach f in array array[
    'public.ride_demo_request_v2(jsonb)', 'public.ride_demo_my_trip_v2(uuid)', 'public.ride_demo_my_history()',
    'public.ride_demo_rate(uuid, smallint)', 'public.ride_demo_set_driver_v2(boolean, text, text, text, text)',
    'public.ride_demo_my_driver_v2()', 'public.ride_demo_my_offers()', 'public.ride_demo_decline(uuid)',
    'public.ride_demo_accept_v2(uuid)', 'public.ride_demo_driver_trip_v2()', 'public.ride_demo_start_with_pin(uuid, text)',
    'public.ride_demo_driver_history()', 'public.ride_demo_advance(uuid, text)', 'public.ride_demo_due(timestamptz, timestamptz)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

-- v1 functions stay for old app versions, but only for v1 bookings (no category):
-- v2 bookings go through dispatch offers and cannot be taken around them.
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
    and t.status = 'requested' and t.category_code is null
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
  where id = p_id and status = 'requested' and driver_id is null and passenger_id <> uid and category_code is null
    and created_at > now() - public.ride_demo_open_window();
  get diagnostics n = row_count;
  return n > 0;
end;
$$;
