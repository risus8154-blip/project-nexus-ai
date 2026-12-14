create or replace function public.novara_farm_claim_daily_token_reward(p_telegram_user_id bigint,p_action_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $body$
declare
 v_day date := (clock_timestamp() at time zone 'UTC')::date;
 v_level integer;
 v_schedule public.novara_farm_daily_reward_schedules%rowtype;
 v_reward numeric(24,8);
 v_pool numeric(24,8);
 v_used numeric(24,8);
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null then return jsonb_build_object('ok',false,'code','invalid_daily_reward_claim'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120
  and p.age_attested_at is not null and b.revoked_at is null) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_daily_token_claims where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
  return jsonb_build_object('ok',true,'duplicate',true,'code','already_claimed');
 end if;
 if exists(select 1 from public.novara_farm_daily_token_claims where telegram_user_id=p_telegram_user_id and reward_day=v_day) then
  return jsonb_build_object('ok',false,'code','daily_reward_already_claimed');
 end if;
 select public.novara_farm_level_from_xp(f.xp) into v_level from public.novara_farms f where f.telegram_user_id=p_telegram_user_id for update;
 if not found then return jsonb_build_object('ok',false,'code','farm_not_found'); end if;
 if (select count(*) from public.novara_farm_daily_chore_claims c where c.telegram_user_id=p_telegram_user_id and c.task_day=v_day)<3 then
  return jsonb_build_object('ok',false,'code','daily_chores_incomplete');
 end if;
 if (select count(*) from public.novara_farm_daily_deliveries d where d.telegram_user_id=p_telegram_user_id and d.task_day=v_day and d.completed_at is not null) <
  (case when v_level<=10 then 2 when v_level<=25 then 3 when v_level<=50 then 4 when v_level<=75 then 5 else 6 end) then
  return jsonb_build_object('ok',false,'code','daily_deliveries_incomplete');
 end if;
 select * into v_schedule from public.novara_farm_daily_reward_schedules s
  where s.active=true and s.valid_from<=clock_timestamp() and (s.valid_until is null or s.valid_until>clock_timestamp()) for share;
 if not found then return jsonb_build_object('ok',false,'code','daily_reward_not_configured'); end if;
 v_reward:=case when v_level<=10 then v_schedule.reward_level_1_10 when v_level<=25 then v_schedule.reward_level_11_25
  when v_level<=50 then v_schedule.reward_level_26_50 when v_level<=75 then v_schedule.reward_level_51_75
  else v_schedule.reward_level_76_100 end;
 if v_reward is null or v_reward<=0 then return jsonb_build_object('ok',false,'code','daily_reward_not_configured'); end if;
 select game_pool,pool_used into v_pool,v_used from public.novara_game_economy where id=1 for update;
 if not found or v_pool-v_used<v_reward then return jsonb_build_object('ok',false,'code','game_reward_pool_exhausted'); end if;
 insert into public.novara_farm_daily_token_claims(telegram_user_id,reward_day,schedule_version,level_at_claim,reward_amount,action_id)
  values(p_telegram_user_id,v_day,v_schedule.version,v_level,v_reward,p_action_id);
 update public.novara_game_economy set pool_used=pool_used+v_reward,updated_at=clock_timestamp()
  where id=1 and game_pool-pool_used>=v_reward;
 if not found then raise exception 'game_reward_pool_reservation_failed'; end if;
 insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id)
  values(p_telegram_user_id,v_reward,'farm_daily_task_reward',p_action_id,p_action_id);
 return jsonb_build_object('ok',true,'action','daily_token_reward_claimed','rewardDay',v_day,'scheduleVersion',v_schedule.version,'level',v_level,'reward',v_reward);
end;
$body$;
revoke all on function public.novara_farm_claim_daily_token_reward(bigint,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_claim_daily_token_reward(bigint,uuid) to service_role;
comment on function public.novara_farm_claim_daily_token_reward(bigint,uuid) is
'One UTC-day Farming token reward after all three daily chores and level-band delivery quota; active schedule and capped shared pool required. Migration activates no schedule.';

-- Expose schedule availability to the Farming client without exposing schedule rows.
create or replace function public.novara_farm_get_progression(p_telegram_user_id bigint)
returns jsonb language plpgsql security definer set search_path=''
as $body$
declare
 v_farm public.novara_farms%rowtype;
 v_level integer;
 v_need bigint;
 v_used bigint:=0;
 v_daily numeric(24,8);
 v_cost numeric(24,8);
 v_version text;
 v_today date := (clock_timestamp() at time zone 'UTC')::date;
 v_today_xp integer := 0;
 v_daily_reward_active boolean:=false;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 select * into v_farm from public.novara_farms where telegram_user_id=p_telegram_user_id;
 if not found then return jsonb_build_object('ok',false,'code','farm_not_found'); end if;
 v_level:=public.novara_farm_level_from_xp(v_farm.xp);
 if v_level<100 then
  v_need:=public.novara_farm_xp_required(v_level);
  select coalesce(sum(public.novara_farm_xp_required(n)),0) into v_used from generate_series(1,v_level-1) n;
 end if;
 select coalesce(x.xp_awarded,0) into v_today_xp
 from public.novara_farm_xp_daily x
 where x.telegram_user_id=p_telegram_user_id and x.xp_day=v_today;
 select c.max_daily_net_earnings,c.config_version into v_daily,v_version
 from public.novara_farm_land_economy_config c
 join public.novara_farm_daily_reward_schedules s on s.version=c.reward_schedule_version
  and s.active=true and s.valid_from<=clock_timestamp()
  and (s.valid_until is null or s.valid_until>clock_timestamp())
 where c.destination_land_level=v_farm.land_level+1 and c.active=true;
 if v_daily is not null and v_daily>0 and v_version is not null then v_cost:=ceil(45*v_daily); end if;
 select exists(select 1 from public.novara_farm_daily_reward_schedules s
  where s.active=true and s.valid_from<=clock_timestamp()
   and (s.valid_until is null or s.valid_until>clock_timestamp()))
 into v_daily_reward_active;
 return jsonb_build_object(
  'ok',true,'xp',v_farm.xp,'xpLevel',v_level,
  'xpIntoLevel',greatest(0,v_farm.xp-v_used),
  'xpToNextLevel',case when v_level<100 then v_need else 0 end,
  'xpDailyCap',25,
  'xpEarnedToday',coalesce(v_today_xp,0),
  'xpRemainingToday',greatest(0,25-coalesce(v_today_xp,0)),
  'landLevel',v_farm.land_level,
  'nextLandLevel',case when v_farm.land_level<100 then v_farm.land_level+1 else null end,
  'landUpgradeEligible',v_farm.land_level<100 and v_level>=v_farm.land_level+1,
  'landUpgradeConfigured',v_cost is not null,'landUpgradeCost',v_cost::text,
  'landUpgradeConfigVersion',v_version,
  'dailyTokenRewardConfigured',v_daily_reward_active
 );
end;
$body$;
revoke all on function public.novara_farm_get_progression(bigint) from public,anon,authenticated;
grant execute on function public.novara_farm_get_progression(bigint) to service_role;
