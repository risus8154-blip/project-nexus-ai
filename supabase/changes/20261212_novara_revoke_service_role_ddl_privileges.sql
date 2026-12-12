-- NOVARA least-privilege hardening.
-- Existing NOVARA tables: remove structural DDL privileges from Data API roles
-- and service_role while preserving existing data permissions. In particular,
-- the Audit service_role SELECT/INSERT grants remain intact.
-- Future objects created by postgres in public: require explicit grants instead
-- of inheriting broad Supabase defaults. No rows or balances are modified.
begin;

do $migration$
declare
  v_table record;
begin
  for v_table in
    select c.relname
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relname like 'novara\_%' escape '\'
  loop
    execute format(
      'revoke truncate, references, trigger, maintain on table %I.%I from anon, authenticated, service_role',
      'public',
      v_table.relname
    );
  end loop;
end;
$migration$;

alter default privileges for role postgres in schema public
  revoke all on tables from public, anon, authenticated, service_role;

alter default privileges for role postgres in schema public
  revoke all on sequences from public, anon, authenticated, service_role;

-- PostgreSQL grants EXECUTE on newly-created functions to PUBLIC by default.
-- The global revoke is required; a schema-scoped REVOKE cannot remove it.
alter default privileges for role postgres in schema public
  revoke execute on functions from public, anon, authenticated, service_role;

alter default privileges for role postgres
  revoke execute on functions from public, anon, authenticated, service_role;

commit;
