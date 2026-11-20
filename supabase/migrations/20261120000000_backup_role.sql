-- Nightly off-site backups (Notion epic "Nightly off-site backups (AWS)", ADR-0006).
-- runa_backup is the role the AWS Lambda signs in as: it reads everything and writes only
-- backup_runs. Created NOLOGIN; the owner turns on LOGIN with a password by hand on each project
-- (never in git):  alter role runa_backup with login password '…';

do $$
begin
  if not exists (select from pg_roles where rolname = 'runa_backup') then
    -- BYPASSRLS: pg_dump refuses tables whose rows RLS would hide.
    create role runa_backup nologin bypassrls;
  end if;
end
$$;

-- Read every table and sequence in public, including tables later migrations add.
grant usage on schema public to runa_backup;
grant select on all tables in schema public to runa_backup;
grant select on all sequences in schema public to runa_backup;
alter default privileges for role postgres in schema public grant select on tables to runa_backup;
alter default privileges for role postgres in schema public grant select on sequences to runa_backup;

-- Rows keep their owner, so a backup carries auth.users + auth.identities. postgres can't grant
-- usage on the auth schema, so the backup reads them through views (they run as their owner,
-- postgres). The backup schema isn't exposed through the API and only runa_backup may use it.
create schema if not exists backup;
revoke all on schema backup from public;
grant usage on schema backup to runa_backup;

-- Rebuilds backup.auth_users / backup.auth_identities from auth's current columns, leaving out
-- generated ones (a restore can't write them). Supabase upgrades change these tables, so the
-- backup calls this before every run instead of trusting a column list frozen at migration time.
create or replace function backup.refresh_auth_views()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  t text;
begin
  foreach t in array array['users', 'identities'] loop
    execute format('drop view if exists backup.%I', 'auth_' || t);
    execute format(
      'create view backup.%I as select %s from auth.%I',
      'auth_' || t,
      (select string_agg(quote_ident(attname), ', ' order by attnum)
         from pg_catalog.pg_attribute
        where attrelid = format('auth.%I', t)::regclass
          and attnum > 0 and not attisdropped and attgenerated = ''),
      t
    );
    execute format('revoke all on backup.%I from public, anon, authenticated', 'auth_' || t);
    execute format('grant select on backup.%I to runa_backup', 'auth_' || t);
  end loop;
end
$$;
revoke execute on function backup.refresh_auth_views() from public, anon, authenticated;
grant execute on function backup.refresh_auth_views() to runa_backup;
select backup.refresh_auth_views();

-- One row per nightly run; the app shows the latest one in Settings → Sync & backup (Flow 9 H).
create table public.backup_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null,
  finished_at timestamptz not null default now(),
  ok boolean not null,
  bytes bigint,
  object_key text,
  error text
);
alter table public.backup_runs enable row level security;
create policy backup_runs_read on public.backup_runs for select to authenticated using (true);
revoke all on public.backup_runs from anon, authenticated;
grant select on public.backup_runs to authenticated;
grant insert on public.backup_runs to runa_backup;
