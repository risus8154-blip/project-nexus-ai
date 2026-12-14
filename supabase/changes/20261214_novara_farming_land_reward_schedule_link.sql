begin;

-- Version registry for the daily NOVARA reward schedule. This registry is
-- intentionally empty until reward issuance is implemented and activated.
create table if not exists public.novara_farm_daily_reward_schedules (
  version text primary key check (length(version) between 1 and 64),
  active boolean not null default false,
  valid_from timestamptz not null,
  valid_until timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  check (valid_until is null or valid_until > valid_from)
);
create unique index if not exists novara_farm_one_active_daily_reward_schedule_idx
  on public.novara_farm_daily_reward_schedules ((active))
  where active = true;
alter table public.novara_farm_daily_reward_schedules enable row level security;
revoke all on public.novara_farm_daily_reward_schedules from public, anon, authenticated;

alter table public.novara_farm_land_economy_config
  add column if not exists reward_schedule_version text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='novara_farm_land_config_reward_schedule_fk'
      and conrelid='public.novara_farm_land_economy_config'::regclass
  ) then
    alter table public.novara_farm_land_economy_config
      add constraint novara_farm_land_config_reward_schedule_fk
      foreign key (reward_schedule_version)
      references public.novara_farm_daily_reward_schedules(version)
      on update restrict on delete restrict;
  end if;
  if not exists (
    select 1 from pg_constraint
    where conname='novara_farm_land_config_active_schedule_required'
      and conrelid='public.novara_farm_land_economy_config'::regclass
  ) then
    alter table public.novara_farm_land_economy_config
      add constraint novara_farm_land_config_active_schedule_required
      check (not active or reward_schedule_version is not null);
  end if;
end;
$$;

create or replace function public.novara_farm_get_progression(p_telegram_user_id bigint)
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare v_farm public.novara_farms%rowtype; v_level integer; v_need bigint;
  v_used bigint := 0; v_daily numeric(24,8); v_cost numeric(24,8); v_version text;
  v_today date := (clock_timestamp() at time zone 'UTC')::date;
  v_today_xp integer := 0;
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

  select coalesce(x.xp_awarded,0) into v_today_xp
    from public.novara_farm_xp_daily x
    where x.telegram_user_id=p_telegram_user_id and x.xp_day=v_today;

  select c.max_daily_net_earnings,c.config_version
    into v_daily,v_version
  from public.novara_farm_land_economy_config c
  join public.novara_farm_daily_reward_schedules s
    on s.version=c.reward_schedule_version
   and s.active=true
   and s.valid_from<=clock_timestamp()
   and (s.valid_until is null or s.valid_until>clock_timestamp())
  where c.destination_land_level=v_farm.land_level+1 and c.active=true;

  if v_daily is not null and v_daily > 0 and v_version is not null then
    v_cost := ceil(45*v_daily);
  end if;

  return jsonb_build_object(
    'ok',true,
    'xp',v_farm.xp,
    'xpLevel',v_level,
    'xpIntoLevel',greatest(0,v_farm.xp-v_used),
    'xpToNextLevel',case when v_level<100 then v_need else 0 end,
    'xpDailyCap',25,
    'xpEarnedToday',coalesce(v_today_xp,0),
    'xpRemainingToday',greatest(0,25-coalesce(v_today_xp,0)),
    'landLevel',v_farm.land_level,
    'nextLandLevel',case when v_farm.land_level<100 then v_farm.land_level+1 else null end,
    'landUpgradeEligible',v_farm.land_level<100 and v_level>=v_farm.land_level+1,
    'landUpgradeConfigured',v_cost is not null,
    'landUpgradeCost',v_cost::text,
    'landUpgradeConfigVersion',v_version
  );
end;
$$;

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

  select c.max_daily_net_earnings,c.config_version
    into v_daily,v_version
  from public.novara_farm_land_economy_config c
  join public.novara_farm_daily_reward_schedules s
    on s.version=c.reward_schedule_version
   and s.active=true
   and s.valid_from<=clock_timestamp()
   and (s.valid_until is null or s.valid_until>clock_timestamp())
  where c.destination_land_level=v_next and c.active=true;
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

revoke all on function public.novara_farm_get_progression(bigint) from public,anon,authenticated;
revoke all on function public.novara_farm_upgrade_land(bigint,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_get_progression(bigint) to service_role;
grant execute on function public.novara_farm_upgrade_land(bigint,uuid) to service_role;

comment on table public.novara_farm_daily_reward_schedules is
'Server-only version registry for an implemented and enforced daily NOVARA reward schedule. Keep empty until reward issuance RPCs, caps and idempotency are deployed and tested.';

commit;
