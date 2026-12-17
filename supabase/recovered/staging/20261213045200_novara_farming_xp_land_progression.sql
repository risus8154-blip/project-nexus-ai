-- Recovered historical Staging migration source for version 20261213045200.
-- Verbatim SQL body from commit 000efb8795458d0874277af6d3820d755245db53
-- (2026-12-13T04:51:49Z), immediately preceding the recorded history version.
-- Archived for provenance and disposable replay only; do NOT apply to shared databases.

begin;

alter table public.novara_farms
  add column if not exists land_level integer not null default 1
  check (land_level between 1 and 100);

create table if not exists public.novara_farm_land_economy_config (
  destination_land_level integer primary key check (destination_land_level between 2 and 100),
  max_daily_net_earnings numeric(24,8) not null check (max_daily_net_earnings > 0),
  config_version text not null check (length(config_version) between 1 and 64),
  active boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.novara_farm_land_economy_config enable row level security;
revoke all on public.novara_farm_land_economy_config from public, anon, authenticated;

create or replace function public.novara_farm_xp_required(p_current_level integer)
returns bigint
language sql immutable strict set search_path=''
as $$
  select case when p_current_level between 1 and 99
    then ceil(100 + 25 * power(p_current_level::numeric, 1.5))::bigint
    else null end;
$$;

create or replace function public.novara_farm_level_from_xp(p_total_xp bigint)
returns integer
language plpgsql immutable strict set search_path=''
as $$
declare v_level integer := 1; v_remaining bigint := greatest(0,p_total_xp); v_need bigint;
begin
  while v_level < 100 loop
    v_need := public.novara_farm_xp_required(v_level);
    exit when v_remaining < v_need;
    v_remaining := v_remaining - v_need;
    v_level := v_level + 1;
  end loop;
  return v_level;
end;
$$;

create or replace function public.novara_farm_get_progression(p_telegram_user_id bigint)
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_farm public.novara_farms%rowtype; v_level integer; v_need bigint;
  v_used bigint := 0; v_daily numeric(24,8); v_cost numeric(24,8); v_version text;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or not exists (
    select 1 from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
  ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

  select * into v_farm from public.novara_farms where telegram_user_id=p_telegram_user_id;
  if not found then return jsonb_build_object('ok',false,'code','farm_not_found'); end if;

  v_level := public.novara_farm_level_from_xp(v_farm.xp);
  if v_level < 100 then
    v_need := public.novara_farm_xp_required(v_level);
    select coalesce(sum(public.novara_farm_xp_required(n)),0) into v_used
    from generate_series(1,v_level-1) n;
  end if;

  select max_daily_net_earnings,config_version into v_daily,v_version
  from public.novara_farm_land_economy_config
  where destination_land_level=v_farm.land_level+1 and active=true;

  if v_daily is not null and v_daily > 0 then v_cost := ceil(45*v_daily); end if;

  return jsonb_build_object(
    'ok',true,
    'xp',v_farm.xp,
    'xpLevel',v_level,
    'xpIntoLevel',greatest(0,v_farm.xp-v_used),
    'xpToNextLevel',case when v_level<100 then v_need else 0 end,
    'landLevel',v_farm.land_level,
    'nextLandLevel',case when v_farm.land_level<100 then v_farm.land_level+1 else null end,
    'landUpgradeEligible',v_farm.land_level<100 and v_level>=v_farm.land_level+1,
    'landUpgradeConfigured',v_cost is not null and v_version is not null,
    'landUpgradeCost',v_cost,
    'landUpgradeConfigVersion',v_version
  );
end;
$$;

alter table public.novara_farm_token_ledger
  drop constraint if exists novara_farm_token_ledger_event_type_check;
alter table public.novara_farm_token_ledger
  add constraint novara_farm_token_ledger_event_type_check
  check (event_type in ('farm_harvest','farm_seed_purchase','farm_market_buy','farm_market_sale','farm_land_upgrade'));

create or replace function public.novara_farm_upgrade_land(
  p_telegram_user_id bigint,
  p_action_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_farm public.novara_farms%rowtype; v_next integer; v_xp_level integer;
  v_daily numeric(24,8); v_version text; v_cost numeric(24,8); v_balance numeric(24,8);
  v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null then
    return jsonb_build_object('ok',false,'code','invalid_upgrade_request');
  end if;
  if not exists (
    select 1 from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
  ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;

  select * into v_farm from public.novara_farms where telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','farm_not_found'); end if;
  if v_farm.land_level>=100 then return jsonb_build_object('ok',false,'code','max_land_level'); end if;

  v_next:=v_farm.land_level+1;
  v_xp_level:=public.novara_farm_level_from_xp(v_farm.xp);
  if v_xp_level<v_next then
    return jsonb_build_object('ok',false,'code','xp_level_required','requiredXpLevel',v_next,'currentXpLevel',v_xp_level);
  end if;

  select max_daily_net_earnings,config_version into v_daily,v_version
  from public.novara_farm_land_economy_config
  where destination_land_level=v_next and active=true;
  if v_daily is null or v_daily<=0 or v_version is null then
    return jsonb_build_object('ok',false,'code','land_economy_not_configured');
  end if;
  v_cost:=ceil(45*v_daily);

  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
    into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_cost then
    return jsonb_build_object('ok',false,'code','insufficient_tokens','requiredTokens',v_cost,'tokenBalance',v_balance);
  end if;

  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,reference_id,idempotency_key)
    values(p_telegram_user_id,-v_cost,'farm_land_upgrade',p_action_id,p_action_id);
  update public.novara_farms set land_level=v_next,updated_at=clock_timestamp()
    where telegram_user_id=p_telegram_user_id;

  v_response:=public.novara_farm_get_state(p_telegram_user_id)
    || public.novara_farm_get_progression(p_telegram_user_id)
    || jsonb_build_object('ok',true,'action','land_upgrade');
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'land_upgrade',v_response);
  return v_response;
end;
$$;

revoke all on function public.novara_farm_xp_required(integer) from public,anon,authenticated;
revoke all on function public.novara_farm_level_from_xp(bigint) from public,anon,authenticated;
revoke all on function public.novara_farm_get_progression(bigint) from public,anon,authenticated;
revoke all on function public.novara_farm_upgrade_land(bigint,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_get_progression(bigint) to service_role;
grant execute on function public.novara_farm_upgrade_land(bigint,uuid) to service_role;

-- Reduce harvest XP and award tiny XP for each valid plant/water action.
do $$
declare v_definition text; v_old text; v_new text;
begin
  v_definition:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);

  v_old:='v_xp:=case v_plot.crop_id when ''sunflower'' then 8 when ''wheat'' then 5 when ''potato'' then 7 when ''carrot'' then 9 when ''tomato'' then 11 else 0 end;';
  v_new:='v_xp:=case v_plot.crop_id when ''sunflower'' then 1 when ''wheat'' then 1 when ''potato'' then 1 when ''carrot'' then 2 when ''tomato'' then 2 else 0 end;';
  if position(v_old in v_definition)=0 then raise exception 'Could not locate existing harvest XP assignment; aborting safely.'; end if;
  v_definition:=replace(v_definition,v_old,v_new);

  v_old:='update public.novara_farm_plots set crop_id=p_crop_id,planted_at=v_now,watered_at=null where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;';
  v_new:=v_old||E'\n      update public.novara_farms set xp=xp+1,updated_at=v_now where telegram_user_id=p_telegram_user_id;';
  if position(v_old in v_definition)=0 then raise exception 'Could not locate plant action; aborting safely.'; end if;
  v_definition:=replace(v_definition,v_old,v_new);

  v_old:='update public.novara_farm_plots set watered_at=v_now where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;';
  v_new:=v_old||E'\n      update public.novara_farms set xp=xp+1,updated_at=v_now where telegram_user_id=p_telegram_user_id;';
  if position(v_old in v_definition)=0 then raise exception 'Could not locate water action; aborting safely.'; end if;
  v_definition:=replace(v_definition,v_old,v_new);

  execute v_definition;
end;
$$;

commit;
