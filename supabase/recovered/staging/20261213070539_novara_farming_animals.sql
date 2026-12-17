-- Recovered historical Staging migration source for version 20261213070539.
-- Verbatim body from commit 580d577535fddba80815da4c12a9cf47f90e17a2
-- (2026-12-13T07:05:28Z), immediately preceding the recorded history version.
-- Archived for provenance only; do NOT apply as a new migration.

begin;

-- Original NOVARA animal yard. Animals produce inventory only; no token minting.
alter table public.novara_farm_inventory drop constraint if exists novara_farm_inventory_item_id_check;
alter table public.novara_farm_inventory add constraint novara_farm_inventory_item_id_check
 check (item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool'));

alter table public.novara_farm_market_listings drop constraint if exists novara_farm_market_listings_item_id_check;
alter table public.novara_farm_market_listings add constraint novara_farm_market_listings_item_id_check
 check (item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool'));

alter table public.novara_farm_token_ledger drop constraint if exists novara_farm_token_ledger_event_type_check;
alter table public.novara_farm_token_ledger add constraint novara_farm_token_ledger_event_type_check
 check (event_type in ('farm_harvest','farm_seed_purchase','farm_market_buy','farm_market_sale','farm_land_upgrade','farm_tool_purchase','farm_tool_repair','farm_animal_purchase'));

create table if not exists public.novara_farm_animals (
 id uuid primary key default gen_random_uuid(),
 telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
 animal_type text not null check (animal_type in ('chicken','cow','sheep')),
 last_fed_at timestamptz,
 product_ready_at timestamptz,
 created_at timestamptz not null default now(),
 constraint novara_farm_animals_feed_cycle_check check (
  (last_fed_at is null and product_ready_at is null) or
  (last_fed_at is not null and product_ready_at is not null and product_ready_at > last_fed_at)
 )
);
create index if not exists novara_farm_animals_player_idx on public.novara_farm_animals(telegram_user_id,created_at);
alter table public.novara_farm_animals enable row level security;
revoke all on public.novara_farm_animals from public,anon,authenticated;

-- Expand the existing player market allow-list for animal products.
do $market_allowlist$
declare v_def text; v_old text; v_new text;
begin
 v_old:=$q$p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate')$q$;
 v_new:=$q$p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool')$q$;
 v_def:=pg_get_functiondef('public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric)'::regprocedure);
 if position(v_old in v_def)=0 then raise exception 'Farm market allow-list not found; aborting safely'; end if;
 execute replace(v_def,v_old,v_new);
end;
$market_allowlist$;

create or replace function public.novara_farm_get_animal_state(p_telegram_user_id bigint)
returns jsonb language plpgsql security definer set search_path=''
as $animal_state$
declare v_now timestamptz:=clock_timestamp();
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 return jsonb_build_object('ok',true,'animals',coalesce((
  select jsonb_agg(jsonb_build_object(
   'id',a.id,'type',a.animal_type,'fedAt',a.last_fed_at,'readyAt',a.product_ready_at,
   'productReady',a.product_ready_at is not null and a.product_ready_at<=v_now,
   'needsFeed',a.last_fed_at is null,
   'product',case a.animal_type when 'chicken' then 'egg' when 'cow' then 'milk' else 'wool' end
  ) order by a.created_at,a.id) from public.novara_farm_animals a where a.telegram_user_id=p_telegram_user_id
 ),'[]'::jsonb),'maxAnimals',10);
end;
$animal_state$;

create or replace function public.novara_farm_animal_action(
 p_telegram_user_id bigint,p_action text,p_animal_type text,p_animal_id uuid,p_action_id uuid
) returns jsonb language plpgsql security definer set search_path=''
as $animal_action$
declare
 v_now timestamptz:=clock_timestamp(); v_level integer; v_cost numeric(24,8);
 v_balance numeric(24,8); v_count integer; v_animal public.novara_farm_animals%rowtype;
 v_feed_required integer; v_wheat integer; v_corn integer; v_remaining integer;
 v_product text; v_response jsonb; v_xp integer:=0;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
  or p_action not in ('buy','feed','collect') then
  return jsonb_build_object('ok',false,'code','invalid_animal_action');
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
 select public.novara_farm_level_from_xp(xp) into v_level from public.novara_farms
  where telegram_user_id=p_telegram_user_id for update;

 if p_action='buy' then
  if p_animal_type not in ('chicken','cow','sheep') then return jsonb_build_object('ok',false,'code','invalid_animal'); end if;
  if (p_animal_type='sheep' and v_level<7) or (p_animal_type='cow' and v_level<10) then
   return jsonb_build_object('ok',false,'code','animal_level_required','requiredLevel',case p_animal_type when 'sheep' then 7 else 10 end);
  end if;
  select count(*) into v_count from public.novara_farm_animals where telegram_user_id=p_telegram_user_id;
  if v_count>=10 then return jsonb_build_object('ok',false,'code','animal_yard_full','maxAnimals',10); end if;
  v_cost:=case p_animal_type when 'chicken' then 25 when 'sheep' then 75 else 100 end;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance
   from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
  insert into public.novara_farm_animals(telegram_user_id,animal_type)
   values(p_telegram_user_id,p_animal_type) returning id into p_animal_id;
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id)
   values(p_telegram_user_id,-v_cost,'farm_animal_purchase',p_action_id,p_animal_id);

 elsif p_action='feed' then
  if p_animal_id is null then return jsonb_build_object('ok',false,'code','animal_id_required'); end if;
  select * into v_animal from public.novara_farm_animals
   where id=p_animal_id and telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','animal_not_found'); end if;
  if v_animal.last_fed_at is not null then return jsonb_build_object('ok',false,'code','animal_already_fed','readyAt',v_animal.product_ready_at); end if;
  v_feed_required:=case v_animal.animal_type when 'chicken' then 1 when 'sheep' then 2 else 3 end;
  select coalesce(quantity,0) into v_wheat from public.novara_farm_inventory
   where telegram_user_id=p_telegram_user_id and item_id='wheat' for update;
  select coalesce(quantity,0) into v_corn from public.novara_farm_inventory
   where telegram_user_id=p_telegram_user_id and item_id='corn' for update;
  if coalesce(v_wheat,0)+coalesce(v_corn,0)<v_feed_required then
   return jsonb_build_object('ok',false,'code','insufficient_feed','required',v_feed_required,'available',coalesce(v_wheat,0)+coalesce(v_corn,0),'items',jsonb_build_array('wheat','corn'));
  end if;
  v_remaining:=v_feed_required;
  if coalesce(v_wheat,0)>0 then
   v_count:=least(v_remaining,v_wheat);
   update public.novara_farm_inventory set quantity=quantity-v_count where telegram_user_id=p_telegram_user_id and item_id='wheat';
   v_remaining:=v_remaining-v_count;
  end if;
  if v_remaining>0 then update public.novara_farm_inventory set quantity=quantity-v_remaining
   where telegram_user_id=p_telegram_user_id and item_id='corn'; end if;
  update public.novara_farm_animals set last_fed_at=v_now,product_ready_at=v_now+interval '24 hours'
   where id=p_animal_id and telegram_user_id=p_telegram_user_id;
  v_xp:=public.novara_farm_award_xp(p_telegram_user_id,1);

 else
  if p_animal_id is null then return jsonb_build_object('ok',false,'code','animal_id_required'); end if;
  select * into v_animal from public.novara_farm_animals
   where id=p_animal_id and telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','animal_not_found'); end if;
  if v_animal.product_ready_at is null or v_animal.product_ready_at>v_now then
   return jsonb_build_object('ok',false,'code','animal_product_not_ready','readyAt',v_animal.product_ready_at);
  end if;
  v_product:=case v_animal.animal_type when 'chicken' then 'egg' when 'cow' then 'milk' else 'wool' end;
  insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
   values(p_telegram_user_id,v_product,1)
   on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+1;
  update public.novara_farm_animals set last_fed_at=null,product_ready_at=null
   where id=p_animal_id and telegram_user_id=p_telegram_user_id;
  v_xp:=public.novara_farm_award_xp(p_telegram_user_id,1);
 end if;

 v_response:=jsonb_build_object('ok',true,'action',p_action,'animalType',p_animal_type,
  'animalId',p_animal_id,'xpAwarded',v_xp,'animals',public.novara_farm_get_animal_state(p_telegram_user_id)->'animals');
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
  values(p_action_id,p_telegram_user_id,'animal_'||p_action,v_response);
 return v_response;
end;
$animal_action$;

revoke all on function public.novara_farm_get_animal_state(bigint) from public,anon,authenticated;
revoke all on function public.novara_farm_animal_action(bigint,text,text,uuid,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_get_animal_state(bigint) to service_role;
grant execute on function public.novara_farm_animal_action(bigint,text,text,uuid,uuid) to service_role;

commit;
