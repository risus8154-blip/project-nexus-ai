-- Recovered historical Staging migration source for version 20261213065935.
-- Verbatim SQL body from commit 629d30189910ff606992f57be4823cf84144595c
-- (2026-12-13T06:58:24Z), preceding the recorded history version.
-- Archived for provenance and disposable replay only; do NOT apply to shared databases.

begin;

-- Gathering resources and crafted goods remain ordinary NOVARA farm inventory items.
alter table public.novara_farm_inventory drop constraint if exists novara_farm_inventory_item_id_check;
alter table public.novara_farm_inventory add constraint novara_farm_inventory_item_id_check
 check (item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate'));

alter table public.novara_farm_market_listings drop constraint if exists novara_farm_market_listings_item_id_check;
alter table public.novara_farm_market_listings add constraint novara_farm_market_listings_item_id_check
 check (item_id in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate'));

create table if not exists public.novara_farm_tools (
 telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
 tool_id text not null check (tool_id in ('axe','pickaxe','sickle')),
 durability smallint not null default 20 check (durability between 0 and 20),
 purchased_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 primary key (telegram_user_id,tool_id)
);
create table if not exists public.novara_farm_gathering_daily (
 telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
 resource_id text not null check (resource_id in ('wood','stone','fiber')),
 gather_day date not null,
 gather_count smallint not null default 0 check (gather_count between 0 and 5),
 primary key (telegram_user_id,resource_id,gather_day)
);
alter table public.novara_farm_tools enable row level security;
alter table public.novara_farm_gathering_daily enable row level security;
revoke all on public.novara_farm_tools,public.novara_farm_gathering_daily from public,anon,authenticated;

alter table public.novara_farm_token_ledger
 drop constraint if exists novara_farm_token_ledger_event_type_check;
alter table public.novara_farm_token_ledger
 add constraint novara_farm_token_ledger_event_type_check
 check (event_type in ('farm_harvest','farm_seed_purchase','farm_market_buy','farm_market_sale','farm_land_upgrade','farm_tool_purchase','farm_tool_repair'));

-- Make the resource and crafted-item catalogue tradable through the existing player market.
do $migration$
declare v_def text; v_old text; v_new text;
begin
 v_old:=$q$p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana')$q$;
 v_new:=$q$p_item_id not in ('sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley','tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate')$q$;
 v_def:=pg_get_functiondef('public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric)'::regprocedure);
 if position(v_old in v_def)=0 then raise exception 'Farm market item allow-list not found; aborting safely'; end if;
 execute replace(v_def,v_old,v_new);
end;
$migration$;

create or replace function public.novara_farm_get_workshop_state(p_telegram_user_id bigint)
returns jsonb language plpgsql security definer set search_path=''
as $workshop_state$
declare v_day date := (clock_timestamp() at time zone 'UTC')::date;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p
  join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 return jsonb_build_object(
  'ok',true,
  'gathering',jsonb_build_object(
   'tools',coalesce((select jsonb_agg(jsonb_build_object('toolId',tool_id,'durability',durability,'maxDurability',20) order by tool_id)
     from public.novara_farm_tools where telegram_user_id=p_telegram_user_id),'[]'::jsonb),
   'daily',jsonb_build_object(
    'wood',coalesce((select gather_count from public.novara_farm_gathering_daily where telegram_user_id=p_telegram_user_id and resource_id='wood' and gather_day=v_day),0),
    'stone',coalesce((select gather_count from public.novara_farm_gathering_daily where telegram_user_id=p_telegram_user_id and resource_id='stone' and gather_day=v_day),0),
    'fiber',coalesce((select gather_count from public.novara_farm_gathering_daily where telegram_user_id=p_telegram_user_id and resource_id='fiber' and gather_day=v_day),0),
    'limit',5,'resetsAt',(v_day+1)::timestamp at time zone 'UTC'
   )
  )
 );
end;
$workshop_state$;

create or replace function public.novara_farm_workshop_action(
 p_telegram_user_id bigint,p_action text,p_item_id text,p_quantity integer,p_action_id uuid
) returns jsonb language plpgsql security definer set search_path=''
as $workshop_action$
declare
 v_day date := (clock_timestamp() at time zone 'UTC')::date;
 v_tool text; v_cost numeric(24,8); v_balance numeric(24,8);
 v_count integer; v_yield integer; v_level integer; v_durability integer;
 v_wood integer:=0; v_stone integer:=0; v_fiber integer:=0; v_plank integer:=0; v_rope integer:=0;
 v_xp integer:=1; v_response jsonb; v_now timestamptz:=clock_timestamp();
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
  or p_action not in ('buy_tool','repair','gather','craft') then
  return jsonb_build_object('ok',false,'code','invalid_workshop_action');
 end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
  return jsonb_build_object('ok',false,'code','player_not_eligible');
 end if;
 if p_action='craft' and (p_quantity is null or p_quantity not between 1 and 10) then
  return jsonb_build_object('ok',false,'code','invalid_craft_quantity');
 end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
  select response into v_response from public.novara_farm_actions where action_id=p_action_id;
  return v_response||jsonb_build_object('duplicate',true);
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select public.novara_farm_level_from_xp(xp) into v_level
  from public.novara_farms where telegram_user_id=p_telegram_user_id for update;

 if p_action='buy_tool' then
  if p_item_id not in ('axe','pickaxe','sickle') then return jsonb_build_object('ok',false,'code','invalid_tool'); end if;
  if (p_item_id='pickaxe' and v_level<2) or (p_item_id='sickle' and v_level<3) then
   return jsonb_build_object('ok',false,'code','tool_level_required','requiredLevel',case p_item_id when 'pickaxe' then 2 else 3 end);
  end if;
  if exists(select 1 from public.novara_farm_tools where telegram_user_id=p_telegram_user_id and tool_id=p_item_id) then
   return jsonb_build_object('ok',false,'code','tool_already_owned');
  end if;
  v_cost:=case p_item_id when 'axe' then 10 when 'pickaxe' then 12 when 'sickle' then 8 end;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance
   from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
  insert into public.novara_farm_tools(telegram_user_id,tool_id,durability) values(p_telegram_user_id,p_item_id,20);
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
   values(p_telegram_user_id,-v_cost,'farm_tool_purchase',p_action_id);

 elsif p_action='repair' then
  if p_item_id not in ('axe','pickaxe','sickle') then return jsonb_build_object('ok',false,'code','invalid_tool'); end if;
  select durability into v_durability from public.novara_farm_tools
   where telegram_user_id=p_telegram_user_id and tool_id=p_item_id for update;
  if not found then return jsonb_build_object('ok',false,'code','tool_not_owned'); end if;
  if v_durability>=20 then return jsonb_build_object('ok',false,'code','tool_already_full'); end if;
  v_cost:=2;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance
   from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
  update public.novara_farm_tools set durability=least(20,durability+5),updated_at=v_now
   where telegram_user_id=p_telegram_user_id and tool_id=p_item_id;
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
   values(p_telegram_user_id,-v_cost,'farm_tool_repair',p_action_id);

 elsif p_action='gather' then
  if p_item_id not in ('wood','stone','fiber') then return jsonb_build_object('ok',false,'code','invalid_resource'); end if;
  v_tool:=case p_item_id when 'wood' then 'axe' when 'stone' then 'pickaxe' else 'sickle' end;
  if (v_tool='pickaxe' and v_level<2) or (v_tool='sickle' and v_level<3) then
   return jsonb_build_object('ok',false,'code','gathering_level_required','requiredLevel',case v_tool when 'pickaxe' then 2 else 3 end);
  end if;
  select durability into v_durability from public.novara_farm_tools
   where telegram_user_id=p_telegram_user_id and tool_id=v_tool for update;
  if not found then return jsonb_build_object('ok',false,'code','tool_required','toolId',v_tool); end if;
  if v_durability<=0 then return jsonb_build_object('ok',false,'code','tool_needs_repair','toolId',v_tool); end if;
  insert into public.novara_farm_gathering_daily(telegram_user_id,resource_id,gather_day,gather_count)
   values(p_telegram_user_id,p_item_id,v_day,0) on conflict do nothing;
  select gather_count into v_count from public.novara_farm_gathering_daily
   where telegram_user_id=p_telegram_user_id and resource_id=p_item_id and gather_day=v_day for update;
  if v_count>=5 then return jsonb_build_object('ok',false,'code','daily_gather_limit'); end if;
  v_yield:=case p_item_id when 'fiber' then 1+floor(random()*3)::integer else 1+floor(random()*2)::integer end;
  update public.novara_farm_gathering_daily set gather_count=gather_count+1
   where telegram_user_id=p_telegram_user_id and resource_id=p_item_id and gather_day=v_day;
  update public.novara_farm_tools set durability=durability-1,updated_at=v_now
   where telegram_user_id=p_telegram_user_id and tool_id=v_tool;
  insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
   values(p_telegram_user_id,p_item_id,v_yield)
   on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
  v_xp:=1;
  perform public.novara_farm_award_xp(p_telegram_user_id,v_xp);

 else
  if p_item_id not in ('plank','stone_brick','rope','sturdy_crate') then return jsonb_build_object('ok',false,'code','invalid_recipe'); end if;
  if p_item_id='sturdy_crate' and v_level<10 then return jsonb_build_object('ok',false,'code','recipe_level_required','requiredLevel',10); end if;
  v_wood:=case p_item_id when 'plank' then 3 when 'sturdy_crate' then 0 else 0 end*p_quantity;
  v_stone:=case p_item_id when 'stone_brick' then 3 else 0 end*p_quantity;
  v_fiber:=case p_item_id when 'rope' then 2 else 0 end*p_quantity;
  v_plank:=case p_item_id when 'sturdy_crate' then 4 else 0 end*p_quantity;
  v_rope:=case p_item_id when 'sturdy_crate' then 2 else 0 end*p_quantity;
  -- Validate every ingredient before consuming any of them, so failed recipes cannot partially debit inventory.
  if v_wood>0 and coalesce((select quantity from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='wood'),0)<v_wood then
   return jsonb_build_object('ok',false,'code','insufficient_materials','itemId','wood','required',v_wood);
  end if;
  if v_stone>0 and coalesce((select quantity from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='stone'),0)<v_stone then
   return jsonb_build_object('ok',false,'code','insufficient_materials','itemId','stone','required',v_stone);
  end if;
  if v_fiber>0 and coalesce((select quantity from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='fiber'),0)<v_fiber then
   return jsonb_build_object('ok',false,'code','insufficient_materials','itemId','fiber','required',v_fiber);
  end if;
  if v_plank>0 and coalesce((select quantity from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='plank'),0)<v_plank then
   return jsonb_build_object('ok',false,'code','insufficient_materials','itemId','plank','required',v_plank);
  end if;
  if v_rope>0 and coalesce((select quantity from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='rope'),0)<v_rope then
   return jsonb_build_object('ok',false,'code','insufficient_materials','itemId','rope','required',v_rope);
  end if;
  if v_wood>0 then update public.novara_farm_inventory set quantity=quantity-v_wood where telegram_user_id=p_telegram_user_id and item_id='wood'; end if;
  if v_stone>0 then update public.novara_farm_inventory set quantity=quantity-v_stone where telegram_user_id=p_telegram_user_id and item_id='stone'; end if;
  if v_fiber>0 then update public.novara_farm_inventory set quantity=quantity-v_fiber where telegram_user_id=p_telegram_user_id and item_id='fiber'; end if;
  if v_plank>0 then update public.novara_farm_inventory set quantity=quantity-v_plank where telegram_user_id=p_telegram_user_id and item_id='plank'; end if;
  if v_rope>0 then update public.novara_farm_inventory set quantity=quantity-v_rope where telegram_user_id=p_telegram_user_id and item_id='rope'; end if;
  insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
   values(p_telegram_user_id,p_item_id,p_quantity)
   on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
  v_xp:=case p_item_id when 'sturdy_crate' then 2 else 1 end;
  perform public.novara_farm_award_xp(p_telegram_user_id,v_xp);
 end if;

 v_response:=jsonb_build_object('ok',true,'action',p_action,'itemId',p_item_id,
  'xpAwarded',case when p_action in ('gather','craft') then v_xp else 0 end,
  'gathering',(public.novara_farm_get_workshop_state(p_telegram_user_id)->'gathering'));
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
  values(p_action_id,p_telegram_user_id,'workshop_'||p_action,v_response);
 return v_response;
end;
$workshop_action$;

revoke all on function public.novara_farm_get_workshop_state(bigint) from public,anon,authenticated;
grant execute on function public.novara_farm_get_workshop_state(bigint) to service_role;
revoke all on function public.novara_farm_workshop_action(bigint,text,text,integer,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_workshop_action(bigint,text,text,integer,uuid) to service_role;

commit;
