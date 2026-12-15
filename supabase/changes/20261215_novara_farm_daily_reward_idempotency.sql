-- Make daily token reward claims retry-safe and reject cross-account UUID reuse.
begin;

CREATE OR REPLACE FUNCTION public.novara_farm_claim_daily_token_reward(p_telegram_user_id bigint, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
 v_day date := (clock_timestamp() at time zone 'UTC')::date;
 v_level integer;
 v_schedule public.novara_farm_daily_reward_schedules%rowtype;
 v_reward numeric(24,8);
 v_pool numeric(24,8);
 v_used numeric(24,8);
 v_existing public.novara_farm_daily_token_claims%rowtype;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null then
  return jsonb_build_object('ok',false,'code','invalid_daily_reward_claim');
 end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120
  and p.age_attested_at is not null and b.revoked_at is null) then
  return jsonb_build_object('ok',false,'code','player_not_eligible');
 end if;

 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);

 -- UUIDs are globally unique. Exact retries return the original reward; reuse
 -- by another player is a controlled conflict, not a unique-constraint error.
 select * into v_existing
   from public.novara_farm_daily_token_claims
  where action_id=p_action_id;
 if found then
  if v_existing.telegram_user_id<>p_telegram_user_id then
   return jsonb_build_object('ok',false,'code','action_id_conflict');
  end if;
  return jsonb_build_object('ok',true,'duplicate',true,'action','daily_token_reward_claimed',
    'rewardDay',v_existing.reward_day,'scheduleVersion',v_existing.schedule_version,
    'level',v_existing.level_at_claim,'reward',v_existing.reward_amount);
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
  values(p_telegram_user_id,v_day,v_schedule.version,v_level,v_reward,p_action_id)
  on conflict(action_id) do nothing
  returning * into v_existing;
 if not found then
  select * into v_existing from public.novara_farm_daily_token_claims where action_id=p_action_id;
  if found and v_existing.telegram_user_id=p_telegram_user_id then
   return jsonb_build_object('ok',true,'duplicate',true,'action','daily_token_reward_claimed',
     'rewardDay',v_existing.reward_day,'scheduleVersion',v_existing.schedule_version,
     'level',v_existing.level_at_claim,'reward',v_existing.reward_amount);
  end if;
  return jsonb_build_object('ok',false,'code','action_id_conflict');
 end if;

 update public.novara_game_economy set pool_used=pool_used+v_reward,updated_at=clock_timestamp() where id=1 and game_pool-pool_used>=v_reward;
 if not found then raise exception 'game_reward_pool_reservation_failed'; end if;
 insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id)
  values(p_telegram_user_id,v_reward,'farm_daily_task_reward',p_action_id,p_action_id);
 return jsonb_build_object('ok',true,'action','daily_token_reward_claimed','rewardDay',v_day,'scheduleVersion',v_schedule.version,'level',v_level,'reward',v_reward);
end;
$$;

REVOKE ALL ON FUNCTION public.novara_farm_claim_daily_token_reward(bigint,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.novara_farm_claim_daily_token_reward(bigint,uuid) TO service_role;

commit;
