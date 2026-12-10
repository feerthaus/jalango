-- Weekly summary for business owners (owner, 10 Dec 2026):
-- "Minggu ini" on the Bisnes saya page: the last 7 days against the 7 days
-- before, for one of the caller's own businesses, summed over its listings.
-- Read-only: uses the existing listing_events and listing_reach counts
-- (random device ID, once a day per phone). Nothing new is collected.

create or replace function public.my_business_week(p_operator uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  with today as (select (now() at time zone 'Asia/Kuala_Lumpur')::date as d),
  mine as (
    select l.id from public.listings l
    where l.operator_id = p_operator and l.user_id = (select auth.uid())
  ),
  ev as (
    select e.action, (e.day > t.d - 7) as cur
    from public.listing_events e, today t
    where e.listing_id in (select id from mine) and e.day > t.d - 14
    union all
    select r.action, (r.day > t.d - 7)
    from public.listing_reach r, today t
    where r.listing_id in (select id from mine) and r.day > t.d - 14
  ),
  agg as (
    select cur,
           count(*) filter (where action = 'view') as views,
           count(*) filter (where action = 'whatsapp') as whatsapp,
           count(*) filter (where action = 'call') as calls,
           count(*) filter (where action = 'directions') as directions,
           count(*) filter (where action = 'search') as searches,
           count(*) filter (where action = 'pin') as pins
    from ev group by cur
  ),
  zero as (select 0 as views, 0 as whatsapp, 0 as calls, 0 as directions, 0 as searches, 0 as pins)
  select case when not exists (select 1 from mine) then null else jsonb_build_object(
    'this_week', coalesce((select to_jsonb(a) - 'cur' from agg a where a.cur), (select to_jsonb(z) from zero z)),
    'last_week', coalesce((select to_jsonb(a) - 'cur' from agg a where not a.cur), (select to_jsonb(z) from zero z))
  ) end
$$;
comment on function public.my_business_week(uuid) is 'Owner only: last 7 days vs the 7 before for one of their businesses (views, contact taps, search and pin reach).';
revoke execute on function public.my_business_week(uuid) from public, anon;
grant execute on function public.my_business_week(uuid) to authenticated;
