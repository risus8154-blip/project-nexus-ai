-- Disposable PostgreSQL test for private strategy-report persistence.
begin;

do $$
begin
  if not exists (
    select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='nexus_game_strategy_reports' and c.relrowsecurity
  ) then raise exception 'Strategy reports table must have RLS enabled'; end if;

  if has_table_privilege('anon','public.nexus_game_strategy_reports','select')
     or has_table_privilege('anon','public.nexus_game_strategy_reports','insert')
     or has_table_privilege('authenticated','public.nexus_game_strategy_reports','select')
     or has_table_privilege('authenticated','public.nexus_game_strategy_reports','insert')
  then raise exception 'Browser roles must not access private strategy reports directly'; end if;

  if not has_table_privilege('service_role','public.nexus_game_strategy_reports','select')
     or not has_table_privilege('service_role','public.nexus_game_strategy_reports','insert')
     or not has_table_privilege('service_role','public.nexus_game_strategy_reports','update')
  then raise exception 'Service role requires server-side strategy report access'; end if;

  if exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='nexus_game_strategy_reports'
  ) then raise exception 'No direct client policies should exist on private strategy reports'; end if;
end $$;

rollback;
