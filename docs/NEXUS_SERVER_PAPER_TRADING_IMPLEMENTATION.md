# NEXUS Server-Side Paper Trading — Implementation Slice

**Current state:** production schema and security hardening are applied; the new Edge Function is deployed; website UI is merged to main; Cloudflare production rollout is not yet verified; no paper account or scheduler is active.  
**Mode:** paper-only. No exchange private keys, live orders, withdrawals or wallet signing.
## Risk tier
Moderate — additive virtual ledger and server-side execution; no real funds or exchange order placement.

## What is implemented

1. Database foundation
   - Owner-bound paper bot settings/events and global runner heartbeat.
   - Authenticated account provisioning with a fixed USD 10,000 virtual starting balance.
   - Per-account enable/pause and selected active Binance spot market.
   - Service-role-only atomic candle processing RPC.
   - Dedicated high-entropy runner secret generated inside Supabase Vault; service-role-only verifier.
   - One decision per bot/candle, row locks, finalized/fresh candle checks, fee/slippage, quantity precision and exchange minimums, aggregate exposure and daily loss controls, stop-loss/take-profit, fills and P&L.
   - User pause blocks new entries but leaves existing positions under exit management.
   - Authenticated account/control RPCs run as SECURITY INVOKER with owner-scoped RLS and limited column grants.

2. Server Edge Function
   - nexus-paper-trading-runner is deployed, version 1, with gateway JWT verification disabled only because the function validates a dedicated Vault-backed runner secret itself.
   - Uses a dependency-free Supabase REST client; no third-party SDK is bundled.
   - Processes bounded batches of fresh finalized 1-minute candles.
   - EMA 9/21 + RSI 14 entry/exit signals; ATR 14 risk sizing.
   - Stale-feed handling, per-bot errors and global heartbeat.

3. Website code merged to main
   - Server account creation and enable/resume/pause controls.
   - Enable remains disabled until a recent healthy server heartbeat is visible.
   - Separate server-side order/P&L history, distinct from browser-local demo history.
   - The browser-local demo remains separate and still stops when the page closes.

## Production verification

- Supabase project is ACTIVE_HEALTHY; organization plan is Free.
- Applied migrations: nexus_server_paper_trading_foundation and nexus_paper_rpc_invoker_security.
- The Vault runner secret exists; its value is not exposed or copied into the website.
- Dummy runner secret was rejected (false).
- A no-bot execution RPC test safely returned action=blocked, reason=Bot disabled.
- Invoker-rights check: account/control RPCs are not SECURITY DEFINER; anon cannot execute them; authenticated users can execute them.
- Supabase security advisor no longer flags the new account/control RPCs. Remaining advisor warnings are pre-existing functions/settings unrelated to this change.
- Paper accounts: 0. Active runner cron schedules: 0.
- Edge Function is deployed but has not yet been exercised with the Vault secret by a scheduler.
- Website UI is merged to main. Cloudflare Worker production rollout has not been verified from the available deployment connection.

## Free-plan quota and scheduler decision

The current organization is on the Free plan. Supabase includes 500,000 Edge Function invocations per month and does not include an uptime SLA; Free projects may pause after one week of inactivity. Live logs counted 18,812 invocations in the inspected 24-hour window, a simple 30-day run-rate of about 564,360. A one-minute runner would add up to 43,200 invocations per 30 days. This projection is not a billing statement, but it is enough to avoid activating another minute schedule without reviewing current quota/usage. No paid plan or infrastructure was enabled.

Therefore the scheduler script supabase/changes/activate_nexus_paper_runner.sql remains deliberately unapplied. The server engine is deployed but is NOT running 24×7 yet.

## CI and tests

- Frontend validation passed on the tested PR head.
- Backend source inventory/credential scan and Deno type-check passed on the tested PR head.
- Static JavaScript parse and duplicate HTML ID checks passed.
- The final invoker-rights SQL hardening migration was applied and verified with live privilege/policy queries and Supabase security advisors.
- Final frontend validation, backend source/credential scan, Deno type-check and PR change-report baseline checks passed on the merged PR head.
- Authenticated account creation/control in a real browser session, scheduler invocation, browser-closed continuity and end-to-end trade replay remain pending.

## Rollback

The website change is merged. If the server engine must be stopped after any future scheduler activation, disable each bot and unschedule the runner first. If the runner must be stopped after scheduler activation, disable each bot and unschedule the runner first. The additive database objects and function require a separately reviewed rollback; do not drop ledger tables containing any user data.
