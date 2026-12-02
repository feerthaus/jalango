-- JalanGo Ride pilot R3: real bookings on top of the two-phone booking flow.
-- Additive.
--
--  * Cancellations record who cancelled and why. Passengers cancel with a
--    reason (before the trip starts). A driver waiting at the pickup can end
--    the booking: "passenger didn't show up" only after 5 minutes there.
--  * Trip chat between the passenger and the driver of one booking (meeting
--    at the airport): text only, no account ids, readable by the two of them
--    while the booking is open and for 1 hour after it ends; deleted with the
--    booking (bookings are kept 30 days).

alter table public.ride_demo_trips add column if not exists cancelled_by text
  check (cancelled_by is null or cancelled_by in ('passenger', 'driver', 'system'));
alter table public.ride_demo_trips add column if not exists cancel_reason text
  check (cancel_reason is null or cancel_reason in (
    'changed_mind', 'driver_late', 'wrong_pickup', 'found_other', 'no_show', 'passenger_asked', 'vehicle_problem', 'safety', 'other'));

/** Passenger cancels with a reason (before the trip starts). */
create or replace function public.ride_cancel_v2(p_id uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); n int;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if p_reason not in ('changed_mind', 'driver_late', 'wrong_pickup', 'found_other', 'other') then
    raise exception 'Unknown reason.' using errcode = 'P0001', hint = 'invalid';
  end if;
  update public.ride_demo_trips
  set status = 'cancelled', ended_at = now(), updated_at = now(), cancelled_by = 'passenger', cancel_reason = p_reason
  where id = p_id and passenger_id = uid and status in ('requested', 'accepted', 'arrived');
  get diagnostics n = row_count;
  return n > 0;
end;
$$;

/**
 * Driver ends a booking at the pickup. "no_show" only after waiting 5 minutes
 * there; the other reasons at any time before the trip starts.
 */
create or replace function public.ride_driver_cancel(p_id uuid, p_reason text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); tr public.ride_demo_trips;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if p_reason not in ('no_show', 'passenger_asked', 'vehicle_problem', 'safety', 'other') then
    raise exception 'Unknown reason.' using errcode = 'P0001', hint = 'invalid';
  end if;
  select * into tr from public.ride_demo_trips where id = p_id and driver_id = uid for update;
  if tr.id is null or tr.status not in ('accepted', 'arrived') then return false; end if;
  if p_reason = 'no_show' and (tr.status <> 'arrived' or tr.arrived_at > now() - interval '5 minutes') then
    raise exception 'Wait 5 minutes at the pickup first.' using errcode = 'P0001', hint = 'too_early';
  end if;
  update public.ride_demo_trips
  set status = 'cancelled', ended_at = now(), updated_at = now(), cancelled_by = 'driver', cancel_reason = p_reason
  where id = p_id;
  return true;
end;
$$;

/** Who cancelled a booking and why, for its passenger or driver. */
create or replace function public.ride_trip_outcome(p_id uuid)
returns table (status text, cancelled_by text, cancel_reason text, ended_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select t.status, t.cancelled_by, t.cancel_reason, t.ended_at
  from public.ride_demo_trips t
  where t.id = p_id and ((select auth.uid()) = t.passenger_id or (select auth.uid()) = t.driver_id)
$$;

-- ─── Trip chat ─────────────────────────────────────────────────────────────
create table public.ride_trip_messages (
  id         bigint generated always as identity primary key,
  trip_id    uuid not null references public.ride_demo_trips (id) on delete cascade,
  sender     text not null check (sender in ('passenger', 'driver')),
  body       text not null check (char_length(body) between 1 and 300),
  created_at timestamptz not null default now()
);
create index ride_trip_messages_trip_idx on public.ride_trip_messages (trip_id, id);
alter table public.ride_trip_messages enable row level security;
-- No policies and no privileges: only the functions below touch this table.
revoke all on public.ride_trip_messages from public, anon, authenticated;

/** The caller's side in a booking ('passenger' / 'driver'), or null. */
create or replace function public.ride_trip_role(p_trip uuid, p_uid uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select case when t.passenger_id = p_uid then 'passenger' when t.driver_id = p_uid then 'driver' end
  from public.ride_demo_trips t where t.id = p_trip
$$;

create or replace function public.ride_trip_send(p_trip uuid, p_body text) returns bigint
language plpgsql security definer set search_path = ''
as $$
declare
  uid uuid := (select auth.uid());
  v_role text;
  v_status text;
  v_body text := trim(regexp_replace(coalesce(p_body, ''), '\s+', ' ', 'g'));
  v_id bigint;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if public.is_banned() then raise exception 'Your account is suspended (banned).' using errcode = '42501'; end if;
  v_role := public.ride_trip_role(p_trip, uid);
  select status into v_status from public.ride_demo_trips where id = p_trip;
  if v_role is null then raise exception 'Not allowed.' using errcode = '42501'; end if;
  if v_status not in ('accepted', 'arrived', 'in_trip') then
    raise exception 'This booking is closed.' using errcode = 'P0001', hint = 'closed';
  end if;
  if char_length(v_body) not between 1 and 300 then raise exception 'Message is empty or too long.' using errcode = 'P0001', hint = 'invalid'; end if;
  if (select count(*) from public.ride_trip_messages where trip_id = p_trip and sender = v_role and created_at > now() - interval '10 minutes') >= 40 then
    raise exception 'Too many messages.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  insert into public.ride_trip_messages (trip_id, sender, body) values (p_trip, v_role, v_body) returning id into v_id;
  return v_id;
end;
$$;

/** Messages of a booking after p_after, for its passenger or driver (open, or ended less than 1 hour ago). */
create or replace function public.ride_trip_messages_since(p_trip uuid, p_after bigint default 0)
returns table (id bigint, sender text, body text, created_at timestamptz, mine boolean)
language sql stable security definer set search_path = ''
as $$
  select m.id, m.sender, m.body, m.created_at, m.sender = public.ride_trip_role(p_trip, (select auth.uid()))
  from public.ride_trip_messages m
  join public.ride_demo_trips t on t.id = m.trip_id
  where m.trip_id = p_trip and m.id > coalesce(p_after, 0)
    and public.ride_trip_role(p_trip, (select auth.uid())) is not null
    and (t.ended_at is null or t.ended_at > now() - interval '1 hour')
  order by m.id
  limit 200
$$;

revoke execute on function public.ride_cancel_v2(uuid, text) from public, anon;
grant execute on function public.ride_cancel_v2(uuid, text) to authenticated;
revoke execute on function public.ride_driver_cancel(uuid, text) from public, anon;
grant execute on function public.ride_driver_cancel(uuid, text) to authenticated;
revoke execute on function public.ride_trip_outcome(uuid) from public, anon;
grant execute on function public.ride_trip_outcome(uuid) to authenticated;
revoke execute on function public.ride_trip_role(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.ride_trip_send(uuid, text) from public, anon;
grant execute on function public.ride_trip_send(uuid, text) to authenticated;
revoke execute on function public.ride_trip_messages_since(uuid, bigint) from public, anon;
grant execute on function public.ride_trip_messages_since(uuid, bigint) to authenticated;
