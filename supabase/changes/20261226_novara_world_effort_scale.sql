begin;

-- NOVARA World Effort Scale v1
-- A resource unit now requires ten successful gathering actions. The daily
-- action allowance and tool durability are scaled by the same factor so the
-- previous daily resource ceiling and repair cadence remain proportionate.
-- No player inventory, wallet, token ledger, XP, or existing completed task is reset.

create table if not exists public.novara_farm_gathering_progress (
  telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
  resource_id text not null check (resource_id in ('wood','stone','fiber')),
  progress_count smallint not null default 0 check (progress_count between 0 and 9),
  updated_at timestamptz not null default now(),
  primary key (telegram_user_id,resource_id)
);
alter table public.novara_farm_gathering_progress enable row level security;
revoke all on public.novara_farm_gathering_progress from public,anon,authenticated;

-- Preserve each existing tool's remaining durability ratio while moving
-- from 20 durability to 200.
alter table public.novara_farm_tools drop constraint if exists novara_farm_tools_durability_check;
alter table public.novara_farm_tools add constraint novara_farm_tools_durability_check
  check (durability between 0 and 200);
update public.novara_farm_tools set durability=least(200,durability*10);

alter table public.novara_farm_gathering_daily drop constraint if exists novara_farm_gathering_daily_gather_count_check;
alter table public.novara_farm_gathering_daily add constraint novara_farm_gathering_daily_gather_count_check
  check (gather_count between 0 and 50);

-- Daily deliveries now ask for ten times the former quantity. Completed tasks
-- are untouched; only today's still-open orders are adjusted.
alter table public.novara_farm_daily_deliveries drop constraint if exists novara_farm_daily_deliveries_quantity_check;
alter table public.novara_farm_daily_deliveries add constraint novara_farm_daily_deliveries_quantity_check
  check (quantity between 10 and 20);
update public.novara_farm_daily_deliveries
  set quantity=quantity*10
  where task_day=(clock_timestamp() at time zone 'UTC')::date
    and completed_at is null;

do $migration$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  -- Workshop state: show ten-step progress, a 50-action daily allowance,
  -- and 200-durability tools to match the new resource cadence.
  v_def:=pg_get_functiondef('public.novara_farm_get_workshop_state(bigint)'::regprocedure);
  v_old:=$q$'maxDurability',20$q$;
  v_new:=$q$'maxDurability',200$q$;
  if position(v_old in v_def)=0 then raise exception 'Workshop tool durability field not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$q$'limit',5$q$;
  v_new:=$q$'limit',50$q$;
  if position(v_old in v_def)=0 then raise exception 'Workshop daily gather limit not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$q$'fiber',coalesce((select gather_count from public.novara_farm_gathering_daily where telegram_user_id=p_telegram_user_id and resource_id='fiber' and gather_day=v_day),0),
    'limit',50$q$;
  v_new:=$q$'fiber',coalesce((select gather_count from public.novara_farm_gathering_daily where telegram_user_id=p_telegram_user_id and resource_id='fiber' and gather_day=v_day),0),
    'progress',jsonb_build_object(
      'wood',coalesce((select progress_count from public.novara_farm_gathering_progress where telegram_user_id=p_telegram_user_id and resource_id='wood'),0),
      'stone',coalesce((select progress_count from public.novara_farm_gathering_progress where telegram_user_id=p_telegram_user_id and resource_id='stone'),0),
      'fiber',coalesce((select progress_count from public.novara_farm_gathering_progress where telegram_user_id=p_telegram_user_id and resource_id='fiber'),0)
    ),
    'limit',50$q$;
  if position(v_old in v_def)=0 then raise exception 'Workshop progress insertion point not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  execute v_def;

  -- Workshop actions: every ten successful chops/mines/harvests grant the
  -- same random resource bundle as one old action. No fractional inventory
  -- quantities are introduced, preserving existing inventory constraints.
  v_def:=pg_get_functiondef('public.novara_farm_workshop_action(bigint,text,text,integer,uuid)'::regprocedure);
  v_old:=$q$values(p_telegram_user_id,p_item_id,20);$q$;
  v_new:=$q$values(p_telegram_user_id,p_item_id,200);$q$;
  if position(v_old in v_def)=0 then raise exception 'Tool purchase durability value not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$q$v_cost:=2;$q$;
  v_new:=$q$v_cost:=2;$q$;
  if position(v_old in v_def)=0 then raise exception 'Tool repair price not found'; end if;
  -- Repair restores 50/200 durability instead of 5/20.
  v_old:=$q$least(20,durability+5)$q$;
  v_new:=$q$least(200,durability+50)$q$;
  if position(v_old in v_def)=0 then raise exception 'Tool repair durability expression not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$q$v_count>=5$q$;
  v_new:=$q$v_count>=50$q$;
  if position(v_old in v_def)=0 then raise exception 'Daily gather cap check not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$q$v_yield:=case p_item_id when 'fiber' then 1+floor(random()*3)::integer else 1+floor(random()*2)::integer end;$q$;
  v_new:=$q$insert into public.novara_farm_gathering_progress(telegram_user_id,resource_id,progress_count)
    values(p_telegram_user_id,p_item_id,0) on conflict(telegram_user_id,resource_id) do nothing;
   select progress_count into v_durability from public.novara_farm_gathering_progress
    where telegram_user_id=p_telegram_user_id and resource_id=p_item_id for update;
   if v_durability>=9 then
    v_yield:=case p_item_id when 'fiber' then 1+floor(random()*3)::integer else 1+floor(random()*2)::integer end;
    update public.novara_farm_gathering_progress set progress_count=0,updated_at=v_now
     where telegram_user_id=p_telegram_user_id and resource_id=p_item_id;
   else
    v_yield:=0;
    update public.novara_farm_gathering_progress set progress_count=progress_count+1,updated_at=v_now
     where telegram_user_id=p_telegram_user_id and resource_id=p_item_id;
   end if;$q$;
  if position(v_old in v_def)=0 then raise exception 'Gathering yield expression not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$q$insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
    values(p_telegram_user_id,p_item_id,v_yield)
    on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+excluded.quantity;$q$;
  v_new:=$q$if v_yield>0 then
    insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity)
     values(p_telegram_user_id,p_item_id,v_yield)
     on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+excluded.quantity;
   end if;$q$;
  if position(v_old in v_def)=0 then raise exception 'Gathering inventory award block not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  execute v_def;
end;
$migration$;

-- Ten-times task requirements: daily delivery quantity and the three repeatable
-- chores now require ten actions. XP rewards remain unchanged to protect the
-- long-term level curve.
do $migration$
declare
  v_def text;
  v_old text;
  v_new text;
begin
  v_def:=pg_get_functiondef('public.novara_farm_get_daily_board(bigint)'::regprocedure);
  v_old:=$q$1 + mod(n+v_level,2),$q$;
  v_new:=$q$10 * (1 + mod(n+v_level,2)),$q$;
  if position(v_old in v_def)=0 then raise exception 'Daily delivery quantity formula not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$q$'choreId',c.chore_id,'title',c.title,'target',1,$q$;
  v_new:=$q$'choreId',c.chore_id,'title',c.title,'target',10,$q$;
  if position(v_old in v_def)=0 then raise exception 'Daily chore target not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$q$least(1,v_plant)$q$; v_new:=$q$least(10,v_plant)$q$;
  if position(v_old in v_def)=0 then raise exception 'Plant chore progress not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$q$least(1,v_water)$q$; v_new:=$q$least(10,v_water)$q$;
  if position(v_old in v_def)=0 then raise exception 'Water chore progress not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  v_old:=$q$least(1,v_harvest)$q$; v_new:=$q$least(10,v_harvest)$q$;
  if position(v_old in v_def)=0 then raise exception 'Harvest chore progress not found'; end if;
  v_def:=replace(v_def,v_old,v_new);
  execute v_def;

  v_def:=pg_get_functiondef('public.novara_farm_claim_chore(bigint,text,uuid)'::regprocedure);
  v_old:=$q$if v_count<1 then return jsonb_build_object('ok',false,'code','chore_not_complete'); end if;$q$;
  v_new:=$q$if v_count<10 then return jsonb_build_object('ok',false,'code','chore_not_complete','required',10,'progress',v_count); end if;$q$;
  if position(v_old in v_def)=0 then raise exception 'Daily chore completion threshold not found'; end if;
  execute replace(v_def,v_old,v_new);
end;
$migration$;

commit;
