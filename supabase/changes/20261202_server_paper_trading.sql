-- NEXUS server-side paper trading foundation.
-- Additive only. Do not run automatically against production from this PR.

create unique index if not exists paper_accounts_id_user_id_unique
  on public.paper_accounts(id, user_id);

-- Generate a dedicated runner credential in Vault without returning it to SQL clients.
do $nexus$
begin
  if not exists (
    select 1 from vault.secrets where name = 'nexus_paper_runner_secret'
  ) then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'nexus_paper_runner_secret',
      'NEXUS server paper-trading runner authentication',
      null
    );
  end if;
end;
$nexus$;

create table if not exists public.paper_runner_status (
  id text primary key default 'global' check (id = 'global'),
  status text not null default 'not_started' check (status in ('not_started','healthy','degraded','error')),
  last_heartbeat_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  bots_seen integer not null default 0,
  candles_processed integer not null default 0,
  updated_at timestamptz not null default now()
);
alter table public.paper_runner_status enable row level security;
drop policy if exists "Authenticated users can read paper runner health" on public.paper_runner_status;
create policy "Authenticated users can read paper runner health"
  on public.paper_runner_status for select to authenticated
  using (true);
grant select on public.paper_runner_status to authenticated;
grant all on public.paper_runner_status to service_role;

create table if not exists public.paper_bot_settings (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null unique references public.paper_accounts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  market_id uuid not null references public.exchange_markets(id) on delete restrict,
  timeframe text not null default '1m' check (timeframe = '1m'),
  strategy_code text not null default 'ema_9_21_rsi_v1' check (strategy_code = 'ema_9_21_rsi_v1'),
  enabled boolean not null default false,
  user_paused boolean not null default false,
  status text not null default 'paused' check (status in ('paused','enabled','degraded','error')),
  last_processed_open_time timestamptz,
  last_heartbeat_at timestamptz,
  last_success_at timestamptz,
  last_error text,
  daily_pnl_date date not null default (timezone('utc', now()))::date,
  daily_realized_pnl numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint paper_bot_settings_account_owner_fkey
    foreign key (account_id, user_id)
    references public.paper_accounts(id, user_id) on delete cascade
);

create index if not exists idx_paper_bot_settings_enabled
  on public.paper_bot_settings(enabled, status) where enabled = true;
create index if not exists idx_paper_bot_settings_market
  on public.paper_bot_settings(market_id, timeframe);

create table if not exists public.paper_bot_events (
  id bigint generated always as identity primary key,
  setting_id uuid not null references public.paper_bot_settings(id) on delete cascade,
  account_id uuid not null references public.paper_accounts(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  market_id uuid not null references public.exchange_markets(id) on delete restrict,
  candle_id bigint not null references public.market_candles(id) on delete restrict,
  candle_open_time timestamptz not null,
  signal text not null check (signal in ('HOLD','ENTRY_LONG','EXIT_LONG')),
  action text not null default 'none' check (action in ('none','opened','closed','blocked','duplicate')),
  reason text,
  snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint paper_bot_events_once_per_candle unique(setting_id, candle_open_time)
);
create index if not exists idx_paper_bot_events_account_time
  on public.paper_bot_events(account_id, created_at desc);

alter table public.paper_bot_settings enable row level security;
alter table public.paper_bot_events enable row level security;

drop policy if exists "Users can read own paper bot settings" on public.paper_bot_settings;
create policy "Users can read own paper bot settings"
  on public.paper_bot_settings for select to authenticated
  using ((select auth.uid()) = user_id);
-- Authenticated clients can only read settings. Provisioning and enable/pause
-- changes go through ownership-checking RPCs, not direct table writes.
drop policy if exists "Users can read own paper bot events" on public.paper_bot_events;
create policy "Users can read own paper bot events"
  on public.paper_bot_events for select to authenticated
  using ((select auth.uid()) = user_id);

grant select on public.paper_bot_settings to authenticated;
grant select on public.paper_bot_events to authenticated;
grant all on public.paper_bot_settings, public.paper_bot_events to service_role;

-- A user may have one non-closed demo account. The function is the only
-- authenticated account-creation path; browser code never receives service-role.
create unique index if not exists paper_accounts_one_open_demo_per_user
  on public.paper_accounts(user_id) where status <> 'closed';

create or replace function public.create_nexus_paper_account()
returns uuid
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_account uuid;
  v_market uuid;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));

  select id into v_market
  from public.exchange_markets m
  join public.exchanges e on e.id = m.exchange_id
  where e.code = 'binance'
    and m.market_symbol = 'BTCUSDT'
    and m.market_type = 'spot'
    and m.is_active = true
    and e.is_enabled = true
    and e.supports_spot = true
  limit 1;

  if v_market is null then
    raise exception 'Default Binance BTCUSDT spot market is not available';
  end if;

  select id into v_account
  from public.paper_accounts
  where user_id = v_user and status <> 'closed'
  order by created_at
  limit 1;

  if v_account is null then
    insert into public.paper_accounts(user_id, account_name, currency, initial_balance, cash_balance)
    values (v_user, 'NEXUS Server Paper Account', 'USD', 10000, 10000)
    returning id into v_account;
  end if;

  insert into public.paper_bot_settings(account_id, user_id, market_id)
  values (v_account, v_user, v_market)
  on conflict (account_id) do nothing;

  return v_account;
end;
$$;
revoke all on function public.create_nexus_paper_account() from public, anon;
grant execute on function public.create_nexus_paper_account() to authenticated;

create or replace function public.set_nexus_paper_bot(
  p_account_id uuid,
  p_enabled boolean,
  p_market_symbol text default 'BTCUSDT'
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_market uuid;
  v_has_open_position boolean := false;
  v_should_run boolean := false;
  v_setting public.paper_bot_settings%rowtype;
  v_latest timestamptz;
begin
  if v_user is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if p_enabled is null then
    raise exception 'p_enabled must be true or false';
  end if;
  if not exists (
    select 1 from public.paper_accounts
    where id = p_account_id and user_id = v_user and status = 'active'
  ) then
    raise exception 'Paper account not found or not active';
  end if;

  -- Lock in the same order as the execution RPC (settings, then account).
  select * into v_setting
  from public.paper_bot_settings
  where account_id = p_account_id
  for update;

  perform 1 from public.paper_accounts
  where id = p_account_id and user_id = v_user and status = 'active'
  for update;
  if not found then
    raise exception 'Paper account not found or not active';
  end if;

  select m.id into v_market
  from public.exchange_markets m
  join public.exchanges e on e.id = m.exchange_id
  where e.code = 'binance'
    and m.market_symbol = upper(trim(p_market_symbol))
    and m.market_type = 'spot'
    and m.is_active = true
    and e.is_enabled = true
    and e.supports_spot = true
  limit 1;
  if v_market is null then
    raise exception 'Selected Binance spot market is not available';
  end if;

  select exists (
    select 1 from public.paper_positions
    where account_id = p_account_id and status = 'open'
  ) into v_has_open_position;

  if v_has_open_position and exists (
    select 1 from public.paper_positions
    where account_id = p_account_id and status = 'open' and market_id <> v_market
  ) then
    raise exception 'Close the existing position before changing the bot market';
  end if;

  v_should_run := p_enabled or v_has_open_position;

  select max(open_time) into v_latest
  from public.market_candles
  where market_id = v_market and timeframe = '1m' and is_final = true;

  insert into public.paper_bot_settings(
    account_id, user_id, market_id, enabled, user_paused, status,
    last_processed_open_time, last_error, updated_at
  )
  values (
    p_account_id, v_user, v_market, v_should_run, not p_enabled,
    case when p_enabled then 'enabled' else 'paused' end,
    v_latest, null, now()
  )
  on conflict (account_id) do update set
    market_id = excluded.market_id,
    enabled = excluded.enabled,
    user_paused = excluded.user_paused,
    status = excluded.status,
    last_processed_open_time = case
      when excluded.market_id <> public.paper_bot_settings.market_id
        or (excluded.enabled and public.paper_bot_settings.enabled = false)
      then excluded.last_processed_open_time
      else public.paper_bot_settings.last_processed_open_time
    end,
    last_error = null,
    updated_at = now()
  returning * into v_setting;

  return jsonb_build_object(
    'ok', true,
    'account_id', p_account_id,
    'enabled', v_setting.enabled,
    'status', v_setting.status,
    'market_id', v_setting.market_id,
    'timeframe', v_setting.timeframe,
    'last_processed_open_time', v_setting.last_processed_open_time
  );
end;
$$;
revoke all on function public.set_nexus_paper_bot(uuid, boolean, text) from public, anon;
grant execute on function public.set_nexus_paper_bot(uuid, boolean, text) to authenticated;

create or replace function public.verify_nexus_paper_runner_secret(p_secret text)
returns boolean
language sql
security definer
set search_path = public, vault, pg_temp
as $nexus$
  select coalesce(bool_or(decrypted_secret = p_secret), false)
  from vault.decrypted_secrets
  where name = 'nexus_paper_runner_secret'
    and p_secret is not null;
$nexus$;
revoke all on function public.verify_nexus_paper_runner_secret(text) from public, anon, authenticated;
grant execute on function public.verify_nexus_paper_runner_secret(text) to service_role;

-- Called only by the server runner with service_role. It processes one finalized
-- candle atomically and is idempotent per bot/candle.
create or replace function public.nexus_process_paper_candle(
  p_setting_id uuid,
  p_candle_id bigint,
  p_signal text,
  p_atr numeric,
  p_snapshot jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_setting public.paper_bot_settings%rowtype;
  v_account public.paper_accounts%rowtype;
  v_candle public.market_candles%rowtype;
  v_position public.paper_positions%rowtype;
  v_event_id bigint;
  v_order_id uuid;
  v_position_id uuid;
  v_existing boolean;
  v_signal text := upper(coalesce(p_signal, 'HOLD'));
  v_action text := 'none';
  v_reason text := 'No strategy action';
  v_fee_rate numeric := 0.001;
  v_slippage_rate numeric := 0.0003;
  v_equity numeric;
  v_open_exposure numeric;
  v_remaining_exposure numeric;
  v_risk_pct numeric;
  v_daily_limit numeric;
  v_daily_pnl numeric;
  v_max_exposure numeric;
  v_max_positions integer;
  v_open_count integer;
  v_stop_distance numeric;
  v_qty numeric;
  v_fill numeric;
  v_fee numeric;
  v_notional numeric;
  v_entry_fee numeric;
  v_net numeric;
  v_raw_exit numeric;
  v_exit_reason text;
  v_min_notional numeric;
  v_min_quantity numeric;
  v_quantity_precision integer;
  v_price_precision integer;
begin
  if p_signal not in ('HOLD','ENTRY_LONG','EXIT_LONG') then
    raise exception 'Invalid paper signal';
  end if;

  select * into v_setting
  from public.paper_bot_settings
  where id = p_setting_id
  for update;
  if not found or not v_setting.enabled then
    return jsonb_build_object('ok', true, 'action', 'blocked', 'reason', 'Bot disabled');
  end if;

  select * into v_account
  from public.paper_accounts
  where id = v_setting.account_id and user_id = v_setting.user_id
  for update;
  if not found or v_account.status <> 'active' then
    return jsonb_build_object('ok', true, 'action', 'blocked', 'reason', 'Account inactive');
  end if;

  select * into v_candle
  from public.market_candles
  where id = p_candle_id
    and market_id = v_setting.market_id
    and timeframe = v_setting.timeframe
    and is_final = true;
  if not found or v_candle.close_time is null or v_candle.close <= 0 or v_candle.high < v_candle.low
     or v_candle.open_time <= coalesce(v_setting.last_processed_open_time, '-infinity'::timestamptz)
     or v_candle.close_time > now()
     or v_candle.close_time < now() - interval '3 minutes' then
    return jsonb_build_object('ok', false, 'action', 'blocked', 'reason', 'Candle is not fresh, final, or newer than checkpoint');
  end if;

  select coalesce(m.min_notional, 5), coalesce(m.min_quantity, 0),
         greatest(0, least(12, coalesce(m.quantity_precision, 8))),
         greatest(0, least(12, coalesce(m.price_precision, 8)))
  into v_min_notional, v_min_quantity, v_quantity_precision, v_price_precision
  from public.exchange_markets m
  join public.exchanges e on e.id = m.exchange_id
  where m.id = v_setting.market_id
    and m.is_active = true
    and e.is_enabled = true
    and e.supports_spot = true;
  if not found then
    return jsonb_build_object('ok', false, 'action', 'blocked', 'reason', 'Market or exchange is disabled');
  end if;

  insert into public.paper_bot_events(
    setting_id, account_id, user_id, market_id, candle_id,
    candle_open_time, signal, snapshot
  )
  values (
    v_setting.id, v_setting.account_id, v_setting.user_id, v_setting.market_id,
    v_candle.id, v_candle.open_time, v_signal, coalesce(p_snapshot, '{}'::jsonb)
  )
  on conflict (setting_id, candle_open_time) do nothing
  returning id into v_event_id;

  if v_event_id is null then
    return jsonb_build_object('ok', true, 'action', 'duplicate', 'reason', 'Candle already processed');
  end if;

  update public.paper_bot_settings
  set last_processed_open_time = v_candle.open_time,
      last_heartbeat_at = now(),
      last_success_at = now(),
      status = case when user_paused then 'paused' else 'enabled' end,
      last_error = null,
      updated_at = now()
  where id = v_setting.id;

  if v_setting.daily_pnl_date <> (timezone('utc', now()))::date then
    update public.paper_bot_settings
    set daily_pnl_date = (timezone('utc', now()))::date,
        daily_realized_pnl = 0
    where id = v_setting.id;
    v_setting.daily_realized_pnl := 0;
  end if;

  select * into v_position
  from public.paper_positions
  where account_id = v_account.id
    and market_id = v_setting.market_id
    and status = 'open'
  order by opened_at
  limit 1
  for update;

  if found then
    update public.paper_positions
    set mark_price = v_candle.close,
        unrealized_pnl = (v_candle.close - average_entry_price) * quantity
    where id = v_position.id;
  end if;

  -- Stops are evaluated before targets if both were touched inside one candle.
  if found and (
    v_signal = 'EXIT_LONG'
    or (v_position.stop_loss is not null and v_candle.low <= v_position.stop_loss)
    or (v_position.take_profit is not null and v_candle.high >= v_position.take_profit)
  ) then
    if v_position.stop_loss is not null and v_candle.low <= v_position.stop_loss then
      v_raw_exit := least(v_position.stop_loss, v_candle.open);
      v_exit_reason := 'Stop loss';
    elsif v_position.take_profit is not null and v_candle.high >= v_position.take_profit then
      v_raw_exit := greatest(v_position.take_profit, v_candle.open);
      v_exit_reason := 'Take profit';
    else
      v_raw_exit := v_candle.close;
      v_exit_reason := 'EMA bearish crossover';
    end if;

    v_fill := round(v_raw_exit * (1 - v_slippage_rate), v_price_precision);
    v_fee := v_fill * v_position.quantity * v_fee_rate;
    select coalesce(sum(fee_amount), 0) into v_entry_fee
    from public.paper_fills where position_id = v_position.id;
    v_net := (v_fill - v_position.average_entry_price) * v_position.quantity
             - v_entry_fee - v_fee;

    insert into public.paper_orders(
      user_id, account_id, market_id, client_order_id, execution_mode,
      side, order_type, time_in_force, quantity, status, average_fill_price,
      filled_quantity, fees_paid, slippage_paid, decision_reason, decision_snapshot
    )
    values (
      v_setting.user_id, v_account.id, v_setting.market_id,
      v_setting.id::text || ':' || v_candle.id::text || ':exit',
      'paper', 'sell', 'market', 'IOC', v_position.quantity, 'filled',
      v_fill, v_position.quantity, v_fee,
      abs(v_raw_exit - v_fill) * v_position.quantity, v_exit_reason,
      coalesce(p_snapshot, '{}'::jsonb)
    )
    returning id into v_order_id;

    insert into public.paper_fills(
      user_id, account_id, order_id, position_id, fill_price,
      fill_quantity, fee_amount, slippage_amount
    )
    values (
      v_setting.user_id, v_account.id, v_order_id, v_position.id,
      v_fill, v_position.quantity, v_fee,
      abs(v_raw_exit - v_fill) * v_position.quantity
    );

    update public.paper_positions
    set quantity = 0, mark_price = v_fill, realized_pnl = v_net,
        unrealized_pnl = 0, status = 'closed', closed_at = now()
    where id = v_position.id;

    update public.paper_accounts
    set cash_balance = cash_balance + (v_fill * v_position.quantity) - v_fee,
        realized_pnl = realized_pnl + v_net,
        updated_at = now()
    where id = v_account.id;

    update public.paper_bot_settings
    set daily_realized_pnl = daily_realized_pnl + v_net,
        updated_at = now()
    where id = v_setting.id;

    if v_setting.user_paused and not exists (
      select 1 from public.paper_positions
      where account_id = v_account.id and status = 'open'
    ) then
      update public.paper_bot_settings
      set enabled = false, status = 'paused', updated_at = now()
      where id = v_setting.id;
    end if;

    v_action := 'closed';
    v_reason := v_exit_reason;

  elsif not found and v_signal = 'ENTRY_LONG' and not v_setting.user_paused then
    v_risk_pct := greatest(0.05, least(2, coalesce((v_account.risk_settings->>'risk_per_trade_pct')::numeric, 0.5)));
    v_daily_limit := greatest(0.5, least(10, coalesce((v_account.risk_settings->>'max_daily_loss_pct')::numeric, 2)));
    v_max_exposure := greatest(1, least(50, coalesce((v_account.risk_settings->>'max_exposure_pct')::numeric, 25)));
    v_max_positions := least(5, greatest(1, coalesce((v_account.risk_settings->>'max_open_positions')::integer, 1)));

    select count(*) into v_open_count
    from public.paper_positions
    where account_id = v_account.id and status = 'open';

    v_equity := v_account.cash_balance + coalesce((
      select sum(quantity * coalesce(mark_price, average_entry_price))
      from public.paper_positions
      where account_id = v_account.id and status = 'open'
    ), 0);

    v_daily_pnl := v_setting.daily_realized_pnl + coalesce((
      select sum(unrealized_pnl)
      from public.paper_positions
      where account_id = v_account.id and status = 'open'
    ), 0);

    if v_daily_pnl <= -(v_equity * v_daily_limit / 100) then
      v_action := 'blocked'; v_reason := 'Daily loss limit reached';
    elsif v_open_count >= v_max_positions then
      v_action := 'blocked'; v_reason := 'Maximum open positions reached';
    elsif p_atr is null or p_atr <= 0 then
      v_action := 'blocked'; v_reason := 'ATR unavailable';
    else
      v_stop_distance := greatest(p_atr * 1.5, v_candle.close * 0.003);
      select coalesce(sum(quantity * coalesce(mark_price, average_entry_price)), 0)
      into v_open_exposure
      from public.paper_positions
      where account_id = v_account.id and status = 'open';
      v_remaining_exposure := greatest(0, (v_equity * v_max_exposure / 100) - v_open_exposure);

      v_qty := trunc(least(
        (v_equity * v_risk_pct / 100) / v_stop_distance,
        v_remaining_exposure / (v_candle.close * (1 + v_slippage_rate) * (1 + v_fee_rate)),
        v_account.cash_balance / (v_candle.close * (1 + v_slippage_rate) * (1 + v_fee_rate))
      ), v_quantity_precision);
      v_fill := round(v_candle.close * (1 + v_slippage_rate), v_price_precision);
      v_notional := v_qty * v_fill;
      v_fee := v_notional * v_fee_rate;

      if v_qty <= 0 or v_qty < v_min_quantity or v_notional < v_min_notional
         or (v_notional + v_fee) > v_account.cash_balance then
        v_action := 'blocked'; v_reason := 'Position size below minimum or cash limit';
      else
        insert into public.paper_orders(
          user_id, account_id, market_id, client_order_id, execution_mode,
          side, order_type, time_in_force, quantity, status, average_fill_price,
          filled_quantity, fees_paid, slippage_paid, decision_reason, decision_snapshot
        )
        values (
          v_setting.user_id, v_account.id, v_setting.market_id,
          v_setting.id::text || ':' || v_candle.id::text || ':entry',
          'paper', 'buy', 'market', 'IOC', v_qty, 'filled', v_fill,
          v_qty, v_fee, abs(v_fill - v_candle.close) * v_qty,
          'EMA 9/21 bullish crossover with RSI confirmation',
          coalesce(p_snapshot, '{}'::jsonb)
        )
        returning id into v_order_id;

        insert into public.paper_positions(
          user_id, account_id, market_id, side, quantity,
          average_entry_price, mark_price, stop_loss, take_profit,
          realized_pnl, unrealized_pnl, status
        )
        values (
          v_setting.user_id, v_account.id, v_setting.market_id, 'long',
          v_qty, v_fill, v_candle.close,
          round(v_fill - v_stop_distance, v_price_precision),
          round(v_fill + (v_stop_distance * 2), v_price_precision),
          0, (v_candle.close - v_fill) * v_qty, 'open'
        )
        returning id into v_position_id;

        insert into public.paper_fills(
          user_id, account_id, order_id, position_id, fill_price,
          fill_quantity, fee_amount, slippage_amount
        )
        values (
          v_setting.user_id, v_account.id, v_order_id, v_position_id,
          v_fill, v_qty, v_fee, abs(v_fill - v_candle.close) * v_qty
        );

        update public.paper_accounts
        set cash_balance = cash_balance - v_notional - v_fee,
            updated_at = now()
        where id = v_account.id;

        v_action := 'opened';
        v_reason := 'EMA 9/21 bullish crossover with RSI confirmation';
      end if;
    end if;
  end if;

  update public.paper_bot_events
  set action = v_action, reason = v_reason
  where id = (
    select id from public.paper_bot_events
    where setting_id = v_setting.id and candle_open_time = v_candle.open_time
  );

  return jsonb_build_object(
    'ok', true, 'action', v_action, 'reason', v_reason,
    'candle_open_time', v_candle.open_time, 'signal', v_signal
  );
end;
$$;

revoke all on function public.nexus_process_paper_candle(uuid, bigint, text, numeric, jsonb) from public, anon, authenticated;
grant execute on function public.nexus_process_paper_candle(uuid, bigint, text, numeric, jsonb) to service_role;


-- Authenticated RPCs use invoker rights with narrowly scoped table grants.
revoke all on public.paper_accounts from anon, authenticated;
grant select, insert on public.paper_accounts to authenticated;
grant update (updated_at) on public.paper_accounts to authenticated;

drop policy if exists "Users can create own paper accounts" on public.paper_accounts;
create policy "Users can create own paper accounts"
  on public.paper_accounts for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and initial_balance = 10000
    and cash_balance = 10000
    and currency = 'USD'
    and status = 'active'
  );
drop policy if exists "Users can lock own paper accounts" on public.paper_accounts;
create policy "Users can lock own paper accounts"
  on public.paper_accounts for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.paper_bot_settings from anon, authenticated;
grant select, insert on public.paper_bot_settings to authenticated;
grant update (market_id, enabled, user_paused, status, last_processed_open_time, last_error, updated_at)
  on public.paper_bot_settings to authenticated;

drop policy if exists "Users can create own paper bot settings" on public.paper_bot_settings;
create policy "Users can create own paper bot settings"
  on public.paper_bot_settings for insert to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.paper_accounts a
      where a.id = paper_bot_settings.account_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
    )
    and exists (
      select 1
      from public.exchange_markets m
      join public.exchanges e on e.id = m.exchange_id
      where m.id = paper_bot_settings.market_id
        and e.code = 'binance'
        and m.market_type = 'spot'
        and m.is_active = true
        and e.is_enabled = true
        and e.supports_spot = true
    )
  );
drop policy if exists "Users can update own paper bot settings" on public.paper_bot_settings;
create policy "Users can update own paper bot settings"
  on public.paper_bot_settings for update to authenticated
  using (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.paper_accounts a
      where a.id = paper_bot_settings.account_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
    )
  )
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.paper_accounts a
      where a.id = paper_bot_settings.account_id
        and a.user_id = (select auth.uid())
        and a.status = 'active'
    )
    and exists (
      select 1
      from public.exchange_markets m
      join public.exchanges e on e.id = m.exchange_id
      where m.id = paper_bot_settings.market_id
        and e.code = 'binance'
        and m.market_type = 'spot'
        and m.is_active = true
        and e.is_enabled = true
        and e.supports_spot = true
    )
  );

revoke all on public.paper_bot_events from anon, authenticated;
grant select on public.paper_bot_events to authenticated;
revoke all on public.paper_runner_status from anon, authenticated;
grant select on public.paper_runner_status to authenticated;

alter function public.create_nexus_paper_account() security invoker;
alter function public.set_nexus_paper_bot(uuid, boolean, text) security invoker;
revoke all on function public.create_nexus_paper_account() from public, anon;
revoke all on function public.set_nexus_paper_bot(uuid, boolean, text) from public, anon;
grant execute on function public.create_nexus_paper_account() to authenticated;
grant execute on function public.set_nexus_paper_bot(uuid, boolean, text) to authenticated;
