begin;
alter table public.novara_farm_animals
 add column if not exists sex text not null default 'female' check(sex in ('female','male')),
 add column if not exists mature_at timestamptz not null default now(),
 add column if not exists mother_id uuid references public.novara_farm_animals(id) on delete restrict,
 add column if not exists father_id uuid references public.novara_farm_animals(id) on delete restrict,
 add column if not exists breeding_ready_at timestamptz;
update public.novara_farm_animals a set sex=case when ranked.rn%2=0 then 'male' else 'female' end
 from (select id,row_number() over(partition by telegram_user_id order by created_at,id) rn from public.novara_farm_animals) ranked
 where a.id=ranked.id;
create table if not exists public.novara_farm_barns(
 telegram_user_id bigint primary key references public.novara_farms(telegram_user_id) on delete restrict,
 level integer not null default 1 check(level between 1 and 5),
 updated_at timestamptz not null default now()
);
alter table public.novara_farm_barns enable row level security;
revoke all on public.novara_farm_barns from public,anon,authenticated;
insert into public.novara_farm_barns(telegram_user_id) select telegram_user_id from public.novara_farms on conflict do nothing;
create or replace function public.novara_farm_assign_animal_sex()
returns trigger language plpgsql set search_path='' as $sex$
declare v_f integer; v_m integer;
begin
 select count(*) filter(where sex='female'),count(*) filter(where sex='male') into v_f,v_m
 from public.novara_farm_animals where telegram_user_id=new.telegram_user_id;
 if v_f<=v_m then new.sex:='female'; else new.sex:='male'; end if;
 return new;
end;
$sex$;
drop trigger if exists novara_farm_animal_assign_sex on public.novara_farm_animals;
create trigger novara_farm_animal_assign_sex before insert on public.novara_farm_animals
for each row when (new.mother_id is null and new.father_id is null)
execute function public.novara_farm_assign_animal_sex();
create or replace function public.novara_farm_get_animal_state(p_telegram_user_id bigint)
returns jsonb language plpgsql security definer set search_path=''
as $animal_state$
declare v_now timestamptz:=clock_timestamp(); v_barn integer;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
  select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active'
   and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
 ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 insert into public.novara_farm_barns(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select level into v_barn from public.novara_farm_barns where telegram_user_id=p_telegram_user_id;
 return jsonb_build_object('ok',true,'animals',coalesce((
  select jsonb_agg(jsonb_build_object(
   'id',a.id,'type',a.animal_type,'sex',a.sex,'matureAt',a.mature_at,
   'mature',a.mature_at<=v_now,'motherId',a.mother_id,'fatherId',a.father_id,
   'breedReadyAt',a.breeding_ready_at,
   'fedAt',a.last_fed_at,'readyAt',a.product_ready_at,
   'productReady',a.product_ready_at is not null and a.product_ready_at<=v_now,
   'needsFeed',a.last_fed_at is null and a.mature_at<=v_now,
   'product',case a.animal_type when 'chicken' then 'egg' when 'cow' then 'milk' else 'wool' end
  ) order by a.created_at,a.id) from public.novara_farm_animals a where a.telegram_user_id=p_telegram_user_id
 ),'[]'::jsonb),'barnLevel',v_barn,'maxAnimals',10+(v_barn-1)*5);
end;
$animal_state$;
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
 v_product text; v_response jsonb; v_xp integer:=0; v_barn_level integer; v_capacity integer;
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
  if v_animal.last_fed_at is not null then return jsonb_build_object('ok',false,'code','animal_already_fed','readyAt',v_animal.product_ready_at); end if;
  v_feed_required:=case v_animal.animal_type when 'chicken' then 1 when 'sheep' then 2 else 3 end;
  if v_animal.animal_type='chicken' then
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
$function$;

create or replace function public.novara_farm_breed_animals(
 p_telegram_user_id bigint,p_mother_id uuid,p_father_id uuid,p_action_id uuid
) returns jsonb language plpgsql security definer set search_path=''
as $breed$
declare v_now timestamptz:=clock_timestamp(); v_m public.novara_farm_animals%rowtype; v_f public.novara_farm_animals%rowtype;
 v_barn integer; v_count integer; v_balance numeric(24,8); v_baby uuid; v_response jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null or p_mother_id is null or p_father_id is null or p_mother_id=p_father_id
 then return jsonb_build_object('ok',false,'code','invalid_breeding_request'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null)
 then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
  select response into v_response from public.novara_farm_actions where action_id=p_action_id;
  return v_response||jsonb_build_object('duplicate',true);
 end if;
 select * into v_m from public.novara_farm_animals where id=p_mother_id and telegram_user_id=p_telegram_user_id for update;
 select * into v_f from public.novara_farm_animals where id=p_father_id and telegram_user_id=p_telegram_user_id for update;
 if not found or v_m.id is null or v_f.id is null then return jsonb_build_object('ok',false,'code','animal_not_found'); end if;
 if v_m.sex<>'female' or v_f.sex<>'male' or v_m.animal_type<>v_f.animal_type then
  return jsonb_build_object('ok',false,'code','breeding_pair_invalid');
 end if;
 if v_m.mature_at>v_now or v_f.mature_at>v_now then return jsonb_build_object('ok',false,'code','animal_not_mature'); end if;
 if coalesce(v_m.breeding_ready_at,'-infinity'::timestamptz)>v_now or coalesce(v_f.breeding_ready_at,'-infinity'::timestamptz)>v_now
 then return jsonb_build_object('ok',false,'code','breeding_cooldown'); end if;
 insert into public.novara_farm_barns(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select level into v_barn from public.novara_farm_barns where telegram_user_id=p_telegram_user_id for update;
 select count(*) into v_count from public.novara_farm_animals where telegram_user_id=p_telegram_user_id;
 if v_count>=10+(v_barn-1)*5 then return jsonb_build_object('ok',false,'code','animal_yard_full','maxAnimals',10+(v_barn-1)*5); end if;
 select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
 if v_balance<50 then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
 insert into public.novara_farm_animals(telegram_user_id,animal_type,sex,mature_at,mother_id,father_id)
 values(p_telegram_user_id,v_m.animal_type,case when random()<0.5 then 'female' else 'male' end,v_now+interval '7 days',v_m.id,v_f.id)
 returning id into v_baby;
 update public.novara_farm_animals set breeding_ready_at=v_now+interval '7 days' where id in (v_m.id,v_f.id);
 insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id)
 values(p_telegram_user_id,-50,'farm_animal_breeding',p_action_id,v_baby);
 v_response:=jsonb_build_object('ok',true,'babyId',v_baby,'maturesAt',v_now+interval '7 days','breedingCooldownHours',168);
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response) values(p_action_id,p_telegram_user_id,'animal_breed',v_response);
 return v_response;
end;
$breed$;
create or replace function public.novara_farm_upgrade_barn(p_telegram_user_id bigint,p_action_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $barn$
declare v_level integer; v_xp_level integer; v_cost numeric; v_required integer; v_balance numeric(24,8); v_response jsonb;
begin
 if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null then return jsonb_build_object('ok',false,'code','invalid_barn_upgrade'); end if;
 if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
  where p.telegram_user_id=p_telegram_user_id and p.status='active' and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null)
 then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
 perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
 if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
  select response into v_response from public.novara_farm_actions where action_id=p_action_id;
  return v_response||jsonb_build_object('duplicate',true);
 end if;
 insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 insert into public.novara_farm_barns(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
 select public.novara_farm_level_from_xp(f.xp) into v_xp_level from public.novara_farms f where f.telegram_user_id=p_telegram_user_id for update;
 select level into v_level from public.novara_farm_barns where telegram_user_id=p_telegram_user_id for update;
 if v_level>=5 then return jsonb_build_object('ok',false,'code','barn_max_level'); end if;
 v_required:=case v_level+1 when 2 then 15 when 3 then 25 when 4 then 40 else 60 end;
 v_cost:=case v_level+1 when 2 then 500 when 3 then 1500 when 4 then 3500 else 7000 end;
 if v_xp_level<v_required then return jsonb_build_object('ok',false,'code','barn_xp_required','requiredLevel',v_required); end if;
 select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id) into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
 if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
 update public.novara_farm_barns set level=level+1,updated_at=clock_timestamp() where telegram_user_id=p_telegram_user_id;
 insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key,reference_id)
 values(p_telegram_user_id,-v_cost,'farm_barn_upgrade',p_action_id,null);
 v_response:=jsonb_build_object('ok',true,'barnLevel',v_level+1,'capacity',10+v_level*5,'cost',v_cost);
 insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response) values(p_action_id,p_telegram_user_id,'barn_upgrade',v_response);
 return v_response;
end;
$barn$;
revoke all on function public.novara_farm_get_animal_state(bigint) from public,anon,authenticated;
revoke all on function public.novara_farm_animal_action(bigint,text,text,uuid,uuid) from public,anon,authenticated;
revoke all on function public.novara_farm_breed_animals(bigint,uuid,uuid,uuid) from public,anon,authenticated;
revoke all on function public.novara_farm_upgrade_barn(bigint,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_get_animal_state(bigint) to service_role;
grant execute on function public.novara_farm_animal_action(bigint,text,text,uuid,uuid) to service_role;
grant execute on function public.novara_farm_breed_animals(bigint,uuid,uuid,uuid) to service_role;
grant execute on function public.novara_farm_upgrade_barn(bigint,uuid) to service_role;
commit;