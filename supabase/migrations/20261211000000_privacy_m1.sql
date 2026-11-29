-- P0 privacy, step M1 (additive). Owner approval: P0 Privacy Remediation Design v1.2.1.
--
-- Account ids (user_id) were readable by anyone, without signing in, on the
-- community tables, and listings tied an id to a business name and phone. This
-- step adds the safe way to read the same data; step M2 (separate migration,
-- only after the new app is live) withdraws the old access.
--
--   * *_public views (security_invoker: the base table's RLS still applies to
--     the caller) without user_id, plus is_mine computed by a one-row SECURITY
--     DEFINER function that only answers "is this row MINE?" for auth.uid().
--   * report_events: change notices for Realtime that carry only the report id.
--   * Photos: new uploads go to listing/<listing_id>/<uuid>.jpg and
--     accident/<uuid>.jpg (no account id in the path). Public photos are served
--     by the API image proxy (service role), so the public never needs a path;
--     owners and admins get paths through my_listing_photo_paths /
--     my_accident_photo_paths / admin_media_paths.
--
-- Additive: no revoke, no dropped policy, nothing dropped. Two trigger
-- functions are replaced so they also accept the new photo paths (old paths
-- still accepted). The old app keeps working with this migration applied.

-- ─── 1. "Is this row mine?" (caller only; never returns or takes a user id) ─
create function public.report_is_mine(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.traffic_reports t where t.id = p_id and t.user_id = (select auth.uid())) $$;
create function public.place_is_mine(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.community_places t where t.id = p_id and t.user_id = (select auth.uid())) $$;
create function public.accident_is_mine(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.accident_records t where t.id = p_id and t.user_id = (select auth.uid())) $$;
create function public.shortcut_is_mine(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.shortcuts t where t.id = p_id and t.user_id = (select auth.uid())) $$;
create function public.route_is_mine(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.community_routes t where t.id = p_id and t.user_id = (select auth.uid())) $$;
create function public.listing_is_mine(p_id uuid) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.listings t where t.id = p_id and t.user_id = (select auth.uid())) $$;

-- Storage folder "listing/<listing_id>/…" belongs to the caller (false, not an error, for a bad id)
create function public.listing_folder_is_mine(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select split_part(p_name, '/', 1) = 'listing'
     and split_part(p_name, '/', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and public.listing_is_mine(split_part(p_name, '/', 2)::uuid)
$$;

-- An accident photo at the new path was uploaded by the caller (Storage records the uploader)
create function public.accident_photo_owned(p_path text) returns boolean
language sql stable security definer set search_path = '' as
$$ select exists (select 1 from storage.objects o where o.bucket_id = 'accident-photos' and o.name = p_path
                   and o.owner_id = (select auth.uid())::text) $$;

do $$
declare f text;
begin
  foreach f in array array['report_is_mine', 'place_is_mine', 'accident_is_mine', 'shortcut_is_mine', 'route_is_mine', 'listing_is_mine'] loop
    execute format('revoke execute on function public.%I(uuid) from public', f);
    execute format('grant execute on function public.%I(uuid) to anon, authenticated, service_role', f);
  end loop;
end $$;
revoke execute on function public.listing_folder_is_mine(text) from public, anon;
grant execute on function public.listing_folder_is_mine(text) to authenticated, service_role;
revoke execute on function public.accident_photo_owned(text) from public, anon, authenticated;

-- ─── 2. Views without user_id (the caller's privileges and RLS apply) ────
create view public.traffic_reports_public with (security_invoker = true) as
select t.id, t.report_type, t.description, t.latitude, t.longitude, t.status, t.confirm_count, t.resolve_count,
       t.expires_at, t.created_at, t.updated_at, t.flood_passable, public.report_is_mine(t.id) as is_mine
  from public.traffic_reports t;

create view public.community_places_public with (security_invoker = true) as
select t.id, t.name, t.category, t.description, t.address, t.latitude, t.longitude, t.recommend_count, t.status,
       t.created_at, t.updated_at, public.place_is_mine(t.id) as is_mine
  from public.community_places t;

-- no photo_path: approved photos are served by the API proxy by record id
create view public.accident_records_public with (security_invoker = true) as
select t.id, t.latitude, t.longitude, t.occurred_on, t.time_of_day, t.vehicles, t.outcome, t.note, t.source, t.report_id,
       t.photo_status, (t.photo_status = 'approved') as has_photo, t.upvotes, t.downvotes, t.status, t.created_at,
       public.accident_is_mine(t.id) as is_mine
  from public.accident_records t;

create view public.shortcuts_public with (security_invoker = true) as
select t.id, t.title, t.description, t.avoids, t.path, t.start_lat, t.start_lng, t.end_lat, t.end_lng, t.distance_m,
       t.upvotes, t.downvotes, t.status, t.created_at, t.updated_at, public.shortcut_is_mine(t.id) as is_mine
  from public.shortcuts t;

create view public.community_routes_public with (security_invoker = true) as
select t.id, t.title, t.via_label, t.note, t.path, t.start_lat, t.start_lng, t.end_lat, t.end_lng, t.distance_m,
       t.duration_s, t.driven_at, t.upvotes, t.downvotes, t.status, t.created_at, public.route_is_mine(t.id) as is_mine
  from public.community_routes t;

grant select on public.traffic_reports_public, public.community_places_public, public.accident_records_public,
  public.shortcuts_public, public.community_routes_public to anon, authenticated;

-- ─── 3. Realtime: report change notices without user_id (R1) ─────────────
create table public.report_events (
  id bigint generated always as identity primary key,
  report_id uuid not null,
  op text not null check (op in ('INSERT', 'UPDATE', 'DELETE')),
  changed_at timestamptz not null default now()
);
comment on table public.report_events is 'Realtime notices that a road report changed (id only). The app reads the report from traffic_reports_public. Kept 1 day.';
create index report_events_changed_at on public.report_events (changed_at);
alter table public.report_events enable row level security;
create policy "report events: read" on public.report_events for select to anon, authenticated using (true);
revoke all on public.report_events from anon, authenticated;
grant select on public.report_events to anon, authenticated;

create function public.log_report_event() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.report_events (report_id, op) values (coalesce(new.id, old.id), tg_op);
  delete from public.report_events where changed_at < now() - interval '1 day';
  return null;
end $$;
revoke execute on function public.log_report_event() from public, anon, authenticated;
create trigger traffic_reports_event
  after insert or update or delete on public.traffic_reports
  for each row execute function public.log_report_event();

do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.report_events;
  end if;
end $$;

-- ─── 4. Photo paths for owners and admins only ───────────────────────────
create function public.my_listing_photo_paths(p_listing uuid) returns table (id uuid, path text, status text)
language sql stable security definer set search_path = '' as
$$ select p.id, p.path, p.status from public.listing_photos p
    where p.listing_id = p_listing and public.listing_is_mine(p_listing) $$;

create function public.my_accident_photo_paths(p_ids uuid[]) returns table (id uuid, path text)
language sql stable security definer set search_path = '' as
$$ select r.id, r.photo_path from public.accident_records r
    where r.id = any(p_ids[1:200]) and r.photo_path is not null and r.user_id = (select auth.uid()) $$;

create function public.admin_media_paths(p_kind text, p_ids uuid[]) returns table (id uuid, path text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  if p_kind = 'listing' then
    return query select p.id, p.path from public.listing_photos p where p.id = any(p_ids[1:500]);
  elsif p_kind = 'accident' then
    return query select r.id, r.photo_path from public.accident_records r where r.id = any(p_ids[1:500]) and r.photo_path is not null;
  end if;
end $$;

revoke execute on function public.my_listing_photo_paths(uuid) from public, anon;
grant execute on function public.my_listing_photo_paths(uuid) to authenticated;
revoke execute on function public.my_accident_photo_paths(uuid[]) from public, anon;
grant execute on function public.my_accident_photo_paths(uuid[]) to authenticated;
revoke execute on function public.admin_media_paths(text, uuid[]) from public, anon;
grant execute on function public.admin_media_paths(text, uuid[]) to authenticated;

-- ─── 5. New uploads without the account id in the path ──────────────────
-- Listing photos: listing/<listing_id>/<uuid>.jpg (old <user_id>/… still accepted)
create or replace function public.before_listing_photo_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  l public.listings;
  n integer;
begin
  if coalesce(current_setting('jalango.internal', true), '') = '1' then return new; end if;
  select * into l from public.listings where id = new.listing_id;
  if (select auth.uid()) is null or l.id is null or l.user_id <> (select auth.uid()) or new.user_id <> l.user_id
     or not (split_part(new.path, '/', 1) = new.user_id::text
             or (split_part(new.path, '/', 1) = 'listing' and split_part(new.path, '/', 2) = new.listing_id::text)) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' then
    select count(*) into n from public.listing_photos where listing_id = new.listing_id;
    if n >= (case when l.kind = 'homestay' then 12 else 8 end) then
      raise exception 'Too many photos for this listing.' using errcode = 'P0001', hint = 'rate_limited';
    end if;
    new.status := 'pending';
    new.created_at := now();
  else
    -- owners may only reorder
    if new.path <> old.path or new.listing_id <> old.listing_id then
      raise exception 'Not allowed.' using errcode = '42501';
    end if;
    new.status := old.status;
    new.created_at := old.created_at;
  end if;
  return new;
end;
$$;

-- Accident photos: accident/<uuid>.jpg, uploaded by the caller (old <user_id>/… still accepted)
create or replace function public.before_accident_record_insert()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  internal boolean := coalesce(current_setting('jalango.internal', true), '') = '1';
  recent integer;
begin
  if not internal then
    if (select auth.uid()) is not null and new.user_id is distinct from (select auth.uid()) then
      raise exception 'Not allowed.' using errcode = '42501';
    end if;
    new.source := 'user';
    new.report_id := null;
    select count(*) into recent from public.accident_records
    where user_id = new.user_id and created_at > now() - interval '24 hours';
    if recent >= 10 then
      raise exception 'You can add up to 10 accident records a day.' using errcode = 'P0001', hint = 'rate_limited';
    end if;
  end if;
  if new.occurred_on > (now() at time zone 'Asia/Kuala_Lumpur')::date or new.occurred_on < (now() at time zone 'Asia/Kuala_Lumpur')::date - 730 then
    raise exception 'The date must be within the last 2 years.' using errcode = 'P0001', hint = 'invalid';
  end if;
  -- Photos wait in the private bucket for review
  if new.photo_path is not null then
    if not (split_part(new.photo_path, '/', 1) = new.user_id::text
            or (split_part(new.photo_path, '/', 1) = 'accident' and public.accident_photo_owned(new.photo_path))) then
      raise exception 'Invalid photo.' using errcode = '42501';
    end if;
    new.photo_status := 'pending';
  else
    new.photo_status := 'none';
  end if;
  new.status := 'active';
  new.upvotes := 0;
  new.downvotes := 0;
  new.created_at := now();
  new.note := nullif(trim(regexp_replace(coalesce(new.note, ''), '\s+', ' ', 'g')), '');
  select coalesce(array_agg(distinct v), '{}') into new.vehicles from unnest(new.vehicles) v;
  return new;
end;
$$;

-- Storage: upload, read back and delete your own new-path files
create policy "listing photos: upload to own listing" on storage.objects for insert to authenticated
  with check (bucket_id = 'listing-photos' and public.listing_folder_is_mine(name) and not public.is_banned());
create policy "listing photos: read own uploads" on storage.objects for select to authenticated
  using (bucket_id = 'listing-photos' and owner_id = (select auth.uid())::text);
create policy "listing photos: delete own listing files" on storage.objects for delete to authenticated
  using (bucket_id = 'listing-photos' and public.listing_folder_is_mine(name));
create policy "accident photos: upload (no account id in path)" on storage.objects for insert to authenticated
  with check (bucket_id = 'accident-photos' and (storage.foldername(name))[1] = 'accident' and not public.is_banned());
create policy "accident photos: read own uploads" on storage.objects for select to authenticated
  using (bucket_id = 'accident-photos' and owner_id = (select auth.uid())::text);
create policy "accident photos: delete own upload" on storage.objects for delete to authenticated
  using (bucket_id = 'accident-photos' and (storage.foldername(name))[1] = 'accident' and owner_id = (select auth.uid())::text);

-- ─── 6. Image proxy: which photo may the public see? (service role only) ──
-- The API proxy calls this with a photo id (listing) or record id (accident)
-- and gets the storage path only when the photo is approved and still
-- published; otherwise null. One rule, kept next to the data.
create function public.media_public_path(p_kind text, p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case p_kind
    when 'listing-photo' then (
      select p.path from public.listing_photos p
        join public.listings l on l.id = p.listing_id
       where p.id = p_id and p.status = 'approved' and l.status = 'live' and public.operator_is_approved(l.operator_id))
    when 'accident-photo' then (
      select r.photo_path from public.accident_records r
       where r.id = p_id and r.photo_path is not null and r.photo_status = 'approved' and r.status = 'active')
  end
$$;
revoke execute on function public.media_public_path(text, uuid) from public, anon, authenticated;
grant execute on function public.media_public_path(text, uuid) to service_role;
