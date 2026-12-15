begin;

-- Cooking outputs are inventory goods, never a second currency.
alter table public.novara_farm_inventory drop constraint if exists novara_farm_inventory_item_id_check;
alter table public.novara_farm_inventory add constraint novara_farm_inventory_item_id_check
 check (item_id in (
 'sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley',
 'tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool','animal_feed',
 'vegetable_stew','fruit_salad','farmhouse_omelette'
 ));

create table if not exists public.novara_farm_cook_actions (
 action_id uuid primary key,
 telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
 response jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.novara_farm_cook_actions enable row level security;
revoke all on public.novara_farm_cook_actions from public,anon,authenticated;

create or replace function public.novara_farm_cook(
 p_telegram_user_id bigint,p_recipe_id text,p_quantity integer,p_action_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $cook$
declare
 v_level integer;
 v_recipe jsonb;
 v_ingredient record;
 v_response jsonb;
 v_name text;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
   or p_quantity is null or p_quantity not between 1 and 5
   or p_recipe_id is null or p_recipe_id not in ('vegetable_stew','fruit_salad','farmhouse_omelette') then
  return jsonb_build_object('ok',false,'code','invalid_cooking_action');
 end if;
 if not exists(
  select 1 from public.novara_players p
  join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null
   and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 -- Serialize a globally unique action key even when two different players reuse it.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_action_id::text,0));
 if exists(select 1 from public.novara_farm_cook_actions where action_id=p_action_id) then
  if exists(select 1 from public.novara_farm_cook_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
   select response into v_response from public.novara_farm_cook_actions where action_id=p_action_id;
   return v_response||jsonb_build_object('duplicate',true);
  end if;
  return jsonb_build_object('ok',false,'code','action_id_conflict');
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select public.novara_farm_level_from_xp(xp) into v_level
  from public.novara_farms where telegram_user_id=p_telegram_user_id for update;

 v_recipe:=case p_recipe_id
  when 'vegetable_stew' then jsonb_build_object('level',3,'name','Vegetable Stew','ingredients',jsonb_build_object('potato',2,'carrot',1,'tomato',1))
  when 'fruit_salad' then jsonb_build_object('level',5,'name','Orchard Fruit Salad','ingredients',jsonb_build_object('apple',1,'banana',1,'orange',1))
  else jsonb_build_object('level',7,'name','Farmhouse Omelette','ingredients',jsonb_build_object('egg',2,'tomato',1,'onion',1))
 end;
 if v_level<(v_recipe->>'level')::integer then
  return jsonb_build_object('ok',false,'code','recipe_level_required','requiredLevel',(v_recipe->>'level')::integer);
 end if;

 -- Lock and validate every ingredient before changing any quantity.
 for v_ingredient in select key as item_id,value::integer*p_quantity as required
  from jsonb_each_text(v_recipe->'ingredients') order by key
 loop
  perform 1 from public.novara_farm_inventory
   where telegram_user_id=p_telegram_user_id and item_id=v_ingredient.item_id for update;
  if coalesce((select quantity from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id=v_ingredient.item_id),0)<v_ingredient.required then
   return jsonb_build_object('ok',false,'code','insufficient_ingredients',
    'itemId',v_ingredient.item_id,'required',v_ingredient.required);
  end if;
 end loop;
 for v_ingredient in select key as item_id,value::integer*p_quantity as required
  from jsonb_each_text(v_recipe->'ingredients')
 loop
  update public.novara_farm_inventory set quantity=quantity-v_ingredient.required
   where telegram_user_id=p_telegram_user_id and item_id=v_ingredient.item_id;
 end loop;
 delete from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and quantity=0;

 insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
  values(p_telegram_user_id,p_recipe_id,p_quantity)
  on conflict(telegram_user_id,item_id) do update
   set quantity=public.novara_farm_inventory.quantity+excluded.quantity;

 v_name:=v_recipe->>'name';
 v_response:=jsonb_build_object('ok',true,'action','cooked','recipeId',p_recipe_id,
  'recipeName',v_name,'quantity',p_quantity,'ingredients',v_recipe->'ingredients');
 insert into public.novara_farm_cook_actions(action_id,telegram_user_id,response)
  values(p_action_id,p_telegram_user_id,v_response);
 return v_response;
end;
$cook$;

revoke all on function public.novara_farm_cook(bigint,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_cook(bigint,text,integer,uuid) to service_role;
commit;
