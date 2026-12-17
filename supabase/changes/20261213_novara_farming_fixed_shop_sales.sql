begin;
do $$
declare
  v_definition text;
  v_old_reward text := 'v_reward:=least(v_harvest*2,greatest(0,v_pool-v_used));';
  v_new_reward text := 'v_reward:=0; -- Crop harvest stores produce; tokens are paid only when the player sells it.';
begin
  v_definition:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
  if position(v_old_reward in v_definition)=0 then raise exception 'Expected automatic harvest token reward not found; refusing to alter reward flow.'; end if;
  execute replace(v_definition,v_old_reward,v_new_reward);
end;
$$;

create or replace function public.novara_farm_sell_crop(
  p_telegram_user_id bigint,p_item_id text,p_quantity integer,p_action_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  v_price numeric(24,8);
  v_total numeric(24,8);
  v_available integer;
  v_pool numeric(24,8);
  v_used numeric(24,8);
  v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
    or p_item_id not in ('sunflower','potato','carrot','wheat')
    or p_quantity is null or p_quantity not between 1 and 10000 then
    return jsonb_build_object('ok',false,'code','invalid_farming_sale');
  end if;
  if not exists(
    select 1 from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
  ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response||jsonb_build_object('duplicate',true);
  end if;

  v_price:=case p_item_id when 'sunflower' then 0.02 when 'potato' then 0.14 when 'carrot' then 0.80 when 'wheat' then 7.00 else 0 end;
  v_total:=v_price*p_quantity;

  select quantity into v_available from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id=p_item_id for update;
  if not found or v_available<p_quantity then
    return jsonb_build_object('ok',false,'code','insufficient_crop_inventory');
  end if;

  select game_pool,pool_used into v_pool,v_used from public.novara_game_economy where id=1 for update;
  if v_pool is null or v_total>greatest(0,v_pool-v_used) then
    return jsonb_build_object('ok',false,'code','shop_token_pool_unavailable');
  end if;

  update public.novara_farm_inventory set quantity=quantity-p_quantity
    where telegram_user_id=p_telegram_user_id and item_id=p_item_id;
  update public.novara_game_economy set pool_used=pool_used+v_total,updated_at=clock_timestamp() where id=1;
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
    values(p_telegram_user_id,v_total,'farm_market_sale',p_action_id);

  v_response:=public.novara_farm_get_state(p_telegram_user_id)
    ||jsonb_build_object('ok',true,'action','sell_crop','itemId',p_item_id,'quantity',p_quantity,'unitPrice',v_price,'tokensEarned',v_total);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'sell_crop',v_response);
  return v_response;
end;
$$;
revoke all on function public.novara_farm_sell_crop(bigint,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_sell_crop(bigint,text,integer,uuid) to service_role;
commit;
