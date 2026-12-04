-- A "bin": deleting a quote or lead only stamps deleted_at. A daily job removes items 7 days after that.
alter table public.quotes add column deleted_at timestamptz;
alter table public.leads  add column deleted_at timestamptz;

create index quotes_bin_idx on public.quotes (deleted_at) where deleted_at is not null;
create index leads_bin_idx  on public.leads  (deleted_at) where deleted_at is not null;

create or replace function private.purge_bin()
returns void
language sql
security definer
set search_path to ''
as $$
  delete from public.quotes where deleted_at is not null and deleted_at < now() - interval '7 days';
  delete from public.leads  where deleted_at is not null and deleted_at < now() - interval '7 days';
$$;
revoke all on function private.purge_bin() from public, anon, authenticated;

create extension if not exists pg_cron;
select cron.schedule('purge-bin', '15 0 * * *', 'select private.purge_bin()');
