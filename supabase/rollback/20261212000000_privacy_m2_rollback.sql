-- UNDO for 20261212000000_privacy_m2.sql. NOT a migration: run only on the owner's instruction if the app breaks after M2.
-- Reopens the old access (account ids readable again); changes no data. Tested locally: policies identical to before M2.
begin;
grant select on public.traffic_reports, public.community_places, public.accident_records, public.shortcuts,
  public.community_routes, public.listings, public.listing_photos to anon, authenticated;
drop policy "confirmations: read own" on public.report_confirmations;
create policy "confirmations: public read" on public.report_confirmations for select to anon, authenticated using (true);
alter publication supabase_realtime add table public.traffic_reports, public.report_confirmations;
drop policy "listing photos: own or admin" on storage.objects;
create policy "listing photos: approved are public (anon)" on storage.objects for select to anon
  using (bucket_id = 'listing-photos' and exists (select 1 from public.listing_photos p where p.path = name and p.status = 'approved'));
create policy "listing photos: approved, own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'listing-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()
         or exists (select 1 from public.listing_photos p where p.path = name and p.status = 'approved')));
drop policy "accident photos: own or admin" on storage.objects;
create policy "accident photos: approved are public (anon)" on storage.objects for select to anon
  using (bucket_id = 'accident-photos' and exists (select 1 from public.accident_records r
         where r.photo_path = objects.name and r.photo_status = 'approved' and r.status = 'active'));
create policy "accident photos: approved, own or admin" on storage.objects for select to authenticated
  using (bucket_id = 'accident-photos' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_admin()
         or exists (select 1 from public.accident_records r where r.photo_path = objects.name and r.photo_status = 'approved' and r.status = 'active')));
commit;
