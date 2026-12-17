begin;

-- Server-owned fishing state. All fish, bait and gear are inventory/game items;
-- NOVARA remains the only spendable currency.
alter table public.novara_farm_inventory drop constraint if exists novara_farm_inventory_item_id_check;
alter table public.novara_farm_inventory add constraint novara_farm_inventory_item_id_check
 check (item_id in (
  'sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage','broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant','corn','onion','radish','wheat','turnip','kale','artichoke','barley',
  'tomato','lemon','blueberry','orange','apple','banana','wood','stone','fiber','plank','stone_brick','rope','sturdy_crate','egg','milk','wool','animal_feed',
  'vegetable_stew','fruit_salad','farmhouse_omelette','fishing_bait',
  'silver_minnow','sunscale_perch','reed_carp','blueglass_trout','moonfin_koi'
 ));

alter table public.novara_farm_token_ledger drop constraint if exists novara_farm_token_ledger_event_type_check;
alter table public.novara_farm_token_ledger add constraint novara_farm_token_ledger_event_type_check
 check (event_type in (
  'farm_harvest','farm_seed_purchase','farm_market_buy','farm_market_sale',
  'farm_land_upgrade','farm_tool_purchase','farm_tool_repair',
  'farm_animal_purchase','farm_animal_breeding','farm_barn_upgrade',
  'farm_vet_treatment','farm_building_upgrade','farm_fishing_purchase',
  'farm_shop_sale','farm_daily_task_reward'
 ));

create table if not exists public.novara_farm_fishing_gear (
 telegram_user_id bigint primary key references public.novara_farms(telegram_user_id) on delete restrict,
 rod_durability smallint not null default 30 check (rod_durability between 0 and 30),
 purchased_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.novara_farm_fishing_casts (
 id uuid primary key default gen_random_uuid(),
 telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
 habitat text not null check (habitat in ('pond','river','woodland-water')),
 fish_id text check (fish_id is null or fish_id in ('silver_minnow','sunscale_perch','reed_carp','blueglass_trout','moonfin_koi')),
 bite_at timestamptz not null,
 expires_at timestamptz not null,
 status text not null default 'pending' check (status in ('pending','caught','missed')),
 created_at timestamptz not null default now(),
 check (expires_at > bite_at)
);
create index if not exists novara_farm_fishing_casts_player_idx
 on public.novara_farm_fishing_casts(telegram_user_id,created_at desc);
create unique index if not exists novara_farm_fishing_one_pending_cast_idx
 on public.novara_farm_fishing_casts(telegram_user_id) where status='pending';

create table if not exists public.novara_farm_fishing_actions (
 action_id uuid primary key,
 telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
 response jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.novara_farm_fishing_gear enable row level security;
alter table public.novara_farm_fishing_casts enable row level security;
alter table public.novara_farm_fishing_actions enable row level security;
revoke all on public.novara_farm_fishing_gear,public.novara_farm_fishing_casts,public.novara_farm_fishing_actions from public,anon,authenticated;

create or replace function public.novara_farm_get_fishing_state(p_telegram_user_id bigint)
returns jsonb language plpgsql security definer set search_path=''
as $fishing_state$
declare
 v_rod integer;
 v_bait integer;
 v_cast jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p
  join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select rod_durability into v_rod from public.novara_farm_fishing_gear where telegram_user_id=p_telegram_user_id;
 select coalesce(quantity,0) into v_bait from public.novara_farm_inventory
  where telegram_user_id=p_telegram_user_id and item_id='fishing_bait';
 select jsonb_build_object('castId',id,'habitat',habitat,'biteAt',bite_at,'expiresAt',expires_at)
  into v_cast from public.novara_farm_fishing_casts
  where telegram_user_id=p_telegram_user_id and status='pending' and expires_at>clock_timestamp()
  order by created_at desc limit 1;

 return jsonb_build_object(
  'ok',true,
  'fishing',jsonb_build_object(
   'rodOwned',v_rod is not null,
   'rodDurability',coalesce(v_rod,0),
   'rodMaxDurability',30,
   'bait',coalesce(v_bait,0),
   'activeCast',coalesce(v_cast,'null'::jsonb),
   'habitats',jsonb_build_array('pond','river','woodland-water')
  )
 );
end;
$fishing_state$;

create or replace function public.novara_farm_fishing_action(
 p_telegram_user_id bigint,
 p_action text,
 p_habitat text,
 p_quantity integer,
 p_cast_id uuid,
 p_action_id uuid
) returns jsonb language plpgsql security definer set search_path=''
as $fishing_action$
declare
 v_now timestamptz:=clock_timestamp();
 v_bite_at timestamptz;
 v_cost numeric(24,8);
 v_balance numeric(24,8);
 v_rod integer;
 v_bait integer;
 v_cast public.novara_farm_fishing_casts%rowtype;
 v_fish text;
 v_response jsonb;
 v_xp integer:=0;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
  or p_action not in ('buy_rod','repair_rod','buy_bait','cast','reel') then
  return jsonb_build_object('ok',false,'code','invalid_fishing_action');
 end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
  return jsonb_build_object('ok',false,'code','player_not_eligible');
 end if;
 if p_action in ('cast','reel') and p_habitat is not null and p_habitat not in ('pond','river','woodland-water') then
  return jsonb_build_object('ok',false,'code','invalid_fishing_habitat');
 end if;
 if p_action='buy_bait' and (p_quantity is null or p_quantity not between 1 and 20) then
  return jsonb_build_object('ok',false,'code','invalid_bait_quantity');
 end if;

 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 -- Serialize a globally unique action key even when two different players reuse it.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_action_id::text,0));
 v_now:=clock_timestamp();
 if exists(select 1 from public.novara_farm_fishing_actions where action_id=p_action_id) then
  if exists(select 1 from public.novara_farm_fishing_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
   select response into v_response from public.novara_farm_fishing_actions where action_id=p_action_id;
   return v_response||jsonb_build_object('duplicate',true);
  end if;
  return jsonb_build_object('ok',false,'code','action_id_conflict');
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;

 if p_action in ('buy_rod','repair_rod','buy_bait') then
  v_cost:=case p_action when 'buy_rod' then 20 when 'repair_rod' then 5 else p_quantity::numeric end;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
   into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;

  if p_action='buy_rod' then
   if exists(select 1 from public.novara_farm_fishing_gear where telegram_user_id=p_telegram_user_id) then
    return jsonb_build_object('ok',false,'code','fishing_rod_already_owned');
   end if;
   insert into public.novara_farm_fishing_gear(telegram_user_id,rod_durability)
    values(p_telegram_user_id,30);
  elsif p_action='repair_rod' then
   select rod_durability into v_rod from public.novara_farm_fishing_gear
    where telegram_user_id=p_telegram_user_id for update;
   if not found then return jsonb_build_object('ok',false,'code','fishing_rod_required'); end if;
   if v_rod>=30 then return jsonb_build_object('ok',false,'code','fishing_rod_at_full_durability'); end if;
   update public.novara_farm_fishing_gear set rod_durability=least(30,rod_durability+10),updated_at=v_now
    where telegram_user_id=p_telegram_user_id;
  else
   insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
    values(p_telegram_user_id,'fishing_bait',p_quantity)
    on conflict(telegram_user_id,item_id) do update
     set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
  end if;
  insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
   values(p_telegram_user_id,-v_cost,'farm_fishing_purchase',p_action_id);

  v_response:=jsonb_build_object('ok',true,'action',p_action,'cost',v_cost);
 elsif p_action='cast' then
  if p_habitat is null then return jsonb_build_object('ok',false,'code','fishing_habitat_required'); end if;
  select rod_durability into v_rod from public.novara_farm_fishing_gear
   where telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','fishing_rod_required'); end if;
  if v_rod<=0 then return jsonb_build_object('ok',false,'code','fishing_rod_needs_repair'); end if;
  if exists(select 1 from public.novara_farm_fishing_casts where telegram_user_id=p_telegram_user_id and status='pending' and expires_at>v_now) then
   return jsonb_build_object('ok',false,'code','fishing_cast_already_active');
  end if;
  update public.novara_farm_fishing_casts set status='missed'
   where telegram_user_id=p_telegram_user_id and status='pending' and expires_at<=v_now;
  select quantity into v_bait from public.novara_farm_inventory
   where telegram_user_id=p_telegram_user_id and item_id='fishing_bait' for update;
  if coalesce(v_bait,0)<=0 then return jsonb_build_object('ok',false,'code','fishing_bait_required'); end if;

  update public.novara_farm_inventory set quantity=quantity-1
   where telegram_user_id=p_telegram_user_id and item_id='fishing_bait';
  delete from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id and item_id='fishing_bait' and quantity=0;
  update public.novara_farm_fishing_gear set rod_durability=rod_durability-1,updated_at=v_now
   where telegram_user_id=p_telegram_user_id;

  if p_habitat='pond' then
   v_fish:=case when random()<0.78 then 'silver_minnow' else 'sunscale_perch' end;
  elsif p_habitat='river' then
   v_fish:=case when random()<0.72 then 'reed_carp' else 'blueglass_trout' end;
  else
   v_fish:=case when random()<0.04 then 'moonfin_koi' else null end;
  end if;
  v_bite_at:=v_now+make_interval(secs=>4+floor(random()*9)::integer);
  insert into public.novara_farm_fishing_casts(telegram_user_id,habitat,fish_id,bite_at,expires_at)
   values(p_telegram_user_id,p_habitat,v_fish,v_bite_at,v_bite_at+interval '2 seconds')
   returning id,bite_at,expires_at into v_cast.id,v_cast.bite_at,v_cast.expires_at;
  v_response:=jsonb_build_object('ok',true,'action','cast','castId',v_cast.id,
   'biteAt',v_cast.bite_at,'expiresAt',v_cast.expires_at,'baitConsumed',1,'rodDurability',v_rod-1);
 elsif p_action='reel' then
  if p_cast_id is null then return jsonb_build_object('ok',false,'code','fishing_cast_id_required'); end if;
  select * into v_cast from public.novara_farm_fishing_casts
   where id=p_cast_id and telegram_user_id=p_telegram_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','fishing_cast_not_found'); end if;
  if v_cast.status<>'pending' then return jsonb_build_object('ok',false,'code','fishing_cast_already_resolved'); end if;
  if v_now<v_cast.bite_at then return jsonb_build_object('ok',false,'code','fishing_bite_not_ready','biteAt',v_cast.bite_at); end if;
  if v_now>v_cast.expires_at or v_cast.fish_id is null then
   update public.novara_farm_fishing_casts set status='missed' where id=p_cast_id;
   v_response:=jsonb_build_object('ok',false,'code','fish_escaped','action','reel');
  else
   update public.novara_farm_fishing_casts set status='caught' where id=p_cast_id;
   insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
    values(p_telegram_user_id,v_cast.fish_id,1)
    on conflict(telegram_user_id,item_id) do update
     set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
   v_xp:=case v_cast.fish_id when 'moonfin_koi' then 5 when 'blueglass_trout' then 3 else 2 end;
   v_xp:=public.novara_farm_award_xp(p_telegram_user_id,v_xp);
   v_response:=jsonb_build_object('ok',true,'action','caught','fishId',v_cast.fish_id,'xpAwarded',v_xp,'habitat',v_cast.habitat);
  end if;
 end if;

 insert into public.novara_farm_fishing_actions(action_id,telegram_user_id,response)
  values(p_action_id,p_telegram_user_id,v_response);
 return v_response;
end;
$fishing_action$;

revoke all on function public.novara_farm_get_fishing_state(bigint) from public,anon,authenticated;
grant execute on function public.novara_farm_get_fishing_state(bigint) to service_role;
revoke all on function public.novara_farm_fishing_action(bigint,text,text,integer,uuid,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_fishing_action(bigint,text,text,integer,uuid,uuid) to service_role;

commit;
