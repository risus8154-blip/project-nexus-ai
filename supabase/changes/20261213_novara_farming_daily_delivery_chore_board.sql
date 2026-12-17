begin;

create table if not exists public.novara_farm_daily_deliveries (
  telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
  task_day date not null,
  order_no smallint not null check (order_no between 1 and 6),
  item_id text not null check (item_id in ('sunflower','wheat','potato','carrot','tomato')),
  quantity integer not null check (quantity between 1 and 2),
  xp_reward smallint not null check (xp_reward between 1 and 2),
  completed_at timestamptz,
  primary key (telegram_user_id,task_day,order_no)
);
create index if not exists novara_farm_daily_deliveries_day_idx
  on public.novara_farm_daily_deliveries(task_day);

create table if not exists public.novara_farm_daily_chore_claims (
  telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
  task_day date not null,
  chore_id text not null check (chore_id in ('plant','water','harvest')),
  action_id uuid not null unique,
  xp_awarded smallint not null check (xp_awarded between 1 and 2),
  claimed_at timestamptz not null default now(),
  primary key (telegram_user_id,task_day,chore_id)
);
alter table public.novara_farm_daily_deliveries enable row level security;
alter table public.novara_farm_daily_chore_claims enable row level security;
revoke all on public.novara_farm_daily_deliveries,public.novara_farm_daily_chore_claims from public,anon,authenticated;

create or replace function public.novara_farm_get_daily_board(p_telegram_user_id bigint)
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  v_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_level integer;
  v_order_count integer;
  v_deliveries jsonb;
  v_chores jsonb;
  v_plant integer;
  v_water integer;
  v_harvest integer;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists (
    select 1 from public.novara_players p
    join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null
      and b.revoked_at is null
  ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;

  insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
  select public.novara_farm_level_from_xp(xp) into v_level
    from public.novara_farms where telegram_user_id=p_telegram_user_id;
  v_order_count := case
    when v_level<=10 then 2 when v_level<=25 then 3 when v_level<=50 then 4
    when v_level<=75 then 5 else 6 end;

  insert into public.novara_farm_daily_deliveries
    (telegram_user_id,task_day,order_no,item_id,quantity,xp_reward)
  select p_telegram_user_id,v_day,n,
    case n when 1 then 'sunflower' when 2 then 'wheat' when 3 then 'potato'
      when 4 then 'carrot' when 5 then 'tomato' else 'sunflower' end,
    1 + mod(n+v_level,2),
    case when n in (3,6) then 2 else 1 end
  from generate_series(1,v_order_count) n
  on conflict(telegram_user_id,task_day,order_no) do nothing;

  select coalesce(jsonb_agg(jsonb_build_object(
    'orderNo',d.order_no,'itemId',d.item_id,'quantity',d.quantity,
    'xpReward',d.xp_reward,'completed',d.completed_at is not null
  ) order by d.order_no),'[]'::jsonb)
  into v_deliveries
  from public.novara_farm_daily_deliveries d
  where d.telegram_user_id=p_telegram_user_id and d.task_day=v_day;

  select count(*) filter(where action_type='plant'),
         count(*) filter(where action_type='water'),
         count(*) filter(where action_type='harvest')
    into v_plant,v_water,v_harvest
  from public.novara_farm_actions
  where telegram_user_id=p_telegram_user_id
    and created_at >= (v_day::timestamp at time zone 'UTC')
    and created_at < ((v_day+1)::timestamp at time zone 'UTC');

  select coalesce(jsonb_agg(jsonb_build_object(
    'choreId',c.chore_id,'title',c.title,'target',1,
    'progress',c.progress,'xpReward',1,'claimed',c.claimed
  ) order by c.sort_order),'[]'::jsonb)
  into v_chores
  from (
    select 'plant'::text chore_id,'Plant a seed'::text title,least(1,v_plant)::integer progress,
      exists(select 1 from public.novara_farm_daily_chore_claims x
        where x.telegram_user_id=p_telegram_user_id and x.task_day=v_day and x.chore_id='plant') claimed,1 sort_order
    union all
    select 'water','Water a crop',least(1,v_water)::integer,
      exists(select 1 from public.novara_farm_daily_chore_claims x
        where x.telegram_user_id=p_telegram_user_id and x.task_day=v_day and x.chore_id='water'),2
    union all
    select 'harvest','Harvest a crop',least(1,v_harvest)::integer,
      exists(select 1 from public.novara_farm_daily_chore_claims x
        where x.telegram_user_id=p_telegram_user_id and x.task_day=v_day and x.chore_id='harvest'),3
  ) c;

  return jsonb_build_object('ok',true,'taskDay',v_day,'deliveryOrderCount',v_order_count,
    'deliveries',v_deliveries,'chores',v_chores);
end;
$$;

create or replace function public.novara_farm_claim_delivery(
  p_telegram_user_id bigint,p_order_no integer,p_action_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  v_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_task public.novara_farm_daily_deliveries%rowtype;
  v_qty integer;
  v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_order_no not between 1 and 6 or p_action_id is null
    or not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
      where p.telegram_user_id=p_telegram_user_id and p.status='active'
        and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null)
  then return jsonb_build_object('ok',false,'code','invalid_delivery_claim'); end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
  select * into v_task from public.novara_farm_daily_deliveries
    where telegram_user_id=p_telegram_user_id and task_day=v_day and order_no=p_order_no for update;
  if not found then return jsonb_build_object('ok',false,'code','delivery_not_found'); end if;
  if v_task.completed_at is not null then return jsonb_build_object('ok',false,'code','delivery_already_claimed'); end if;

  update public.novara_farm_inventory set quantity=quantity-v_task.quantity
    where telegram_user_id=p_telegram_user_id and item_id=v_task.item_id and quantity>=v_task.quantity;
  if not found then return jsonb_build_object('ok',false,'code','delivery_items_missing',
    'requiredItem',v_task.item_id,'requiredQuantity',v_task.quantity); end if;
  delete from public.novara_farm_inventory
    where telegram_user_id=p_telegram_user_id and item_id=v_task.item_id and quantity=0;

  update public.novara_farm_daily_deliveries set completed_at=clock_timestamp()
    where telegram_user_id=p_telegram_user_id and task_day=v_day and order_no=p_order_no;
  perform public.novara_farm_award_xp(p_telegram_user_id,v_task.xp_reward);
  v_response:=jsonb_build_object('ok',true,'action','delivery_claimed','orderNo',p_order_no,
    'itemId',v_task.item_id,'quantity',v_task.quantity,'xpReward',v_task.xp_reward);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'delivery_claim',v_response);
  return v_response;
end;
$$;

create or replace function public.novara_farm_claim_chore(
  p_telegram_user_id bigint,p_chore_id text,p_action_id uuid
) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  v_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_count integer;
  v_xp integer := 1;
  v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_chore_id not in ('plant','water','harvest') or p_action_id is null
    or not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
      where p.telegram_user_id=p_telegram_user_id and p.status='active'
        and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null)
  then return jsonb_build_object('ok',false,'code','invalid_chore_claim'); end if;

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
  select count(*) into v_count from public.novara_farm_actions
    where telegram_user_id=p_telegram_user_id and action_type=p_chore_id
      and created_at >= (v_day::timestamp at time zone 'UTC')
      and created_at < ((v_day+1)::timestamp at time zone 'UTC');
  if v_count<1 then return jsonb_build_object('ok',false,'code','chore_not_complete'); end if;

  insert into public.novara_farm_daily_chore_claims(telegram_user_id,task_day,chore_id,action_id,xp_awarded)
    values(p_telegram_user_id,v_day,p_chore_id,p_action_id,v_xp)
    on conflict(telegram_user_id,task_day,chore_id) do nothing;
  if not found then return jsonb_build_object('ok',false,'code','chore_already_claimed'); end if;

  perform public.novara_farm_award_xp(p_telegram_user_id,v_xp);
  v_response:=jsonb_build_object('ok',true,'action','chore_claimed','choreId',p_chore_id,'xpReward',v_xp);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'chore_claim',v_response);
  return v_response;
end;
$$;

revoke all on function public.novara_farm_get_daily_board(bigint) from public,anon,authenticated;
revoke all on function public.novara_farm_claim_delivery(bigint,integer,uuid) from public,anon,authenticated;
revoke all on function public.novara_farm_claim_chore(bigint,text,uuid) from public,anon,authenticated;
grant execute on function public.novara_farm_get_daily_board(bigint) to service_role;
grant execute on function public.novara_farm_claim_delivery(bigint,integer,uuid) to service_role;
grant execute on function public.novara_farm_claim_chore(bigint,text,uuid) to service_role;

commit;
