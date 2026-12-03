-- Focused regression tests for NEXUS SQL-native signal helpers.
-- Run only after proposal SQL is installed in a disposable/staging database.
-- No account, order, fill, position, or scheduler state is created by these tests.

do $tests$
declare
  v_result numeric;
  v_signal jsonb;
  v_closes numeric[];
  v_highs numeric[];
  v_lows numeric[];
begin
  -- EMA implementation matches the Edge Function's SMA seed + recurrence.
  v_result := nexus_paper_internal.ema_sma_seed(
    array[1,2,3,4,5]::numeric[], 3
  );
  if v_result is distinct from 4::numeric then
    raise exception 'EMA regression failed: expected 4, got %', v_result;
  end if;

  if nexus_paper_internal.ema_sma_seed(array[1,2]::numeric[], 3) is not null then
    raise exception 'EMA warm-up regression failed';
  end if;

  if nexus_paper_internal.rsi_sma_recent(array[1,2,3]::numeric[], 2) <> 100 then
    raise exception 'RSI all-gains regression failed';
  end if;
  if nexus_paper_internal.rsi_sma_recent(array[3,2,1]::numeric[], 2) <> 0 then
    raise exception 'RSI all-losses regression failed';
  end if;
  if nexus_paper_internal.rsi_sma_recent(array[5,5,5]::numeric[], 2) <> 50 then
    raise exception 'RSI flat-series regression failed';
  end if;

  v_result := nexus_paper_internal.atr_sma_recent(
    array[2,3,4]::numeric[],
    array[0,1,2]::numeric[],
    array[1,2,3]::numeric[],
    2
  );
  if v_result is distinct from 2::numeric then
    raise exception 'ATR regression failed: expected 2, got %', v_result;
  end if;

  select
    array_agg(n::numeric order by n),
    array_agg((n + 1)::numeric order by n),
    array_agg((n - 1)::numeric order by n)
  into v_closes, v_highs, v_lows
  from generate_series(1, 34) as valueset(n);

  v_signal := nexus_paper_internal.build_paper_signal(
    v_closes, v_highs, v_lows, now()
  );
  if v_signal ->> 'signal' <> 'HOLD'
     or v_signal #>> '{snapshot,reason}'
       <> 'Warm-up: at least 35 finalized candles required' then
    raise exception 'Signal warm-up regression failed: %', v_signal;
  end if;

  select
    array_agg(n::numeric order by n),
    array_agg((n + 1)::numeric order by n),
    array_agg((n - 1)::numeric order by n)
  into v_closes, v_highs, v_lows
  from generate_series(1, 35) as valueset(n);

  v_signal := nexus_paper_internal.build_paper_signal(
    v_closes, v_highs, v_lows, now()
  );
  if v_signal ->> 'signal' <> 'HOLD'
     or (v_signal #>> '{snapshot,rsi_14}')::numeric <> 100 then
    raise exception 'RSI entry filter regression failed: %', v_signal;
  end if;
end;
$tests$;

select 'NEXUS SQL-native paper signal helper tests passed' as test_result;
