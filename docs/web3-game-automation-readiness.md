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

## Publisher source retrieval hardening

The first production candidate research run successfully read Fractal Arena's AI-agent guide and reward guide, but the Agent Skill endpoint returned an unsupported media type and the machine OpenAPI file exceeded the original 256 KiB read cap. The follow-up source fix uses publisher-owned raw Markdown URLs scoped to exact GitHub repository paths, accepts Markdown, allows only .yaml/.yml/.json official API documents labelled application/octet-stream, and raises the bounded document cap to 1 MiB. Other binary sources remain rejected. This is a content-retrieval fix, not a change to gameplay permissions.
## Current scoped candidate inventory

- Fractal Arena — publisher-owned REST/MCP API, Agent Skill raw Markdown, API OpenAPI and reward guide. Its game-specific registration adapter exists, but formal legal Terms URL was not found and free Fosse payout statements conflict. Read-only until reviewed.
- Project CPU — publisher-owned MCP README and Paybox browser authorization. No separate legal Terms/no-spend API permission review yet. Research-only; no wallet or paid actions.
- Lucille Protocol — publisher-owned MCP README, $LUCILLE x402-paid attempts and a manual app/Farcaster `link_code`. Research-only; no paid calls.
- Gigaverse — current official page reports offline; not an active candidate.
- Splinterlands and ClawCity — not eligible for NEXUS AI-autoplay research (read-only and archived, respectively).

## Existing foundations already in production
- 44-project catalogue and Web3 Games Center. Discovery/research is restricted to crypto/Web3 games with AI-agent/autoplay support; the general local watchlist is not used as a discovery source.
- Public-news discovery via six Google News RSS queries; scheduled discovery runs are stored in `nexus_game_discovery_runs`.
- Official-source research and evidence-backed strategy analysis in `nexus-game-strategy`. Candidate research is read-only; private strategy analysis and OAuth are restricted to games whose live registry permits gameplay.
- Game-agent manifest validator, policy gate, OAuth PKCE primitives and encrypted-token broker foundation.
- Owner-scoped task queue, leases, retry bounds, global/game/user pause controls and five-minute Cron runner.
- Read-only adapters for Splinterlands and the ChainMMO health endpoint (ChainMMO remains inactive pending publisher permission evidence). ClawCity is archived/offline and is not an executable game integration.
- RLS and CI/browser validation for the existing dashboard.

## Current operational state (2026-12-05)

- Fractal Arena has one completed NEXUS-specific API-agent registration task and a Vault-stored credential. Its official agent registration adapter is implemented and tested. One historical free Fosse fight is recorded as a loss with 10 XP and four free fights remaining; this is not evidence of continuing autoplay.
- Fractal Arena's formal legal Terms URL has not been located separately from the AI-agent guide. The new research migration sets `official_terms_url=null`, `official_terms_verified=false`, and keeps the registry inactive/read-only. Any queued free-gameplay task is paused until formal Terms and exact action scope are confirmed.
- Fractal Arena's public reward guide claims a 17 FA payout for each free Fosse win, while the publisher Agent Skill says free Fosse has no payout and gives XP only on wins. NEXUS now fetches both publisher sources separately and reports a reward-source conflict. No FA reward will be credited without a verified API receipt and account-balance reconciliation.
- Project CPU is a second crypto/browser-game research candidate. Its publisher-owned MCP repo describes AI gameplay and Paybox device authorization. The flow requires a user-controlled browser authorization/signing step, and the MCP exposes paid/on-chain state-changing actions. Formal Terms and exact NEXUS-safe permissions are not verified; registry remains `unverified`, inactive, with no allowed actions.
- Lucille Protocol is a third research-only candidate. Its publisher site and MCP repository describe autonomous AI-agent play on Base. Registration requires a `link_code` from the app/Farcaster, and each attempt uses paid $LUCILLE x402 payment plus wallet/Permit2 authorization. No signup adapter, OAuth provider, payment automation or game action is enabled.
- Gigaverse's current official page says the game is offline. It is excluded from active autoplay candidates, despite older Terms that allowed approved automated agents.
- Splinterlands remains read-only; its API documentation does not override its Terms restrictions on automated play. ClawCity remains archived/offline.
- The generic OAuth/PKCE endpoint is implemented with encrypted server-side token storage and a user-click consent flow. It requires publisher-issued client ID, endpoints, exact callback URI, scopes and domain allowlist. No game OAuth provider is currently configured. Project CPU's Paybox flow and Lucille's wallet/link-code flow are not generic OAuth.
- Automatic signup is provider-specific. Fractal Arena has one tested agent-registration adapter. Project CPU requires user Paybox authorization. Lucille requires a manual link code. No universal signup/login shortcut exists.
- No wallet signing, deposits, payment, stakes, paid gameplay, reward claims, withdrawals, private-key entry or OTP/CAPTCHA/KYC bypass are included.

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

Discovery is restricted to crypto/Web3 games and crypto browser games with explicit AI-agent, MCP, agent-API or permitted bot/autoplay signals. Ordinary games, unrelated crypto projects and explicit bot-prohibition leads are excluded. A news lead is never permission evidence.

The strategy edge function separates:
- `research_candidates`: publisher-source research for records explicitly marked `ai_autoplay_candidate=true`, even when gameplay is not yet approved;
- `research_candidate`: one candidate's official sources;
- `research_all`: the separate set of active, current, gameplay-permitted registry rows.

Candidate research fetches formal Terms (only if separately verified as a Terms URL), official agent guides, exact publisher-owned API/OpenAPI documents, official Agent Skills, optional reward guides and repo links restricted by an exact `github.com/owner/repository` path allowlist. It stores bounded excerpts, URLs, evidence timestamps, registration/OAuth capability signals, reward evidence and a separate withdrawability assessment. GitHub is not trusted as a blanket source domain.

Only a separately configured formal Terms page can establish a formal Terms prohibition in the automated assessment or revoke an existing gameplay permission. An agent marketing guide, public news lead or API example never grants gameplay permission. Ambiguous or missing legal Terms remain a manual review condition.

OAuth account linking remains a distinct, user-clicked official OAuth/PKCE flow. The server lists only providers that have a publisher-issued OAuth client, exact callback URI, official endpoints, allowlisted domains and scopes, and whose game is already explicitly gameplay-permitted. The browser never receives OAuth client secrets or access/refresh tokens. CAPTCHA, OTP, KYC and wallet signatures remain user-controlled.

Signup is not a universal protocol. NEXUS uses a provider-specific registration adapter only when the publisher documents a suitable endpoint and the adapter has its own tests, idempotency and secret-storage controls. A wallet-connect flow, Paybox device authorization, one-time link code or Farcaster Mini App login is not generic OAuth and must not be labelled automatic signup.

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
