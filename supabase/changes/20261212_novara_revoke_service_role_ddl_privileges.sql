-- Remove structural table privileges from the server-only Supabase service_role.
-- Keep all existing SELECT/INSERT/UPDATE/DELETE permissions unchanged.
-- Audit tables retain the SELECT and INSERT privileges needed by NOVARA's
-- server-side audit and AI-review flows. No data is modified.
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
      'revoke truncate, references, trigger, maintain on table %I.%I from service_role',
      'public',
      v_table.relname
    );
  end loop;
end;
$migration$;

commit;
