# NEXUS Server-Side Paper Trading — Implementation Slice

**Status:** implementation prepared in an isolated branch; not deployed; no scheduler active.  
**Mode:** paper-only. No exchange private keys, live orders, withdrawals or wallet signing.

## What this change adds

1. `supabase/changes/20261202_server_paper_trading.sql`
   - Owner-bound `paper_bot_settings` and `paper_bot_events`.
- Global `paper_runner_status` heartbeat row, readable by signed-in users; the service updates it on every invocation.
   - RLS owner-read policies; authenticated settings writes are restricted to ownership-checking RPCs.
   - Authenticated account provisioning with a fixed USD 10,000 virtual starting balance.
   - Explicit per-account enable/pause RPC and a selected active Binance spot market.
   - Service-role-only atomic candle processing RPC.
   - Generates a dedicated high-entropy runner secret inside Supabase Vault and exposes only a service-role-only verifier RPC; the secret is never returned to the browser.
   - One event per bot/candle, row locks, fresh finalized-candle checks, simulated fee/slippage, sizing limits, daily loss guard, stop-loss/take-profit, fills and P&L ledger updates.
   - Bot starts disabled by default. A user pause blocks new entries but keeps the runner active only long enough to manage an existing position to exit; market switching is blocked while a position is open.

2. `supabase/functions/nexus-paper-trading-runner/index.ts`
   - Server-side Deno Edge Function with a function-local Deno config and pinned `@supabase/supabase-js@2.117.2` dependency.
   - Requires a dedicated `NEXUS_PAPER_RUNNER_SECRET`; uses service-role credentials only in server environment.
   - Processes bounded batches of finalized 1-minute candles.
   - EMA 9/21 + RSI 14 entry/exit signals; ATR 14 risk sizing.
   - Stale-feed handling, per-bot errors, heartbeats, retry-on-next-run for degraded feeds.
   - No LLM calls and no real-money execution in the trading loop.

3. `index.html`
   - Distinguishes the existing browser-local demo from a future server runner.
   - Shows an honest server status panel; it does not pretend the runner or 24×7 scheduler is active.

4. `scripts/nexus-ci-check.mjs`
   - Adds static release gates for disabled-by-default settings, RLS, idempotency, service-role-only RPC, risk controls, secret auth and truthful UI labels.

## Current infrastructure facts verified 2026-12-02

- Supabase project is ACTIVE_HEALTHY and its organization subscription is **Free**.
- Existing market ingestion stores finalized 1-minute candles.
- Existing paper ledger tables exist, but the inspected `paper_accounts` table had no accounts.
- The existing worker runner is a research task worker, not a paper execution engine.
- There is no dedicated paper runner schedule in production.
- Free-plan project pause/quota constraints mean an always-on 24×7 promise cannot be made from the current plan.

## Deployment is deliberately gated

This PR does **not**:
- apply the SQL to production;
- deploy or replace any existing Edge Function;
- create a Vault secret;
- create or enable a cron job;
- create a user paper account;
- enable a strategy;
- change the Cloudflare Worker or live website.

Before production activation:
1. Review the SQL against the live schema and run Supabase security/performance advisors.
2. Apply the additive SQL through a reviewed migration.
3. Deploy this new function with `verify_jwt=false` only because it enforces a dedicated high-entropy server secret itself.
4. The migration provisions a dedicated runner secret in Supabase Vault. The Edge Function verifies the incoming header through a service-role-only verifier RPC; the service-role key remains server-side and is never placed in HTML or browser storage.
5. Test account provisioning and enable/pause using an authenticated test account.
6. Replay finalized candles and verify no duplicate orders/fills, owner isolation, stop/target priority, fees, P&L and kill switch.
7. Confirm the selected hosting plan supports the desired schedule and cost. Do not promise uninterrupted 24×7 on the current Free plan.
8. Only then run the separately gated `supabase/changes/activate_nexus_paper_runner.sql` scheduler script and test that the service continues while the website is closed.
9. Monitor heartbeat, last processed candle, stale-feed state, error rate, DB usage and quotas. Keep rollback ready.

## Known limits of this first implementation slice

- First strategy is long-only spot EMA 9/21 + RSI 14 with ATR-based stop distance.
- First timeframe is 1 minute, matching the current inspected candle feed.
- No shorting, leverage, live trading, AI-generated strategy execution or high-frequency trading.
- The 10,000 events/orders per second goal is not implemented or claimed; it needs separate isolated load tests.
- A successful static CI check is not a substitute for PostgreSQL migration validation, Deno type-checking, runtime tests or a browser-closed scheduler test.
