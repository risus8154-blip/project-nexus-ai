# NEXUS Game Agent Runner

This Edge Function is a scheduled, read-only public-data monitor.

## Runtime

- Supabase Edge Function: `nexus-game-agent-runner`
- Authentication: `withSupabase({ auth: ["secret"] })`; platform JWT verification is disabled so the wrapper can validate the Vault-managed server secret.
- Schedule: `nexus-game-agent-runner-every-five-minutes`
- Batch size: at most 3 due tasks per invocation.
- Lease duration: 2 minutes.
- Successful Splinterlands balance snapshots are rescheduled for 15 minutes later.
- The task lease and completion RPCs are internal `nexus_private` functions. The public-schema invoker wrappers are executable only by `service_role`.

## Current adapter

`splinterlands-readonly` calls only the official public GET endpoint:

`https://api.splinterlands.com/players/balances?username=...`

The username is validated and the API host/path are fixed in source. Redirects are rejected, requests time out, and response size is capped. The adapter stores only a compact public balance snapshot.

## User workflow

A signed-in user opens Web3 Games Center, enters their public Splinterlands username and explicitly starts a read-only monitor. The browser inserts only an owned `read_status` task. Users can pause or resume queued tasks. Supabase RLS isolates tasks by `auth.uid()`.

## Hard limits

This runner never creates accounts, logs into game accounts, plays battles, farms, harvests, claims rewards, submits blockchain transactions, signs wallet actions, or bypasses CAPTCHA, anti-cheat, bot detection, rate limits, KYC or region restrictions.

The Splinterlands adapter is not an automated player. It does not call active-battle endpoints. Any future gameplay adapter requires a separate review of the game's current official terms and a clearly documented permission scope; no permission is inferred from this read-only adapter.

## Operations and rollback

To pause the scheduler, deactivate the Cron job named `nexus-game-agent-runner-every-five-minutes` before changing the Edge Function. To remove it, unschedule that exact job. Keep the queue and registry tables intact until task data has been backed up and a separate rollback has been reviewed.

Never print or copy Vault secrets, service-role credentials, game passwords, wallet keys or tokens into logs, source code, issue comments or user-visible output.


## Pause controls and progress events (2026-12-04)

The runner checks global, game-specific and per-user (including `*` all-games) pause state both in the database claim RPC and immediately before the adapter call. On pause it releases the lease back to the queue, resets the consumed lease attempt, schedules a five-minute recheck, and writes a `paused` event. Lease, success, retry and failure outcomes are written to a bounded server-only event ledger. The public UI offers a user-scoped emergency pause for all that user's agents.

The function is still read-only: only `read_status` for `splinterlands-readonly` is accepted. These controls are infrastructure, not evidence that 24×7 gameplay is activated.
