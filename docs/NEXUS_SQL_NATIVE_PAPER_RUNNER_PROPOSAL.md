# NEXUS SQL-Native Paper Runner — Proposal

**Review date:** 2026-12-03  
**State:** proposal on an isolated GitHub branch; not installed in Supabase and not scheduled.  
**Mode:** paper-only. No exchange order API, private keys, wallet signing, deposits or withdrawals.

## Why this proposal exists

The current nexus-paper-trading-runner Edge Function is deployed, but scheduling it every minute would add up to 43,200 Edge Function invocations per 30 days. The current Supabase organization is on the Free plan, whose included Edge Function quota is 500,000 invocations/month. Supabase also notes that Edge Function invocations are counted per request and that exceeding a Free-plan quota can trigger a grace period/restrictions rather than a paid overage invoice.

A read-only log inspection on 2026-12-03 found 18,860 function_edge_logs events in the inspected 24-hour window. A straight 30-day projection is approximately 565,800 events. This is a logs-based approximation, **not** the organization billing/usage meter; it indicates that current usage needs review even before adding another Edge Function schedule.

The live database already has pg_cron 1.6.4 and pg_net 0.20.4 installed. There were 17 active cron jobs at review time:
- 15 jobs call Edge Functions.
- 2 jobs run SQL-only retention work.
- Existing cron jobs run as database role postgres.
- The 13 one-minute ingestion jobs each had 1,440 successful runs in the inspected 24-hour window; the remaining jobs also showed successful runs in that window.

A SQL-only paper runner would add **zero Edge Function invocations**. It still uses Postgres compute and is not a free uptime guarantee.

## Live baseline observed on 2026-12-03

- Supabase project reported ACTIVE_HEALTHY; the organization plan reported Free.
- pg_cron and pg_net are enabled.
- paper_accounts rows: 0.
- paper_bot_settings rows: 0; enabled bots: 0.
- paper_runner_status rows: 0.
- Recent finalized 1-minute candles were present (660 across markets in the read-only query).
- The existing public nexus_process_paper_candle(uuid,bigint,text,numeric,jsonb) RPC is owned by postgres, is SECURITY INVOKER, and postgres can execute it; anon cannot.
- The production Edge Function source currently uses: maximum 10 bots per run, maximum 1 candle per bot per run, 120-candle history, 3-minute freshness window, EMA 9/21, RSI 14 and ATR 14.
- The public Cloudflare Worker site loaded in a read-only browser smoke test. Its Paper Trading page displayed both the browser-local demo and separate server paper engine controls. The server engine displayed NOT ACTIVE; the Trade History page displayed a separate server-side paper orders card. The deployed Worker commit/version was **not** verified from Cloudflare deployment history.

## Proposed implementation

The file supabase/changes/propose_nexus_sql_native_paper_runner.sql defines a private nexus_paper_internal schema and these functions:

1. ema_sma_seed: reproduces the current Edge Function's EMA initialization (SMA seed, then recursive EMA).
2. rsi_sma_recent: reproduces the current simple-average RSI calculation, including the no-loss and flat-series cases.
3. atr_sma_recent: reproduces the current simple-average true-range calculation.
4. build_paper_signal: emits the same EMA 9/21 + RSI entry/exit signals and ATR snapshot as the current Edge Function.
5. run_paper_trading_tick: processes at most 10 enabled bots and at most one fresh finalized candle per bot per tick, using a 120-candle history and 3-minute freshness limit. It delegates all ledger mutations and risk checks to the existing atomic public.nexus_process_paper_candle RPC.

The runner uses a transaction-scoped advisory lock to prevent overlapping runs, records the existing global heartbeat, updates per-bot health, catches per-bot failures, and leaves the account/order/position ledger logic in the existing RPC.

### Security boundaries

- Functions live outside the exposed public schema.
- The implementation functions are explicitly SECURITY INVOKER; none use SECURITY DEFINER.
- Schema usage and function execution are granted only to the postgres role used by the existing pg_cron jobs. PUBLIC, anon, authenticated and service_role are explicitly revoked.
- The job does not call an Edge Function, read Vault secrets, or contact an exchange.
- The existing per-account opt-in, account ownership, user pause, daily-loss, exposure, stop-loss, take-profit, fee/slippage and idempotency controls remain inside the atomic database RPC.
- The SQL runner does not create a paper account or enable any bot. The account count remains zero until a user explicitly signs in and provisions an account.

## Files in this proposal

- supabase/changes/propose_nexus_sql_native_paper_runner.sql — implementation proposal only; not an applied migration.
- supabase/changes/test_nexus_sql_native_paper_runner.sql — focused formula regression tests for EMA, RSI, ATR and signal warm-up/filter behavior.
- supabase/changes/activate_nexus_sql_native_paper_runner.sql — separate opt-in cron activation script. **Do not run automatically.**

## Required gates before activation

1. Run the formula regression tests in a disposable/staging database and compare SQL outputs against the current Edge Function on recorded candle sequences.
2. Review the SQL functions and confirm the private schema is not exposed by the Data API.
3. Check query plans and relevant indexes for market_candles(market_id,timeframe,is_final,open_time).
4. Measure Postgres CPU/compute and Cron run duration; keep concurrent jobs bounded.
5. Verify the Free-plan organization usage page and the project's compute/uptime constraints.
6. Require an authenticated user to provision their own paper account and explicitly enable their bot.
7. Only then consider manually running the activation script. This PR does not authorize production activation.

## Reliability and capacity limitations

- A one-minute pg_cron schedule is a one-minute decision cadence, not high-frequency execution.
- The implementation processes at most 10 bots and one candle per bot per tick. It does not support or claim 10,000 trades/second.
- A SQL-only job avoids the extra Edge Function invocation quota, but still consumes database resources.
- Supabase Free does not provide an uptime SLA. This proposal cannot honestly guarantee uninterrupted 24×7 service on the Free plan; the project can still be affected by platform availability, pauses, maintenance and quota/resource limits.
- No live-money trading, exchange order placement, private keys, withdrawals or wallet signing are included.

## Rollback

If activated, first unschedule nexus-sql-paper-runner-every-minute using the commented rollback query in the activation script. Do not drop paper ledger tables. Removing the private helper functions/schema is a separate reviewed cleanup and should only happen after the scheduler is stopped and no dependent function remains.

## Test status

- The SQL regression test file is added but has **not yet been run** against a disposable/staging database.
- The live account/bot counts are zero, so no real paper trade was executed during this review.
- No production schema changes, cron schedules, bot settings, accounts or Edge Functions were changed by this proposal.
