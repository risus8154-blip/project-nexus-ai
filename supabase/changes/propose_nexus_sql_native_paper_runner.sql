-- NEXUS SQL-native paper runner proposal.
-- REVIEW ONLY: this file is intentionally stored under supabase/changes/.
-- Do not apply to production until the companion tests and rollout gates pass.
-- The separate activation script is opt-in and is not run by migrations.

create schema if not exists nexus_paper_internal;

-- Keep implementation outside the exposed public API schema.
revoke all on schema nexus_paper_internal from public, anon, authenticated, service_role;
grant usage on schema nexus_paper_internal to postgres;

create or replace function nexus_paper_internal.ema_sma_seed(
  p_values numeric[],
  p_period integer
)
returns numeric
language plpgsql
immutable
parallel safe
security invoker
set search_path = pg_catalog
as $function$
declare
  v_count integer;
  v_index integer;
  v_result numeric;
  v_alpha numeric;
begin
  if p_period is null or p_period < 1 or p_values is null then
    return null;
  end if;

  v_count := coalesce(cardinality(p_values), 0);
  if v_count < p_period then
    return null;
  end if;

  select avg(value) into v_result
  from unnest(p_values[1:p_period]) as valueset(value);

  v_alpha := 2::numeric / (p_period + 1);
  if v_count > p_period then
    for v_index in (p_period + 1)..v_count loop
      v_result := (p_values[v_index] * v_alpha)
                  + (v_result * (1 - v_alpha));
    end loop;
  end if;

  return v_result;
end;
$function$;

create or replace function nexus_paper_internal.rsi_sma_recent(
  p_closes numeric[],
  p_period integer default 14
)
returns numeric
language plpgsql
immutable
parallel safe
security invoker
set search_path = pg_catalog
as $function$
declare
  v_count integer;
  v_index integer;
  v_change numeric;
  v_gains numeric := 0;
  v_losses numeric := 0;
  v_relative_strength numeric;
begin
  if p_period is null or p_period < 1 or p_closes is null then
    return null;
  end if;

  v_count := coalesce(cardinality(p_closes), 0);
  if v_count <= p_period then
    return null;
  end if;

  for v_index in (v_count - p_period + 1)..v_count loop
    v_change := p_closes[v_index] - p_closes[v_index - 1];
    if v_change > 0 then
      v_gains := v_gains + v_change;
    elsif v_change < 0 then
      v_losses := v_losses - v_change;
    end if;
  end loop;

  if v_losses = 0 then
    return case when v_gains > 0 then 100 else 50 end;
  end if;

  v_relative_strength := v_gains / v_losses;
  return 100 - (100 / (1 + v_relative_strength));
end;
$function$;

create or replace function nexus_paper_internal.atr_sma_recent(
  p_highs numeric[],
  p_lows numeric[],
  p_closes numeric[],
  p_period integer default 14
)
returns numeric
language plpgsql
immutable
parallel safe
security invoker
set search_path = pg_catalog
as $function$
declare
  v_count integer;
  v_index integer;
  v_true_range numeric;
  v_total numeric := 0;
begin
  if p_period is null or p_period < 1
     or p_highs is null or p_lows is null or p_closes is null then
    return null;
  end if;

  v_count := coalesce(cardinality(p_closes), 0);
  if v_count <= p_period
     or cardinality(p_highs) <> v_count
     or cardinality(p_lows) <> v_count then
    return null;
  end if;

  for v_index in (v_count - p_period + 1)..v_count loop
    v_true_range := greatest(
      p_highs[v_index] - p_lows[v_index],
      abs(p_highs[v_index] - p_closes[v_index - 1]),
      abs(p_lows[v_index] - p_closes[v_index - 1])
    );
    v_total := v_total + v_true_range;
  end loop;

  return v_total / p_period;
end;
$function$;

create or replace function nexus_paper_internal.build_paper_signal(
  p_closes numeric[],
  p_highs numeric[],
  p_lows numeric[],
  p_candle_open_time timestamptz
)
returns jsonb
language plpgsql
immutable
parallel safe
security invoker
set search_path = pg_catalog, nexus_paper_internal
as $function$
declare
  v_count integer := coalesce(cardinality(p_closes), 0);
  v_fast_now numeric;
  v_slow_now numeric;
  v_fast_previous numeric;
  v_slow_previous numeric;
  v_rsi numeric;
  v_atr numeric;
  v_signal text := 'HOLD';
  v_reason text := 'No EMA crossover';
begin
  if v_count < 35 then
    return jsonb_build_object(
      'signal', 'HOLD',
      'atr', null,
      'snapshot', jsonb_build_object(
        'reason', 'Warm-up: at least 35 finalized candles required'
      )
    );
  end if;

  v_fast_now := nexus_paper_internal.ema_sma_seed(p_closes, 9);
  v_slow_now := nexus_paper_internal.ema_sma_seed(p_closes, 21);
  v_fast_previous := nexus_paper_internal.ema_sma_seed(p_closes[1:v_count - 1], 9);
  v_slow_previous := nexus_paper_internal.ema_sma_seed(p_closes[1:v_count - 1], 21);
  v_rsi := nexus_paper_internal.rsi_sma_recent(p_closes, 14);
  v_atr := nexus_paper_internal.atr_sma_recent(p_highs, p_lows, p_closes, 14);

  if v_fast_now is not null and v_slow_now is not null
     and v_fast_previous is not null and v_slow_previous is not null
     and v_rsi is not null then
    if v_fast_previous <= v_slow_previous
       and v_fast_now > v_slow_now
       and v_rsi >= 50 and v_rsi < 72 then
      v_signal := 'ENTRY_LONG';
      v_reason := 'EMA 9 crossed above EMA 21 with RSI confirmation';
    elsif v_fast_previous >= v_slow_previous
       and v_fast_now < v_slow_now then
      v_signal := 'EXIT_LONG';
      v_reason := 'EMA 9 crossed below EMA 21';
    end if;
  end if;

  return jsonb_build_object(
    'signal', v_signal,
    'atr', v_atr,
    'snapshot', jsonb_build_object(
      'strategy', 'ema_9_21_rsi_v1',
      'timeframe', '1m',
      'fast_ema_9', v_fast_now,
      'slow_ema_21', v_slow_now,
      'rsi_14', v_rsi,
      'atr_14', v_atr,
      'reason', v_reason,
      'candle_count', v_count,
      'candle_open_time', p_candle_open_time
    )
  );
end;
$function$;

create or replace function nexus_paper_internal.run_paper_trading_tick()
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public, nexus_paper_internal, pg_temp
as $function$
declare
  v_setting public.paper_bot_settings%rowtype;
  v_latest public.market_candles%rowtype;
  v_candle record;
  v_closes numeric[];
  v_highs numeric[];
  v_lows numeric[];
  v_decision jsonb;
  v_result jsonb;
  v_bots_seen integer := 0;
  v_candles_processed integer := 0;
  v_opened integer := 0;
  v_closed integer := 0;
  v_blocked integer := 0;
  v_errors integer := 0;
  v_pending boolean;
  v_started_at timestamptz := now();
  v_finished_at timestamptz;
begin
  -- One database-wide transaction lock prevents overlapping tick executions.
  if not pg_try_advisory_xact_lock(
    hashtextextended('nexus_paper_trading_sql_runner', 0)
  ) then
    return jsonb_build_object(
      'ok', true,
      'action', 'skipped',
      'reason', 'Another SQL-native paper runner tick is still active'
    );
  end if;

  insert into public.paper_runner_status (
    id, status, last_heartbeat_at, last_error, updated_at
  )
  values (
    'global', 'degraded', v_started_at,
    'SQL-native runner invocation in progress', v_started_at
  )
  on conflict (id) do update
    set status = 'degraded',
        last_heartbeat_at = excluded.last_heartbeat_at,
        last_error = excluded.last_error,
        updated_at = excluded.updated_at;

  for v_setting in
    select s.*
    from public.paper_bot_settings s
    where s.enabled = true
      and s.status in ('enabled', 'degraded', 'paused', 'error')
    order by s.updated_at asc
    limit 10
  loop
    v_bots_seen := v_bots_seen + 1;
    v_pending := false;

    begin
      select c.*
      into v_latest
      from public.market_candles c
      where c.market_id = v_setting.market_id
        and c.timeframe = v_setting.timeframe
        and c.is_final = true
      order by c.open_time desc
      limit 1;

      if not found
         or v_latest.close_time is null
         or v_latest.close_time > now()
         or v_latest.close_time < now() - interval '3 minutes' then
        update public.paper_bot_settings
        set status = case when user_paused then 'paused' else 'degraded' end,
            last_heartbeat_at = now(),
            last_error = 'Market candle feed is stale; no paper decisions were executed.',
            updated_at = now()
        where id = v_setting.id;

        v_blocked := v_blocked + 1;
        continue;
      end if;

      -- Match the Edge Function's 120-candle history and one-candle-per-bot
      -- processing bound. The oldest fresh pending candle is selected first.
      select recent.id, recent.open_time, recent.close_time
      into v_candle
      from (
        select c.id, c.open_time, c.close_time
        from public.market_candles c
        where c.market_id = v_setting.market_id
          and c.timeframe = v_setting.timeframe
          and c.is_final = true
        order by c.open_time desc
        limit 120
      ) as recent
      where (
          v_setting.last_processed_open_time is null
          or recent.open_time > v_setting.last_processed_open_time
        )
        and recent.close_time is not null
        and recent.close_time <= now()
        and recent.close_time >= now() - interval '3 minutes'
      order by recent.open_time asc
      limit 1;

      v_pending := found;

      if not v_pending then
        update public.paper_bot_settings
        set last_heartbeat_at = now(),
            last_success_at = now(),
            status = case when user_paused then 'paused' else 'enabled' end,
            last_error = null,
            updated_at = now()
        where id = v_setting.id;
        continue;
      end if;

      -- Build the same oldest-to-newest prefix the Edge Function uses for
      -- each candle decision, never including later candles in the signal.
      select
        array_agg(history.close order by history.open_time),
        array_agg(history.high order by history.open_time),
        array_agg(history.low order by history.open_time)
      into v_closes, v_highs, v_lows
      from (
        select limited.open_time, limited.close, limited.high, limited.low
        from (
          select c.open_time, c.close, c.high, c.low
          from public.market_candles c
          where c.market_id = v_setting.market_id
            and c.timeframe = v_setting.timeframe
            and c.is_final = true
          order by c.open_time desc
          limit 120
        ) as limited
        where limited.open_time <= v_candle.open_time
        order by limited.open_time asc
      ) as history;

      v_decision := nexus_paper_internal.build_paper_signal(
        v_closes, v_highs, v_lows, v_candle.open_time
      );

      v_result := public.nexus_process_paper_candle(
        v_setting.id,
        v_candle.id,
        coalesce(v_decision ->> 'signal', 'HOLD'),
        nullif(v_decision ->> 'atr', '')::numeric,
        coalesce(v_decision -> 'snapshot', '{}'::jsonb)
      );

      v_candles_processed := v_candles_processed + 1;

      if v_result ->> 'action' = 'opened' then
        v_opened := v_opened + 1;
      elsif v_result ->> 'action' = 'closed' then
        v_closed := v_closed + 1;
      elsif v_result ->> 'action' in ('blocked', 'duplicate') then
        v_blocked := v_blocked + 1;
      end if;

    exception when others then
      v_errors := v_errors + 1;
      update public.paper_bot_settings
      set status = case when user_paused then 'paused' else 'error' end,
          last_heartbeat_at = now(),
          last_error = left(sqlerrm, 500),
          updated_at = now()
      where id = v_setting.id;
    end;
  end loop;

  v_finished_at := now();

  insert into public.paper_runner_status (
    id, status, last_heartbeat_at, last_success_at, last_error,
    bots_seen, candles_processed, updated_at
  )
  values (
    'global',
    case when v_errors = 0 then 'healthy' else 'degraded' end,
    v_finished_at,
    case when v_errors = 0 then v_finished_at else null end,
    case when v_errors = 0 then null
         else 'One or more bot executions failed; inspect per-bot status.' end,
    v_bots_seen,
    v_candles_processed,
    v_finished_at
  )
  on conflict (id) do update
    set status = excluded.status,
        last_heartbeat_at = excluded.last_heartbeat_at,
        last_success_at = case
          when v_errors = 0 then excluded.last_success_at
          else public.paper_runner_status.last_success_at
        end,
        last_error = excluded.last_error,
        bots_seen = excluded.bots_seen,
        candles_processed = excluded.candles_processed,
        updated_at = excluded.updated_at;

  return jsonb_build_object(
    'ok', v_errors = 0,
    'service', 'nexus-sql-native-paper-runner',
    'mode', 'paper_only',
    'started_at', v_started_at,
    'finished_at', v_finished_at,
    'summary', jsonb_build_object(
      'bots_seen', v_bots_seen,
      'candles_processed', v_candles_processed,
      'opened', v_opened,
      'closed', v_closed,
      'blocked', v_blocked,
      'errors', v_errors
    )
  );
end;
$function$;

-- Internal functions are invocable only by the postgres role used by pg_cron.
revoke all on function nexus_paper_internal.ema_sma_seed(numeric[], integer)
  from public, anon, authenticated, service_role;
revoke all on function nexus_paper_internal.rsi_sma_recent(numeric[], integer)
  from public, anon, authenticated, service_role;
revoke all on function nexus_paper_internal.atr_sma_recent(numeric[], numeric[], numeric[], integer)
  from public, anon, authenticated, service_role;
revoke all on function nexus_paper_internal.build_paper_signal(numeric[], numeric[], numeric[], timestamptz)
  from public, anon, authenticated, service_role;
revoke all on function nexus_paper_internal.run_paper_trading_tick()
  from public, anon, authenticated, service_role;

grant execute on function nexus_paper_internal.ema_sma_seed(numeric[], integer) to postgres;
grant execute on function nexus_paper_internal.rsi_sma_recent(numeric[], integer) to postgres;
grant execute on function nexus_paper_internal.atr_sma_recent(numeric[], numeric[], numeric[], integer) to postgres;
grant execute on function nexus_paper_internal.build_paper_signal(numeric[], numeric[], numeric[], timestamptz) to postgres;
grant execute on function nexus_paper_internal.run_paper_trading_tick() to postgres;

comment on schema nexus_paper_internal is
  'Private NEXUS SQL-native paper-trading runner implementation; not exposed through the public Data API.';
comment on function nexus_paper_internal.run_paper_trading_tick() is
  'Runs a bounded, paper-only tick as the postgres pg_cron role; does not call an Edge Function or exchange order API.';
