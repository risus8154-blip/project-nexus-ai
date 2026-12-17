begin;

create or replace function public.novara_farm_get_state(p_telegram_user_id bigint)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_balance numeric(24,8);
  v_farm public.novara_farms%rowtype;
  v_plots jsonb;
  v_seeds jsonb;
  v_inventory jsonb;
  v_market jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
    select 1
    from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id
      and p.status='active'
      and p.declared_age_years between 18 and 120
      and p.age_attested_at is not null
      and b.revoked_at is null
  ) then
    return jsonb_build_object('ok',false,'code','player_not_eligible');
  end if;

  insert into public.novara_farms(telegram_user_id)
    values(p_telegram_user_id) on conflict do nothing;
  insert into public.novara_farm_plots(telegram_user_id,plot_index)
    select p_telegram_user_id,n from generate_series(0,15) n
    on conflict do nothing;

  insert into public.novara_farm_seeds(telegram_user_id,item_id,quantity)
    values(p_telegram_user_id,'sunflower',2),(p_telegram_user_id,'wheat',2)
    on conflict do nothing;

  select * into v_farm from public.novara_farms
    where telegram_user_id=p_telegram_user_id;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
    into v_balance
    from public.novara_token_ledger
    where beneficiary_user_id=p_telegram_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'plotIndex',plot_index,'cropId',crop_id,'plantedAt',planted_at,
    'watered',watered_at is not null
  ) order by plot_index),'[]'::jsonb)
    into v_plots
    from public.novara_farm_plots
    where telegram_user_id=p_telegram_user_id;

  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb)
    into v_seeds from public.novara_farm_seeds
    where telegram_user_id=p_telegram_user_id;
  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb)
    into v_inventory from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id',l.id,'itemId',l.item_id,'quantity',l.quantity,
    'priceEach',l.price_each,'createdAt',l.created_at,
    'sellerName',coalesce(p.display_name,'NOVARA Farmer'),
    'isMine',(l.seller_user_id=p_telegram_user_id)
  ) order by l.created_at desc),'[]'::jsonb)
    into v_market
    from public.novara_farm_market_listings l
    join public.novara_players p on p.telegram_user_id=l.seller_user_id
    where l.status='active' and l.expires_at>now();

  return jsonb_build_object(
    'ok',true,'tokenBalance',v_balance,'tokens',v_balance,
    'xp',v_farm.xp,'plots',v_plots,'seeds',v_seeds,
    'inventory',v_inventory,'market',v_market
  );
end;
$$;

revoke all on function public.novara_farm_get_state(bigint) from public,anon,authenticated;
grant execute on function public.novara_farm_get_state(bigint) to service_role;

commit;
