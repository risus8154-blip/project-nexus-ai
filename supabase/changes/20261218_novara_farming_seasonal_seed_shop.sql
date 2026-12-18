-- NOVARA seasonal seed stall: shared global stock with fixed UTC daily restocks.
-- Stock is global across players, so purchases are serialized by row-level updates.
create table if not exists public.novara_farm_seed_shop_stock (
  crop_id text primary key check (crop_id in (
    'sunflower','potato','rhubarb','pumpkin','zucchini','carrot','yam','cabbage',
    'broccoli','soybean','beetroot','pepper','cauliflower','parsnip','eggplant',
    'corn','onion','radish','wheat','turnip','kale','artichoke','barley'
  )),
  season text not null check (season in ('Spring','Summer','Autumn','Winter')),
  stock_remaining integer not null check (stock_remaining between 0 and 250),
  max_stock integer not null default 250 check (max_stock = 250),
  restock_day date not null,
  updated_at timestamptz not null default clock_timestamp()
);
alter table public.novara_farm_seed_shop_stock enable row level security;
revoke all on public.novara_farm_seed_shop_stock from public, anon, authenticated;
grant select, insert, update, delete on public.novara_farm_seed_shop_stock to service_role;

create or replace function public.novara_farm_seed_shop_restock()
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_today date := (clock_timestamp() at time zone 'UTC')::date;
  v_season text := public.novara_farm_get_season(clock_timestamp())->>'name';
begin
  perform pg_catalog.pg_advisory_xact_lock(734921, 1);
  insert into public.novara_farm_seed_shop_stock(crop_id,season,stock_remaining,max_stock,restock_day)
  select x.crop_id,v_season,250,250,v_today
  from (values
    ('sunflower',array['Spring','Summer']::text[]),
    ('potato',array['Summer','Autumn','Winter']::text[]),
    ('rhubarb',array['Spring']::text[]),
    ('pumpkin',array['Autumn']::text[]),
    ('zucchini',array['Summer']::text[]),
    ('carrot',array['Spring','Autumn']::text[]),
    ('yam',array['Autumn']::text[]),
    ('cabbage',array['Spring','Winter']::text[]),
    ('broccoli',array['Autumn']::text[]),
    ('soybean',array['Spring','Autumn']::text[]),
    ('beetroot',array['Summer','Winter']::text[]),
    ('pepper',array['Summer']::text[]),
    ('cauliflower',array['Summer','Winter']::text[]),
    ('parsnip',array['Winter']::text[]),
    ('eggplant',array['Summer']::text[]),
    ('corn',array['Spring']::text[]),
    ('onion',array['Winter']::text[]),
    ('radish',array['Summer']::text[]),
    ('wheat',array['Spring','Summer','Autumn','Winter']::text[]),
    ('turnip',array['Winter']::text[]),
    ('kale',array['Spring','Winter']::text[]),
    ('artichoke',array['Autumn']::text[]),
    ('barley',array['Spring','Autumn']::text[])
  ) as x(crop_id,seasons)
  where v_season = any(x.seasons)
  on conflict(crop_id) do update
    set season=excluded.season,
        stock_remaining=case
          when public.novara_farm_seed_shop_stock.restock_day < v_today then 250
          else public.novara_farm_seed_shop_stock.stock_remaining
        end,
        restock_day=v_today,
        updated_at=clock_timestamp();
end;
$function$;

create or replace function public.novara_farm_seed_shop_consume(p_crop_id text,p_season text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
declare v_today date := (clock_timestamp() at time zone 'UTC')::date;
begin
  perform public.novara_farm_seed_shop_restock();
  update public.novara_farm_seed_shop_stock
    set stock_remaining=stock_remaining-1,updated_at=clock_timestamp()
    where crop_id=p_crop_id and season=p_season
      and restock_day=v_today and stock_remaining>0;
  return found;
end;
$function$;

create or replace function public.novara_farm_seed_shop_state()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare v_season text;
begin
  perform public.novara_farm_seed_shop_restock();
  v_season:=public.novara_farm_get_season(clock_timestamp())->>'name';
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'itemId',crop_id,'season',season,'stockRemaining',stock_remaining,
      'maxStock',max_stock,'restockAt',((restock_day + 1)::timestamp at time zone 'UTC')
    ) order by crop_id)
    from public.novara_farm_seed_shop_stock
    where season=v_season and restock_day=(clock_timestamp() at time zone 'UTC')::date
  ),'[]'::jsonb);
end;
$function$;

revoke all on function public.novara_farm_seed_shop_restock() from public,anon,authenticated;
revoke all on function public.novara_farm_seed_shop_consume(text,text) from public,anon,authenticated;
revoke all on function public.novara_farm_seed_shop_state() from public,anon,authenticated;
grant execute on function public.novara_farm_seed_shop_restock() to service_role;
grant execute on function public.novara_farm_seed_shop_consume(text,text) to service_role;
grant execute on function public.novara_farm_seed_shop_state() to service_role;

do $migration$
declare
  v_action text;
  v_state text;
  v_old text;
  v_new text;
begin
  v_action:=pg_get_functiondef('public.novara_farm_action(bigint,text,integer,text,uuid)'::regprocedure);
  v_old:='    insert into public.novara_farm_seeds(telegram_user_id,item_id,quantity) values(p_telegram_user_id,p_crop_id,1)';
  v_new:='    if not public.novara_farm_seed_shop_consume(p_crop_id,v_season) then return jsonb_build_object(''ok'',false,''code'',''seed_sold_out''); end if;'||chr(10)||v_old;
  if position(v_old in v_action)=0 then raise exception 'Seed purchase insertion point not found; aborting seed-shop migration'; end if;
  execute replace(v_action,v_old,v_new);

  v_state:=pg_get_functiondef('public.novara_farm_get_state(bigint)'::regprocedure);
  v_old:='''inventory'',v_inventory,''fruitPlots'',v_fruit_plots,''market'',v_market,''season''';
  v_new:='''inventory'',v_inventory,''fruitPlots'',v_fruit_plots,''market'',v_market,''seedShop'',public.novara_farm_seed_shop_state(),''season''';
  if position(v_old in v_state)=0 then raise exception 'Farm state JSON insertion point not found; aborting seed-shop migration'; end if;
  execute replace(v_state,v_old,v_new);
end;
$migration$;

comment on table public.novara_farm_seed_shop_stock is
  'Global seasonal seed inventory. Each crop is capped at 250 units and replenishes at 00:00 UTC daily.';
