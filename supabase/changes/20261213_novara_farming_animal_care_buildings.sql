begin;
alter table public.novara_farm_animals add column if not exists disease_code text check(disease_code is null or disease_code in ('seasonal_fever')),add column if not exists disease_started_at timestamptz,add column if not exists last_treated_at timestamptz,add column if not exists last_health_check_on date not null default current_date;
create table if not exists public.novara_farm_buildings(telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,building_id text not null check(building_id in ('feed_mill','vet_clinic','poultry_coop','dairy_shed','wool_loft')),level integer not null default 1 check(level between 1 and 3),updated_at timestamptz not null default now(),primary key(telegram_user_id,building_id));
alter table public.novara_farm_buildings enable row level security; revoke all on public.novara_farm_buildings from public,anon,authenticated;
alter table public.novara_farm_inventory drop constraint if exists novara_farm_inventory_item_id_check;
alter table public.novara_farm_inventory add constraint novara_farm_inventory_item_id_check check(item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool','animal_feed'));
alter table public.novara_farm_market_listings drop constraint if exists novara_farm_market_listings_item_id_check;
alter table public.novara_farm_market_listings add constraint novara_farm_market_listings_item_id_check check(item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool','animal_feed'));
alter table public.novara_farm_token_ledger drop constraint if exists novara_farm_token_ledger_event_type_check;
alter table public.novara_farm_token_ledger add constraint novara_farm_token_ledger_event_type_check check(event_type = any(array['farm_harvest','farm_seed_purchase','farm_market_buy','farm_market_sale','farm_land_upgrade','farm_tool_purchase','farm_tool_repair','farm_animal_purchase','farm_animal_breeding','farm_barn_upgrade','farm_vet_treatment','farm_building_upgrade']::text[]));
CREATE OR REPLACE FUNCTION public.novara_farm_get_animal_state(p_telegram_user_id bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_now timestamptz:=clock_timestamp(); v_barn integer; v_buildings jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 insert into public.novara_farm_barns(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select level into v_barn from public.novara_farm_barns where telegram_user_id=p_telegram_user_id;
 update public.novara_farm_animals a set disease_code=case when (('x'||substr(md5(a.telegram_user_id::text||':'||a.id::text||':'||current_date::text),1,3))::bit(12)::int)<62 then 'seasonal_fever' else null end,disease_started_at=case when (('x'||substr(md5(a.telegram_user_id::text||':'||a.id::text||':'||current_date::text),1,3))::bit(12)::int)<62 then v_now else null end,last_health_check_on=current_date where a.telegram_user_id=p_telegram_user_id and a.last_health_check_on<current_date and a.mature_at<=v_now and a.disease_code is null;
 select coalesce(jsonb_object_agg(building_id,jsonb_build_object('level',level,'updatedAt',updated_at)),'{}'::jsonb) into v_buildings from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id;
 return jsonb_build_object('ok',true,'animals',coalesce((
  select jsonb_agg(jsonb_build_object(
   'id',a.id,'type',a.animal_type,'sex',a.sex,'matureAt',a.mature_at,
   'mature',a.mature_at<=v_now,'motherId',a.mother_id,'fatherId',a.father_id,
   'breedReadyAt',a.breeding_ready_at,'disease',a.disease_code,'sick',a.disease_code is not null,'lastTreatedAt',a.last_treated_at,
   'fedAt',a.last_fed_at,'readyAt',a.product_ready_at,
   'productReady',a.product_ready_at is not null and a.product_ready_at<=v_now,
   'needsFeed',a.last_fed_at is null and a.mature_at<=v_now,
   'product',case a.animal_type when 'chicken' then 'egg' when 'cow' then 'milk' else 'wool' end
  ) order by a.created_at,a.id) from public.novara_farm_animals a where a.telegram_user_id=p_telegram_user_id
 ),'[]'::jsonb),'barnLevel',v_barn,'maxAnimals',10+(v_barn-1)*5,'buildings',v_buildings);
end;
$function$;

CREATE OR REPLACE FUNCTION public.novara_farm_animal_action(p_telegram_user_id bigint, p_action text, p_animal_type text, p_animal_id uuid, p_action_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 v_now timestamptz:=clock_timestamp(); v_level integer; v_cost numeric(24,8);
 v_balance numeric(24,8); v_count integer; v_animal public.novara_farm_animals%rowtype;
 v_feed_required integer; v_sunflower integer; v_wheat integer; v_corn integer; v_remaining integer;
 v_product text; v_response jsonb; v_xp integer:=0; v_barn_level integer; v_capacity integer; v_feed integer; v_building_level integer; v_vet_cost numeric;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
  or p_action not in ('buy','feed','collect','treat') then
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
  insert into public.novara_farm_barns(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
  select level into v_barn_level from public.novara_farm_barns where telegram_user_id=p_telegram_user_id for update;
  v_capacity:=10+((v_barn_level-1)*5);
  select count(*) into v_count from public.novara_farm_animals where telegram_user_id=p_telegram_user_id;
  if v_count>=v_capacity then return jsonb_build_object('ok',false,'code','animal_yard_full','maxAnimals',v_capacity); end if;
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
  if v_animal.mature_at>v_now then return jsonb_build_object('ok',false,'code','animal_not_mature','matureAt',v_animal.mature_at); end if;
  if v_animal.disease_code is not null then return jsonb_build_object('ok',false,'code','animal_needs_treatment','disease',v_animal.disease_code); end if;
  if v_animal.last_fed_at is not null then return jsonb_build_object('ok',false,'code','animal_already_fed','readyAt',v_animal.product_ready_at); end if;
  v_feed_required:=case v_animal.animal_type when 'chicken' then 1 when 'sheep' then 2 else 3 end;
  select coalesce(quantity,0) into v_feed from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='animal_feed' for update;
  if coalesce(v_feed,0)>=v_feed_required then update public.novara_farm_inventory set quantity=quantity-v_feed_required where telegram_user_id=p_telegram_user_id and item_id='animal_feed';
  elsif v_animal.animal_type='chicken' then
   select coalesce(quantity,0) into v_sunflower from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id='sunflower' for update;
   if coalesce(v_sunflower,0)<1 then
    return jsonb_build_object('ok',false,'code','insufficient_feed','required',1,'available',coalesce(v_sunflower,0),'items',jsonb_build_array('sunflower'));
   end if;
   update public.novara_farm_inventory set quantity=quantity-1
    where telegram_user_id=p_telegram_user_id and item_id='sunflower';
  else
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
  end if;
  select coalesce(level,0) into v_building_level from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id and building_id=case v_animal.animal_type when 'chicken' then 'poultry_coop' when 'cow' then 'dairy_shed' else 'wool_loft' end;
  update public.novara_farm_animals set last_fed_at=v_now,product_ready_at=v_now+case coalesce(v_building_level,0) when 1 then interval '18 hours' when 2 then interval '12 hours' when 3 then interval '8 hours' else interval '24 hours' end where id=p_animal_id and telegram_user_id=p_telegram_user_id;
  v_xp:=public.novara_farm_award_xp(p_telegram_user_id,1);

 elsif p_action='collect' then
  if p_animal_id is null then return jsonb_build_object('ok',false,'code','animal_id_required'); end if;
  select * into v_animal from public.novara_farm_animals where id=p_animal_id and telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','animal_not_found'); end if;
  if v_animal.disease_code is not null then return jsonb_build_object('ok',false,'code','animal_needs_treatment','disease',v_animal.disease_code); end if;
  if v_animal.product_ready_at is null or v_animal.product_ready_at>v_now then return jsonb_build_object('ok',false,'code','animal_product_not_ready','readyAt',v_animal.product_ready_at); end if;
  v_product:=case v_animal.animal_type when 'chicken' then 'egg' when 'cow' then 'milk' else 'wool' end;
  insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,v_product,1) on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+1;
  update public.novara_farm_animals set last_fed_at=null,product_ready_at=null where id=p_animal_id and telegram_user_id=p_telegram_user_id;
  v_xp:=public.novara_farm_award_xp(p_telegram_user_id,1);
 else
  if p_animal_id is null then return jsonb_build_object('ok',false,'code','animal_id_required'); end if;
  select * into v_animal from public.novara_farm_animals where id=p_animal_id and telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','animal_not_found'); end if;
  if v_animal.disease_code is null then return jsonb_build_object('ok',false,'code','animal_not_sick'); end if;
  select coalesce(level,0) into v_building_level from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id and building_id='vet_clinic';
  v_vet_cost:=case when coalesce(v_building_level,0)>0 then 25 else 50 end;
  select coalesce(quantity,0) into v_feed from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='fiber' for update;
  if coalesce(v_feed,0)<1 then return jsonb_build_object('ok',false,'code','vet_supplies_required','item','fiber','required',1); end if;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_vet_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens','required',v_vet_cost); end if;
  update public.novara_farm_inventory set quantity=quantity-1 where telegram_user_id=p_telegram_user_id and item_id='fiber';
  update public.novara_farm_animals set disease_code=null,disease_started_at=null,last_treated_at=v_now where id=p_animal_id and telegram_user_id=p_telegram_user_id;
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id) values(p_telegram_user_id,-v_vet_cost,'farm_vet_treatment',p_action_id,p_animal_id);

 end if;

 v_response:=jsonb_build_object('ok',true,'action',p_action,'animalType',p_animal_type,
  'animalId',p_animal_id,'xpAwarded',v_xp,'animals',public.novara_farm_get_animal_state(p_telegram_user_id)->'animals');
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
  values(p_action_id,p_telegram_user_id,'animal_'||p_action,v_response);
 return v_response;
end;
$function$;

create or replace function public.novara_farm_produce_animal_feed(p_telegram_user_id bigint,p_batches integer,p_action_id uuid) returns jsonb language plpgsql security definer set search_path='' as $feed$
declare v_level integer; v_wheat integer; v_corn integer; v_response jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null or p_batches is null or p_batches<1 or p_batches>20 then return jsonb_build_object('ok',false,'code','invalid_feed_production'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id) where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then select response into v_response from public.novara_farm_actions where action_id=p_action_id; return v_response||jsonb_build_object('duplicate',true); end if;
 select level into v_level from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id and building_id='feed_mill' for update;
 if coalesce(v_level,0)<1 then return jsonb_build_object('ok',false,'code','feed_mill_required'); end if;
 select coalesce(quantity,0) into v_wheat from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='wheat' for update;
 select coalesce(quantity,0) into v_corn from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='corn' for update;
 if coalesce(v_wheat,0)<2*p_batches or coalesce(v_corn,0)<p_batches then return jsonb_build_object('ok',false,'code','feed_ingredients_required','wheatRequired',2*p_batches,'cornRequired',p_batches); end if;
 update public.novara_farm_inventory set quantity=quantity-2*p_batches where telegram_user_id=p_telegram_user_id and item_id='wheat';
 update public.novara_farm_inventory set quantity=quantity-p_batches where telegram_user_id=p_telegram_user_id and item_id='corn';
 insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,'animal_feed',3*p_batches) on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
 v_response:=jsonb_build_object('ok',true,'batches',p_batches,'feedProduced',3*p_batches,'wheatUsed',2*p_batches,'cornUsed',p_batches);
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response) values(p_action_id,p_telegram_user_id,'animal_feed_produce',v_response); return v_response;
end;$feed$;
create or replace function public.novara_farm_upgrade_building(p_telegram_user_id bigint,p_building_id text,p_action_id uuid) returns jsonb language plpgsql security definer set search_path='' as $building$
declare v_level integer; v_xp_level integer; v_cost numeric; v_required integer; v_balance numeric(24,8); v_response jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null or p_building_id not in ('feed_mill','vet_clinic','poultry_coop','dairy_shed','wool_loft') then return jsonb_build_object('ok',false,'code','invalid_building_upgrade'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id) where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then select response into v_response from public.novara_farm_actions where action_id=p_action_id; return v_response||jsonb_build_object('duplicate',true); end if;
 select coalesce(level,0) into v_level from public.novara_farm_buildings where telegram_user_id=p_telegram_user_id and building_id=p_building_id for update; v_level:=coalesce(v_level,0);
 if v_level>=3 then return jsonb_build_object('ok',false,'code','building_max_level'); end if;
 v_required:=case v_level+1 when 1 then 12 when 2 then 25 else 40 end; v_cost:=case v_level+1 when 1 then 400 when 2 then 1200 else 3000 end;
 select public.novara_farm_level_from_xp(xp) into v_xp_level from public.novara_farms where telegram_user_id=p_telegram_user_id for update;
 if coalesce(v_xp_level,1)<v_required then return jsonb_build_object('ok',false,'code','building_xp_required','requiredLevel',v_required); end if;
 select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
 if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens','required',v_cost); end if;
 insert into public.novara_farm_buildings(telegram_user_id,building_id,level) values(p_telegram_user_id,p_building_id,1) on conflict(telegram_user_id,building_id) do update set level=public.novara_farm_buildings.level+1,updated_at=clock_timestamp();
 insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id) values(p_telegram_user_id,-v_cost,'farm_building_upgrade',p_action_id,null);
 v_response:=jsonb_build_object('ok',true,'buildingId',p_building_id,'level',v_level+1,'cost',v_cost,'requiredXpLevel',v_required);
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response) values(p_action_id,p_telegram_user_id,'building_upgrade',v_response); return v_response;
end;$building$;
revoke all on function public.novara_farm_produce_animal_feed(bigint,integer,uuid) from public,anon,authenticated;
revoke all on function public.novara_farm_upgrade_building(bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_produce_animal_feed(bigint,integer,uuid) to service_role;
grant execute on function public.novara_farm_upgrade_building(bigint,text,uuid) to service_role;
commit;