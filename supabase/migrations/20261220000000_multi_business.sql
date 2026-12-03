-- One account, several businesses (owner's request, 3 Dec 2026): e.g. a car
-- rental and a food stall under the same JalanGo account. Each business is
-- still verified on its own (its own documents and status), and listings stay
-- tied to their business.
--
-- The only non-additive step: the UNIQUE (user_id) constraint is removed.
-- No data changes; existing businesses keep working as they are.

alter table public.operators drop constraint if exists operators_user_id_key;
create index if not exists operators_user_idx on public.operators (user_id, created_at);

-- At most 5 businesses per account (spam guard).
create or replace function public.before_operator_insert_limit()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if coalesce(current_setting('jalango.internal', true), '') <> '1'
     and (select count(*) from public.operators where user_id = new.user_id) >= 5 then
    raise exception 'An account can register at most 5 businesses.' using errcode = 'P0001', hint = 'too_many_businesses';
  end if;
  return new;
end;
$$;
create trigger operators_insert_limit
  before insert on public.operators
  for each row execute function public.before_operator_insert_limit();
revoke execute on function public.before_operator_insert_limit() from public, anon, authenticated;
