# NEXUS Server-Side 24x7 Paper Trading — Architecture and Readiness

**Date:** 2026-12-02  
**Status:** Engineering plan based on live project inspection  
**Production changes:** None  
**Live trading:** Disabled

## User requirement

The paper-trading engine must continue independently of the website, browser, phone, or user session. It should start automatically, run on server infrastructure, persist virtual orders/fills/positions, recover after failures, and expose status through the website dashboard.

## Verified current infrastructure

- Supabase project is currently `ACTIVE_HEALTHY`.
- `pg_cron` and `pg_net` extensions are installed.
- 12 market-ingestion cron jobs are active every minute.
- Market candle data exists for many Binance USDT pairs at 1-minute resolution, with recent records observed during inspection.
- The existing `nexus-worker-runner` is a research-task worker, not a paper-trading execution engine.
- The existing website bot is browser-local and cannot run after the browser closes.
- `paper_accounts`, `paper_orders`, `paper_fills`, and `paper_positions` tables already exist, with owner-read RLS policies.
- Current `paper_accounts` count is zero. Therefore there is no server-side account that can currently receive virtual trades.
- Existing cron jobs include a time-limited research worker schedule, not a continuous paper-trading schedule.

## Target architecture

```text
Market exchanges
    |
    v
Existing scheduled market-data ingestion (currently every minute)
    |
    v
market_candles / market_tickers
    |
    v
pg_cron scheduler (server-side, independent of website)
    |
    v
nexus-paper-trading-runner Edge Function
    |
    +--> validate market data freshness and sequence
    +--> load explicitly enabled paper bot settings
    +--> calculate deterministic strategy signals
    +--> enforce account risk limits and kill switch
    +--> submit simulated orders only
    |
    v
Atomic database transaction / idempotent execution RPC
    |
    +--> paper_orders
    +--> paper_fills
    +--> paper_positions
    +--> paper_accounts balances / P&L
    +--> runner heartbeat and audit events
    |
    v
Website dashboard (read-only status and controls)
```

The website is a dashboard and control surface, not the process that keeps the bot alive.

## Required work before activation

### P0 — account and opt-in model
1. Provide a secure authenticated account-provisioning path for a user's paper account.
2. Add a per-account bot setting with explicit enabled/paused state, selected markets, timeframe, strategy version, and risk limits.
3. Do not auto-trade any account until its owner has explicitly enabled the paper bot.
4. Add a server-side kill switch and per-account pause control.
5. The current account count is zero, so no orders can be generated until an account is provisioned and enabled.

### P1 — persistent execution engine
1. Implement a dedicated `nexus-paper-trading-runner` Edge Function.
2. Invoke it from `pg_cron` using `pg_net` and a server-held secret in Supabase Vault.
3. Start at one-minute candle-close cadence because the verified candle feed is minute-based.
4. Use a database transaction/RPC for each simulated order lifecycle so order, fill, position and balance changes are atomic.
5. Use unique idempotency keys derived from account, strategy version, market and candle close time to prevent duplicate trades on retries.
6. Track runner heartbeat, last processed candle, stale feed, failures and recovery state.
7. Process only finalized candles and reject stale or out-of-order data.
8. Persist all paper trading state in Postgres; never depend on browser localStorage for the server engine.

### P2 — correctness and risk gates
- Simulated fees, spread and slippage.
- Max exposure, max open positions, per-trade risk and daily loss limits.
- No negative cash balance or impossible position quantities.
- Duplicate cron invocation must not duplicate fills.
- Concurrent invocations must not double-process a candle.
- Recovery after function timeout, database reconnect, or project restart.
- Full audit trail for every decision and simulated fill.
- Every output visibly marked PAPER / SIMULATED.

### P3 — website dashboard
- Server bot status: running, paused, stale-data, degraded, error.
- Last heartbeat and last processed candle.
- Account balance, positions, orders, fills and P&L read from server tables.
- Pause/resume and emergency stop.
- Display that server execution is independent of the website.

## Performance and cadence truth

The existing market-candle feed is minute-based. A cron-triggered function every minute can support a 24/7 candle-based demo bot, but it cannot promise tick-by-tick or 10,000 simulated orders per second.

10,000 events/sec is a separate benchmark target requiring a dedicated load-test environment, a suitable event-stream/queue architecture, optimized transactional storage, and measured latency/error-rate evidence. Do not send such load to production.

## Hosting and availability limits

A scheduled Edge Function is server-side and continues while the Supabase project and scheduler are available; it does not require the website to be open. It is not a permanently running in-memory process. Actual 24/7 availability depends on the hosting plan, project pause/suspend behavior, service limits, database health, provider availability, and billing. Do not promise always-on uptime on a free/sleeping tier. Confirm the project's plan and cost limits before enabling a permanent schedule.

## Security boundaries

- No real-money orders, withdrawals, wallet signing, or exchange private trading keys.
- Market-data integrations remain read-only.
- Use least-privilege secrets stored server-side; never expose secrets in the website.
- Do not grant broad public write access to paper tables.
- Authenticated users can only read their own account and paper history.
- Scheduler authentication must be checked server-side.
- Do not let LLM-generated text directly place simulated or live orders; deterministic strategy code and risk checks own execution.
- Human approval remains required for any future live-trading feature.

## Acceptance criteria

The server bot is not considered active until all are true:
1. A user's paper account is created through authenticated, owner-bound provisioning.
2. That account has an explicitly enabled paper strategy.
3. The cron job exists and is active.
4. The scheduled Edge Function authenticates correctly and records heartbeats.
5. A test candle creates at most one simulated order/fill.
6. Replaying the same candle does not duplicate a fill.
7. Risk limits and kill switch prevent prohibited orders.
8. The browser can be closed while the runner continues to process scheduled candles.
9. Failure/recovery and stale-data tests pass.
10. The website shows the actual server runner status and latest heartbeat.

## Change report

**Before:** browser-local paper bot only; no server-side paper accounts exist; no paper-trading cron job exists. Market data is already ingested by scheduled server jobs every minute.

**After this change:** this document records the verified baseline and a safe architecture/acceptance plan. No function, database schema, cron schedule, secret, or production setting has been changed.

**Why:** the user's clarified requirement is true server-side 24x7 operation, not auto-start when a browser page opens.

**Expected effect:** provides a verifiable path to keep virtual trading running independently of the website, subject to hosting availability and account opt-in.

**Risk tier:** planning/documentation only.

**Tests:** read-only inspection of Supabase project health, Edge Function inventory, market-candle freshness, paper-account count, existing cron jobs, RLS policies and official Supabase scheduling documentation.

**Deployment:** not deployed.

**Rollback:** close this documentation PR. No production rollback is needed.
