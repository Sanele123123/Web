-- A switched-off client keeps their data but can no longer see or change any of it.
-- Clients cannot edit their own profile (no update policy), so they cannot switch themselves back on.
alter table public.profiles add column active boolean not null default true;

create or replace function private.my_business_id()
returns uuid
language sql
stable
security definer
set search_path to ''
as $function$
  select business_id from public.profiles
  where id = (select auth.uid()) and active;
$function$;
