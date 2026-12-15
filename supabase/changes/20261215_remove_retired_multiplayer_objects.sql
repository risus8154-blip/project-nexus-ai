-- Forward-only cleanup for the retired NOVARA multiplayer game module.
-- This migration is intentionally isolated from Mining and Farming wallet objects.
begin;

do $cleanup$
declare
  obj record;
begin
  -- Remove all RPCs/helpers owned by the retired game namespace.
  for obj in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as identity_args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname like 'novara_ludo_%'
    order by p.proname
  loop
    execute format(
      'drop function if exists %I.%I(%s) cascade',
      obj.nspname, obj.proname, obj.identity_args
    );
  end loop;

  -- Remove game-owned tables and their dependent indexes/sequences/triggers.
  for obj in
    select schemaname, tablename
    from pg_tables
    where schemaname = 'public'
      and tablename like 'novara_ludo_%'
    order by tablename
  loop
    execute format('drop table if exists %I.%I cascade', obj.schemaname, obj.tablename);
  end loop;

  -- Remove any standalone sequences left by partially applied migrations.
  for obj in
    select sequence_schema, sequence_name
    from information_schema.sequences
    where sequence_schema = 'public'
      and sequence_name like 'novara_ludo_%'
    order by sequence_name
  loop
    execute format('drop sequence if exists %I.%I cascade', obj.sequence_schema, obj.sequence_name);
  end loop;

  -- Remove any game-specific enum/composite/domain types left behind.
  for obj in
    select n.nspname, t.typname
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname like 'novara_ludo_%'
      and t.typtype in ('e', 'c', 'd')
      and not exists (select 1 from pg_class c where c.reltype = t.oid)
    order by t.typname
  loop
    execute format('drop type if exists %I.%I cascade', obj.nspname, obj.typname);
  end loop;
end
$cleanup$;

commit;
