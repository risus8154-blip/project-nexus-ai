begin;

-- Proposed daily reward amounts are configuration values only. No schedule is
-- inserted or activated by this migration.
alter table public.novara_farm_daily_reward_schedules
  add column if not exists reward_level_1_10 numeric(24,8) not null default 0.11,
  add column if not exists reward_level_11_25 numeric(24,8) not null default 0.15,
  add column if not exists reward_level_26_50 numeric(24,8) not null default 0.19,
  add column if not exists reward_level_51_75 numeric(24,8) not null default 0.23,
  add column if not exists reward_level_76_100 numeric(24,8) not null default 0.27;

alter table public.novara_farm_daily_reward_schedules
  drop constraint if exists novara_farm_daily_reward_schedules_amounts_check;
alter table public.novara_farm_daily_reward_schedules
  add constraint novara_farm_daily_reward_schedules_amounts_check check (
    reward_level_1_10 > 0 and reward_level_11_25 > 0 and
    reward_level_26_50 > 0 and reward_level_51_75 > 0 and
    reward_level_76_100 > 0
  );

alter table public.novara_farm_token_ledger
  drop constraint if exists novara_farm_token_ledger_event_type_check;
alter table public.novara_farm_token_ledger
  add constraint novara_farm_token_ledger_event_type_check check (
    event_type = any (array[
      'farm_harvest','farm_seed_purchase','farm_market_buy','farm_market_sale',
      'farm_land_upgrade','farm_tool_purchase','farm_tool_repair',
      'farm_animal_purchase','farm_animal_breeding','farm_barn_upgrade',
      'farm_vet_treatment','farm_building_upgrade','farm_fishing_purchase',
      'farm_daily_task_reward'
    ]::text[])
  );

create table if not exists public.novara_farm_daily_token_claims (
  telegram_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  reward_day date not null,
  schedule_version text not null references public.novara_farm_daily_reward_schedules(version) on delete restrict,
  level_at_claim smallint not null check (level_at_claim between 1 and 100),
  reward_amount numeric(24,8) not null check (reward_amount > 0),
  action_id uuid not null unique,
  claimed_at timestamptz not null default clock_timestamp(),
  primary key (telegram_user_id,reward_day)
);
create index if not exists novara_farm_daily_token_claims_schedule_idx
  on public.novara_farm_daily_token_claims(schedule_version,reward_day);
alter table public.novara_farm_daily_token_claims enable row level security;
revoke all on public.novara_farm_daily_token_claims from public, anon, authenticated, service_role;

create or replace function public.novara_farm_claim_daily_token_reward(
  p_telegram_user_id bigint,
  p_action_id uuid
) returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_level integer;
  v_schedule public.novara_farm_daily_reward_schedules%rowtype;
  v_reward numeric(24,8);
  v_pool numeric(24,8);
  v_used numeric(24,8);
  v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id <= 0 or p_action_id is null then
    return jsonb_build_object('ok',false,'code','invalid_daily_reward_claim');
  end if;
  if not exists (
    select 1 from public.novara_players p
    join public.novara_telegram_account_bindings b using (telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120
      and p.age_attested_at is not null and b.revoked_at is null
  ) then
    return jsonb_build_object('ok',false,'code','player_not_eligible');
  end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

  if exists (select 1 from public.novara_farm_daily_token_claims
             where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    return jsonb_build_object('ok',true,'duplicate',true,'code','already_claimed');
  end if;
  if exists (select 1 from public.novara_farm_daily_token_claims
             where telegram_user_id=p_telegram_user_id and reward_day=v_day) then
    return jsonb_build_object('ok',false,'code','daily_reward_already_claimed');
  end if;

  select public.novara_farm_level_from_xp(f.xp) into v_level
  from public.novara_farms f
  where f.telegram_user_id=p_telegram_user_id
  for update;
  if not found then return jsonb_build_object('ok',false,'code','farm_not_found'); end if;

  if (select count(*) from public.novara_farm_daily_chore_claims c
      where c.telegram_user_id=p_telegram_user_id and c.task_day=v_day) < 3 then
    return jsonb_build_object('ok',false,'code','daily_chores_incomplete');
  end if;
  if (select count(*) from public.novara_farm_daily_deliveries d
      where d.telegram_user_id=p_telegram_user_id and d.task_day=v_day
        and d.completed_at is not null) <
      case when v_level<=10 then 2 when v_level<=25 then 3
           when v_level<=50 then 4 when v_level<=75 then 5 else 6 end then
    return jsonb_build_object('ok',false,'code','daily_deliveries_incomplete');
  end if;

  select * into v_schedule
  from public.novara_farm_daily_reward_schedules s
  where s.active=true and s.valid_from<=clock_timestamp()
    and (s.valid_until is null or s.valid_until>clock_timestamp())
  for share;
  if not found then return jsonb_build_object('ok',false,'code','daily_reward_not_configured'); end if;

  v_reward := case
    when v_level<=10 then v_schedule.reward_level_1_10
    when v_level<=25 then v_schedule.reward_level_11_25
    when v_level<=50 then v_schedule.reward_level_26_50
    when v_level<=75 then v_schedule.reward_level_51_75
    else v_schedule.reward_level_76_100
  end;
  if v_reward is null or v_reward<=0 then
    return jsonb_build_object('ok',false,'code','daily_reward_not_configured');
  end if;

  select game_pool,pool_used into v_pool,v_used
  from public.novara_game_economy where id=1 for update;
  if not found or v_pool-v_used<v_reward then
    return jsonb_build_object('ok',false,'code','game_reward_pool_exhausted');
  end if;

  insert into public.novara_farm_daily_token_claims(
    telegram_user_id,reward_day,schedule_version,level_at_claim,reward_amount,action_id
  ) values (p_telegram_user_id,v_day,v_schedule.version,v_level,v_reward,p_action_id);

  update public.novara_game_economy
  set pool_used=pool_used+v_reward,updated_at=clock_timestamp()
  where id=1 and game_pool-pool_used>=v_reward;
  if not found then raise exception 'game_reward_pool_reservation_failed'; end if;

  insert into public.novara_farm_token_ledger(
    telegram_user_id,delta,event_type,idempotency_key,reference_id
  ) values (
    p_telegram_user_id,v_reward,'farm_daily_task_reward',p_action_id,p_action_id
  );

  v_response:=jsonb_build_object(
    'ok',true,'action','daily_token_reward_claimed',
    'rewardDay',v_day,'scheduleVersion',v_schedule.version,
    'level',v_level,'reward',v_reward
  );
  return v_response;
end;
$function$;

revoke all on function public.novara_farm_claim_daily_token_reward(bigint,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_claim_daily_token_reward(bigint,uuid) to service_role;

comment on function public.novara_farm_claim_daily_token_reward(bigint,uuid) is
'Claims one UTC-day Farming token reward after all three daily chores and the level-band delivery quota are completed. Uses active versioned schedule and reserves from the capped shared game pool atomically. No schedule is activated by migration.';

commit;
