-- Reporter impact: "Laporan anda telah memberi amaran kepada N pemandu".
-- A navigating phone that announces a report ahead adds 1 to that report's count.
-- Count only: no device ID, account, location or time is stored.

create table if not exists public.report_alerts (
  report_id  uuid primary key references public.traffic_reports (id) on delete cascade,
  alerted    integer not null default 0 check (alerted >= 0)
);
comment on table public.report_alerts is 'How many navigating drivers were warned of each road report. A count only: no device, account, location or time.';
alter table public.report_alerts enable row level security;
revoke all on public.report_alerts from anon, authenticated;

-- Called once per report per trip by the driver's app when it announces the report.
-- Only active reports count, and not the reporter's own.
create or replace function public.count_report_alert(p_report uuid)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_report is null then return; end if;
  insert into public.report_alerts (report_id, alerted)
  select t.id, 1
  from public.traffic_reports t
  where t.id = p_report and t.status = 'active' and t.expires_at > now()
    and t.user_id is distinct from (select auth.uid())
  on conflict (report_id) do update set alerted = public.report_alerts.alerted + 1;
end;
$$;
revoke execute on function public.count_report_alert(uuid) from public;
grant execute on function public.count_report_alert(uuid) to anon, authenticated;

-- The signed-in person's own totals (all time and last 30 days). Removed reports don't count.
-- confirm_count only ever holds other people's votes (you can't confirm your own report).
create or replace function public.my_report_impact()
returns jsonb language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'reports', count(*)::int,
    'reports_30d', (count(*) filter (where t.created_at > now() - interval '30 days'))::int,
    'confirms', coalesce(sum(t.confirm_count), 0)::int,
    'alerted', coalesce(sum(a.alerted), 0)::int,
    'alerted_30d', coalesce(sum(a.alerted) filter (where t.created_at > now() - interval '30 days'), 0)::int
  )
  from public.traffic_reports t
  left join public.report_alerts a on a.report_id = t.id
  where t.user_id = (select auth.uid()) and t.status <> 'removed'
$$;
revoke execute on function public.my_report_impact() from public, anon;
grant execute on function public.my_report_impact() to authenticated;
