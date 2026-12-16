begin;

-- Delivery input is XP progression, not a token reward. Bound the replacement
-- seed cost of every daily board while preserving fixed crop prices and unlocks.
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

do $migration$
declare
  v_def text;
  v_old_qty text := '1 + mod(n+v_level,2),';
  v_new_qty text := '1,';
  v_old_delete text := 'd.order_no>v_order_count';
  v_new_delete text := 'd.order_no>v_order_count or d.quantity<>1';
begin
  v_def:=pg_get_functiondef('public.novara_farm_get_daily_board(bigint)'::regprocedure);
  if position(v_old_qty in v_def)=0 or position(v_old_delete in v_def)=0 then
    raise exception 'Daily board function differs from expected source; refusing unsafe rewrite';
  end if;
  v_def:=replace(v_def,v_old_qty,v_new_qty);
  v_def:=replace(v_def,v_old_delete,v_new_delete);
  execute v_def;
end;
$migration$;

revoke all on function public.novara_farm_daily_delivery_crop(integer,text,bigint,date,integer)
  from public,anon,authenticated;

commit;
