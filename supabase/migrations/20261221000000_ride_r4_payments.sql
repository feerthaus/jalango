-- JalanGo Ride pilot R4: payments without a payment gateway (owner's choice A,
-- 3 Dec 2026). Additive.
--
--  * The passenger pays the DRIVER directly at the end of the trip: by the
--    driver's own DuitNow QR, or cash. JalanGo never holds the fare.
--  * Each driver gives their DuitNow QR in the pilot application; the app
--    reads it and keeps only the QR text (EMV payload) and the account name
--    printed in it, for the admin to check against the driver's name.
--  * The driver marks the fare received (QR or cash). JalanGo's 9% commission
--    is recorded per trip; drivers settle it weekly to the company's DuitNow
--    QR and an admin marks it settled.

-- ─── Driver's DuitNow QR (in the pilot application) ────────────────────────
alter table public.ride_driver_applications add column if not exists duitnow_payload text
  check (duitnow_payload is null or (char_length(duitnow_payload) between 30 and 512 and duitnow_payload ~ '^0002[0-9]{2}'));
alter table public.ride_driver_applications add column if not exists duitnow_name text
  check (duitnow_name is null or char_length(duitnow_name) between 2 and 60);
-- optional second DuitNow QR, e.g. from Touch 'n Go eWallet (its "Receive" QR is a DuitNow QR too)
alter table public.ride_driver_applications add column if not exists ewallet_payload text
  check (ewallet_payload is null or (char_length(ewallet_payload) between 30 and 512 and ewallet_payload ~ '^0002[0-9]{2}'));
alter table public.ride_driver_applications add column if not exists ewallet_name text
  check (ewallet_name is null or char_length(ewallet_name) between 2 and 60);

-- ─── Trip payment and commission ───────────────────────────────────────────
alter table public.ride_demo_trips add column if not exists payment_method text check (payment_method is null or payment_method in ('qr', 'cash'));
alter table public.ride_demo_trips add column if not exists paid_amount numeric(8, 2) check (paid_amount is null or paid_amount between 0 and 5000);
alter table public.ride_demo_trips add column if not exists paid_at timestamptz;
alter table public.ride_demo_trips add column if not exists settlement_id uuid;

create table public.ride_commission_settlements (
  id             uuid primary key default gen_random_uuid(),
  driver_id      uuid not null references public.users (id) on delete cascade,
  amount         numeric(10, 2) not null check (amount >= 0),
  trips          integer not null check (trips >= 0),
  note           text check (note is null or char_length(note) <= 300),
  created_by     uuid references public.users (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index ride_commission_settlements_driver_idx on public.ride_commission_settlements (driver_id, created_at desc);
alter table public.ride_commission_settlements enable row level security;
revoke all on public.ride_commission_settlements from public, anon, authenticated;
create index if not exists ride_demo_trips_unsettled_idx on public.ride_demo_trips (driver_id) where paid_at is not null and settlement_id is null;

/** Fare of a trip: the agreed fare, else the fixed offer. */
create or replace function public.ride_trip_fare(t public.ride_demo_trips) returns numeric
language sql immutable set search_path = ''
as $$ select coalesce(t.agreed_fare, t.fare_max, t.fare_min) $$;

/**
 * Payment details of a trip for its passenger or driver. The passenger gets
 * the driver's DuitNow QR text and account name (from the approved pilot
 * application) once the trip has started; never any account id.
 */
create or replace function public.ride_trip_payment(p_trip uuid)
returns table (
  fare numeric, commission_rate numeric, commission numeric, driver_net numeric,
  payment_method text, paid_amount numeric, paid_at timestamptz, status text,
  duitnow_payload text, duitnow_name text, ewallet_payload text, ewallet_name text, vehicle text, plate text, ended_at timestamptz, created_at timestamptz,
  pickup_name text, dest_name text
)
language plpgsql stable security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); tr public.ride_demo_trips; app public.ride_driver_applications; d public.ride_demo_drivers; rate numeric; f numeric;
begin
  select t.* into tr from public.ride_demo_trips t where t.id = p_trip;
  if tr.id is null or uid is null or (uid <> tr.passenger_id and uid is distinct from tr.driver_id) then return; end if;
  select a.* into app from public.ride_driver_applications a where a.user_id = tr.driver_id and a.status = 'approved';
  select x.* into d from public.ride_demo_drivers x where x.user_id = tr.driver_id;
  rate := coalesce(tr.commission_rate, (select r.commission_rate from public.ride_pricing_rules r where r.id = 1), 0.09);
  f := public.ride_trip_fare(tr);
  return query select
    f, rate, coalesce(tr.commission_amount, round(f * rate, 2)), coalesce(tr.driver_net, f - round(f * rate, 2)),
    tr.payment_method, tr.paid_amount, tr.paid_at, tr.status,
    case when tr.status in ('in_trip', 'completed') then app.duitnow_payload end,
    case when tr.status in ('in_trip', 'completed') then app.duitnow_name end,
    case when tr.status in ('in_trip', 'completed') then app.ewallet_payload end,
    case when tr.status in ('in_trip', 'completed') then app.ewallet_name end,
    d.vehicle, d.plate, tr.ended_at, tr.created_at, tr.pickup_name, tr.dest_name;
end;
$$;

/**
 * Driver: the fare was received (QR or cash). A negotiated fare is already
 * locked with its commission; otherwise the commission is recorded now on the
 * fare of the booking.
 */
create or replace function public.ride_mark_paid(p_trip uuid, p_method text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare uid uuid := (select auth.uid()); tr public.ride_demo_trips; rate numeric; amt numeric;
begin
  if uid is null then raise exception 'Sign in first.' using errcode = '42501'; end if;
  if p_method not in ('qr', 'cash') then raise exception 'Unknown payment method.' using errcode = 'P0001', hint = 'invalid'; end if;
  select t.* into tr from public.ride_demo_trips t where t.id = p_trip and t.driver_id = uid for update;
  if tr.id is null or tr.status not in ('in_trip', 'completed') then return false; end if;
  if tr.paid_at is not null then return true; end if;
  amt := public.ride_trip_fare(tr);
  if amt is null then raise exception 'This booking has no fare.' using errcode = 'P0001', hint = 'invalid'; end if;
  if tr.agreed_fare is not null then -- commission was locked with the agreed fare
    update public.ride_demo_trips set payment_method = p_method, paid_amount = tr.agreed_fare, paid_at = now(), updated_at = now() where id = p_trip;
  else
    rate := coalesce(tr.commission_rate, (select r.commission_rate from public.ride_pricing_rules r where r.id = 1), 0.09);
    update public.ride_demo_trips
    set payment_method = p_method, paid_amount = round(amt, 2), paid_at = now(), updated_at = now(),
        commission_rate = rate, commission_amount = round(amt * rate, 2), driver_net = round(amt, 2) - round(amt * rate, 2)
    where id = p_trip;
  end if;
  return true;
end;
$$;

/** Driver: earnings and the commission still owed to JalanGo. */
create or replace function public.ride_driver_earnings()
returns table (paid_trips bigint, gross numeric, commission_total numeric, commission_owed numeric, owed_trips bigint, last_settled_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select count(*) filter (where t.paid_at is not null),
         coalesce(sum(t.paid_amount) filter (where t.paid_at is not null), 0),
         coalesce(sum(t.commission_amount) filter (where t.paid_at is not null), 0),
         coalesce(sum(t.commission_amount) filter (where t.paid_at is not null and t.settlement_id is null), 0),
         count(*) filter (where t.paid_at is not null and t.settlement_id is null),
         (select max(s.created_at) from public.ride_commission_settlements s where s.driver_id = (select auth.uid()))
  from public.ride_demo_trips t
  where t.driver_id = (select auth.uid())
$$;

/** Admin: commission owed per driver (unsettled paid trips). */
create or replace function public.admin_ride_commissions()
returns table (application_id uuid, full_name text, plate text, phone text, owed numeric, owed_trips bigint, gross numeric, last_settled_at timestamptz)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  return query
    select a.id, a.full_name, a.plate, a.phone,
           coalesce(sum(t.commission_amount) filter (where t.settlement_id is null), 0),
           count(t.id) filter (where t.settlement_id is null),
           coalesce(sum(t.paid_amount), 0),
           (select max(s.created_at) from public.ride_commission_settlements s where s.driver_id = a.user_id)
    from public.ride_driver_applications a
    left join public.ride_demo_trips t on t.driver_id = a.user_id and t.paid_at is not null
    group by a.id
    having count(t.id) > 0 or a.status = 'approved'
    order by 5 desc;
end;
$$;

/** Admin: the driver paid the commission owed so far; marks those trips settled. */
create or replace function public.admin_settle_commission(p_application uuid, p_note text default null) returns numeric
language plpgsql security definer set search_path = ''
as $$
declare v_driver uuid; v_amount numeric; v_trips int; v_id uuid;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  select user_id into v_driver from public.ride_driver_applications where id = p_application;
  if v_driver is null then raise exception 'Driver not found.' using errcode = 'P0001'; end if;
  select coalesce(sum(commission_amount), 0), count(*) into v_amount, v_trips
  from public.ride_demo_trips where driver_id = v_driver and paid_at is not null and settlement_id is null;
  if v_trips = 0 then return 0; end if;
  insert into public.ride_commission_settlements (driver_id, amount, trips, note, created_by)
  values (v_driver, v_amount, v_trips, nullif(trim(coalesce(p_note, '')), ''), (select auth.uid()))
  returning id into v_id;
  update public.ride_demo_trips set settlement_id = v_id
  where driver_id = v_driver and paid_at is not null and settlement_id is null;
  insert into public.admin_actions (admin_id, action, target_type, target_id, note)
  values ((select auth.uid()), 'commission_settled', 'ride_driver', p_application, format('RM%s, %s trips', v_amount, v_trips));
  return v_amount;
end;
$$;

-- Approval now also needs the driver's DuitNow QR (passengers pay the driver directly).
create or replace function public.admin_review_driver(p_id uuid, p_decision text, p_note text default null)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  app public.ride_driver_applications;
  v_missing text[];
  v_max smallint;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  if p_decision not in ('approved', 'needs_info', 'rejected', 'suspended') then raise exception 'Unknown decision.' using errcode = 'P0001'; end if;
  if p_decision <> 'approved' and nullif(trim(coalesce(p_note, '')), '') is null then
    raise exception 'Please give the driver a reason.' using errcode = 'P0001', hint = 'invalid';
  end if;
  select * into app from public.ride_driver_applications where id = p_id for update;
  if app.id is null then raise exception 'Application not found.' using errcode = 'P0001'; end if;
  if p_decision = 'approved' then
    select array_agg(k) into v_missing from unnest(public.ride_driver_required_docs()) k
    where not exists (select 1 from public.ride_driver_documents d where d.application_id = p_id and d.kind = k);
    if v_missing is not null then
      raise exception 'Missing documents: %', array_to_string(v_missing, ', ') using errcode = 'P0001', hint = 'missing_docs';
    end if;
    if app.duitnow_payload is null and app.ewallet_payload is null then
      raise exception 'The driver has no DuitNow QR yet.' using errcode = 'P0001', hint = 'missing_qr';
    end if;
    if app.licence_expires_on <= current_date or app.psv_expires_on <= current_date or app.evp_expires_on <= current_date
       or app.insurance_expires_on <= current_date or (app.puspakom_expires_on is not null and app.puspakom_expires_on <= current_date) then
      raise exception 'A licence, permit or insurance has expired.' using errcode = 'P0001', hint = 'expired';
    end if;
    select max_drivers into v_max from public.ride_settings where id = 1;
    if (select count(*) from public.ride_driver_applications where status = 'approved' and id <> p_id) >= v_max then
      raise exception 'The pilot already has % approved drivers.', v_max using errcode = 'P0001', hint = 'pilot_full';
    end if;
  end if;
  perform set_config('jalango.internal', '1', true);
  update public.ride_driver_applications
  set status = p_decision, review_note = nullif(trim(coalesce(p_note, '')), ''), reviewed_at = now(),
      approved_at = case when p_decision = 'approved' then now() else null end
  where id = p_id;
  perform set_config('jalango.internal', '', true);
  insert into public.admin_actions (admin_id, action, target_type, target_id, note)
  values ((select auth.uid()), 'driver_' || p_decision, 'ride_driver', p_id, nullif(trim(coalesce(p_note, '')), ''));
end;
$$;

revoke execute on function public.ride_trip_fare(public.ride_demo_trips) from public, anon, authenticated;
revoke execute on function public.ride_trip_payment(uuid) from public, anon;
grant execute on function public.ride_trip_payment(uuid) to authenticated;
revoke execute on function public.ride_mark_paid(uuid, text) from public, anon;
grant execute on function public.ride_mark_paid(uuid, text) to authenticated;
revoke execute on function public.ride_driver_earnings() from public, anon;
grant execute on function public.ride_driver_earnings() to authenticated;
revoke execute on function public.admin_ride_commissions() from public, anon;
grant execute on function public.admin_ride_commissions() to authenticated;
revoke execute on function public.admin_settle_commission(uuid, text) from public, anon;
grant execute on function public.admin_settle_commission(uuid, text) to authenticated;
revoke execute on function public.admin_review_driver(uuid, text, text) from public, anon;
grant execute on function public.admin_review_driver(uuid, text, text) to authenticated;
