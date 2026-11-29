-- P1 privacy: move the old listing photos (<user_id>/<file>.jpg) to
-- listing/<listing_id>/<uuid>.jpg, so no storage path holds an account id.
-- Owner's instruction 29 Nov 2026 ("buat semua").
--
-- The copy itself is done by the one-off Edge Function relocate-listing-photos
-- (service role): copy the file, then relocate_listing_photo() points the row at
-- the new path and records the old one; cleanup removes the old files only after
-- the new ones were verified. Additive: one table, two functions, one policy.

-- Owners read their listing's files by folder (copies made by the service role have no Storage owner)
create policy "listing photos: read own listing files" on storage.objects for select to authenticated
  using (bucket_id = 'listing-photos' and public.listing_folder_is_mine(name));

-- Old → new paths, service role only (needed to remove the old files after verification)
create table public.media_relocations (
  photo_id uuid primary key references public.listing_photos (id) on delete cascade,
  old_path text not null,
  new_path text not null,
  relocated_at timestamptz not null default now(),
  old_removed_at timestamptz
);
comment on table public.media_relocations is 'P1: listing photos moved off <user_id>/ paths. Service role only.';
alter table public.media_relocations enable row level security;
revoke all on public.media_relocations from anon, authenticated;

-- Point a photo at its copied file (service role only; the copy must exist first)
create function public.relocate_listing_photo(p_id uuid, p_new_path text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  p public.listing_photos;
begin
  select * into p from public.listing_photos where id = p_id for update;
  if p.id is null then return false; end if;
  if split_part(p.path, '/', 1) = 'listing' then return false; end if;  -- already moved
  if p_new_path !~ ('^listing/' || p.listing_id::text || '/[0-9a-f-]{36}\.jpg$') then
    raise exception 'Bad new path.' using errcode = '22023';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'listing-photos' and o.name = p_new_path) then
    raise exception 'Copy not found.' using errcode = 'P0002';
  end if;
  insert into public.media_relocations (photo_id, old_path, new_path) values (p.id, p.path, p_new_path);
  perform set_config('jalango.internal', '1', true);
  update public.listing_photos set path = p_new_path where id = p.id;
  perform set_config('jalango.internal', '', true);
  return true;
end $$;
revoke execute on function public.relocate_listing_photo(uuid, text) from public, anon, authenticated;
grant execute on function public.relocate_listing_photo(uuid, text) to service_role;

-- Mark an old file removed (service role only, after the Edge Function deleted it)
create function public.mark_relocation_cleaned(p_id uuid) returns void
language sql security definer set search_path = '' as
$$ update public.media_relocations set old_removed_at = now() where photo_id = p_id and old_removed_at is null $$;
revoke execute on function public.mark_relocation_cleaned(uuid) from public, anon, authenticated;
grant execute on function public.mark_relocation_cleaned(uuid) to service_role;
