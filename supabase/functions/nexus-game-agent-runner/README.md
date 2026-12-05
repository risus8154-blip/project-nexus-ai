# NEXUS Game Agent Runner

Scheduled, lease-based game monitoring and explicitly approved no-wallet agent registration with fail-closed per-game registry checks.

## Runtime
- Supabase Edge Function: `nexus-game-agent-runner`
- Authentication: server scheduler secret via `withSupabase({ auth: ["secret"] })`; platform JWT verification remains disabled because the wrapper validates the Vault-managed secret.
- Schedule: `nexus-game-agent-runner-every-five-minutes`
- Batch size: at most 3 tasks per invocation; each task has a bounded lease and retry budget.
- Global, game-level and per-user pause controls are checked before any adapter request.
- Successful snapshots are rescheduled for 15 minutes later.

## Read-only adapters
- `splinterlands-readonly`: official public player balance endpoint. Requires the user's public username.
- `clawcity-public-readonly`: documented public `GET /api/world/status` endpoint. No agent registration or authenticated actions.
- `chainmmo-public-readonly`: documented public `GET /health` endpoint. No character, wallet, transaction-intent or signing calls.
- `fractal-arena-public-readonly`: documented public `GET /agents/state` endpoint. Reads only public API capability metadata and persists aggregate counts/keys; wallet/deposit fields and values are discarded.
- `fractal-arena-agent`: one-time `POST /agents/register` with a NEXUS-generated public name and no wallet fields. The returned API key is immediately stored in Supabase Vault through service-role-only RPCs. It is never written to task results, logs or browser storage. After registration, a private `GET /agents/me` monitor is queued automatically; it retains only allowlisted numeric balance/energy metrics and discards wallet/profile identifiers.

The public adapters use fixed HTTPS hosts and paths, GET only, redirect rejection, omitted credentials, bounded timeouts and bounded JSON response sizes. Snapshots contain aggregate metrics, collection counts, top-level status/version and object key names only.

## Activation gate
Read-only games require an active `read_only` registry row, `read_status` permission, the exact adapter version, and current official evidence. Fractal Arena account registration is separately enabled only for the documented no-wallet `POST /agents/register` endpoint. Its official AI-agent guide is the permission reference; no separate game Terms URL was identified, so the registry evidence records that limitation and restricts the enabled action to account registration only. Gameplay, wallet linking, deposits, staking, paid entries, market orders, reward claims and withdrawals remain disabled.

## User workflow
A signed-in user may create owned read-only monitor tasks or explicitly approve one Fractal Arena `account_registration` task. Supabase RLS isolates tasks by `auth.uid()`. Registration uses a NEXUS-generated public agent name, no wallet address, no signature and no deposit. The account is created only after the user clicks the registration button.

## Hard limits
No gameplay, farming, harvesting, reward claims, market orders, paid entries, wallet connection, transaction signing, transfers, CAPTCHA/anti-cheat/bot-detection bypass, or rate-limit evasion. The Fractal Arena registration task has one attempt to avoid duplicate accounts after an ambiguous provider response. Its account-status monitor is read-only and runs every 15 minutes; observed balance deltas are deduplicated and explicitly labelled unclassified. ChainMMO's API supports unsigned transaction intents, but this NEXUS adapter does not call them. Fractal Arena gameplay is deliberately not connected; its API exposes actions that can stake/spend FA and withdraw, which remain out of scope without explicit per-action approval.

## Rollback
Disable the exact Cron job `nexus-game-agent-runner-every-five-minutes` before changing runtime code. Revert the runner deployment and corresponding Git commit; retain queue/registry records until reviewed.
Never log or expose Vault secrets, service-role credentials, game passwords, wallet keys or tokens.
