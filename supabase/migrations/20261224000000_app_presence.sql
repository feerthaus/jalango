-- "Sekarang" in Admin › Statistik: how many devices have JalanGo open right now,
-- and how many are navigating. While the app is open it checks in every ~2 minutes
-- with the same random device ID as the daily count (made on the phone, never linked
-- to an account, IP or location). Only the latest state per device is kept:
-- no location, destination or history.
create table if not exists public.app_presence (
  device_id uuid primary key,
  state     text not null check (state in ('open', 'navigating')),
  seen_at   timestamptz not null default now()
);
comment on table public.app_presence is 'Latest check-in per device (open / navigating) for the admin "Sekarang" card. Random device ID only: no account, IP or location.';
create index if not exists app_presence_seen_idx on public.app_presence (seen_at);
alter table public.app_presence enable row level security;
-- No policies: only the functions below read or write it.
revoke all on public.app_presence from anon, authenticated;

create or replace function public.ping_presence(p_device uuid, p_state text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if p_device is null or p_state is null or p_state not in ('open', 'navigating') then return; end if;
  insert into public.app_presence (device_id, state, seen_at)
  values (p_device, p_state, now())
  on conflict (device_id) do update set state = excluded.state, seen_at = excluded.seen_at;
end;
$$;
revoke execute on function public.ping_presence(uuid, text) from public;
grant execute on function public.ping_presence(uuid, text) to anon, authenticated;

-- Counts for the last 5 minutes. Admins only.
create or replace function public.admin_presence()
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Admins only.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'open_now', (select count(*) from public.app_presence where seen_at > now() - interval '5 minutes'),
    'navigating_now', (select count(*) from public.app_presence where state = 'navigating' and seen_at > now() - interval '5 minutes'),
    'drivers_online', (select count(*) from public.ride_demo_drivers where online and coalesce(position_at, updated_at) > now() - interval '10 minutes'),
    'at', now()
  );
end;
$$;
revoke execute on function public.admin_presence() from public, anon;
grant execute on function public.admin_presence() to authenticated;
