-- Admin › Statistik "Navigasi": how many navigations start and arrive each day,
-- and which states (negeri) people drive to. Counts only: no device ID, account,
-- coordinates or place name is sent or stored. The phone works out the state of
-- the destination itself (offline, from a list of town centres) and sends just
-- the state code. A state is shown to admins only with at least 3 navigations.
create table if not exists public.nav_daily (
  day      date not null,
  state    text not null check (state ~ '^[a-z]{2,12}$'),
  starts   integer not null default 0 check (starts >= 0),
  arrivals integer not null default 0 check (arrivals >= 0),
  primary key (day, state)
);
comment on table public.nav_daily is 'Daily navigation counts per destination state (negeri). No device, account, coordinates or place names.';
alter table public.nav_daily enable row level security;
-- No policies: only the functions below read or write it.
revoke all on public.nav_daily from anon, authenticated;

create or replace function public.count_nav(p_event text, p_state text)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  st text := coalesce(nullif(p_state, ''), 'other');
  d date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  if p_event is null or p_event not in ('start', 'arrive') then return; end if;
  if st not in ('perlis','kedah','penang','perak','selangor','kl','putrajaya','ns','melaka','johor','pahang','terengganu','kelantan','sabah','sarawak','labuan','other') then
    st := 'other';
  end if;
  insert into public.nav_daily (day, state, starts, arrivals)
  values (d, st, case when p_event = 'start' then 1 else 0 end, case when p_event = 'arrive' then 1 else 0 end)
  on conflict (day, state) do update set
    starts = public.nav_daily.starts + excluded.starts,
    arrivals = public.nav_daily.arrivals + excluded.arrivals;
end;
$$;
revoke execute on function public.count_nav(text, text) from public;
grant execute on function public.count_nav(text, text) to anon, authenticated;

-- Last 14 days per day, plus states over 30 days (only those with 3 or more).
-- Also the signed-in trips already saved, as daily totals only (no destinations).
create or replace function public.admin_nav_stats()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  today date := (now() at time zone 'Asia/Kuala_Lumpur')::date;
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', g.day, 'starts', coalesce(n.starts, 0), 'arrivals', coalesce(n.arrivals, 0), 'saved_trips', coalesce(t.trips, 0)) order by g.day), '[]'::jsonb)
      from (select today - i as day from generate_series(0, 13) as i) g
      left join (select day, sum(starts)::int as starts, sum(arrivals)::int as arrivals from public.nav_daily where day > today - 14 group by day) n on n.day = g.day
      left join (select (started_at at time zone 'Asia/Kuala_Lumpur')::date as day, count(*)::int as trips from public.trips where started_at > now() - interval '15 days' group by 1) t on t.day = g.day
    ),
    'states', (
      select coalesce(jsonb_agg(jsonb_build_object('state', s.state, 'starts', s.starts, 'arrivals', s.arrivals) order by s.starts desc), '[]'::jsonb)
      from (
        select state, sum(starts)::int as starts, sum(arrivals)::int as arrivals
        from public.nav_daily
        where day > today - 30 and state <> 'other'
        group by state
        having sum(starts) >= 3
      ) s
    ),
    'starts_30d', (select coalesce(sum(starts), 0)::int from public.nav_daily where day > today - 30),
    'arrivals_30d', (select coalesce(sum(arrivals), 0)::int from public.nav_daily where day > today - 30)
  );
end;
$$;
revoke execute on function public.admin_nav_stats() from public, anon;
grant execute on function public.admin_nav_stats() to authenticated;
