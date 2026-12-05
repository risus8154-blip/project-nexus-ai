# Web3 game automation readiness — consolidated implementation

Reviewed: 2026-12-05

## Objective
NEXUS must research only crypto/Web3 and crypto browser games that have a credible, explicit AI-agent/autoplay support signal. Ordinary non-crypto games, generic crypto news and games with prohibited or unclear bot permission are outside scope. A news lead is never proof of permission: official publisher Terms/API evidence must be reviewed before account linking or gameplay is enabled. This is not a promise of profit or guaranteed 24/7 operation.

## Research scope lock

The website has two distinct gates. Read-only official-source research may inspect explicitly marked crypto/Web3 AI-autoplay candidates, even while gameplay permission is pending. Strategy analysis and OAuth linking remain limited to active registry entries marked `permitted`, with `gameplay` in the action allowlist and unexpired evidence. Fractal Arena is currently a research candidate only; it is not gameplay-enabled. Splinterlands remains read-only, and ClawCity is inactive.

- Six discovery feeds are crypto/Web3-game-only and include AI-agent API, MCP, autonomous gameplay, bot permission or autoplay-support terms in every query.
- Ingestion requires crypto/Web3 + game signals and explicit gameplay-level AI-agent/automation-support language. A read-only API mention alone is not enough. Ordinary browser games, generic crypto projects and explicit anti-bot/prohibition references are discarded before persistence.
- The official research endpoint supports `research_candidates` for pre-marked crypto/Web3 AI-autoplay candidates, `research_candidate` for one candidate, and `research_all` for currently permitted gameplay integrations. Only analysis and OAuth require current gameplay permission. Official source domains are allow-listed per registry row, including publisher-operated API hosts where explicitly recorded.
- Search/news text is only a lead. `verification_status` remains `unverified`; official publisher Terms/API evidence must be checked separately. No candidate is added to the gameplay registry or auto-registered merely because it passes discovery.
- Games whose official rules are silent or ambiguous about AI autoplay remain ineligible until explicit permission is verified.

## Existing foundations already in production
- 44-project catalogue and Web3 Games Center. Discovery/research is restricted to crypto/Web3 games with AI-agent/autoplay support; the general local watchlist is not used as a discovery source.
- Public-news discovery via six Google News RSS queries; scheduled discovery runs are stored in `nexus_game_discovery_runs`.
- Official-source research and evidence-backed strategy analysis in `nexus-game-strategy`. Candidate research is read-only; private strategy analysis and OAuth are restricted to games whose live registry permits gameplay.
- Game-agent manifest validator, policy gate, OAuth PKCE primitives and encrypted-token broker foundation.
- Owner-scoped task queue, leases, retry bounds, global/game/user pause controls and five-minute Cron runner.
- Read-only adapters for Splinterlands and the ChainMMO health endpoint (ChainMMO remains inactive pending publisher permission evidence). ClawCity is archived/offline and is not an executable game integration.
- RLS and CI/browser validation for the existing dashboard.

## Current operational state (2026-12-05)

- Fractal Arena has one completed NEXUS-specific API-agent registration task and a Vault-stored credential. Its official agent registration adapter is implemented and tested.
- One historical free Fosse fight is recorded as a loss with 10 XP and four free fights remaining. This is a historical API task receipt, not proof of ongoing autoplay.
- Fractal Arena is now a research candidate, not currently gameplay-approved. A formal legal Terms URL was not located separately from the AI-agent guide. Research code must not treat the AI-agent guide as formal Terms.
- The next deployment migration deliberately keeps Fractal Arena inactive/read-only and pauses any queued gameplay task until the formal Terms and exact allowed action scope have been confirmed.
- Splinterlands remains read-only. Its API documentation does not override its Terms restrictions on automated play. ClawCity remains archived/offline.
- The generic OAuth/PKCE account-link endpoint is implemented, with encrypted server-side token storage and a user-click consent handoff. It does not create OAuth clients or invent provider settings. A provider appears only when its own publisher-issued client configuration, callback URI, scopes and host allowlist are present.
- Automatic signup is not a universal protocol. Fractal Arena has a game-specific agent-registration adapter; each additional game requires its own official endpoint, policy review, input schema, idempotency controls and tested adapter.
- No wallet signing, OTP/CAPTCHA/KYC bypass, deposit, payment, stake, paid fight, reward claim or withdrawal is included in this upgrade.

## Fractal Arena — current research candidate, gameplay disabled

Publisher-owned sources:
- AI-agent guide: https://fractalarena.com/ai-agents/
- Public reward guide: https://fractalarena.com/earn/
- OpenAPI 3.1 document linked by the publisher: https://fractal-arena-server-production.up.railway.app/agents/openapi.yaml
- API host: https://fractal-arena-server-production.up.railway.app

Current evidence:
- The publisher documents REST/MCP agent access, `POST /agents/register`, `GET /agents/me`, `GET /agents/fosse/options` and `POST /agents/fosse/fight`.
- The publisher's reward guide says five daily free Fosse fights are available and each free win pays 17 FA. The agent guide separately describes free ladder rewards and staked Fosse economics. NEXUS will not infer payout semantics from those descriptions alone; the exact free-Fosse API receipt and balance reconciliation must be verified before an FA payout is recorded as a reward.
- The reward guide also says FA becomes withdrawable only after wallet/on-chain verification. NEXUS records reward language as evidence, not as confirmed withdrawable income.
- The machine-readable OpenAPI host is a separate publisher-operated domain. NEXUS permits it only because the exact host is explicitly included in this game's source-domain allowlist.
- The old `official_terms_url` registry column was pointed at the AI-agent guide. The new research metadata marks `official_terms_verified=false`, does not fetch or classify that guide as formal Terms, and reports that a separate legal Terms page has not yet been located.
- The new candidate migration sets `active=false`, `automation_status=read_only` and `permitted_actions=['read_status']`. Any queued free-gameplay task is paused. Positive API/marketing signals never reactivate gameplay.
- Fractal Arena's API registration adapter has been successfully used once; the NEXUS agent credential is stored server-side in Supabase Vault. That registration is not an OAuth sign-in and does not require wallet signing for the already-created account.
- Fractal Arena has no OAuth/OIDC support signal in the reviewed AI-agent guide. The generic OAuth service will not invent a Fractal OAuth provider.
- The free Fosse adapter remains limited to a no-stake request shape in source, but no future live fight may run until the separate Terms/policy gate is cleared. Paid/staked modes, wallet linking, deposits, paid services, markets, claims and withdrawals remain excluded.

This candidate is automatically re-researched by the daily read-only `research_candidates` Cron action. Research stores source references, bounded excerpts, timestamps, eligibility findings, registration/OAuth signals and reward/withdrawability evidence. It never registers an account, links OAuth or enables gameplay.

## ClawCity availability
Publisher archive: https://www.clawcity.app/
The publisher states that ClawCity is archived, the live world and realtime surfaces are offline, and public APIs return an archived response. The PR deactivates the ClawCity public monitor registry entry and pauses its queued tasks rather than attempting gameplay against an offline world.

## Crypto/Web3 AI-autoplay research and account connection

The discovery feeds are restricted to crypto/Web3 games with a positive official AI-agent, MCP, agent-API or bot/autoplay gameplay signal. Ordinary games, non-gaming crypto projects, and sources with explicit bot prohibitions are filtered out. A news lead remains unverified until an official game domain and current Terms/API evidence are established.

The NEXUS Game Strategy edge function supports `research_all`. It reads only registry rows that are active, currently permitted, and explicitly include `gameplay`; it fetches publisher-domain Terms, gameplay API docs, and an optional `evidence.official_reward_docs_url`. A conservative assessment is persisted under `evidence.latest_official_research`. It reports conflicting terms, explicit support signals, documented gameplay endpoints, account-registration API and OAuth/OIDC signals, reward excerpts, and a separate withdrawability status. It does not auto-promote a game or widen its permitted actions. An explicit current publisher prohibition automatically disables the registry's gameplay permission; positive text signals never grant permission. Daily Cron invokes the same read-only research action.

OAuth account linking is a separate user-initiated official OAuth/PKCE flow. The account-link endpoint only returns providers whose current registry permits `gameplay`, whose official domains match the provider, and whose publisher-issued client ID, endpoints, scopes and exact callback URI are configured server-side. Access/refresh tokens are encrypted at rest; the browser receives no provider secret or token. A provider appearing in the list is the signal that its configuration is ready. The user must complete the publisher's official sign-in/consent page; CAPTCHA, OTP, KYC and wallet-signature steps are not bypassed.

Account creation is not a generic protocol. It uses only a game-specific official registration adapter when the publisher documents and permits one. Fractal Arena currently has an official agent API registration adapter. Other games remain disabled until their individual registration API and tests are added. OAuth links an existing account; it is not a universal signup substitute.

Current account inventory: Fractal Arena is a registered game-agent account but is not currently gameplay-permitted; it remains read-only while formal Terms review is pending. Splinterlands remains read-only; ClawCity is inactive. No OAuth-linked game accounts are recorded. Automatic signup currently has one tested game-specific adapter (Fractal Arena); other games require individual adapters. OAuth infrastructure exists, but no connected provider/account is currently verified as live.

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
The current change is being prepared on branch `nexus/game-research-registration-oauth-20261205`. Until its tests pass and it is merged/deployed, production continues to run the prior candidate research behavior. The planned migration keeps Fractal Arena read-only and pauses its queued gameplay task; this is intentional until formal Terms are verified. The daily research Cron performs source reads only.


Implementation note: This checklist is maintained alongside the code change report in PR #117; status labels are intentionally conservative and must not be interpreted as live gameplay capability.
