-- Recovered historical source for Staging migration 20261215171558.
-- Source: supabase/bootstrap/novara_farming_xp_cap_claim_completion.sql
-- on integration/novara-farming-main at commit 10abcd66d82de052ef8bbda06e362a6f4da4f4fa.
-- This file is retained for source-history reconciliation; it is NOT a new
-- migration to apply to Staging or Production.
--
-- Staging-only forward migration; applied as Supabase migration 20261215171558.
-- Keep this patch aligned with the canonical novara_staging_schema.sql bootstrap.

ALTER TABLE public.novara_farm_daily_chore_claims
  DROP CONSTRAINT IF EXISTS novara_farm_daily_chore_claims_xp_awarded_check;
ALTER TABLE public.novara_farm_daily_chore_claims
  ADD CONSTRAINT novara_farm_daily_chore_claims_xp_awarded_check
  CHECK (xp_awarded >= 0 AND xp_awarded <= 2);

CREATE OR REPLACE FUNCTION public.novara_farm_claim_chore(p_telegram_user_id bigint, p_chore_id text, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare
  v_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_count integer;
  v_xp integer := 1;
  v_awarded integer := 0;
  v_response jsonb;
  v_existing_chore text;
  v_existing_xp smallint;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_chore_id not in ('plant','water','harvest') or p_action_id is null
    or not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
      where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120
        and p.age_attested_at is not null and b.revoked_at is null)
  then return jsonb_build_object('ok',false,'code','invalid_chore_claim'); end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  -- Serialize action IDs across players so concurrent cross-account reuse
  -- returns a controlled conflict instead of a unique-constraint exception.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_action_id::text, 0));

  -- Return the original committed result for an exact retry. Check both
  -- idempotency tables before attempting inserts with their unique action_id.
  select response into v_response
    from public.novara_farm_actions
   where action_id=p_action_id and telegram_user_id=p_telegram_user_id;
  if found then
    return v_response || jsonb_build_object('duplicate',true);
  end if;

  select chore_id,xp_awarded into v_existing_chore,v_existing_xp
    from public.novara_farm_daily_chore_claims
   where action_id=p_action_id and telegram_user_id=p_telegram_user_id;
  if found then
    return jsonb_build_object('ok',true,'duplicate',true,'action','chore_claimed',
      'choreId',v_existing_chore,'xpReward',v_existing_xp);
  end if;

  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id)
     or exists(select 1 from public.novara_farm_daily_chore_claims where action_id=p_action_id) then
    return jsonb_build_object('ok',false,'code','action_id_conflict');
  end if;

  select count(*) into v_count from public.novara_farm_actions
    where telegram_user_id=p_telegram_user_id and action_type=p_chore_id
      and created_at >= (v_day::timestamp at time zone 'UTC') and created_at < ((v_day+1)::timestamp at time zone 'UTC');
  if v_count<1 then return jsonb_build_object('ok',false,'code','chore_not_complete'); end if;
  insert into public.novara_farm_daily_chore_claims(telegram_user_id,task_day,chore_id,action_id,xp_awarded)
    values(p_telegram_user_id,v_day,p_chore_id,p_action_id,0)
    on conflict(telegram_user_id,task_day,chore_id) do nothing;
  if not found then return jsonb_build_object('ok',false,'code','chore_already_claimed'); end if;

  v_awarded:=public.novara_farm_award_xp(p_telegram_user_id,v_xp);
  update public.novara_farm_daily_chore_claims set xp_awarded=v_awarded
    where telegram_user_id=p_telegram_user_id and task_day=v_day and chore_id=p_chore_id;
  v_response:=jsonb_build_object('ok',true,'action','chore_claimed','choreId',p_chore_id,
    'xpReward',v_awarded,'xpRequested',v_xp);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'chore_claim',v_response);
  return v_response;
end;
$$;


CREATE OR REPLACE FUNCTION public.novara_farm_claim_delivery(p_telegram_user_id bigint, p_order_no integer, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_day date := (clock_timestamp() at time zone 'UTC')::date; v_task public.novara_farm_daily_deliveries%rowtype;
  v_response jsonb;
  v_awarded integer := 0;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_order_no not between 1 and 6 or p_action_id is null
    or not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
      where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120
        and p.age_attested_at is not null and b.revoked_at is null)
  then return jsonb_build_object('ok',false,'code','invalid_delivery_claim'); end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  -- Serialize UUID reuse across accounts before reading or mutating a delivery.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_action_id::text, 0));
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id) then
    return jsonb_build_object('ok',false,'code','action_id_conflict');
  end if;
  select * into v_task from public.novara_farm_daily_deliveries
    where telegram_user_id=p_telegram_user_id and task_day=v_day and order_no=p_order_no for update;
  if not found then return jsonb_build_object('ok',false,'code','delivery_not_found'); end if;
  if v_task.quantity<>1 then return jsonb_build_object('ok',false,'code','delivery_board_refresh_required'); end if;
  if v_task.completed_at is not null then return jsonb_build_object('ok',false,'code','delivery_already_claimed'); end if;
  update public.novara_farm_inventory set quantity=quantity-v_task.quantity
    where telegram_user_id=p_telegram_user_id and item_id=v_task.item_id and quantity>=v_task.quantity;
  if not found then return jsonb_build_object('ok',false,'code','delivery_items_missing','requiredItem',v_task.item_id,'requiredQuantity',v_task.quantity); end if;
  delete from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id=v_task.item_id and quantity=0;
  update public.novara_farm_daily_deliveries set completed_at=clock_timestamp()
    where telegram_user_id=p_telegram_user_id and task_day=v_day and order_no=p_order_no;
  v_awarded:=public.novara_farm_award_xp(p_telegram_user_id,v_task.xp_reward);
  v_response:=jsonb_build_object('ok',true,'action','delivery_claimed','orderNo',p_order_no,
    'itemId',v_task.item_id,'quantity',v_task.quantity,'xpReward',v_awarded,'xpRequested',v_task.xp_reward);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'delivery_claim',v_response);
  return v_response;
end;
$$;
