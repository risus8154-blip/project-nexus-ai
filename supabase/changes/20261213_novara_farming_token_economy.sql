begin;

create table if not exists public.novara_farms (
  telegram_user_id bigint primary key references public.novara_players(telegram_user_id) on delete restrict,
  xp bigint not null default 0 check (xp >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.novara_farm_plots (
  telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
  plot_index smallint not null check (plot_index between 0 and 15),
  crop_id text check (crop_id in ('sunflower','wheat','potato','carrot','tomato')),
  planted_at timestamptz,
  watered_at timestamptz,
  primary key (telegram_user_id, plot_index),
  check ((crop_id is null and planted_at is null and watered_at is null) or (crop_id is not null and planted_at is not null))
);
create table if not exists public.novara_farm_seeds (
  telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
  item_id text not null check (item_id in ('sunflower','wheat','potato','carrot','tomato')),
  quantity integer not null default 0 check (quantity >= 0),
  primary key (telegram_user_id,item_id)
);
create table if not exists public.novara_farm_inventory (
  telegram_user_id bigint not null references public.novara_farms(telegram_user_id) on delete restrict,
  item_id text not null check (item_id in ('sunflower','wheat','potato','carrot','tomato')),
  quantity integer not null default 0 check (quantity >= 0),
  primary key (telegram_user_id,item_id)
);
create table if not exists public.novara_farm_token_ledger (
  id bigint generated always as identity primary key,
  telegram_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  delta numeric(24,8) not null check (delta <> 0),
  event_type text not null check (event_type in ('farm_harvest','farm_seed_purchase','farm_market_buy','farm_market_sale')),
  reference_id uuid,
  idempotency_key uuid not null unique,
  created_at timestamptz not null default now()
);
create index if not exists novara_farm_token_ledger_user_time_idx
  on public.novara_farm_token_ledger(telegram_user_id,created_at desc);
create table if not exists public.novara_farm_actions (
  action_id uuid primary key,
  telegram_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  action_type text not null,
  response jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists public.novara_farm_market_listings (
  id uuid primary key default gen_random_uuid(),
  seller_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  item_id text not null check (item_id in ('sunflower','wheat','potato','carrot','tomato')),
  quantity integer not null check (quantity between 1 and 10000),
  price_each numeric(24,8) not null check (price_each > 0 and price_each <= 1000000000),
  status text not null default 'active' check (status in ('active','sold','cancelled','expired')),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  buyer_user_id bigint references public.novara_players(telegram_user_id) on delete restrict,
  sold_at timestamptz
);
create index if not exists novara_farm_market_active_idx
  on public.novara_farm_market_listings(created_at desc) where status='active';
create table if not exists public.novara_farm_market_trades (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null unique references public.novara_farm_market_listings(id) on delete restrict,
  buyer_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  seller_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  item_id text not null,
  quantity integer not null,
  total_price numeric(24,8) not null check (total_price > 0),
  created_at timestamptz not null default now()
);

alter table public.novara_farms enable row level security;
alter table public.novara_farm_plots enable row level security;
alter table public.novara_farm_seeds enable row level security;
alter table public.novara_farm_inventory enable row level security;
alter table public.novara_farm_token_ledger enable row level security;
alter table public.novara_farm_actions enable row level security;
alter table public.novara_farm_market_listings enable row level security;
alter table public.novara_farm_market_trades enable row level security;
revoke all on public.novara_farms,public.novara_farm_plots,public.novara_farm_seeds,public.novara_farm_inventory,public.novara_farm_token_ledger,public.novara_farm_actions,public.novara_farm_market_listings,public.novara_farm_market_trades from public,anon,authenticated;
revoke all on sequence public.novara_farm_token_ledger_id_seq from public,anon,authenticated;

-- Keep legacy wallet adjustments and Farming ledger debits/credits in one balance.
-- The table may already exist on upgraded projects; IF NOT EXISTS preserves its rows.
create table if not exists public.novara_wallet_balance_adjustments (
  id bigint generated always as identity primary key,
  telegram_user_id bigint not null references public.novara_players(telegram_user_id) on delete restrict,
  adjustment_key text not null,
  amount numeric not null check (amount <> 0),
  created_at timestamptz not null default now(),
  constraint novara_wallet_balance_adjustments_source_unique unique (telegram_user_id, adjustment_key)
);
alter table public.novara_wallet_balance_adjustments enable row level security;
revoke all on table public.novara_wallet_balance_adjustments from public,anon,authenticated;
grant select,insert,update,delete on table public.novara_wallet_balance_adjustments to service_role;
revoke truncate,references,trigger,maintain on table public.novara_wallet_balance_adjustments from service_role;
revoke all on sequence public.novara_wallet_balance_adjustments_id_seq from public,anon,authenticated;
grant usage,select on sequence public.novara_wallet_balance_adjustments_id_seq to service_role;

create or replace function public.novara_wallet_balance_adjustment(p_telegram_user_id bigint)
returns numeric language sql stable security definer set search_path=''
as $function$
  select coalesce(sum(amount),0)::numeric
  from public.novara_wallet_balance_adjustments
  where telegram_user_id=p_telegram_user_id;
$function$;
revoke all on function public.novara_wallet_balance_adjustment(bigint) from public,anon,authenticated;
grant execute on function public.novara_wallet_balance_adjustment(bigint) to service_role;

create or replace function public.novara_farm_wallet_adjustment(p_telegram_user_id bigint)
returns numeric language sql security definer set search_path=''
as $function$
  select coalesce(sum(delta),0)::numeric
       + public.novara_wallet_balance_adjustment(p_telegram_user_id)
  from public.novara_farm_token_ledger
  where telegram_user_id=p_telegram_user_id;
$function$;
revoke all on function public.novara_farm_wallet_adjustment(bigint) from public,anon,authenticated;
grant execute on function public.novara_farm_wallet_adjustment(bigint) to service_role;

create or replace function public.novara_farm_get_state(p_telegram_user_id bigint)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_balance numeric(24,8); v_farm public.novara_farms%rowtype; v_plots jsonb; v_seeds jsonb; v_inventory jsonb; v_market jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or not exists(
    select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null
  ) then return jsonb_build_object('ok',false,'code','player_not_eligible'); end if;
  insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
  insert into public.novara_farm_plots(telegram_user_id,plot_index)
    select p_telegram_user_id,n from generate_series(0,15) n on conflict do nothing;
  insert into public.novara_farm_seeds(telegram_user_id,item_id,quantity)
    values(p_telegram_user_id,'sunflower',2),(p_telegram_user_id,'wheat',2) on conflict do nothing;
  select * into v_farm from public.novara_farms where telegram_user_id=p_telegram_user_id;
  select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
    into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
  select coalesce(jsonb_agg(jsonb_build_object('plotIndex',plot_index,'cropId',crop_id,'plantedAt',planted_at,'watered',watered_at is not null) order by plot_index),'[]'::jsonb)
    into v_plots from public.novara_farm_plots where telegram_user_id=p_telegram_user_id;
  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb) into v_seeds from public.novara_farm_seeds where telegram_user_id=p_telegram_user_id;
  select coalesce(jsonb_object_agg(item_id,quantity),'{}'::jsonb) into v_inventory from public.novara_farm_inventory where telegram_user_id=p_telegram_user_id;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'sellerUserId',seller_user_id,'itemId',item_id,'quantity',quantity,'priceEach',price_each,'createdAt',created_at) order by created_at desc),'[]'::jsonb)
    into v_market from public.novara_farm_market_listings where status='active' and expires_at>now();
  return jsonb_build_object('ok',true,'tokenBalance',v_balance,'tokens',v_balance,'xp',v_farm.xp,'plots',v_plots,'seeds',v_seeds,'inventory',v_inventory,'market',v_market);
end;
$$;

create or replace function public.novara_farm_action(
  p_telegram_user_id bigint,p_action text,p_plot_index integer default null,
  p_crop_id text default null,p_action_id uuid default null
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_crop text; v_cost numeric; v_grow integer; v_harvest integer; v_xp integer;
  v_plot public.novara_farm_plots%rowtype; v_balance numeric; v_reward numeric; v_pool numeric; v_used numeric;
  v_response jsonb; v_now timestamptz:=clock_timestamp();
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
    or p_action not in ('buy_seed','plant','water','harvest') then
    return jsonb_build_object('ok',false,'code','invalid_action');
  end if;
  if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
    return jsonb_build_object('ok',false,'code','player_not_eligible');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if exists(select 1 from public.novara_farm_actions where action_id=p_action_id and telegram_user_id=p_telegram_user_id) then
    select response into v_response from public.novara_farm_actions where action_id=p_action_id;
    return v_response || jsonb_build_object('duplicate',true);
  end if;
  insert into public.novara_farms(telegram_user_id) values(p_telegram_user_id) on conflict do nothing;
  insert into public.novara_farm_plots(telegram_user_id,plot_index)
    select p_telegram_user_id,n from generate_series(0,15) n on conflict do nothing;
  if p_action='buy_seed' then
    if p_crop_id not in ('sunflower','wheat','potato','carrot','tomato') then return jsonb_build_object('ok',false,'code','invalid_crop'); end if;
    v_cost:=case p_crop_id when 'sunflower' then 3 when 'wheat' then 2 when 'potato' then 2 when 'carrot' then 4 else 5 end;
    select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
      into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
    if v_balance<v_cost then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
    insert into public.novara_farm_seeds(telegram_user_id,item_id,quantity) values(p_telegram_user_id,p_crop_id,1)
      on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_seeds.quantity+1;
    insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
      values(p_telegram_user_id,-v_cost,'farm_seed_purchase',p_action_id);
  elsif p_action in ('plant','water','harvest') then
    if p_plot_index is null or p_plot_index not between 0 and 15 then return jsonb_build_object('ok',false,'code','invalid_plot'); end if;
    select * into v_plot from public.novara_farm_plots where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index for update;
    if not found then return jsonb_build_object('ok',false,'code','farm_not_found'); end if;
    if p_action='plant' then
      if p_crop_id not in ('sunflower','wheat','potato','carrot','tomato') or v_plot.crop_id is not null then return jsonb_build_object('ok',false,'code','plot_not_empty_or_invalid_crop'); end if;
      update public.novara_farm_seeds set quantity=quantity-1 where telegram_user_id=p_telegram_user_id and item_id=p_crop_id and quantity>0;
      if not found then return jsonb_build_object('ok',false,'code','seed_unavailable'); end if;
      update public.novara_farm_plots set crop_id=p_crop_id,planted_at=v_now,watered_at=null where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
    elsif p_action='water' then
      if v_plot.crop_id is null or v_plot.watered_at is not null then return jsonb_build_object('ok',false,'code','cannot_water'); end if;
      update public.novara_farm_plots set watered_at=v_now where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
    else
      v_grow:=case v_plot.crop_id when 'sunflower' then 24 when 'wheat' then 18 when 'potato' then 28 when 'carrot' then 32 when 'tomato' then 38 else 999999 end;
      v_harvest:=case v_plot.crop_id when 'sunflower' then 2 when 'wheat' then 3 when 'potato' then 2 when 'carrot' then 2 when 'tomato' then 3 else 0 end;
      v_xp:=case v_plot.crop_id when 'sunflower' then 8 when 'wheat' then 5 when 'potato' then 7 when 'carrot' then 9 when 'tomato' then 11 else 0 end;
      if v_plot.crop_id is null or v_plot.watered_at is null or v_plot.planted_at+make_interval(secs=>v_grow)>v_now then
        return jsonb_build_object('ok',false,'code','crop_not_ready');
      end if;
      insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,v_plot.crop_id,v_harvest)
        on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+v_harvest;
      update public.novara_farms set xp=xp+v_xp,updated_at=v_now where telegram_user_id=p_telegram_user_id;
      select game_pool,pool_used into v_pool,v_used from public.novara_game_economy where id=1 for update;
      v_reward:=least(v_harvest*2,greatest(0,v_pool-v_used));
      if v_reward>0 then
        update public.novara_game_economy set pool_used=pool_used+v_reward,updated_at=v_now where id=1;
        insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,idempotency_key)
          values(p_telegram_user_id,v_reward,'farm_harvest',p_action_id);
      end if;
      update public.novara_farm_plots set crop_id=null,planted_at=null,watered_at=null where telegram_user_id=p_telegram_user_id and plot_index=p_plot_index;
    end if;
  end if;
  v_response:=public.novara_farm_get_state(p_telegram_user_id)||jsonb_build_object('action',p_action,'ok',true);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,p_action,v_response);
  return v_response;
end;
$$;

create or replace function public.novara_farm_market_action(
  p_telegram_user_id bigint,p_action text,p_action_id uuid,
  p_listing_id uuid default null,p_item_id text default null,
  p_quantity integer default null,p_price_each numeric default null
) returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_listing public.novara_farm_market_listings%rowtype; v_balance numeric; v_total numeric; v_response jsonb;
begin
  if p_telegram_user_id is null or p_telegram_user_id<=0 or p_action_id is null
    or p_action not in ('list','buy','cancel') then return jsonb_build_object('ok',false,'code','invalid_market_action'); end if;
  if not exists(select 1 from public.novara_players p join public.novara_telegram_account_bindings b using(telegram_user_id)
    where p.telegram_user_id=p_telegram_user_id and p.status='active'
      and p.declared_age_years between 18 and 120 and p.age_attested_at is not null and b.revoked_at is null) then
    return jsonb_build_object('ok',false,'code','player_not_eligible');
  end if;
  perform pg_catalog.pg_advisory_xact_lock(p_telegram_user_id);
  if p_action='list' then
    if p_item_id not in ('sunflower','wheat','potato','carrot','tomato') or p_quantity is null or p_quantity not between 1 and 10000
      or p_price_each is null or p_price_each<=0 or p_price_each>1000000000 then return jsonb_build_object('ok',false,'code','invalid_listing'); end if;
    update public.novara_farm_inventory set quantity=quantity-p_quantity
      where telegram_user_id=p_telegram_user_id and item_id=p_item_id and quantity>=p_quantity;
    if not found then return jsonb_build_object('ok',false,'code','item_unavailable'); end if;
    insert into public.novara_farm_market_listings(seller_user_id,item_id,quantity,price_each)
      values(p_telegram_user_id,p_item_id,p_quantity,p_price_each);
  elsif p_action='cancel' then
    select * into v_listing from public.novara_farm_market_listings where id=p_listing_id and status='active' for update;
    if not found or v_listing.seller_user_id<>p_telegram_user_id then return jsonb_build_object('ok',false,'code','listing_not_found'); end if;
    update public.novara_farm_market_listings set status='cancelled' where id=p_listing_id;
    insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,v_listing.item_id,v_listing.quantity)
      on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+v_listing.quantity;
  else
    select * into v_listing from public.novara_farm_market_listings where id=p_listing_id and status='active' and expires_at>now() for update;
    if not found or v_listing.seller_user_id=p_telegram_user_id then return jsonb_build_object('ok',false,'code','listing_not_available'); end if;
    perform pg_catalog.pg_advisory_xact_lock(least(p_telegram_user_id,v_listing.seller_user_id),greatest(p_telegram_user_id,v_listing.seller_user_id));
    v_total:=v_listing.price_each*v_listing.quantity;
    select coalesce(sum(amount),0)+public.novara_farm_wallet_adjustment(p_telegram_user_id)
      into v_balance from public.novara_token_ledger where beneficiary_user_id=p_telegram_user_id;
    if v_balance<v_total then return jsonb_build_object('ok',false,'code','insufficient_tokens'); end if;
    update public.novara_farm_market_listings set status='sold',buyer_user_id=p_telegram_user_id,sold_at=now() where id=p_listing_id and status='active';
    if not found then return jsonb_build_object('ok',false,'code','listing_already_sold'); end if;
    insert into public.novara_farm_inventory(telegram_user_id,item_id,quantity) values(p_telegram_user_id,v_listing.item_id,v_listing.quantity)
      on conflict(telegram_user_id,item_id) do update set quantity=public.novara_farm_inventory.quantity+v_listing.quantity;
    insert into public.novara_farm_token_ledger(telegram_user_id,delta,event_type,reference_id,idempotency_key)
      values(p_telegram_user_id,-v_total,'farm_market_buy',p_listing_id,p_action_id),
            (v_listing.seller_user_id,v_total,'farm_market_sale',p_listing_id,gen_random_uuid());
    insert into public.novara_farm_market_trades(listing_id,buyer_user_id,seller_user_id,item_id,quantity,total_price)
      values(p_listing_id,p_telegram_user_id,v_listing.seller_user_id,v_listing.item_id,v_listing.quantity,v_total);
  end if;
  v_response:=public.novara_farm_get_state(p_telegram_user_id)||jsonb_build_object('ok',true,'action',p_action);
  insert into public.novara_farm_actions(action_id,telegram_user_id,action_type,response)
    values(p_action_id,p_telegram_user_id,'market_'||p_action,v_response);
  return v_response;
end;
$$;

revoke all on function public.novara_farm_wallet_adjustment(bigint) from public,anon,authenticated;
revoke all on function public.novara_farm_get_state(bigint) from public,anon,authenticated;
revoke all on function public.novara_farm_action(bigint,text,integer,text,uuid) from public,anon,authenticated;
revoke all on function public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric) from public,anon,authenticated;
grant execute on function public.novara_farm_wallet_adjustment(bigint) to service_role;
grant execute on function public.novara_farm_get_state(bigint) to service_role;
grant execute on function public.novara_farm_action(bigint,text,integer,text,uuid) to service_role;
grant execute on function public.novara_farm_market_action(bigint,text,uuid,uuid,text,integer,numeric) to service_role;

commit;