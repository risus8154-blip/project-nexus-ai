begin;

create table if not exists public.novara_farm_fruit_plots (
  telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
  plot_index smallint not null check (plot_index between 0 and 3),
  crop_id text check (crop_id in ('tomato','lemon','blueberry','orange','apple','banana')),
  planted_at timestamptz,
  watered_at timestamptz,
  next_harvest_at timestamptz,
  harvests_remaining smallint not null default 0 check (harvests_remaining between 0 and 5),
  primary key (telegram_user_id,plot_index),
  check (
    (crop_id is null and planted_at is null and watered_at is null and next_harvest_at is null and harvests_remaining=0)
    or
    (crop_id is not null and planted_at is not null and next_harvest_at is not null and harvests_remaining between 1 and 5)
  )
);
alter table public.novara_farm_fruit_plots enable row level security;
revoke all on public.novara_farm_fruit_plots from public,anon,authenticated;

-- Fruit seeds, harvested fruit and player-market listings use the same NOVARA item economy.
alter table public.novara_farm_seeds drop constraint if exists novara_farm_seeds_item_id_check;
alter table public.novara_farm_seeds add constraint novara_farm_seeds_item_id_check
 check(item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana'));
alter table public.novara_farm_inventory drop constraint if exists novara_farm_inventory_item_id_check;
alter table public.novara_farm_inventory add constraint novara_farm_inventory_item_id_check
 check(item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana'));
alter table public.novara_farm_market_listings drop constraint if exists novara_farm_market_listings_item_id_check;
alter table public.novara_farm_market_listings add constraint novara_farm_market_listings_item_id_check
 check(item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana'));

-- Include four dedicated fruit beds in the server-authoritative farm state.
do $migration$
declare v_def text; v_old text; v_new text;
begin
 v_def:=pg_get_functiondef('public.novara_farm_get_state(bigint)'::regprocedure);
 v_old:='v_market jsonb;';
 v_new:='v_market jsonb; v_fruit_plots jsonb;';
 if position(v_old in v_def)=0 then raise exception 'Farm state market declaration not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:=$q$return jsonb_build_object(
    'ok',true$q$;
 v_new:=$q$insert into public.novara_farm_fruit_plots(telegram_user_id,plot_index)
   select p_telegram_user_id,n from generate_series(0,3) n on conflict do nothing;
  select coalesce(jsonb_agg(jsonb_build_object(
    'plotIndex',plot_index,'cropId',crop_id,'plantedAt',planted_at,
    'watered',watered_at is not null,'nextHarvestAt',next_harvest_at,
    'harvestsRemaining',harvests_remaining
  ) order by plot_index),'[]'::jsonb)
   into v_fruit_plots from public.novara_farm_fruit_plots
   where telegram_user_id=p_telegram_user_id;
  return jsonb_build_object(
    'ok',true$q$;
 if position(v_old in v_def)=0 then raise exception 'Farm state JSON return point not found'; end if;
 v_def:=replace(v_def,v_old,v_new);
 v_old:=$q$'inventory',v_inventory,'market',v_market$q$;
 v_new:=$q$'inventory',v_inventory,'fruitPlots',v_fruit_plots,'market',v_market$q$;
 if position(v_old in v_def)=0 then raise exception 'Farm state inventory/market JSON fields not found'; end if;
 execute replace(v_def,v_old,v_new);
end;
$migration$;

create or replace function public.novara_farm_fruit_action(
 p_telegram_user_id bigint,p_action text,p_plot_index integer default null,
 p_crop_id text default null,p_action_id uuid default null
) returns jsonb language plpgsql security definer set search_path=''
as $fruit$
declare
 v_plot public.novara_farm_fruit_plots%rowtype;
 v_balance numeric(24,8); v_cost numeric(24,8); v_level integer; v_required_level integer;
 v_season text; v_count integer; v_response jsonb; v_now timestamptz:=clock_timestamp();
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
   or p_action not in ('buy_seed','plant','water','harvest') then
   return jsonb_build_object('ok',false,'code','invalid_fruit_action');
 end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
   where p.telegram_user_id=p_telegram_user_id and p.status='active'
    and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
   return jsonb_build_object('ok',false,'code','player_not_eligible');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
   select response into v_response from public.novara_farm_actions where action_id=p_action_id;
   return v_response||jsonb_build_object('duplicate',true);
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 insert into public.novara_farm_fruit_plots(telegram_user_id,plot_index)
   select p_telegram_user_id,n from generate_series(0,3) n on conflict do nothing;
 v_season:=public.novara_farm_get_season(v_now)->>'name';
 select public.novara_farm_level_from_xp(xp) into v_level from public.novara_farms where telegram_user_id=p_telegram_user_id for update;
 if p_action='buy_seed' then
   if p_crop_id not in ('tomato','lemon','blueberry','orange','apple','banana') then return jsonb_build_object('ok',false,'code','invalid_fruit'); end if;
   if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object('ok',false,'code','fruit_out_of_season','season',v_season); end if;
   v_required_level:=case p_crop_id when 'tomato' then 13 when 'lemon' then 20 when 'blueberry' then 25 when 'orange' then 30 when 'apple' then 35 when 'banana' then 40 end;
   if v_level < v_required_level then
     return jsonb_build_object('ok',false,'code','xp_level_required','requiredXpLevel',v_required_level,'currentXpLevel',v_level);
   end if;
   v_cost:=case p_crop_id when 'tomato' then 5 when 'lemon' then 8 when 'blueberry' then 10 when 'orange' then 12 when 'apple' then 15 when 'banana' then 18 end;
   select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance
     from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
   if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
   insert into public.novara_farm_seeds(telegram_user_id,item_id,quantity) values(p_telegram_user_id,p_crop_id,1)
    on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_seeds.quantity+1;
   insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
    values(p_telegram_user_id,-v_cost,'farm_seed_purchase',p_action_id);
 elsif p_action in ('plant','water','harvest') then
   if p_plot_index is null or p_plot_index not between 0 and 3 then return jsonb_build_object('ok',false,'code','invalid_fruit_plot'); end if;
   select * into v_plot from public.novara_farm_fruit_plots where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index for update;
   if not found then return jsonb_build_object('ok',false,'code','fruit_patch_not_found'); end if;
   if p_action='plant' then
     if p_crop_id not in ('tomato','lemon','blueberry','orange','apple','banana') or v_plot.crop_id is not null then
       return jsonb_build_object('ok',false,'code','fruit_plot_not_empty_or_invalid');
     end if;
     if not (v_season=any(public.novara_farm_crop_seasons(p_crop_id))) then return jsonb_build_object('ok',false,'code','fruit_out_of_season','season',v_season); end if;
     v_required_level:=case p_crop_id when 'tomato' then 13 when 'lemon' then 20 when 'blueberry' then 25 when 'orange' then 30 when 'apple' then 35 when 'banana' then 40 end;
     if v_level < v_required_level then
       return jsonb_build_object('ok',false,'code','xp_level_required','requiredXpLevel',v_required_level,'currentXpLevel',v_level);
     end if;
     update public.novara_farm_seeds set quantity=quantity-1
       where telegram_user_id=p_telegram_user_id and item_id=p_crop_id and quantity>0;
     if not found then return jsonb_build_object('ok',false,'code','fruit_seed_unavailable'); end if;
     v_count:=3+floor(random()*3)::integer;
     update public.novara_farm_fruit_plots set crop_id=p_crop_id,planted_at=v_now,watered_at=null,
       next_harvest_at=v_now+interval '24 seconds',harvests_remaining=v_count
       where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
   elsif p_action='water' then
     if v_plot.crop_id is null or v_plot.watered_at is not null then return jsonb_build_object('ok',false,'code','cannot_water_fruit'); end if;
     update public.novara_farm_fruit_plots set watered_at=v_now where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
   else
     if v_plot.crop_id is null or v_plot.watered_at is null or v_plot.next_harvest_at>v_now then
       return jsonb_build_object('ok',false,'code','fruit_not_ready');
     end if;
     insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
       values(p_telegram_user_id,v_plot.crop_id,1)
       on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+1;
     if v_plot.harvests_remaining>1 then
       update public.novara_farm_fruit_plots set harvests_remaining=harvests_remaining-1,
         next_harvest_at=v_now+interval '24 seconds'
         where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
     else
       update public.novara_farm_fruit_plots set crop_id=null,planted_at=null,watered_at=null,
         next_harvest_at=null,harvests_remaining=0
         where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
     end if;
   end if;
 end if;
 v_response:=public.novara_farm_get_state(p_telegram_user_id)||jsonb_build_object('ok',true,'action',p_action);
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
   values(p_action_id,p_telegram_user_id,'fruit_'||p_action,v_response);
 return v_response;
end;
$fruit$;

-- Extend the existing fixed-price shop and player market, preserving their token accounting.
do $migration$
declare v_def text; v_old text; v_new text; v_old_four text;
begin
 v_old:=$q$p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley')$q$;
 v_old_four:=$q$p_item_id not in ('sunflower','potato','carrot','wheat')$q$;
 v_new:=$q$p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana')$q$;

 v_def:=pg_get_functiondef('public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric)'::regprocedure);
 if position(v_old in v_def)>0 then v_def:=replace(v_def,v_old,v_new);
 elsif position(v_old_four in v_def)>0 then v_def:=replace(v_def,v_old_four,v_new);
 else raise exception 'Farm market item allow-list not found'; end if;
 execute v_def;

 v_def:=pg_get_functiondef('public.novara_farm_sell_crop(bigint,text,integer,uuid)'::regprocedure);
 if position(v_old in v_def)>0 then v_def:=replace(v_def,v_old,v_new);
 elsif position(v_old_four in v_def)>0 then v_def:=replace(v_def,v_old_four,v_new);
 else raise exception 'Farm shop item allow-list not found'; end if;

 v_old:=$q$v_price:=case p_item_id when 'sunflower' then 0.02 when 'potato' then 0.14 when 'rhubarb' then 0.24 when 'pumpkin' then 0.40 when 'zucchini' then 0.40 when 'carrot' then 0.80 when 'yam' then 0.80 when 'cabbage' then 1.50 when 'broccoli' then 1.50 when 'soybean' then 2.30 when 'beetroot' then 2.80 when 'pepper' then 3.00 when 'cauliflower' then 4.25 when 'parsnip' then 6.50 when 'eggplant' then 8.00 when 'corn' then 9.00 when 'onion' then 10.00 when 'radish' then 9.50 when 'wheat' then 7.00 when 'turnip' then 8.00 when 'kale' then 10.00 when 'artichoke' then 12.00 when 'barley' then 12.00 else 0 end;$q$;
 v_old_four:=$q$v_price:=case p_item_id when 'sunflower' then 0.02 when 'potato' then 0.14 when 'carrot' then 0.80 when 'wheat' then 7.00 else 0 end;$q$;
 v_new:=$q$v_price:=case p_item_id when 'sunflower' then 0.02 when 'potato' then 0.14 when 'rhubarb' then 0.24 when 'pumpkin' then 0.40 when 'zucchini' then 0.40 when 'carrot' then 0.80 when 'yam' then 0.80 when 'cabbage' then 1.50 when 'broccoli' then 1.50 when 'soybean' then 2.30 when 'beetroot' then 2.80 when 'pepper' then 3.00 when 'cauliflower' then 4.25 when 'parsnip' then 6.50 when 'eggplant' then 8.00 when 'corn' then 9.00 when 'onion' then 10.00 when 'radish' then 9.50 when 'wheat' then 7.00 when 'turnip' then 8.00 when 'kale' then 10.00 when 'artichoke' then 12.00 when 'barley' then 12.00 when 'tomato' then 2.00 when 'lemon' then 3.20 when 'blueberry' then 4.00 when 'orange' then 4.80 when 'apple' then 6.00 when 'banana' then 7.20 else 0 end;$q$;
 if position(v_old in v_def)>0 then v_def:=replace(v_def,v_old,v_new);
 elsif position(v_old_four in v_def)>0 then v_def:=replace(v_def,v_old_four,v_new);
 else raise exception 'Farm shop fixed-price map not found'; end if;
 execute v_def;
end;
$migration$;

revoke all on function public.novara_farm_fruit_action(bigint,text,integer,text,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_fruit_action(bigint,text,integer,text,uuid) to service_role;
commit;
