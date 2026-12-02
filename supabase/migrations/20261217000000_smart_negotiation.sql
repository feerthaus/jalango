-- JalanGo Smart Negotiation (Tourist Mobility, DEMO / community beta). Additive.
--
-- Owner's decision (2 Dec 2026): JalanGo recommends a fare; the passenger and
-- the driver can negotiate it both ways; the agreed fare is locked. Platform
-- commission is 9% of the agreed fare (tolls and third-party charges excluded).
-- Still a demo: no payment, no commission is collected.
--
-- Pricing integrity: the distance and duration a fare is based on come from a
-- server-side quote (the JalanGo server asks the router itself), never from
-- the phone. Business rules live in ride_pricing_rules, not in code.
--
-- Privacy as before: no client privileges on quotes, offers or trips; access
-- only through security-definer functions that never return the other side's
-- account id.

-- ─── Business rules (one row; admins edit, everyone reads) ─────────────────
create table public.ride_pricing_rules (
  id              smallint primary key default 1 check (id = 1),
  -- offers must stay within [recommended × min_ratio, recommended × max_ratio]
  min_ratio       numeric(4, 2) not null default 0.70 check (min_ratio > 0 and min_ratio <= 1),
  max_ratio       numeric(4, 2) not null default 1.50 check (max_ratio >= 1 and max_ratio <= 5),
  -- offers in one negotiation with one driver (the first offer counts as round 1)
  max_rounds      smallint not null default 4 check (max_rounds between 1 and 10),
  -- seconds the other side has to answer an offer
  offer_ttl_s     smallint not null default 45 check (offer_ttl_s between 15 and 600),
  commission_rate numeric(5, 4) not null default 0.09 check (commission_rate between 0 and 0.5),
  round_to        numeric(6, 2) not null default 0.50 check (round_to > 0 and round_to <= 10),
  quote_ttl_s     integer not null default 900 check (quote_ttl_s between 60 and 3600),
  updated_at      timestamptz not null default now()
);
alter table public.ride_pricing_rules enable row level security;
create policy "pricing rules: public read" on public.ride_pricing_rules for select to anon, authenticated using (true);
create policy "pricing rules: admins edit" on public.ride_pricing_rules for update to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.ride_pricing_rules from anon, authenticated;
grant select on public.ride_pricing_rules to anon, authenticated;
grant update on public.ride_pricing_rules to authenticated;
insert into public.ride_pricing_rules (id) values (1) on conflict (id) do nothing;

-- ─── Server quotes (written only by the JalanGo server; single use) ────────
create table public.ride_demo_quotes (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.users (id) on delete cascade,
  service_type text not null check (service_type in ('airport', 'p2p', 'hourly', 'multi')),
  pickup_lat   double precision not null check (pickup_lat between 0.8 and 7.5),
  pickup_lng   double precision not null check (pickup_lng between 99.5 and 119.5),
  dest_lat     double precision check (dest_lat is null or dest_lat between 0.8 and 7.5),
  dest_lng     double precision check (dest_lng is null or dest_lng between 99.5 and 119.5),
  -- [{ "lat": number, "lng": number }], coordinates only
  stops        jsonb not null default '[]'::jsonb check (jsonb_typeof(stops) = 'array' and jsonb_array_length(stops) <= 10),
  hours        smallint check (hours is null or hours between 1 and 12),
  distance_m   integer not null default 0 check (distance_m between 0 and 2000000),
  duration_s   integer not null default 0 check (duration_s between 0 and 200000),
  toll_amount  numeric(8, 2) not null default 0 check (toll_amount between 0 and 1000),
  toll_exact   boolean not null default false,
  created_at   timestamptz not null default now(),
  expires_at   timestamptz not null,
  used_at      timestamptz
);
create index ride_demo_quotes_user_idx on public.ride_demo_quotes (user_id, created_at desc);
alter table public.ride_demo_quotes enable row level security;
revoke all on public.ride_demo_quotes from anon, authenticated;

-- ─── Trips: negotiation and the locked fare ────────────────────────────────
alter table public.ride_demo_trips add column if not exists negotiation boolean not null default false;
alter table public.ride_demo_trips add column if not exists quote_id uuid references public.ride_demo_quotes (id) on delete set null;
alter table public.ride_demo_trips add column if not exists recommended_fare numeric(8, 2) check (recommended_fare is null or recommended_fare between 0 and 5000);
alter table public.ride_demo_trips add column if not exists fare_floor numeric(8, 2) check (fare_floor is null or fare_floor between 0 and 5000);
alter table public.ride_demo_trips add column if not exists fare_ceiling numeric(8, 2) check (fare_ceiling is null or fare_ceiling between 0 and 5000);
-- the passenger's opening offer: every new driver starts from it
alter table public.ride_demo_trips add column if not exists passenger_offer numeric(8, 2) check (passenger_offer is null or passenger_offer between 0 and 5000);
alter table public.ride_demo_trips add column if not exists agreed_fare numeric(8, 2) check (agreed_fare is null or agreed_fare between 0 and 5000);
alter table public.ride_demo_trips add column if not exists agreed_at timestamptz;
alter table public.ride_demo_trips add column if not exists toll_amount numeric(8, 2) check (toll_amount is null or toll_amount between 0 and 1000);
alter table public.ride_demo_trips add column if not exists toll_exact boolean;
alter table public.ride_demo_trips add column if not exists commission_rate numeric(5, 4);
alter table public.ride_demo_trips add column if not exists commission_amount numeric(8, 2);
alter table public.ride_demo_trips add column if not exists driver_net numeric(8, 2);

-- ─── Offers (complete negotiation history) ─────────────────────────────────
create table public.ride_demo_fare_offers (
  id           uuid primary key default gen_random_uuid(),
  trip_id      uuid not null references public.ride_demo_trips (id) on delete cascade,
  -- the driver this negotiation is with
  driver_id    uuid references public.users (id) on delete set null,
  by_role      text not null check (by_role in ('passenger', 'driver')),
  amount       numeric(8, 2) not null check (amount > 0 and amount <= 5000),
  round        smallint not null check (round between 1 and 50),
  status       text not null default 'pending' check (status in ('pending', 'countered', 'accepted', 'rejected', 'expired', 'cancelled')),
  expires_at   timestamptz,
  created_at   timestamptz not null default now(),
  responded_at timestamptz
);
-- one open offer per booking at a time
create unique index ride_demo_fare_offers_one_pending on public.ride_demo_fare_offers (trip_id) where status = 'pending';
create index ride_demo_fare_offers_trip_idx on public.ride_demo_fare_offers (trip_id, created_at);
alter table public.ride_demo_fare_offers enable row level security;
revoke all on public.ride_demo_fare_offers from anon, authenticated;

-- ─── Guards ────────────────────────────────────────────────────────────────
-- Once agreed, the fare and its breakdown can't change (not even by a definer function).
create or replace function public.ride_demo_guard_fare() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.agreed_fare is not null and (
       new.agreed_fare is distinct from old.agreed_fare or new.commission_rate is distinct from old.commission_rate
    or new.commission_amount is distinct from old.commission_amount or new.driver_net is distinct from old.driver_net
    or new.toll_amount is distinct from old.toll_amount or new.fare_min is distinct from old.fare_min or new.fare_max is distinct from old.fare_max) then
    raise exception 'The agreed fare is locked.' using errcode = 'P0001', hint = 'fare_locked';
  end if;
  return new;
end;
$$;
create trigger ride_demo_guard_fare before update on public.ride_demo_trips for each row execute function public.ride_demo_guard_fare();

-- A booking that leaves "requested" (accepted, cancelled…) closes any offer still open.
create or replace function public.ride_demo_close_offers() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.status = 'requested' and new.status <> 'requested' then
    update public.ride_demo_fare_offers set status = 'cancelled', responded_at = now() where trip_id = new.id and status = 'pending';
  end if;
  return null;
end;
$$;
create trigger ride_demo_close_offers after update of status on public.ride_demo_trips for each row execute function public.ride_demo_close_offers();

-- ─── Pricing ───────────────────────────────────────────────────────────────
/** Recommended fare and offer bounds for one category (tolls excluded: they are passed through). */
create or replace function public.ride_demo_price(p_cat text, p_service text, p_dist integer, p_dur integer, p_hours smallint)
returns table (recommended numeric, floor_fare numeric, ceiling_fare numeric)
language sql stable set search_path = ''
as $$
  with base as (
    select c.min_fare, r.round_to, r.min_ratio, r.max_ratio,
           case when p_service = 'hourly' then greatest(c.min_fare, coalesce(p_hours, 1) * c.per_hour)
                else greatest(c.min_fare, c.base + coalesce(p_dist, 0) / 1000.0 * c.per_km + coalesce(p_dur, 0) / 60.0 * c.per_min) end as fare
    from public.vehicle_categories c, public.ride_pricing_rules r
    where c.code = p_cat and r.id = 1
  ), rec as (
    select greatest(round(fare / round_to) * round_to, ceil(min_fare / round_to) * round_to) as rec, min_fare, round_to, min_ratio, max_ratio from base
  )
  select rec,
         greatest(ceil(rec * min_ratio / round_to) * round_to, ceil(min_fare / round_to) * round_to),
         round(rec * max_ratio / round_to) * round_to
  from rec
$$;

/**
 * Called by the JalanGo server only (service role), after it has routed the
 * trip itself: stores the quote and returns the recommended fare and bounds
 * for every active category.
 */
create or replace function public.ride_demo_quote_create(p_user uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  st text := p ->> 'service_type';
  rules public.ride_pricing_rules;
  q public.ride_demo_quotes;
  v_prices jsonb;
begin
  if p_user is null or not exists (select 1 from public.users where id = p_user) then
    raise exception 'Unknown user.' using errcode = '42501';
  end if;
  if st is null or st not in ('airport', 'p2p', 'hourly', 'multi') then raise exception 'Unknown service.' using errcode = 'P0001'; end if;
  if (select count(*) from public.ride_demo_quotes where user_id = p_user and created_at > now() - interval '1 hour') >= 120 then
    raise exception 'Too many price checks. Try again later.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  delete from public.ride_demo_quotes where user_id = p_user and created_at < now() - interval '1 day';
  select * into rules from public.ride_pricing_rules where id = 1;

  insert into public.ride_demo_quotes (user_id, service_type, pickup_lat, pickup_lng, dest_lat, dest_lng, stops, hours,
                                       distance_m, duration_s, toll_amount, toll_exact, expires_at)
  values (p_user, st, (p ->> 'pickup_lat')::double precision, (p ->> 'pickup_lng')::double precision,
          nullif(p ->> 'dest_lat', '')::double precision, nullif(p ->> 'dest_lng', '')::double precision,
          coalesce(p -> 'stops', '[]'::jsonb), case when st = 'hourly' then coalesce(nullif(p ->> 'hours', '')::smallint, 1) end,
          coalesce(nullif(p ->> 'distance_m', '')::integer, 0), coalesce(nullif(p ->> 'duration_s', '')::integer, 0),
          coalesce(nullif(p ->> 'toll_amount', '')::numeric, 0), coalesce(nullif(p ->> 'toll_exact', '')::boolean, false),
          now() + make_interval(secs => rules.quote_ttl_s))
  returning * into q;

  select coalesce(jsonb_agg(jsonb_build_object('code', c.code, 'recommended', pr.recommended, 'floor', pr.floor_fare, 'ceiling', pr.ceiling_fare) order by c.sort), '[]'::jsonb)
  into v_prices
  from public.vehicle_categories c
  cross join lateral public.ride_demo_price(c.code, st, q.distance_m, q.duration_s, q.hours) pr
  where c.active;

  return jsonb_build_object(
    'quote_id', q.id, 'expires_at', q.expires_at, 'service_type', st,
    'distance_m', q.distance_m, 'duration_s', q.duration_s, 'hours', q.hours,
    'toll_amount', q.toll_amount, 'toll_exact', q.toll_exact, 'prices', v_prices,
    'rules', jsonb_build_object('max_rounds', rules.max_rounds, 'offer_ttl_s', rules.offer_ttl_s, 'round_to', rules.round_to,
                                'commission_rate', rules.commission_rate));
end;
$$;

-- ─── Passenger: book with a server quote and an opening offer ──────────────
create or replace function public.ride_demo_request_v3(p jsonb) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  q public.ride_demo_quotes;
  cat public.vehicle_categories;
  rules public.ride_pricing_rules;
  pr record;
  v_offer numeric;
  v_sched timestamptz := nullif(p ->> 'scheduled_at', '')::timestamptz;
  v_lug smallint := nullif(p ->> 'luggage', '')::smallint;
  v_stops jsonb;
  v_id uuid;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if public.is_banned() then raise exception 'Your account is suspended (banned).' using errcode = '42501'; end if;
  select * into q from public.ride_demo_quotes where id = nullif(p ->> 'quote_id', '')::uuid and user_id = uid for update;
  if q.id is null then raise exception 'Check the price again.' using errcode = 'P0001', hint = 'quote_missing'; end if;
  if q.used_at is not null then raise exception 'This price was already used. Check the price again.' using errcode = 'P0001', hint = 'quote_used'; end if;
  if q.expires_at < now() then raise exception 'The price has expired. Check the price again.' using errcode = 'P0001', hint = 'quote_expired'; end if;
  select * into cat from public.vehicle_categories where code = p ->> 'category' and active;
  if cat.code is null then raise exception 'Unknown vehicle category.' using errcode = 'P0001'; end if;
  if v_lug is not null and (v_lug < 0 or v_lug > cat.luggage) then raise exception 'Too many bags for this vehicle.' using errcode = 'P0001'; end if;
  if v_sched is not null and (v_sched < now() - interval '5 minutes' or v_sched > now() + interval '14 days') then
    raise exception 'Pick a time within the next 14 days.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.ride_demo_trips where passenger_id = uid and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Too many demo bookings today.' using errcode = 'P0001', hint = 'rate_limited';
  end if;

  select * into rules from public.ride_pricing_rules where id = 1;
  select * into pr from public.ride_demo_price(cat.code, q.service_type, q.distance_m, q.duration_s, q.hours);
  v_offer := round(coalesce(nullif(p ->> 'offer', '')::numeric, pr.recommended) / rules.round_to) * rules.round_to;
  if v_offer < pr.floor_fare or v_offer > pr.ceiling_fare then
    raise exception 'Offer between RM% and RM%.', pr.floor_fare, pr.ceiling_fare using errcode = 'P0001', hint = 'fare_out_of_range';
  end if;

  -- stops: the quote's coordinates, with the names the passenger picked
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', left(coalesce(nullif(trim(p -> 'stop_names' ->> ((e.i - 1)::int)), ''), 'Hentian ' || e.i), 120),
           'lat', (e.s ->> 'lat')::double precision, 'lng', (e.s ->> 'lng')::double precision) order by e.i), '[]'::jsonb)
  into v_stops
  from jsonb_array_elements(q.stops) with ordinality as e(s, i);

  update public.ride_demo_trips set status = 'cancelled', ended_at = now(), updated_at = now()
  where passenger_id = uid and status in ('requested', 'accepted', 'arrived', 'in_trip');
  delete from public.ride_demo_trips where created_at < now() - interval '30 days';
  update public.ride_demo_quotes set used_at = now() where id = q.id;

  insert into public.ride_demo_trips (
    kind, service_type, passenger_id, ride_class, category_code,
    pickup_lat, pickup_lng, pickup_name, dest_lat, dest_lng, dest_name, stops, hours,
    scheduled_at, flight_no, luggage, distance_m, duration_s, fare_min, fare_max, pin,
    negotiation, quote_id, recommended_fare, fare_floor, fare_ceiling, passenger_offer, toll_amount, toll_exact
  ) values (
    case when q.service_type = 'hourly' then 'tour' else 'ride' end, q.service_type, uid, case when cat.seats > 4 then 'xl' else 'car' end, cat.code,
    q.pickup_lat, q.pickup_lng, left(p ->> 'pickup_name', 120), q.dest_lat, q.dest_lng, left(p ->> 'dest_name', 120), v_stops, q.hours,
    v_sched, case when q.service_type = 'airport' then nullif(upper(regexp_replace(coalesce(p ->> 'flight_no', ''), '\s', '', 'g')), '') end,
    v_lug, q.distance_m, q.duration_s, v_offer, v_offer, lpad((floor(random() * 10000))::int::text, 4, '0'),
    true, q.id, pr.recommended, pr.floor_fare, pr.ceiling_fare, v_offer, q.toll_amount, q.toll_exact
  ) returning id into v_id;
  return v_id;
end;
$$;

-- ─── Dispatch (shared by the driver polls) ─────────────────────────────────
/**
 * Each due request goes to ONE driver at a time: the nearest online driver of
 * the right category within 30 km who is free, has a fresh position and hasn't
 * declined it. A plain offer lasts 20 s; a negotiation turn lasts offer_ttl_s.
 * A new driver always starts from the passenger's opening offer. If the
 * passenger let a driver's counter-offer lapse, that driver isn't asked again.
 */
create or replace function public.ride_demo_dispatch() returns void
language plpgsql security definer set search_path = ''
as $$
declare r record; best uuid; v_declined uuid[]; v_by text; v_drv uuid; rules public.ride_pricing_rules;
begin
  select * into rules from public.ride_pricing_rules where id = 1;
  for r in
    select t.id, t.pickup_lat, t.pickup_lng, t.category_code, t.declined, t.passenger_id, t.negotiation, t.passenger_offer
    from public.ride_demo_trips t
    where t.status = 'requested' and t.category_code is not null
      and public.ride_demo_due(t.created_at, t.scheduled_at)
      and (t.offered_to is null or t.offer_expires_at <= now())
    order by coalesce(t.scheduled_at, t.created_at)
    limit 50
    for update skip locked
  loop
    v_declined := r.declined;
    v_by := null;
    v_drv := null;
    if r.negotiation then
      update public.ride_demo_fare_offers set status = 'expired', responded_at = now()
      where trip_id = r.id and status = 'pending'
      returning by_role, driver_id into v_by, v_drv;
      if v_by = 'driver' and v_drv is not null then v_declined := array_append(v_declined, v_drv); end if;
    end if;
    best := null;
    select d.user_id into best
    from public.ride_demo_drivers d
    where d.online and d.category_code = r.category_code
      and d.position_at > now() - interval '2 minutes'
      and d.user_id <> r.passenger_id
      and not (d.user_id = any (v_declined))
      and not exists (select 1 from public.ride_demo_trips b where b.driver_id = d.user_id and b.status in ('accepted', 'arrived', 'in_trip'))
      and abs(d.latitude - r.pickup_lat) < 0.3 and abs(d.longitude - r.pickup_lng) < 0.3
    order by power(d.latitude - r.pickup_lat, 2) + power((d.longitude - r.pickup_lng) * cos(radians(r.pickup_lat)), 2)
    limit 1;
    update public.ride_demo_trips
    set offered_to = best,
        offer_expires_at = case when best is null then null
                                when r.negotiation then now() + make_interval(secs => rules.offer_ttl_s)
                                else now() + interval '20 seconds' end,
        declined = v_declined,
        fare_min = case when r.negotiation then r.passenger_offer else fare_min end,
        fare_max = case when r.negotiation then r.passenger_offer else fare_max end,
        updated_at = now()
    where ride_demo_trips.id = r.id;
    if r.negotiation and best is not null then
      insert into public.ride_demo_fare_offers (trip_id, driver_id, by_role, amount, round, status, expires_at)
      values (r.id, best, 'passenger', r.passenger_offer, 1, 'pending', now() + make_interval(secs => rules.offer_ttl_s));
    end if;
  end loop;
end;
$$;

-- The v2 driver poll keeps its shape (older app versions) and now uses the shared dispatch.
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
declare uid uuid := (select auth.uid());
begin
  if not exists (select 1 from public.ride_demo_drivers where user_id = uid and online) then return; end if;
  perform public.ride_demo_dispatch();
  return query
  select t.id, t.service_type, t.category_code, t.pickup_lat, t.pickup_lng, t.pickup_name, t.dest_lat, t.dest_lng, t.dest_name,
         jsonb_array_length(t.stops), t.hours, t.scheduled_at, t.flight_no, t.luggage, t.fare_min, t.fare_max, t.offer_expires_at,
         6371000 * 2 * asin(sqrt(power(sin(radians(t.pickup_lat - d.latitude) / 2), 2) + cos(radians(d.latitude)) * cos(radians(t.pickup_lat)) * power(sin(radians(t.pickup_lng - d.longitude) / 2), 2)))
  from public.ride_demo_trips t
  join public.ride_demo_drivers d on d.user_id = uid
  where t.status = 'requested' and t.offered_to = uid and t.offer_expires_at > now();
end;
$$;

/** Driver poll with the negotiation: the open offer, whose turn, bounds and rules. */
create or replace function public.ride_demo_my_offers_v2()
returns table (
  id uuid, service_type text, category_code text,
  pickup_lat double precision, pickup_lng double precision, pickup_name text,
  dest_lat double precision, dest_lng double precision, dest_name text,
  stop_count int, hours smallint, scheduled_at timestamptz, flight_no text, luggage smallint,
  fare_min numeric, fare_max numeric, offer_expires_at timestamptz, distance_m double precision,
  negotiation boolean, offer_id uuid, offer_by text, offer_amount numeric, offer_round smallint,
  max_rounds smallint, offer_ttl_s smallint, recommended_fare numeric, fare_floor numeric, fare_ceiling numeric,
  toll_amount numeric, toll_exact boolean, round_to numeric
)
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid());
begin
  if not exists (select 1 from public.ride_demo_drivers where user_id = uid and online) then return; end if;
  perform public.ride_demo_dispatch();
  return query
  select t.id, t.service_type, t.category_code, t.pickup_lat, t.pickup_lng, t.pickup_name, t.dest_lat, t.dest_lng, t.dest_name,
         jsonb_array_length(t.stops), t.hours, t.scheduled_at, t.flight_no, t.luggage, t.fare_min, t.fare_max, t.offer_expires_at,
         6371000 * 2 * asin(sqrt(power(sin(radians(t.pickup_lat - d.latitude) / 2), 2) + cos(radians(d.latitude)) * cos(radians(t.pickup_lat)) * power(sin(radians(t.pickup_lng - d.longitude) / 2), 2))),
         t.negotiation, o.id, o.by_role, o.amount, o.round,
         r.max_rounds, r.offer_ttl_s, t.recommended_fare, t.fare_floor, t.fare_ceiling, t.toll_amount, t.toll_exact, r.round_to
  from public.ride_demo_trips t
  join public.ride_demo_drivers d on d.user_id = uid
  cross join public.ride_pricing_rules r
  left join public.ride_demo_fare_offers o on o.trip_id = t.id and o.status = 'pending' and o.driver_id = uid
  where r.id = 1 and t.status = 'requested' and t.offered_to = uid and t.offer_expires_at > now();
end;
$$;

-- ─── Negotiation actions ───────────────────────────────────────────────────
/**
 * Locks the booking, checks the offer is the current one, not expired, and that
 * the caller is the side that must answer it. Returns the caller's role.
 */
create or replace function public.ride_demo_fare_turn(p_trip uuid, p_offer uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); t public.ride_demo_trips; o public.ride_demo_fare_offers; v_role text;
begin
  select * into t from public.ride_demo_trips where id = p_trip for update;
  if t.id is null then raise exception 'Booking not found.' using errcode = 'P0001', hint = 'closed'; end if;
  v_role := case when uid = t.passenger_id then 'passenger' when uid = t.offered_to or uid = t.driver_id then 'driver' end;
  if v_role is null then raise exception 'Not your booking.' using errcode = '42501'; end if;
  if not t.negotiation or t.status <> 'requested' then
    raise exception 'This booking is no longer open for negotiation.' using errcode = 'P0001', hint = 'closed';
  end if;
  select * into o from public.ride_demo_fare_offers where id = p_offer and trip_id = p_trip;
  if o.id is null or o.status <> 'pending' or o.driver_id is distinct from t.offered_to then
    raise exception 'That offer is no longer current.' using errcode = 'P0001', hint = 'stale';
  end if;
  if o.expires_at <= now() then raise exception 'That offer has expired.' using errcode = 'P0001', hint = 'expired'; end if;
  if o.by_role = v_role then raise exception 'Waiting for the other side to answer.' using errcode = 'P0001', hint = 'not_your_turn'; end if;
  return v_role;
end;
$$;

/** Locks the agreed fare and the commission (9% of the fare; tolls excluded) and assigns the driver. */
create or replace function public.ride_demo_lock_fare(p_trip uuid, p_offer uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare o public.ride_demo_fare_offers; rules public.ride_pricing_rules; v_comm numeric; n int;
begin
  select * into o from public.ride_demo_fare_offers where id = p_offer and trip_id = p_trip and status = 'pending';
  if o.id is null then return false; end if;
  if exists (select 1 from public.ride_demo_trips where driver_id = o.driver_id and status in ('accepted', 'arrived', 'in_trip')) then
    raise exception 'The driver is already on another trip.' using errcode = 'P0001', hint = 'busy';
  end if;
  select * into rules from public.ride_pricing_rules where id = 1;
  v_comm := round(o.amount * rules.commission_rate, 2);
  update public.ride_demo_fare_offers set status = 'accepted', responded_at = now() where id = o.id;
  update public.ride_demo_trips
  set status = 'accepted', driver_id = o.driver_id, accepted_at = now(),
      agreed_fare = o.amount, agreed_at = now(), fare_min = o.amount, fare_max = o.amount,
      commission_rate = rules.commission_rate, commission_amount = v_comm, driver_net = o.amount - v_comm,
      offered_to = null, offer_expires_at = null, updated_at = now()
  where id = p_trip and status = 'requested' and agreed_fare is null;
  get diagnostics n = row_count;
  if n = 0 then raise exception 'This booking is no longer open.' using errcode = 'P0001', hint = 'closed'; end if;
  return true;
end;
$$;

create or replace function public.ride_demo_fare_accept(p_trip uuid, p_offer uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform public.ride_demo_fare_turn(p_trip, p_offer);
  return public.ride_demo_lock_fare(p_trip, p_offer);
end;
$$;

create or replace function public.ride_demo_fare_counter(p_trip uuid, p_offer uuid, p_amount numeric) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare v_role text; t public.ride_demo_trips; o public.ride_demo_fare_offers; rules public.ride_pricing_rules; v_amt numeric; v_new uuid;
begin
  v_role := public.ride_demo_fare_turn(p_trip, p_offer);
  select * into t from public.ride_demo_trips where id = p_trip;
  select * into o from public.ride_demo_fare_offers where id = p_offer;
  select * into rules from public.ride_pricing_rules where id = 1;
  if o.round >= rules.max_rounds then
    raise exception 'No more counter-offers: accept or reject.' using errcode = 'P0001', hint = 'max_rounds';
  end if;
  v_amt := round(p_amount / rules.round_to) * rules.round_to;
  if v_amt is null or v_amt < t.fare_floor or v_amt > t.fare_ceiling then
    raise exception 'Offer between RM% and RM%.', t.fare_floor, t.fare_ceiling using errcode = 'P0001', hint = 'fare_out_of_range';
  end if;
  if v_amt = o.amount then raise exception 'That is the current offer: accept it instead.' using errcode = 'P0001', hint = 'same_amount'; end if;
  update public.ride_demo_fare_offers set status = 'countered', responded_at = now() where id = o.id;
  insert into public.ride_demo_fare_offers (trip_id, driver_id, by_role, amount, round, status, expires_at)
  values (p_trip, o.driver_id, v_role, v_amt, o.round + 1, 'pending', now() + make_interval(secs => rules.offer_ttl_s))
  returning id into v_new;
  update public.ride_demo_trips
  set offer_expires_at = now() + make_interval(secs => rules.offer_ttl_s), fare_min = v_amt, fare_max = v_amt, updated_at = now()
  where id = p_trip;
  return v_new;
end;
$$;

/** Either side rejects the offer it must answer: this driver is out, the next one starts from the passenger's opening offer. */
create or replace function public.ride_demo_fare_reject(p_trip uuid, p_offer uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare o public.ride_demo_fare_offers;
begin
  perform public.ride_demo_fare_turn(p_trip, p_offer);
  select * into o from public.ride_demo_fare_offers where id = p_offer;
  update public.ride_demo_fare_offers set status = 'rejected', responded_at = now() where id = o.id;
  update public.ride_demo_trips
  set declined = case when o.driver_id is null then declined else array_append(declined, o.driver_id) end,
      offered_to = null, offer_expires_at = null, fare_min = passenger_offer, fare_max = passenger_offer, updated_at = now()
  where id = p_trip;
  return true;
end;
$$;

/** The negotiation as one side sees it: bounds, the open offer, history (no account ids), and the locked breakdown. */
create or replace function public.ride_demo_negotiation(p_trip uuid) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); t public.ride_demo_trips; rules public.ride_pricing_rules; v_role text; v_cur jsonb; v_hist jsonb;
begin
  select * into t from public.ride_demo_trips where id = p_trip;
  if t.id is null then return null; end if;
  v_role := case when uid = t.passenger_id then 'passenger' when uid = t.offered_to or uid = t.driver_id then 'driver' end;
  if v_role is null then return null; end if;
  select * into rules from public.ride_pricing_rules where id = 1;
  select jsonb_build_object('id', o.id, 'by', o.by_role, 'amount', o.amount, 'round', o.round, 'expires_at', o.expires_at)
  into v_cur
  from public.ride_demo_fare_offers o
  where o.trip_id = t.id and o.status = 'pending' and o.expires_at > now() and (v_role = 'passenger' or o.driver_id = uid);
  select coalesce(jsonb_agg(jsonb_build_object(
           'by', o.by_role, 'amount', o.amount, 'round', o.round,
           'status', case when o.status = 'pending' and o.expires_at <= now() then 'expired' else o.status end,
           'at', o.created_at) order by o.created_at), '[]'::jsonb)
  into v_hist
  from public.ride_demo_fare_offers o
  where o.trip_id = t.id and (v_role = 'passenger' or o.driver_id = uid);
  return jsonb_build_object(
    'status', t.status, 'negotiation', t.negotiation, 'role', v_role,
    'recommended', t.recommended_fare, 'floor', t.fare_floor, 'ceiling', t.fare_ceiling, 'passenger_offer', t.passenger_offer,
    'max_rounds', rules.max_rounds, 'round_to', rules.round_to, 'offer_ttl_s', rules.offer_ttl_s,
    'current', v_cur, 'history', v_hist,
    'agreed_fare', t.agreed_fare, 'agreed_at', t.agreed_at,
    'toll_amount', t.toll_amount, 'toll_exact', t.toll_exact,
    'commission_rate', coalesce(t.commission_rate, rules.commission_rate), 'commission_amount', t.commission_amount,
    'driver_net', t.driver_net);
end;
$$;

-- ─── Existing driver actions, made negotiation-aware ───────────────────────
create or replace function public.ride_demo_decline(p_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); n int;
begin
  update public.ride_demo_trips
  set declined = array_append(declined, uid), offered_to = null, offer_expires_at = null,
      fare_min = case when negotiation then passenger_offer else fare_min end,
      fare_max = case when negotiation then passenger_offer else fare_max end,
      updated_at = now()
  where id = p_id and offered_to = uid and status = 'requested';
  get diagnostics n = row_count;
  if n > 0 then
    update public.ride_demo_fare_offers set status = 'rejected', responded_at = now() where trip_id = p_id and status = 'pending';
  end if;
  return n > 0;
end;
$$;

/** Accept (v2). On a negotiated booking this accepts the passenger's open offer (older app versions keep working). */
create or replace function public.ride_demo_accept_v2(p_id uuid) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); n int; v_neg boolean; v_offer uuid;
begin
  if exists (select 1 from public.ride_demo_trips where driver_id = uid and status in ('accepted', 'arrived', 'in_trip')) then
    raise exception 'Finish your current trip first.' using errcode = 'P0001', hint = 'busy';
  end if;
  select negotiation into v_neg from public.ride_demo_trips where id = p_id for update;
  if v_neg then
    select o.id into v_offer
    from public.ride_demo_fare_offers o
    join public.ride_demo_trips t on t.id = o.trip_id
    where o.trip_id = p_id and o.status = 'pending' and o.by_role = 'passenger' and o.driver_id = uid
      and t.offered_to = uid and t.status = 'requested' and o.expires_at > now();
    if v_offer is null then return false; end if;
    return public.ride_demo_lock_fare(p_id, v_offer);
  end if;
  update public.ride_demo_trips
  set driver_id = uid, status = 'accepted', accepted_at = now(), offered_to = null, offer_expires_at = null, updated_at = now()
  where id = p_id and status = 'requested' and offered_to = uid and offer_expires_at > now();
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

-- Releasing a booking with an agreed fare cancels it (the fare can't be re-opened for someone else).
create or replace function public.ride_demo_advance(p_id uuid, p_status text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); n int;
begin
  if p_status = 'requested' then
    update public.ride_demo_trips set status = 'cancelled', ended_at = now(), updated_at = now()
    where id = p_id and driver_id = uid and status = 'accepted' and agreed_fare is not null;
    get diagnostics n = row_count;
    if n > 0 then return true; end if;
    update public.ride_demo_trips set status = 'requested', driver_id = null, accepted_at = null,
      declined = array_append(declined, uid), offered_to = null, offer_expires_at = null, updated_at = now()
    where id = p_id and driver_id = uid and status = 'accepted' and agreed_fare is null;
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

-- Helpers without a fixed search path (advisor warning)
alter function public.ride_demo_due(timestamptz, timestamptz) set search_path = '';
alter function public.ride_demo_open_window() set search_path = '';

-- ─── Privileges ────────────────────────────────────────────────────────────
do $$
declare f text;
begin
  -- signed-in users
  foreach f in array array[
    'public.ride_demo_request_v3(jsonb)', 'public.ride_demo_my_offers_v2()', 'public.ride_demo_fare_accept(uuid, uuid)',
    'public.ride_demo_fare_counter(uuid, uuid, numeric)', 'public.ride_demo_fare_reject(uuid, uuid)', 'public.ride_demo_negotiation(uuid)',
    'public.ride_demo_my_offers()', 'public.ride_demo_decline(uuid)', 'public.ride_demo_accept_v2(uuid)', 'public.ride_demo_advance(uuid, text)'
  ] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
  -- internal: only other functions call these
  foreach f in array array[
    'public.ride_demo_dispatch()', 'public.ride_demo_fare_turn(uuid, uuid)', 'public.ride_demo_lock_fare(uuid, uuid)',
    'public.ride_demo_price(text, text, integer, integer, smallint)', 'public.ride_demo_guard_fare()', 'public.ride_demo_close_offers()'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
  -- the JalanGo server only
  execute 'revoke execute on function public.ride_demo_quote_create(uuid, jsonb) from public, anon, authenticated';
  execute 'grant execute on function public.ride_demo_quote_create(uuid, jsonb) to service_role';
end $$;
