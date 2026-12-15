-- Make delivery claim action UUIDs globally conflict-safe.
BEGIN;

CREATE OR REPLACE FUNCTION public.novara_farm_claim_delivery(p_telegram_user_id bigint, p_order_no integer, p_action_id uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_day date := (clock_timestamp() at time zone 'UTC')::date; v_task public.novara_farm_daily_deliveries%rowtype;
  v_response jsonb;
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
  if coalesce((select xp_awarded from public.novara_farm_xp_daily where telegram_user_id=p_telegram_user_id and xp_day=v_day),0)>=25 then return jsonb_build_object('ok',false,'code','xp_daily_cap_reached'); end if;
  update public.novara_farm_inventory set quantity=quantity-v_task.quantity
    where telegram_user_id=p_telegram_user_id and item_id=v_task.item_id and quantity>=v_task.quantity;
  if not found then return jsonb_build_object('ok',false,'code','delivery_items_missing','requiredItem',v_task.item_id,'requiredQuantity',v_task.quantity); end if;
  delete from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id=v_task.item_id and quantity=0;
  update public.novara_farm_daily_deliveries set completed_at=clock_timestamp()
    where telegram_user_id=p_telegram_user_id and task_day=v_day and order_no=p_order_no;
  perform public.novara_farm_award_xp(p_telegram_user_id,v_task.xp_reward);
  v_response:=jsonb_build_object('ok',true,'action','delivery_claimed','orderNo',p_order_no,
    'itemId',v_task.item_id,'quantity',v_task.quantity,'xpReward',v_task.xp_reward);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'delivery_claim',v_response);
  return v_response;
end;
$$;

REVOKE ALL ON FUNCTION public.novara_farm_claim_delivery(bigint,integer,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.novara_farm_claim_delivery(bigint,integer,uuid) TO service_role;

COMMIT;
