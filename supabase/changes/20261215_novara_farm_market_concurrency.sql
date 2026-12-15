-- Serialize marketplace action UUIDs globally and acquire buyer/seller locks before the listing row.
BEGIN;

CREATE OR REPLACE FUNCTION public.novara_farm_market_action(p_telegram_user_id bigint, p_action text, p_action_id uuid, p_listing_id uuid DEFAULT NULL::uuid, p_item_id text DEFAULT NULL::text, p_quantity integer DEFAULT NULL::integer, p_price_each numeric DEFAULT NULL::numeric) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO ''
    AS $$
declare v_listing public.novara_farm_market_listings%rowtype; v_seller_user_id bigint; v_balance numeric; v_total numeric; v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
    or p_action not in ('list','buy','cancel') then return jsonb_build_object('ok',false,'code','invalid_market_action'); end if;
  if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
    return jsonb_build_object('ok',false,'code','player_not_eligible');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  -- Serialize UUID use across accounts and market action types.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_action_id::text, 0));
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id) then
    return jsonb_build_object('ok',false,'code','action_id_conflict');
  end if;
  if p_action='list' then
    if p_item_id is null or p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool','animal_feed','silver_minnow','sunscale_perch','reed_carp','blueglass_trout','moonfin_koi')
      or p_quantity is null or p_quantity not between 1 and 10000
      or p_price_each is null or p_price_each<=0 or p_price_each>1000000000 then return jsonb_build_object('ok',false,'code','invalid_listing'); end if;
    update public.novara_farm_inventory set quantity=quantity-p_quantity
      where telegram_user_id=p_telegram_user_id and item_id=p_item_id and quantity>=p_quantity;
    if not found then return jsonb_build_object('ok',false,'code','item_unavailable'); end if;
    insert into public.novara_farm_market_listings(seller_user_id,item_id,quantity,price_each)
      values(p_telegram_user_id,p_item_id,p_quantity,p_price_each);
  elsif p_action='cancel' then
    select * into v_listing from public.novara_farm_market_listings where id=p_listing_id and status='active' for update;
    if not found or v_listing.seller_user_id<>p_telegram_user_id then return jsonb_build_object('ok',false,'code','listing_not_found'); end if;
    update public.novara_farm_market_listings set status='cancelled' where id=p_listing_id;
    insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,v_listing.item_id,v_listing.quantity)
      on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+v_listing.quantity;
  else
    -- Read immutable seller identity first, then acquire both player locks in
    -- deterministic order before locking the listing row. This avoids the
    -- buyer(listing -> seller-lock) / seller(cancel-lock -> listing) deadlock.
    select seller_user_id into v_seller_user_id
      from public.novara_farm_market_listings
     where id=p_listing_id and status='active' and expires_at>now();
    if not found or v_seller_user_id=p_telegram_user_id then
      return jsonb_build_object('ok',false,'code','listing_not_available');
    end if;
    perform pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended(
        least(p_telegram_user_id,v_seller_user_id)::text||':'||
        greatest(p_telegram_user_id,v_seller_user_id)::text,0
      )
    );
    select * into v_listing from public.novara_farm_market_listings
     where id=p_listing_id and status='active' and expires_at>now() for update;
    if not found or v_listing.seller_user_id=p_telegram_user_id then
      return jsonb_build_object('ok',false,'code','listing_not_available');
    end if;
    v_total:=v_listing.price_each*v_listing.quantity;
    select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
      into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
    if v_balance<v_total then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
    update public.novara_farm_market_listings set status='sold',buyer_user_id=p_telegram_user_id,sold_at=now() where id=p_listing_id and status='active';
    if not found then return jsonb_build_object('ok',false,'code','listing_already_sold'); end if;
    insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,v_listing.item_id,v_listing.quantity)
      on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+v_listing.quantity;
    insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,reference_id,idempotency_key)
      values(p_telegram_user_id,-v_total,'farm_market_buy',p_listing_id,p_action_id),
            (v_listing.seller_user_id,v_total,'farm_market_sale',p_listing_id,gen_random_uuid());
    insert into public.novara_farm_market_trades(listing_id,buyer_user_id,seller_user_id,item_id,quantity,total_price)
      values(p_listing_id,p_telegram_user_id,v_listing.seller_user_id,v_listing.item_id,v_listing.quantity,v_total);
  end if;
  v_response:=public.novara_farm_get_state(p_telegram_user_id)||jsonb_build_object('ok',true,'action',p_action);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'market_'||p_action,v_response);
  return v_response;
end;
$$;

REVOKE ALL ON FUNCTION public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric) TO service_role;

COMMIT;
