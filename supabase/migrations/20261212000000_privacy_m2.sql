-- P0 privacy, step M2: withdraw access to account ids. Owner approval: P0 Privacy
-- Remediation Design v1.2.1; applied on the owner's "migrate" after step M1
-- (20261211000000_privacy_m1.sql) and the app that reads through it went live.
--
-- After this:
--   * anon and authenticated can no longer read user_id (nor photo storage paths)
--     on the community tables and listings; the app reads the *_public views and
--     is_mine instead; writes still go through the existing RLS policies.
--   * votes (report_confirmations): you see only your own; counts stay public.
--   * Realtime no longer broadcasts report or vote rows (report_events instead).
--   * no public direct access to listing/accident photos in Storage: the public
--     gets approved photos through the API image proxy; owners and admins keep
--     access to their files.
--
-- Nothing is deleted and no data changes. Undo: supabase/rollback/20261212000000_privacy_m2_rollback.sql
-- (tested locally; reopens the old access, use only if the app breaks).

-- 1. SELECT on every column except user_id (and photo paths) for anon and authenticated
do $$
declare
  t text;
  hidden text[];
  cols text;
begin
  for t, hidden in values
    ('traffic_reports', array['user_id']),
    ('community_places', array['user_id']),
    ('accident_records', array['user_id', 'photo_path']),
    ('shortcuts', array['user_id']),
    ('community_routes', array['user_id']),
    ('listings', array['user_id']),
    ('listing_photos', array['user_id', 'path'])
  loop
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols
      from information_schema.columns
     where table_schema = 'public' and table_name = t and column_name <> all (hidden);
    execute format('revoke select on public.%I from anon, authenticated', t);
    execute format('grant select (%s) on public.%I to anon, authenticated', cols, t);
  end loop;
end $$;

-- 2. Votes: only your own rows (counts stay public on traffic_reports)
drop policy "confirmations: public read" on public.report_confirmations;
create policy "confirmations: read own" on public.report_confirmations for select to authenticated
  using ((select auth.uid()) = user_id);

-- 3. Realtime: report and vote rows are no longer broadcast (report_events carries the change notices)
do $$ begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'traffic_reports') then
    alter publication supabase_realtime drop table public.traffic_reports;
  end if;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'report_confirmations') then
    alter publication supabase_realtime drop table public.report_confirmations;
  end if;
end $$;

-- 4. Storage: no public direct access; owners (old folder or uploader) and admins only
drop policy "listing photos: approved are public (anon)" on storage.objects;
drop policy "listing photos: approved, own or admin" on storage.objects;
create policy "listing photos: own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'listing-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text
         or owner_id = (select auth.uid())::text or public.is_admin()));
drop policy "accident photos: approved are public (anon)" on storage.objects;
drop policy "accident photos: approved, own or admin" on storage.objects;
create policy "accident photos: own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'accident-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text
         or owner_id = (select auth.uid())::text or public.is_admin()));
