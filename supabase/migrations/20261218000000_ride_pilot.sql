-- JalanGo Ride pilot (R1 + R2). Additive.
--
-- R1  Pilot pickup zones: KLIA, KLIA2, Cyberjaya and Putrajaya. Pickups
--     outside them are refused (quote and booking) while enforcement is on;
--     drop-offs can be anywhere. Admins manage zones and named pickup points
--     (e.g. the e-hailing bays at the airport).
-- R2  Pilot drivers: an application with vehicle details, permit expiry dates
--     and documents in a PRIVATE bucket; admins approve, ask for more, reject
--     or suspend; at most max_drivers (30) approved at once.
--
-- ride_settings.live stays FALSE until the APAD e-hailing licence is in hand
-- (the owner's brother handles the licence). While live is false the booking
-- screens keep their DEMO labels; once live, only approved drivers can go
-- online and their car details come from the approved application.

-- ─── Settings (one row) ────────────────────────────────────────────────────
create table public.ride_settings (
  id                   smallint primary key default 1 check (id = 1),
  live                 boolean not null default false,
  enforce_pickup_zones boolean not null default true,
  max_drivers          smallint not null default 30 check (max_drivers between 1 and 500),
  updated_at           timestamptz not null default now()
);
insert into public.ride_settings (id) values (1) on conflict (id) do nothing;
alter table public.ride_settings enable row level security;
revoke all on public.ride_settings from public, anon, authenticated;

-- ─── Zones ─────────────────────────────────────────────────────────────────
-- polygon: [[lat, lng], ...] (3 to 200 corners), Malaysia only
create table public.ride_zones (
  id         text primary key check (id ~ '^[a-z0-9_]{2,30}$'),
  name_ms    text not null check (char_length(name_ms) between 2 and 60),
  name_en    text not null check (char_length(name_en) between 2 and 60),
  polygon    jsonb not null check (jsonb_typeof(polygon) = 'array' and jsonb_array_length(polygon) between 3 and 200),
  active     boolean not null default true,
  sort       smallint not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.ride_zones enable row level security;
revoke all on public.ride_zones from public, anon, authenticated;

-- Approximate first outlines (admins can refine them in Admin → Ride rintis).
insert into public.ride_zones (id, name_ms, name_en, polygon, sort) values
  ('klia', 'KLIA (Terminal 1)', 'KLIA (Terminal 1)',
   '[[2.7650,101.6960],[2.7650,101.7250],[2.7330,101.7250],[2.7330,101.6960]]'::jsonb, 10),
  ('klia2', 'KLIA2 (Terminal 2)', 'KLIA2 (Terminal 2)',
   '[[2.7560,101.6730],[2.7560,101.6955],[2.7300,101.6955],[2.7300,101.6730]]'::jsonb, 20),
  ('cyberjaya', 'Cyberjaya', 'Cyberjaya',
   '[[2.9560,101.6150],[2.9560,101.6700],[2.8950,101.6700],[2.8950,101.6150]]'::jsonb, 30),
  ('putrajaya', 'Putrajaya', 'Putrajaya',
   '[[3.0000,101.6600],[3.0000,101.7400],[2.8650,101.7400],[2.8650,101.6600]]'::jsonb, 40)
on conflict (id) do nothing;

/** Point in polygon (ray casting); polygon is [[lat, lng], ...]. */
create or replace function public.ride_point_in_polygon(p_lat double precision, p_lng double precision, p_poly jsonb)
returns boolean language plpgsql immutable set search_path = ''
as $$
declare
  n int := jsonb_array_length(p_poly);
  inside boolean := false;
  i int; j int := n - 1;
  yi double precision; xi double precision; yj double precision; xj double precision;
begin
  if p_lat is null or p_lng is null or n < 3 then return false; end if;
  for i in 0 .. n - 1 loop
    yi := (p_poly -> i ->> 0)::double precision; xi := (p_poly -> i ->> 1)::double precision;
    yj := (p_poly -> j ->> 0)::double precision; xj := (p_poly -> j ->> 1)::double precision;
    if ((yi > p_lat) <> (yj > p_lat)) and (p_lng < (xj - xi) * (p_lat - yi) / (yj - yi) + xi) then
      inside := not inside;
    end if;
    j := i;
  end loop;
  return inside;
end;
$$;

/** The active zone a point is in (first by sort), or null. */
create or replace function public.ride_pickup_zone(p_lat double precision, p_lng double precision)
returns text language sql stable security definer set search_path = ''
as $$
  select z.id from public.ride_zones z
  where z.active and public.ride_point_in_polygon(p_lat, p_lng, z.polygon)
  order by z.sort, z.id
  limit 1
$$;

/** May a ride start here? True when enforcement is off or the point is in a zone. */
create or replace function public.ride_pickup_allowed(p_lat double precision, p_lng double precision)
returns boolean language sql stable security definer set search_path = ''
as $$
  select not coalesce((select s.enforce_pickup_zones from public.ride_settings s where s.id = 1), true)
         or public.ride_pickup_zone(p_lat, p_lng) is not null
$$;

-- ─── Pickup points (named spots inside a zone) ─────────────────────────────
create table public.ride_pickup_points (
  id         uuid primary key default gen_random_uuid(),
  zone_id    text not null references public.ride_zones (id) on delete cascade,
  name_ms    text not null check (char_length(name_ms) between 2 and 80),
  name_en    text not null check (char_length(name_en) between 2 and 80),
  note_ms    text check (note_ms is null or char_length(note_ms) <= 200),
  note_en    text check (note_en is null or char_length(note_en) <= 200),
  latitude   double precision not null check (latitude between 0.8 and 7.5),
  longitude  double precision not null check (longitude between 99.5 and 119.5),
  active     boolean not null default true,
  sort       smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ride_pickup_points_zone_idx on public.ride_pickup_points (zone_id, sort);
alter table public.ride_pickup_points enable row level security;
revoke all on public.ride_pickup_points from public, anon, authenticated;

-- ─── Public reads (no personal data) ───────────────────────────────────────
create or replace function public.ride_pilot_public()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'live', s.live,
    'enforce_pickup_zones', s.enforce_pickup_zones,
    'zones', coalesce((
      select jsonb_agg(jsonb_build_object('id', z.id, 'name_ms', z.name_ms, 'name_en', z.name_en, 'polygon', z.polygon) order by z.sort, z.id)
      from public.ride_zones z where z.active), '[]'::jsonb),
    'pickup_points', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'zone_id', p.zone_id, 'name_ms', p.name_ms, 'name_en', p.name_en,
                                          'note_ms', p.note_ms, 'note_en', p.note_en, 'lat', p.latitude, 'lng', p.longitude) order by p.zone_id, p.sort, p.name_ms)
      from public.ride_pickup_points p join public.ride_zones z on z.id = p.zone_id
      where p.active and z.active), '[]'::jsonb)
  )
  from public.ride_settings s where s.id = 1
$$;

-- ─── Enforcement on quotes and bookings ────────────────────────────────────
create or replace function public.ride_check_pickup_zone()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not public.ride_pickup_allowed(new.pickup_lat, new.pickup_lng) then
    raise exception 'Pickup is outside the pilot area (KLIA, KLIA2, Cyberjaya, Putrajaya).' using errcode = 'P0001', hint = 'outside_zone';
  end if;
  return new;
end;
$$;
create trigger ride_demo_quotes_pickup_zone before insert on public.ride_demo_quotes
  for each row execute function public.ride_check_pickup_zone();
create trigger ride_demo_trips_pickup_zone before insert on public.ride_demo_trips
  for each row execute function public.ride_check_pickup_zone();

-- ─── R2: driver applications ───────────────────────────────────────────────
create table public.ride_driver_applications (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null unique references public.users (id) on delete cascade,
  full_name             text not null check (char_length(full_name) between 3 and 80),
  phone                 text not null check (phone ~ '^\+?60[0-9]{8,11}$'),
  home_area             text not null check (char_length(home_area) between 2 and 60),
  category_code         text not null references public.vehicle_categories (code),
  vehicle_model         text not null check (char_length(vehicle_model) between 2 and 60),
  plate                 text not null check (plate ~ '^[A-Z0-9 ]{2,16}$'),
  vehicle_year          smallint not null check (vehicle_year between 1990 and 2100),
  licence_expires_on    date not null,
  psv_expires_on        date not null,
  evp_expires_on        date not null,
  insurance_expires_on  date not null,
  puspakom_expires_on   date,
  status                text not null default 'pending' check (status in ('pending', 'needs_info', 'approved', 'rejected', 'suspended')),
  review_note           text check (review_note is null or char_length(review_note) <= 500),
  reviewed_at           timestamptz,
  approved_at           timestamptz,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on table public.ride_driver_applications is 'JalanGo Ride pilot driver applications. Reviewed by an admin (2FA). Visible to the applicant and admins only.';
create index ride_driver_applications_status_idx on public.ride_driver_applications (status, updated_at);

create table public.ride_driver_documents (
  id             uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.ride_driver_applications (id) on delete cascade,
  kind           text not null check (kind in ('ic', 'licence', 'psv', 'evp', 'vehicle_grant', 'insurance', 'puspakom', 'other')),
  path           text not null unique check (char_length(path) <= 200),
  created_at     timestamptz not null default now()
);
create index ride_driver_documents_app_idx on public.ride_driver_documents (application_id);

/** Documents an applicant must upload before approval. */
create or replace function public.ride_driver_required_docs() returns text[] language sql immutable as $$
  select array['ic', 'licence', 'psv', 'evp', 'vehicle_grant', 'insurance']
$$;

-- Applicants fill in the form; status and review fields are the admin's. Any change goes back to review.
create or replace function public.before_ride_driver_application_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare internal boolean := coalesce(current_setting('jalango.internal', true), '') = '1';
begin
  if not internal then
    if (select auth.uid()) is null or new.user_id is distinct from (select auth.uid()) then
      raise exception 'Not allowed.' using errcode = '42501';
    end if;
    if tg_op = 'UPDATE' then
      if old.status = 'suspended' then
        raise exception 'This driver account is suspended. Contact JalanGo.' using errcode = 'P0001', hint = 'suspended';
      end if;
      if new.user_id is distinct from old.user_id then raise exception 'Not allowed.' using errcode = '42501'; end if;
      new.created_at := old.created_at;
      new.reviewed_at := old.reviewed_at;
      new.review_note := old.review_note;
    else
      new.created_at := now();
      new.reviewed_at := null;
      new.review_note := null;
    end if;
    new.status := 'pending';
    new.approved_at := null;
    if new.licence_expires_on <= current_date or new.psv_expires_on <= current_date or new.evp_expires_on <= current_date
       or new.insurance_expires_on <= current_date or (new.puspakom_expires_on is not null and new.puspakom_expires_on <= current_date) then
      raise exception 'Licences, permit and insurance must still be valid.' using errcode = 'P0001', hint = 'expired';
    end if;
  end if;
  new.full_name := trim(regexp_replace(new.full_name, '\s+', ' ', 'g'));
  new.home_area := trim(new.home_area);
  new.vehicle_model := trim(new.vehicle_model);
  new.plate := upper(trim(regexp_replace(new.plate, '\s+', ' ', 'g')));
  new.updated_at := now();
  return new;
end;
$$;
create trigger ride_driver_applications_before_write
  before insert or update on public.ride_driver_applications
  for each row execute function public.before_ride_driver_application_write();

alter table public.ride_driver_applications enable row level security;
create policy "driver apps: see own" on public.ride_driver_applications for select to authenticated using ((select auth.uid()) = user_id);
create policy "driver apps: admins see all" on public.ride_driver_applications for select to authenticated using (public.is_admin());
create policy "driver apps: apply yourself" on public.ride_driver_applications for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "driver apps: no applying while banned" on public.ride_driver_applications as restrictive for insert to authenticated with check (not public.is_banned());
create policy "driver apps: edit own" on public.ride_driver_applications for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "driver apps: withdraw own" on public.ride_driver_applications for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.ride_driver_applications from anon;

create or replace function public.before_ride_driver_document_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare internal boolean := coalesce(current_setting('jalango.internal', true), '') = '1';
begin
  if (select auth.uid()) is null
     or not exists (select 1 from public.ride_driver_applications a where a.id = new.application_id and a.user_id = (select auth.uid()))
     or new.path not like 'driver/' || new.application_id::text || '/%' then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if (select count(*) from public.ride_driver_documents where application_id = new.application_id) >= 20 then
    raise exception 'Too many documents.' using errcode = 'P0001', hint = 'rate_limited';
  end if;
  new.created_at := now();
  -- a new document goes back to review (e.g. a renewed insurance)
  perform set_config('jalango.internal', '1', true);
  update public.ride_driver_applications set status = 'pending', approved_at = null, updated_at = now()
  where id = new.application_id and status <> 'suspended';
  perform set_config('jalango.internal', case when internal then '1' else '' end, true);
  return new;
end;
$$;
create trigger ride_driver_documents_before_insert
  before insert on public.ride_driver_documents
  for each row execute function public.before_ride_driver_document_insert();

alter table public.ride_driver_documents enable row level security;
create policy "driver docs: see own" on public.ride_driver_documents for select to authenticated
  using (exists (select 1 from public.ride_driver_applications a where a.id = application_id and a.user_id = (select auth.uid())));
create policy "driver docs: admins see all" on public.ride_driver_documents for select to authenticated using (public.is_admin());
create policy "driver docs: add own" on public.ride_driver_documents for insert to authenticated
  with check (exists (select 1 from public.ride_driver_applications a where a.id = application_id and a.user_id = (select auth.uid())));
create policy "driver docs: delete own" on public.ride_driver_documents for delete to authenticated
  using (exists (select 1 from public.ride_driver_applications a where a.id = application_id and a.user_id = (select auth.uid()) and a.status <> 'suspended'));
revoke all on public.ride_driver_documents from anon;
revoke update on public.ride_driver_documents from authenticated;

-- ─── Private bucket: driver/<application_id>/<uuid>.<ext> (no account id in the path) ───
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('driver-docs', 'driver-docs', false, 5242880, array['image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create policy "driver docs: upload to own application" on storage.objects for insert to authenticated
  with check (bucket_id = 'driver-docs' and (storage.foldername(name))[1] = 'driver' and not public.is_banned()
              and exists (select 1 from public.ride_driver_applications a where a.id::text = (storage.foldername(name))[2] and a.user_id = (select auth.uid())));
create policy "driver docs: read own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'driver-docs' and (public.is_admin()
         or exists (select 1 from public.ride_driver_applications a where a.id::text = (storage.foldername(name))[2] and a.user_id = (select auth.uid()))));
create policy "driver docs: applicants delete" on storage.objects for delete to authenticated
  using (bucket_id = 'driver-docs'
         and exists (select 1 from public.ride_driver_applications a where a.id::text = (storage.foldername(name))[2] and a.user_id = (select auth.uid())));

-- ─── Going online once live: approved pilot drivers only ───────────────────
create or replace function public.ride_check_driver_online()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare app public.ride_driver_applications;
begin
  if new.online and coalesce((select s.live from public.ride_settings s where s.id = 1), false) then
    select * into app from public.ride_driver_applications where user_id = new.user_id and status = 'approved';
    if app.id is null then
      raise exception 'Only approved JalanGo Ride pilot drivers can go online.' using errcode = 'P0001', hint = 'not_approved';
    end if;
    -- the car passengers see is the approved one
    new.vehicle := app.vehicle_model;
    new.plate := app.plate;
    new.category_code := app.category_code;
    new.seats := case when (select c.seats from public.vehicle_categories c where c.code = app.category_code) > 4 then 6 else 4 end;
  end if;
  return new;
end;
$$;
create trigger ride_demo_drivers_pilot_check before insert or update on public.ride_demo_drivers
  for each row execute function public.ride_check_driver_online();

-- An approved driver whose application goes back to review (edited, new document,
-- or an admin decision) is taken offline at once.
create or replace function public.after_ride_driver_application_update()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.status = 'approved' and new.status <> 'approved' then
    update public.ride_demo_drivers set online = false, latitude = null, longitude = null, position_at = null, updated_at = now()
    where user_id = new.user_id and online;
  end if;
  return null;
end;
$$;
create trigger ride_driver_applications_after_update
  after update on public.ride_driver_applications
  for each row execute function public.after_ride_driver_application_update();

-- ─── Admin ─────────────────────────────────────────────────────────────────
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

/** Admin view of the pilot: settings and the approved count. */
create or replace function public.admin_ride_pilot()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  return (
    select jsonb_build_object(
      'live', s.live, 'enforce_pickup_zones', s.enforce_pickup_zones, 'max_drivers', s.max_drivers, 'updated_at', s.updated_at,
      'approved_drivers', (select count(*) from public.ride_driver_applications where status = 'approved'),
      'zones', coalesce((select jsonb_agg(to_jsonb(z) order by z.sort, z.id) from public.ride_zones z), '[]'::jsonb),
      'pickup_points', coalesce((select jsonb_agg(to_jsonb(p) order by p.zone_id, p.sort, p.name_ms) from public.ride_pickup_points p), '[]'::jsonb))
    from public.ride_settings s where s.id = 1);
end;
$$;

create or replace function public.admin_set_ride_settings(p_live boolean, p_enforce boolean, p_max smallint)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  update public.ride_settings
  set live = coalesce(p_live, live), enforce_pickup_zones = coalesce(p_enforce, enforce_pickup_zones),
      max_drivers = coalesce(p_max, max_drivers), updated_at = now()
  where id = 1;
  -- going live: anyone online who isn't an approved pilot driver goes offline
  if p_live then
    update public.ride_demo_drivers d set online = false, latitude = null, longitude = null, position_at = null, updated_at = now()
    where d.online and not exists (select 1 from public.ride_driver_applications a where a.user_id = d.user_id and a.status = 'approved');
  end if;
  insert into public.admin_actions (admin_id, action, target_type, note)
  values ((select auth.uid()), 'ride_settings', 'ride_settings',
          format('live=%s enforce=%s max=%s', p_live, p_enforce, p_max));
end;
$$;

create or replace function public.admin_save_ride_zone(p_id text, p_name_ms text, p_name_en text, p_polygon jsonb, p_active boolean, p_sort smallint)
returns void language plpgsql security definer set search_path = ''
as $$
declare c jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  if jsonb_typeof(p_polygon) <> 'array' or jsonb_array_length(p_polygon) not between 3 and 200 then
    raise exception 'A zone needs 3 to 200 corners.' using errcode = 'P0001', hint = 'invalid';
  end if;
  for c in select * from jsonb_array_elements(p_polygon) loop
    if jsonb_typeof(c) <> 'array' or jsonb_array_length(c) <> 2
       or (c ->> 0)::double precision not between 0.8 and 7.5 or (c ->> 1)::double precision not between 99.5 and 119.5 then
      raise exception 'Each corner must be [lat, lng] in Malaysia.' using errcode = 'P0001', hint = 'invalid';
    end if;
  end loop;
  insert into public.ride_zones (id, name_ms, name_en, polygon, active, sort, updated_at)
  values (p_id, trim(p_name_ms), trim(p_name_en), p_polygon, coalesce(p_active, true), coalesce(p_sort, 0), now())
  on conflict (id) do update set name_ms = excluded.name_ms, name_en = excluded.name_en, polygon = excluded.polygon,
    active = excluded.active, sort = excluded.sort, updated_at = now();
  insert into public.admin_actions (admin_id, action, target_type, note) values ((select auth.uid()), 'ride_zone_save', 'ride_zone', p_id);
end;
$$;

create or replace function public.admin_save_pickup_point(p_id uuid, p_zone text, p_name_ms text, p_name_en text, p_note_ms text, p_note_en text,
                                                          p_lat double precision, p_lng double precision, p_active boolean, p_sort smallint)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare z public.ride_zones; v_id uuid;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  select * into z from public.ride_zones where id = p_zone;
  if z.id is null then raise exception 'Unknown zone.' using errcode = 'P0001'; end if;
  if not public.ride_point_in_polygon(p_lat, p_lng, z.polygon) then
    raise exception 'The point is outside the % zone.', z.name_ms using errcode = 'P0001', hint = 'outside_zone';
  end if;
  if p_id is null then
    insert into public.ride_pickup_points (zone_id, name_ms, name_en, note_ms, note_en, latitude, longitude, active, sort)
    values (p_zone, trim(p_name_ms), trim(coalesce(nullif(trim(p_name_en), ''), p_name_ms)), nullif(trim(p_note_ms), ''), nullif(trim(p_note_en), ''),
            p_lat, p_lng, coalesce(p_active, true), coalesce(p_sort, 0))
    returning id into v_id;
  else
    update public.ride_pickup_points
    set zone_id = p_zone, name_ms = trim(p_name_ms), name_en = trim(coalesce(nullif(trim(p_name_en), ''), p_name_ms)),
        note_ms = nullif(trim(p_note_ms), ''), note_en = nullif(trim(p_note_en), ''), latitude = p_lat, longitude = p_lng,
        active = coalesce(p_active, true), sort = coalesce(p_sort, 0), updated_at = now()
    where id = p_id returning id into v_id;
    if v_id is null then raise exception 'Pickup point not found.' using errcode = 'P0001'; end if;
  end if;
  insert into public.admin_actions (admin_id, action, target_type, target_id) values ((select auth.uid()), 'pickup_point_save', 'ride_pickup_point', v_id);
  return v_id;
end;
$$;

create or replace function public.admin_delete_pickup_point(p_id uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  delete from public.ride_pickup_points where id = p_id;
  insert into public.admin_actions (admin_id, action, target_type, target_id) values ((select auth.uid()), 'pickup_point_delete', 'ride_pickup_point', p_id);
end;
$$;

-- Admin notification counts: + pilot driver applications waiting for review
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
    'drivers', (select count(*) from public.ride_driver_applications where status = 'pending')
  ) into result;
  return result || jsonb_build_object('total',
    (result->>'operators')::int + (result->>'listings')::int + (result->>'flags')::int + (result->>'photos')::int
    + (result->>'feedback')::int + (result->>'search')::int + (result->>'drivers')::int);
end;
$$;

-- ─── Privileges ────────────────────────────────────────────────────────────
revoke execute on function public.ride_point_in_polygon(double precision, double precision, jsonb) from public;
grant execute on function public.ride_point_in_polygon(double precision, double precision, jsonb) to anon, authenticated, service_role;
revoke execute on function public.ride_pickup_zone(double precision, double precision) from public;
grant execute on function public.ride_pickup_zone(double precision, double precision) to anon, authenticated, service_role;
revoke execute on function public.ride_pickup_allowed(double precision, double precision) from public;
grant execute on function public.ride_pickup_allowed(double precision, double precision) to anon, authenticated, service_role;
revoke execute on function public.ride_pilot_public() from public;
grant execute on function public.ride_pilot_public() to anon, authenticated;
revoke execute on function public.ride_driver_required_docs() from public;
grant execute on function public.ride_driver_required_docs() to authenticated;

revoke execute on function public.ride_check_pickup_zone() from public, anon, authenticated;
revoke execute on function public.ride_check_driver_online() from public, anon, authenticated;
revoke execute on function public.before_ride_driver_application_write() from public, anon, authenticated;
revoke execute on function public.before_ride_driver_document_insert() from public, anon, authenticated;
revoke execute on function public.after_ride_driver_application_update() from public, anon, authenticated;

revoke execute on function public.admin_review_driver(uuid, text, text) from public, anon;
grant execute on function public.admin_review_driver(uuid, text, text) to authenticated;
revoke execute on function public.admin_ride_pilot() from public, anon;
grant execute on function public.admin_ride_pilot() to authenticated;
revoke execute on function public.admin_set_ride_settings(boolean, boolean, smallint) from public, anon;
grant execute on function public.admin_set_ride_settings(boolean, boolean, smallint) to authenticated;
revoke execute on function public.admin_save_ride_zone(text, text, text, jsonb, boolean, smallint) from public, anon;
grant execute on function public.admin_save_ride_zone(text, text, text, jsonb, boolean, smallint) to authenticated;
revoke execute on function public.admin_save_pickup_point(uuid, text, text, text, text, text, double precision, double precision, boolean, smallint) from public, anon;
grant execute on function public.admin_save_pickup_point(uuid, text, text, text, text, text, double precision, double precision, boolean, smallint) to authenticated;
revoke execute on function public.admin_delete_pickup_point(uuid) from public, anon;
grant execute on function public.admin_delete_pickup_point(uuid) to authenticated;
revoke execute on function public.admin_counts() from public, anon;
grant execute on function public.admin_counts() to authenticated;
