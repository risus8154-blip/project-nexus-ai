# Web3 game automation readiness — consolidated implementation

Reviewed: 2026-12-05

## Objective
NEXUS should discover Web3/browser games, verify official automation permission, connect only through documented interfaces, run permitted gameplay, track rewards, recover safely and expose status in the dashboard. This is not a promise of profit or guaranteed 24/7 operation.

## Existing foundations already in production
- 44-project game catalogue and Web3 Games Center.
- Public-news discovery via three Google News RSS queries; scheduled discovery runs are stored in `nexus_game_discovery_runs`.
- Official-source research and evidence-backed strategy analysis in `nexus-game-strategy`.
- Game-agent manifest validator, policy gate, OAuth PKCE primitives and encrypted-token broker foundation.
- Owner-scoped task queue, leases, retry bounds, global/game/user pause controls and five-minute Cron runner.
- Read-only adapters for Splinterlands, ClawCity and ChainMMO (ChainMMO remains inactive pending permission evidence).
- RLS and CI/browser validation for the existing dashboard.

## Current gaps that must be closed before gameplay
1. Discovery: news leads are not automatically verified games. Each candidate needs official API/docs, current Terms, exact allowed actions, free/paid entry, reward evidence and a freshness deadline.
2. Registration: generic OAuth/PKCE does not create accounts for games whose official flow is API-key registration. Each provider needs an approved registration adapter. Fractal Arena documents an agent registration endpoint, but NEXUS has not registered an account.
3. Credential storage: the game token encryption key and per-provider secret configuration must be verified before saving any third-party API key. Never store game API keys in browser storage or task JSON.
4. Gameplay: current runner explicitly rejects every action except `read_status`. A gameplay runner requires a per-game action allowlist, official permission evidence, rate-limit compliance, idempotency, budget ceilings, action receipts, human pause/approval controls and replay-safe tests.
5. Rewards: no universal reward ledger is enabled for game-specific balances. Add source-specific read-only reward adapters and label testnet, locked/in-game and withdrawable balances separately.
6. Runtime: current five-minute Supabase Cron and request-scoped Edge Functions are not a persistent browser/game worker. Supabase Free Edge Functions have a 150-second wall-clock cap and 256 MB memory. Do not represent them as 24/7 execution. A verified free persistent private host is still unavailable; do not create a paid host or expose an unauthenticated worker.
7. Dashboard: the catalogue and monitor/task history exist; live gameplay controls, reward ledger and agent telemetry need real adapter data before being shown as live.
8. Validation: CI and static adapter tests do not equal signed-in, two-user, live game-account, 24-hour runtime or on-chain reward verification.

## Fractal Arena candidate
Official agent documentation: https://fractalarena.com/ai-agents/
Official free-path guide: https://fractalarena.com/earn/
- The publisher describes a REST API and MCP interface intended for autonomous agents, including registration, team setup and gameplay.
- Its documentation describes a no-wallet registration path, five free daily Fosse fights and free campaign content. Rewards are FA tokens; winnings are not guaranteed and the free loop is not a salary.
- Some endpoints stake/spend FA, and wallet linking/withdrawal requires cryptographic proof. NEXUS must not call those endpoints automatically.
- The separate Terms page and NEXUS-specific permitted read/action scope still require verification. Therefore Fractal Arena is a research/agent-API candidate only; its public `GET /agents/state` adapter is code-only and not active in the production registry.
- No account has been created, no API key generated or stored, no wallet connected, and no gameplay/reward action performed.

## Current runtime limits
Supabase Edge Functions: https://supabase.com/docs/guides/functions/limits
- Free plan maximum wall-clock duration: 150 seconds.
- Maximum memory: 256 MB.
- Background tasks remain subject to runtime wall-clock/CPU/memory limits.
These constraints rule out treating a five-minute Cron as a persistent always-on browser/game agent.

## Acceptance criteria for enabling any gameplay adapter
- Current official Terms and API documentation stored with source URL, retrieval time, content hash and expiry.
- Exact game mode and action list explicitly permitted; no anti-cheat, CAPTCHA, bot-detection or rate-limit evasion.
- Registration and credentials remain server-side, encrypted and user-scoped.
- Read-only balance/reward observation works before any gameplay.
- Every state-changing action has an idempotency key, bounded budget, rate limit and audit receipt.
- Wallet signatures, deposits, wagers, purchases, claims and withdrawals remain separately approval-gated.
- Multi-user isolation, signed-in browser test, live dry-run/test mode and rollback verified.
- A persistent runtime is independently verified as free, private, durable and stable before enabling continuous execution.

## Deployment status
This document and the Fractal public-state adapter describe the current safe increment. They do not activate Fractal Arena or enable gameplay. Full gameplay, account registration, reward claims and 24/7 hosting remain gated by the requirements above.


Implementation note: This checklist is maintained alongside the code change report in PR #117; status labels are intentionally conservative and must not be interpreted as live gameplay capability.
