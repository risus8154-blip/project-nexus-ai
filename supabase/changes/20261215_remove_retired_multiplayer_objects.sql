-- Forward-only cleanup for the retired NOVARA multiplayer game module.
-- First preserve each player's net historical wallet adjustment in a neutral,
-- game-agnostic ledger. Then remove only the retired game's database objects.
-- Mining, Farming, and the shared NOVARA token ledger remain untouched.
begin;

create table if not exists public.novara_wallet_balance_adjustments (
  id bigint generated always as identity primary key,
  telegram_user_id bigint not null
    references public.novara_players(telegram_user_id) on delete restrict,
  adjustment_key text not null,
  amount numeric(24,8) not null check (amount <> 0),
  created_at timestamptz not null default now(),
  constraint novara_wallet_balance_adjustments_source_unique
    unique (telegram_user_id, adjustment_key)
);
alter table public.novara_wallet_balance_adjustments enable row level security;
revoke all on table public.novara_wallet_balance_adjustments from public, anon, authenticated;
grant all on table public.novara_wallet_balance_adjustments to service_role;
revoke all on sequence public.novara_wallet_balance_adjustments_id_seq from public, anon, authenticated;
grant usage, select on sequence public.novara_wallet_balance_adjustments_id_seq to service_role;

-- The former Worker added the signed net delta from the old game ledger to
-- player balances. Materialize that exact net once before dropping its ledger.
do $transfer$
begin
  if to_regclass('public.novara_ludo_wallet_ledger') is not null then
    execute $sql$
      insert into public.novara_wallet_balance_adjustments
        (telegram_user_id, adjustment_key, amount)
      select
        telegram_user_id,
        'historical_wallet_reconciliation_v1',
        sum(delta)::numeric(24,8)
      from public.novara_ludo_wallet_ledger
      group by telegram_user_id
      having sum(delta) <> 0
      on conflict (telegram_user_id, adjustment_key) do nothing
    $sql$;
  end if;
end
$transfer$;

create or replace function public.novara_wallet_balance_adjustment(p_telegram_user_id bigint)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(amount), 0)::numeric
  from public.novara_wallet_balance_adjustments
  where telegram_user_id = p_telegram_user_id;
$$;
revoke all on function public.novara_wallet_balance_adjustment(bigint) from public, anon, authenticated;
grant execute on function public.novara_wallet_balance_adjustment(bigint) to service_role;

-- If the Farming wallet is present, include the neutral adjustment in its
-- shared balance function so all Farming RPC responses remain consistent.
do $farm_wallet$
begin
  if to_regprocedure('public.novara_farm_wallet_adjustment(bigint)') is not null
     and to_regclass('public.novara_farm_token_ledger') is not null then
    execute $ddl$
      create or replace function public.novara_farm_wallet_adjustment(p_telegram_user_id bigint)
      returns numeric
      language sql
      security definer
      set search_path = ''
      as $fn$
        select coalesce(sum(delta), 0)::numeric
          + public.novara_wallet_balance_adjustment(p_telegram_user_id)
        from public.novara_farm_token_ledger
        where telegram_user_id = p_telegram_user_id;
      $fn$;
    $ddl$;
  end if;
end
$farm_wallet$;

do $cleanup$
declare obj record;
begin
  for obj in
    select n.nspname, p.proname, pg_get_function_identity_arguments(p.oid) as identity_args
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and left(p.proname, 12) = 'novara_ludo_'
      and p.prokind = 'f'
    order by p.proname
  loop
    execute format(
      'drop function if exists %I.%I(%s) cascade',
      obj.nspname, obj.proname, obj.identity_args
    );
  end loop;

  for obj in
    select schemaname, tablename
    from pg_tables
    where schemaname = 'public'
      and left(tablename, 12) = 'novara_ludo_'
    order by tablename
  loop
    execute format('drop table if exists %I.%I cascade', obj.schemaname, obj.tablename);
  end loop;

  for obj in
    select sequence_schema, sequence_name
    from information_schema.sequences
    where sequence_schema = 'public'
      and left(sequence_name, 12) = 'novara_ludo_'
    order by sequence_name
  loop
    execute format('drop sequence if exists %I.%I cascade', obj.sequence_schema, obj.sequence_name);
  end loop;

  for obj in
    select n.nspname, t.typname
    from pg_type t
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and left(t.typname, 12) = 'novara_ludo_'
      and t.typtype in ('e', 'c', 'd')
      and not exists (select 1 from pg_class c where c.reltype = t.oid)
    order by t.typname
  loop
    execute format('drop type if exists %I.%I cascade', obj.nspname, obj.typname);
  end loop;
end
$cleanup$;

commit;
