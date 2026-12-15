\\set ON_ERROR_STOP on

do $roles$
begin
  create role anon;
exception when duplicate_object then null;
end
$roles$;
do $roles$
begin
  create role authenticated;
exception when duplicate_object then null;
end
$roles$;
do $roles$
begin
  create role service_role;
exception when duplicate_object then null;
end
$roles$;

create table public.novara_players (telegram_user_id bigint primary key);
insert into public.novara_players values (1001), (1002), (1003);

create table public.novara_ludo_matches (id uuid primary key);
create table public.novara_ludo_wallet_ledger (
  id bigint generated always as identity primary key,
  telegram_user_id bigint not null,
  delta numeric(24,8) not null
);
insert into public.novara_ludo_wallet_ledger (telegram_user_id, delta) values
  (1001, -5), (1001, 7), (1002, -3), (1002, 3), (1003, 2);

create sequence public.novara_ludo_test_sequence;
create type public.novara_ludo_match_status as enum ('waiting', 'active');

create function public.novara_ludo_wallet_adjustment(p_telegram_user_id bigint)
returns numeric language sql as $$
  select coalesce(sum(delta), 0) from public.novara_ludo_wallet_ledger
  where telegram_user_id = p_telegram_user_id;
$$;
create function public.novara_ludo_queue(p_telegram_user_id bigint, p_stake numeric)
returns boolean language sql as $$ select true; $$;

create table public.novara_farm_token_ledger (
  id bigint generated always as identity primary key,
  telegram_user_id bigint not null,
  delta numeric(24,8) not null
);
insert into public.novara_farm_token_ledger (telegram_user_id, delta) values (1001, 1.25);
create function public.novara_farm_wallet_adjustment(p_telegram_user_id bigint)
returns numeric language sql security definer set search_path=''
as $$
  select coalesce(sum(delta), 0)::numeric
  from public.novara_farm_token_ledger
  where telegram_user_id = p_telegram_user_id;
$$;

\\ir ../../supabase/changes/20261215_remove_retired_multiplayer_objects.sql

do $assertions$
declare
  v_amount numeric;
  v_farm_amount numeric;
begin
  if to_regclass('public.novara_ludo_matches') is not null
     or to_regclass('public.novara_ludo_wallet_ledger') is not null
     or to_regclass('public.novara_ludo_test_sequence') is not null then
    raise exception 'retired game tables or sequences remain';
  end if;
  if to_regtype('public.novara_ludo_match_status') is not null then
    raise exception 'retired game type remains';
  end if;
  if exists (
    select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and left(p.proname, 12) = 'novara_ludo_'
  ) then
    raise exception 'retired game function remains';
  end if;

  select amount into v_amount
  from public.novara_wallet_balance_adjustments
  where telegram_user_id = 1001
    and adjustment_key = 'historical_wallet_reconciliation_v1';
  if v_amount is distinct from 2::numeric then
    raise exception 'historical balance for player 1001 was not preserved: %', v_amount;
  end if;
  if exists (
    select 1 from public.novara_wallet_balance_adjustments
    where telegram_user_id = 1002
  ) then
    raise exception 'zero-net player should not receive an adjustment row';
  end if;
  select amount into v_amount
  from public.novara_wallet_balance_adjustments
  where telegram_user_id = 1003
    and adjustment_key = 'historical_wallet_reconciliation_v1';
  if v_amount is distinct from 2::numeric then
    raise exception 'historical balance for player 1003 was not preserved: %', v_amount;
  end if;

  if public.novara_wallet_balance_adjustment(1001) <> 2 then
    raise exception 'neutral wallet adjustment RPC returned an incorrect value';
  end if;
  select public.novara_farm_wallet_adjustment(1001) into v_farm_amount;
  if v_farm_amount <> 3.25 then
    raise exception 'Farming wallet adjustment did not include the preserved balance: %', v_farm_amount;
  end if;
  if (select count(*) from public.novara_players) <> 3 then
    raise exception 'player records were changed';
  end if;
  if to_regclass('public.novara_farm_token_ledger') is null then
    raise exception 'Farming ledger was removed';
  end if;
end
$assertions$;

select 'retired multiplayer cleanup and wallet reconciliation PASS' as result;
