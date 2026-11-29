-- Safety & Alert: "Peringatan kawasan" (area alerts). Additive only.
--
-- An area alert is an approximate area (a point and a radius) that public
-- sources say is risky: an accident black spot named by the police or the
-- Works Ministry in the news, a road closure or landslide announced by JKR,
-- a flood area from an official post. Admins enter them by hand, always with
-- the source, its link and its date. They are warnings, not exact points: the
-- app says so and shows the source.
--
-- Users confirm or deny them ("Masih berlaku?" Ya / Tidak). Votes are stored
-- per account (one per alert) but only the totals are public, like the other
-- votes since the P0 privacy fix. Many denials hide an alert for review.

create table public.area_alerts (
  id                uuid primary key default gen_random_uuid(),
  kind              text not null check (kind in ('blackspot', 'incident', 'road_closure', 'flood', 'landslide', 'roadworks')),
  title_ms          text not null check (char_length(title_ms) between 3 and 140),
  title_en          text check (title_en is null or char_length(title_en) between 3 and 140),
  note              text check (note is null or char_length(note) <= 500),
  latitude          double precision not null check (latitude between 0.8 and 7.5),
  longitude         double precision not null check (longitude between 99.5 and 119.5),
  radius_m          integer not null default 2000 check (radius_m between 100 and 20000),
  -- where this comes from: always shown to users
  source_name       text not null check (char_length(source_name) between 2 and 140),
  source_url        text check (source_url is null or source_url ~ '^https://'),
  source_date       date not null,
  -- how many incidents the sources report for this area (the basis of the risk estimate)
  incidents         integer not null default 1 check (incidents between 1 and 10000),
  fatal             integer not null default 0 check (fatal >= 0),
  -- null = until hidden by an admin or by users' denials
  valid_until       timestamptz,
  status            text not null default 'active' check (status in ('active', 'hidden')),
  confirm_count     integer not null default 0 check (confirm_count >= 0),
  deny_count        integer not null default 0 check (deny_count >= 0),
  last_confirmed_at timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index area_alerts_active_idx on public.area_alerts (latitude, longitude) where status = 'active';

alter table public.area_alerts enable row level security;

create policy "area alerts: public read" on public.area_alerts for select to anon, authenticated
  using (status = 'active' and (valid_until is null or valid_until > now()));
create policy "area alerts: admins read all" on public.area_alerts for select to authenticated using (public.is_admin());
create policy "area alerts: admins add" on public.area_alerts for insert to authenticated with check (public.is_admin());
create policy "area alerts: admins edit" on public.area_alerts for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "area alerts: admins delete" on public.area_alerts for delete to authenticated using (public.is_admin());

-- Counters are kept by the vote trigger, never written by a client
create or replace function public.before_area_alert_write()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(current_setting('jalango.internal', true), '') <> 'on' then
    if tg_op = 'INSERT' then
      new.confirm_count := 0;
      new.deny_count := 0;
      new.last_confirmed_at := null;
    else
      new.confirm_count := old.confirm_count;
      new.deny_count := old.deny_count;
      new.last_confirmed_at := old.last_confirmed_at;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger area_alerts_before_write
  before insert or update on public.area_alerts
  for each row execute function public.before_area_alert_write();

-- Explicit privileges (Supabase grants everything on new tables by default)
revoke all on public.area_alerts from anon, authenticated;
grant select on public.area_alerts to anon, authenticated;
grant insert, update, delete on public.area_alerts to authenticated;

-- ─── "Masih berlaku?" votes: 1 = yes, still risky; -1 = no ───────────────
create table public.area_alert_votes (
  alert_id   uuid not null references public.area_alerts (id) on delete cascade,
  user_id    uuid not null default auth.uid() references public.users (id) on delete cascade,
  vote       smallint not null check (vote in (-1, 1)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (alert_id, user_id)
);

alter table public.area_alert_votes enable row level security;

create policy "area alert votes: read own" on public.area_alert_votes for select to authenticated using ((select auth.uid()) = user_id);
create policy "area alert votes: vote as yourself" on public.area_alert_votes for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "area alert votes: change own vote" on public.area_alert_votes for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "area alert votes: remove own vote" on public.area_alert_votes for delete to authenticated using ((select auth.uid()) = user_id);
create policy "area alert votes: no voting while banned" on public.area_alert_votes as restrictive for insert to authenticated with check (not public.is_banned());

revoke all on public.area_alert_votes from anon, authenticated;
grant select, insert, update, delete on public.area_alert_votes to authenticated;

create or replace function public.before_area_alert_vote()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and new.user_id is distinct from (select auth.uid()) then
    raise exception 'Not allowed.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.area_alerts a where a.id = new.alert_id and a.status = 'active') then
    raise exception 'This alert is no longer active.' using errcode = 'P0001', hint = 'inactive';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
create trigger area_alert_votes_before
  before insert or update on public.area_alert_votes
  for each row execute function public.before_area_alert_vote();

create or replace function public.after_area_alert_vote()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid := coalesce(new.alert_id, old.alert_id);
  v_yes integer;
  v_no integer;
  v_last timestamptz;
begin
  select count(*) filter (where vote = 1), count(*) filter (where vote = -1), max(updated_at) filter (where vote = 1)
  into v_yes, v_no, v_last
  from public.area_alert_votes where alert_id = v_id;
  perform set_config('jalango.internal', 'on', true);
  update public.area_alerts
  set confirm_count = v_yes,
      deny_count = v_no,
      last_confirmed_at = v_last,
      -- many "no" votes hide it until an admin looks again
      status = case when v_no >= 5 and v_no > v_yes * 2 then 'hidden' else status end
  where id = v_id;
  perform set_config('jalango.internal', 'off', true);
  return null;
end;
$$;
create trigger area_alert_votes_after
  after insert or update or delete on public.area_alert_votes
  for each row execute function public.after_area_alert_vote();

revoke execute on function public.before_area_alert_write() from public, anon, authenticated;
revoke execute on function public.before_area_alert_vote() from public, anon, authenticated;
revoke execute on function public.after_area_alert_vote() from public, anon, authenticated;
