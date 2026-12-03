-- Advisor fix (function_search_path_mutable): pin the search path of the
-- driver required-documents helper. Same body, same privileges. Additive.
create or replace function public.ride_driver_required_docs() returns text[]
language sql immutable set search_path = ''
as $$
  select array['ic', 'licence', 'psv', 'evp', 'vehicle_grant', 'insurance']
$$;

revoke execute on function public.ride_driver_required_docs() from public, anon;
grant execute on function public.ride_driver_required_docs() to authenticated;
