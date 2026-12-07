-- Local Discovery Fasa 1b (owner, 8 Dec 2026):
--   1. A fourth kind of business, "Kedai & servis" ('shop'): workshops, grocers,
--      laundries, barbers, phone shops... Lighter check: a photo of the premises
--      (SSM and council licence optional).
--   2. "Ini bisnes saya": a listing may point at the map place (POI) it claims.
--      The POI itself is never changed (OpenStreetMap data stays separate).
--   3. Reach for business owners: how often a listing showed in search and how
--      often its map pin was tapped. Random device ID only, once a day each.
-- Widening the two kind CHECK constraints needs drop + add (as in the food
-- migration); no data is changed or removed.

alter table public.operators drop constraint if exists operators_kind_check;
alter table public.operators add constraint operators_kind_check check (kind in ('homestay', 'car_rental', 'food', 'shop'));

alter table public.listings drop constraint if exists listings_kind_check;
alter table public.listings add constraint listings_kind_check check (kind in ('homestay', 'car_rental', 'food', 'shop'));

-- Shop listing details: what kind of shop, opening hours (same shape as food)
create or replace function public.check_shop_listing()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  d jsonb := new.details;
begin
  if new.kind <> 'shop' or coalesce(current_setting('jalango.internal', true), '') = '1' then return new; end if;
  if not (d ? 'shop_type') or d->>'shop_type' not in ('bengkel', 'runcit', 'dobi', 'gunting', 'kecantikan', 'telefon', 'kesihatan', 'servis', 'lain') then
    raise exception 'Choose what kind of shop this is.' using errcode = 'P0001', hint = 'invalid';
  end if;
  if d ? 'services_list' and (jsonb_typeof(d->'services_list') <> 'array' or jsonb_array_length(d->'services_list') > 25) then
    raise exception 'Up to 25 services or products.' using errcode = 'P0001', hint = 'invalid';
  end if;
  return new;
end;
$$;
revoke execute on function public.check_shop_listing() from public, anon, authenticated;
create trigger listings_check_shop
  before insert or update on public.listings
  for each row execute function public.check_shop_listing();

-- "Ini bisnes saya": the map place this listing claims (reviewed by the admin with the listing)
alter table public.listings add column if not exists poi_id uuid references public.pois (id) on delete set null;
comment on column public.listings.poi_id is 'The JalanGo map place (OpenStreetMap POI) the owner says is this business. The POI row is never changed.';
create index if not exists listings_poi_idx on public.listings (poi_id) where poi_id is not null;

-- Reach: shown in search / map pin tapped
create table if not exists public.listing_reach (
  day         date not null,
  listing_id  uuid not null references public.listings (id) on delete cascade,
  action      text not null check (action in ('search', 'pin')),
  device_id   uuid not null,
  primary key (listing_id, day, action, device_id)
);
comment on table public.listing_reach is 'How often a listing showed in search or its map pin was tapped. Random device ID only: no account, IP, location or search text.';
alter table public.listing_reach enable row level security;
-- No policies: only the functions below read or write it.
revoke all on public.listing_reach from anon, authenticated;

create or replace function public.log_listing_reach(p_listings uuid[], p_action text, p_device uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_action is null or p_action not in ('search', 'pin') or p_device is null or p_listings is null then return; end if;
  insert into public.listing_reach (day, listing_id, action, device_id)
  select (now() at time zone 'Asia/Kuala_Lumpur')::date, l.id, p_action, p_device
  from public.listings l
  where l.id = any (p_listings[1:10]) and l.status = 'live' and public.operator_is_approved(l.operator_id)
  on conflict do nothing;
end;
$$;
revoke execute on function public.log_listing_reach(uuid[], text, uuid) from public;
grant execute on function public.log_listing_reach(uuid[], text, uuid) to anon, authenticated;

-- Owner's own reach, last 30 days, per listing
create or replace function public.my_listing_reach()
returns table (listing_id uuid, searches bigint, pins bigint)
language sql stable security definer set search_path = ''
as $$
  select l.id,
         count(*) filter (where r.action = 'search'),
         count(*) filter (where r.action = 'pin')
  from public.listings l
  left join public.listing_reach r
    on r.listing_id = l.id and r.day > (now() at time zone 'Asia/Kuala_Lumpur')::date - 30
  where l.user_id = (select auth.uid())
  group by l.id
$$;
revoke execute on function public.my_listing_reach() from public, anon;
grant execute on function public.my_listing_reach() to authenticated;

-- Admin: the map place a listing claims, to check it is the same business (name, address, how far apart)
create or replace function public.admin_listing_claim(p_listing uuid)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  result jsonb;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  select jsonb_build_object(
    'name', p.name, 'address', p.address, 'category', p.category, 'lat', p.lat, 'lng', p.lng,
    'distance_m', round(6371000 * 2 * asin(sqrt(
      power(sin(radians(p.lat - l.latitude) / 2), 2) +
      cos(radians(l.latitude)) * cos(radians(p.lat)) * power(sin(radians(p.lng - l.longitude) / 2), 2)))),
    'other_claims', (select count(*) from public.listings x where x.poi_id = p.id and x.id <> l.id)
  ) into result
  from public.listings l join public.pois p on p.id = l.poi_id
  where l.id = p_listing;
  return result;
end;
$$;
revoke execute on function public.admin_listing_claim(uuid) from public, anon;
grant execute on function public.admin_listing_claim(uuid) to authenticated;
