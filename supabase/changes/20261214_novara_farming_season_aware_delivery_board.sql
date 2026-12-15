begin;

-- Daily orders may only request field crops the player has unlocked and can
-- plant in the server-authoritative current season.
alter table public.novara_farm_daily_deliveries
  drop constraint if exists novara_farm_daily_deliveries_item_id_check;
alter table public.novara_farm_daily_deliveries
  add constraint novara_farm_daily_deliveries_item_id_check
  check (item_id in (
    'sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam',
    'cabbage','broccoli','soybean','beetroot','pepper','cauliflower',
    'parsnip','eggplant','corn','onion','radish','wheat','turnip','kale',
    'artichoke','barley'
  ));

create or replace function public.novara_farm_daily_delivery_crop(
  p_level integer, p_season text, p_telegram_user_id bigint,
  p_task_day date, p_order_no integer
) returns text
language sql stable security definer set search_path=''
as $$
  with eligible as (
    select c.crop_id
    from (values
      ('sunflower',1,0.01::numeric),('potato',1,0.10),('rhubarb',1,0.15),
      ('pumpkin',2,0.20),('zucchini',2,0.20),('carrot',2,0.50),('yam',2,0.50),
      ('cabbage',3,1.00),('broccoli',3,1.00),('soybean',3,1.50),('beetroot',3,2.00),('pepper',3,2.00),
      ('cauliflower',4,3.00),('parsnip',4,5.00),
      ('eggplant',5,6.00),('corn',5,7.00),('onion',5,7.00),('radish',5,7.00),('wheat',5,5.00),
      ('turnip',6,5.00),('kale',7,7.00),('artichoke',8,7.00),('barley',14,10.00)
    ) as c(crop_id,required_level,seed_cost)
    where c.required_level <= greatest(1,least(100,p_level))
      and c.seed_cost <= case
        when p_level<=10 then 0.20
        when p_level<=25 then 0.30
        when p_level<=50 then 0.50
        when p_level<=75 then 0.75
        else 1.00
      end
      and p_season = any(public.novara_farm_crop_seasons(c.crop_id))
  ), pool as (
    select array_agg(crop_id order by crop_id) as crop_ids from eligible
  )
  select case when cardinality(crop_ids)=0 then null
    else crop_ids[
      (mod(abs(hashtext(
        p_telegram_user_id::text || ':' || p_task_day::text || ':' || p_order_no::text
      ))::bigint,cardinality(crop_ids)) + 1)::integer
    ] end
  from pool;
$$;
revoke all on function public.novara_farm_daily_delivery_crop(integer,text,bigint,date,integer)
  from public,anon,authenticated;

create or replace function public.novara_farm_get_daily_board(p_telegram_user_id bigint)
returns jsonb
language plpgsql security definer set search_path=''
as $$
declare
  v_day date := (clock_timestamp() at time zone 'UTC')::date;
  v_level integer;
  v_order_count integer;
  v_season text;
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

  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
  select public.novara_farm_level_from_xp(xp) into v_level
    from public.novara_farms where telegram_user_id=p_telegram_user_id;
  v_order_count := case
    when v_level<=10 then 2 when v_level<=25 then 3 when v_level<=50 then 4
    when v_level<=75 then 5 else 6 end;
  v_season := public.novara_farm_get_season(clock_timestamp())->>'name';

  -- Remove only unfinished stale/ineligible orders. Completed orders remain
  -- immutable; missing slots are filled from the currently eligible pool.
  delete from public.novara_farm_daily_deliveries d
  where d.telegram_user_id=p_telegram_user_id and d.task_day=v_day
    and d.completed_at is null
    and (
      d.order_no>v_order_count
      or d.quantity<>1
      or not exists (
        select 1 from public.novara_farm_daily_delivery_crop(
          v_level,v_season,p_telegram_user_id,v_day,d.order_no
        ) eligible_crop
        where eligible_crop=d.item_id
      )
    );

  insert into public.novara_farm_daily_deliveries
    (telegram_user_id,task_day,order_no,item_id,quantity,xp_reward)
  select p_telegram_user_id,v_day,n,
    public.novara_farm_daily_delivery_crop(v_level,v_season,p_telegram_user_id,v_day,n),
    1,
    case when n in (3,6) then 2 else 1 end
  from generate_series(1,v_order_count) n
  where public.novara_farm_daily_delivery_crop(v_level,v_season,p_telegram_user_id,v_day,n) is not null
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
    select 'water','Water a crop',least(1,v_water)::integer progress,
      exists(select 1 from public.novara_farm_daily_chore_claims x
        where x.telegram_user_id=p_telegram_user_id and x.task_day=v_day and x.chore_id='water'),2
    union all
    select 'harvest','Harvest a crop',least(1,v_harvest)::integer progress,
      exists(select 1 from public.novara_farm_daily_chore_claims x
        where x.telegram_user_id=p_telegram_user_id and x.task_day=v_day and x.chore_id='harvest'),3
  ) c;

  return jsonb_build_object('ok',true,'taskDay',v_day,'season',v_season,
    'deliveryOrderCount',v_order_count,'deliveries',v_deliveries,'chores',v_chores);
end;
$$;

revoke all on function public.novara_farm_get_daily_board(bigint) from public,anon,authenticated;
grant execute on function public.novara_farm_get_daily_board(bigint) to service_role;

commit;
