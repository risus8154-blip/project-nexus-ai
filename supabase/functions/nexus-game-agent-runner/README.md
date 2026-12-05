# NEXUS Game Agent Runner

Scheduled, lease-based game monitoring with fail-closed per-game registry checks.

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

The public adapters use fixed HTTPS hosts and paths, GET only, redirect rejection, omitted credentials, bounded timeouts and bounded JSON response sizes. Snapshots contain aggregate metrics, collection counts, top-level status/version and object key names only.

## Activation gate
A game remains unavailable until its registry row is explicitly active with `automation_status='read_only'`, `read_status` permission, the exact adapter version, and current official terms/API evidence. Adapter code alone does not activate a game. Missing or stale evidence fails closed. Fractal Arena is not activated in production yet: its official agent API documentation is public, but a separate current publisher Terms page and the exact permitted read scope have not been independently confirmed in NEXUS's registry.

## User workflow
A signed-in user may create only an owned `read_status` task after a game is activated in the registry. Supabase RLS isolates tasks by `auth.uid()`. No public account or agent is created automatically.

## Hard limits
No game account registration, gameplay, farming, harvesting, reward claims, market orders, paid entries, wallet connection, transaction signing, transfers, CAPTCHA/anti-cheat/bot-detection bypass, or rate-limit evasion. ChainMMO's API supports unsigned transaction intents, but this NEXUS adapter does not call them. Fractal Arena gameplay is deliberately not connected; its API exposes actions that can stake/spend FA and withdraw, which remain out of scope without explicit per-action approval.

## Rollback
Disable the exact Cron job `nexus-game-agent-runner-every-five-minutes` before changing runtime code. Revert the runner deployment and corresponding Git commit; retain queue/registry records until reviewed.
Never log or expose Vault secrets, service-role credentials, game passwords, wallet keys or tokens.
