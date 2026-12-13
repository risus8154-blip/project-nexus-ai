begin;
create index if not exists novara_farm_actions_user_idx on public.novara_farm_actions(telegram_user_id,created_at desc);
create index if not exists novara_farm_market_seller_idx on public.novara_farm_market_listings(seller_user_id,status,created_at desc);
create index if not exists novara_farm_market_buyer_idx on public.novara_farm_market_listings(buyer_user_id,sold_at desc) where buyer_user_id is not null;
create index if not exists novara_farm_trades_buyer_idx on public.novara_farm_market_trades(buyer_user_id,created_at desc);
create index if not exists novara_farm_trades_seller_idx on public.novara_farm_market_trades(seller_user_id,created_at desc);

create or replace function public.novara_farm_get_state(p_telegram_user_id bigint)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_balance numeric(24,8); v_farm public.novara_farms%rowtype; v_plots jsonb; v_seeds jsonb; v_inventory jsonb; v_market jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
    select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
  ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
  insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
  insert into public.novara_farm_plots(telegram_user_id,plot_index)
    select p_telegram_user_id,n from generate_series(0,15) n on conflict do nothing;
  insert into public.novara_farm_seeds(telegram_user_id,item_id,quantity)
    values(p_telegram_user_id,'sunflower',2),(p_telegram_user_id,'wheat',2) on conflict do nothing;
  select * into v_farm from public.novara_farms where telegram_user_id=p_telegram_user_id;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
    into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  select coalesce(jsonb_agg(jsonb_build_object('plotIndex',plot_index,'cropId',crop_id,'plantedAt',planted_at,'watered',watered_at is not null) order by plot_index),'[]'::jsonb)
    into v_plots from public.novara_farm_plots where telegram_user_id=p_telegram_user_id;
  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb) into v_seeds from public.novara_farm_seeds where telegram_user_id=p_telegram_user_id;
  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb) into v_inventory from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'itemId',l.item_id,'quantity',l.quantity,'priceEach',l.price_each,'createdAt',l.created_at,'sellerName',coalesce(p.display_name,'NOVARA Farmer')) order by l.created_at desc),'[]'::jsonb)
    into v_market from public.novara_farm_market_listings l join public.novara_players p on p.telegram_user_id=l.seller_user_id
    where l.status='active' and l.expires_at>now();
  return jsonb_build_object('ok',true,'tokenBalance',v_balance,'tokens',v_balance,'xp',v_farm.xp,'plots',v_plots,'seeds',v_seeds,'inventory',v_inventory,'market',v_market);
end;
$$;

create or replace function public.novara_farm_market_action(
  p_telegram_user_id bigint,p_action text,p_action_id uuid,
  p_listing_id uuid default null,p_item_id text default null,
  p_quantity integer default null,p_price_each numeric default null
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_listing public.novara_farm_market_listings%rowtype; v_balance numeric; v_total numeric; v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
    or p_action not in ('list','buy','cancel') then return jsonb_build_object('ok',false,'code','invalid_market_action'); end if;
  if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
    return jsonb_build_object('ok',false,'code','player_not_eligible');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
  if p_action='list' then
    if p_item_id is null or p_item_id not in ('sunflower','wheat','potato','carrot','tomato')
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
    select * into v_listing from public.novara_farm_market_listings where id=p_listing_id and status='active' and expires_at>now() for update;
    if not found or v_listing.seller_user_id=p_telegram_user_id then return jsonb_build_object('ok',false,'code','listing_not_available'); end if;
    perform pg_catalog.pg_advisory_xact_lock(hashtextextended(least(p_telegram_user_id,v_listing.seller_user_id)::text||':'||greatest(p_telegram_user_id,v_listing.seller_user_id)::text,0));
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
revoke all on function public.novara_farm_get_state(bigint) from public,anon,authenticated;
revoke all on function public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric) from public,anon,authenticated;
grant execute on function public.novara_farm_get_state(bigint) to service_role;
grant execute on function public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric) to service_role;
commit;