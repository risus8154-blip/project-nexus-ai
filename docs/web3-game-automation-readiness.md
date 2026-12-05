# Web3 game automation readiness — consolidated implementation

Reviewed: 2026-12-05

## Objective
NEXUS must research only crypto/Web3 and crypto browser games that have a credible, explicit AI-agent/autoplay support signal. Ordinary non-crypto games, generic crypto news and games with prohibited or unclear bot permission are outside scope. A news lead is never proof of permission: official publisher Terms/API evidence must be reviewed before account linking or gameplay is enabled. This is not a promise of profit or guaranteed 24/7 operation.

## Research scope lock

The live website's strategy endpoint and Games Center are subject to the same gate: only registry entries currently marked permitted, with gameplay in the action allowlist and unexpired evidence, may be researched or analyzed. Saved strategy reports from read-only/out-of-scope games are hidden. The currently eligible entry is Fractal Arena; Splinterlands remains read-only and cannot enter the AI-autoplay research flow.

- Discovery feeds are crypto/Web3-game-only and include AI-agent API, MCP, autonomous gameplay, bot permission or autoplay-support terms in every query.
- Ingestion requires crypto/Web3 + game signals and explicit gameplay-level AI-agent/automation-support language. A read-only API mention alone is not enough. Ordinary browser games, generic crypto projects and explicit anti-bot/prohibition references are discarded before persistence.
- The official strategy endpoint independently requires an active, unexpired registry row with `automation_status=permitted` and `permitted_actions` containing `gameplay`; analysis also requires official Terms/API evidence from the registered publisher domain. The static Splinterlands SDK research path is disabled because that registry entry is read-only.
- Search/news text is only a lead. `verification_status` remains `unverified`; official publisher Terms/API evidence must be checked separately. No candidate is added to the gameplay registry or auto-registered merely because it passes discovery.
- Games whose official rules are silent or ambiguous about AI autoplay remain ineligible until explicit permission is verified.

## Existing foundations already in production
- 44-project game catalogue and Web3 Games Center.
- Public-news discovery via three Google News RSS queries; scheduled discovery runs are stored in `nexus_game_discovery_runs`.
- Official-source research and evidence-backed strategy analysis in `nexus-game-strategy`, now restricted to active registry entries with current `permitted` status and the `gameplay` action. Read-only games such as Splinterlands are excluded from strategy research; saved strategy reports are filtered to currently eligible games.
- Game-agent manifest validator, policy gate, OAuth PKCE primitives and encrypted-token broker foundation.
- Owner-scoped task queue, leases, retry bounds, global/game/user pause controls and five-minute Cron runner.
- Read-only adapters for Splinterlands and the ChainMMO health endpoint (ChainMMO remains inactive pending publisher permission evidence). ClawCity is archived/offline and is not an executable game integration.
- RLS and CI/browser validation for the existing dashboard.

## Current gaps that must be closed before gameplay
1. Discovery: news leads are not automatically verified games. Each candidate needs official API/docs, current Terms, exact allowed actions, free/paid entry, reward evidence and a freshness deadline.
2. Registration: generic OAuth/PKCE does not create accounts for games whose official flow is API-key registration. Each provider needs an approved registration adapter. Fractal Arena documents an agent registration endpoint, but NEXUS has not registered an account.
3. Credential storage: the game token encryption key and per-provider secret configuration must be verified before saving any third-party API key. Never store game API keys in browser storage or task JSON.
4. Gameplay: a single Fractal Arena free-Fosse gameplay action adapter is implemented in the pending PR. It is not deployed or live-tested. Other games still have no certified gameplay adapters. Paid matches and all financial actions remain disabled.
5. Rewards: the private observation ledger exists, and the PR records any publisher-returned free-Fosse reward only as an unclassified observation. It does not verify locked versus withdrawable status or on-chain settlement; broader source-specific reward reconciliation remains pending.
6. Runtime: current five-minute Supabase Cron and request-scoped Edge Functions are not a persistent browser/game worker. Supabase Free Edge Functions have a 150-second wall-clock cap and 256 MB memory. Do not represent them as 24/7 execution. A verified free persistent private host is still unavailable; do not create a paid host or expose an unauthenticated worker.
7. Dashboard: the PR adds explicit free-only Fractal Arena autoplay enable/pause/resume controls and gameplay task visibility. Real game results and telemetry are not yet confirmed because the branch is not deployed.
8. Validation: CI and static adapter tests do not equal signed-in, two-user, live game-account, 24-hour runtime or on-chain reward verification.

## Fractal Arena free-Fosse adapter — PR implementation, not deployed
Official publisher documentation:
- Agent API: https://fractalarena.com/ai-agents/
- Free-path guide: https://fractalarena.com/earn/
- Machine-readable API contract linked by the publisher: `https://fractal-arena-server-production.up.railway.app/agents/openapi.yaml`
- Publisher-owned implementation/docs repository: https://github.com/Arthefacte/FractalArena-Jeu-Web

The publisher documents REST + MCP agent gameplay, `GET /agents/me`, `GET /agents/fosse/options` and `POST /agents/fosse/fight`. The agent API uses the corrected fixed host `https://fractal-arena-server-production.up.railway.app`; the older NEXUS integration omitted a hyphen and received HTTP 404.

The new PR adds a narrowly scoped action adapter:
- The only mutation is one Fosse fight request with `is_free: true` and a validated `chosen_index` 0–2. The selected option is chosen from the three publisher-provided teams by scoring the official six-type counter cycle. No `bet_tier`, stake, balance, wallet, signature or payment field is sent.
- The daily free-fight quota is read from the publisher response and must be an integer between 0 and 5. If the response shape or quota is unknown, the adapter fails closed before sending a fight.
- One task lease sends at most one fight; the next run is scheduled no sooner than 15 minutes later. Exhausted quota waits until the next UTC-day reset; energy below 1 waits before retrying.
- Each task has a one-attempt mutation budget. If the network times out or the response is uncertain, the task fails without automatically replaying a potentially completed fight.
- Runtime pause controls are checked once at task entry and again immediately before the Fosse POST. The owner can pause/resume only their own free-only task.
- Free Fosse has no FA payout according to publisher MCP documentation. NEXUS records the fight result and publisher-reported XP/progression in task history, not as token income or a reward-ledger credit.
- Paid/staked Fosse, ladder, forge, paid services, purchases, market, swap, tournaments, reward claims, wallet linking, deposits and withdrawals remain excluded.

The dashboard requires a user click to enable the free daily Fosse task. That button appears only after the NEXUS account registration task has succeeded and the owner-scoped read-only `GET /agents/me` monitor has produced a valid energy snapshot. No game registration, gameplay or API key creation is triggered merely by page load.

**Registration nuance:** the publisher says a no-wallet agent account can be registered, while its documented wallet-based registration example uses a signed challenge. NEXUS never signs a wallet challenge or requests private keys. If a no-wallet registration response is rejected by the provider, a human must complete the publisher's own registration flow; gameplay remains disabled until the API key is stored server-side in Vault.

The publisher's agent tool documentation specifies five no-stake Fosse fights per UTC day; free fights have no FA payout, while fight progression can grant XP. NEXUS does not report these XP events as token income.

This work currently lives on branch `nexus/autoplay-game-adapters-20261205`; the PR, disposable PostgreSQL tests and CI validation are pending. No Supabase production schema/function has been changed, no account has been created, no live game fight has been sent, and no autoplay is running.

## ClawCity availability
Publisher archive: https://www.clawcity.app/
The publisher states that ClawCity is archived, the live world and realtime surfaces are offline, and public APIs return an archived response. The PR deactivates the ClawCity public monitor registry entry and pauses its queued tasks rather than attempting gameplay against an offline world.

## Crypto/Web3 AI-autoplay research and account connection

The discovery feeds are restricted to crypto/Web3 games with a positive official AI-agent, MCP, agent-API or bot/autoplay gameplay signal. Ordinary games, non-gaming crypto projects, and sources with explicit bot prohibitions are filtered out. A news lead remains unverified until an official game domain and current Terms/API evidence are established.

The NEXUS Game Strategy edge function supports `research_all`. It reads only registry rows that are active, currently permitted, and explicitly include `gameplay`; it fetches publisher-domain Terms, gameplay API docs, and an optional `evidence.official_reward_docs_url`. A conservative assessment is persisted under `evidence.latest_official_research`. It reports conflicting terms, explicit support signals, documented gameplay endpoints, account-registration API and OAuth/OIDC signals, reward excerpts, and a separate withdrawability status. It does not auto-promote a game or widen its permitted actions. An explicit current publisher prohibition automatically disables the registry's gameplay permission; positive text signals never grant permission. Daily Cron invokes the same read-only research action.

OAuth account linking is a separate user-initiated official OAuth/PKCE flow. The account-link endpoint now returns and accepts only active games whose current registry explicitly permits `gameplay`; it rechecks that permission again at callback before storing tokens. OAuth provider configuration is server-side only (`NEXUS_GAME_OAUTH_PROVIDERS_JSON` plus the server token-encryption key and publisher-issued client settings). The browser does not receive provider secrets or access/refresh tokens. A provider appears only after its OAuth app, exact callback URI, domain and scopes are configured. The user must complete the publisher's official sign-in/consent page; CAPTCHA, OTP, KYC and wallet-signature steps are not bypassed.

Account creation is not a generic protocol. It uses only a game-specific official registration adapter when the publisher documents and permits one. Fractal Arena currently has an official agent API registration adapter. Other games remain disabled until their individual registration API and tests are added. OAuth links an existing account; it is not a universal signup substitute.

Current account inventory: Fractal Arena is the sole active gameplay-permitted registry entry. Splinterlands remains read-only; ClawCity is inactive. No OAuth-linked game accounts have been recorded yet. Thus the code now supports the secure connection workflow, but no OAuth provider should be represented as live until an eligible provider is actually configured and appears from the server endpoint.

## Current runtime limits
Supabase Edge Functions: https://supabase.com/docs/guides/functions/limits
- Free plan maximum wall-clock duration: 150 seconds.
- Maximum memory: 256 MB.
- Background tasks remain subject to runtime wall-clock/CPU/memory limits.
These constraints rule out treating a five-minute Cron as a persistent always-on browser/game agent.

## Acceptance criteria for enabling any gameplay adapter
- Current official API documentation stored with source URL, retrieval time and expiry; a separately published legal Terms URL remains to be identified where unavailable.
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
