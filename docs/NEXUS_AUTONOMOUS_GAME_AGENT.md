# NEXUS Autonomous Game Agent — implementation plan

Updated: 2026-12-03

## User goal
Discover new games, evaluate whether automation is officially permitted, optionally prepare account onboarding, and keep eligible game tasks progressing from cloud infrastructure around the clock without keeping the user's PC on.

## Non-negotiable permission gate
- Default-deny every third-party gameplay, registration, and reward-claim action.
- Enable a specific action only when the game publisher's current terms/documentation explicitly permit that exact automation and an official API/integration exists.
- Never bypass CAPTCHA, KYC, anti-bot, anti-cheat, rate limits, access controls, or game rules.
- Registration requires explicit user consent and an official registration interface. Human verification remains human.
- Reward claims require separate user approval; wallet signing, transfers, purchases, and real-money actions remain disabled.
- No credential collection in chat; use a future approved secret vault/OAuth flow only.
- For unsupported games, offer read-only tracking, reminders, strategy and user-operated steps.

## Target architecture
1. **Discovery:** reuse the existing six-hour public game discovery feed. Each item remains an unverified lead until checked against publisher sources.
2. **Publisher permission review:** record source URL, checked-at time, allowed actions, prohibited actions, API scopes, rate limits, region/account eligibility, and reviewer status. Expired or ambiguous evidence means deny.
3. **Game registry:** per-game adapter manifest declares supported read/actions, official host allowlist, permission evidence, and adapter version.
4. **Onboarding:** user chooses a game; show required account details and privacy terms; create an account only through an official permitted registration API after explicit approval. No bulk or deceptive account creation.
5. **Task planner:** choose only tasks explicitly supported by the approved adapter. Every action has an idempotency key, bounded retry policy, rate-limit handling, and audit record.
6. **24×7 cloud scheduler:** Supabase Cron wakes a short Edge Function worker; worker leases due tasks, checks kill switch and permission evidence again, executes one bounded task, records outcome, and schedules the next run. No persistent browser session or local PC dependency.
7. **Dashboard:** discovery status, permission evidence age, enabled actions, last/next run, level/XP/resource snapshots, errors, and pause/resume controls.
8. **Reliability:** per-game concurrency limit, exponential backoff, circuit breaker, stale-lease recovery, duplicate suppression, health heartbeat, and global emergency stop.

## Current verified baseline
- Public game discovery Edge Function and six-hour Cron already exist.
- Game Center supports a local watchlist and signed-in user cloud sync.
- Sunflower Land Community API adapter is GET-only/read-only. It cannot farm, harvest, play, or claim rewards.
- No general third-party gameplay adapters or autonomous account-registration system are currently enabled.

## Phased delivery
- **Phase 1 — Permission foundation (current):** fail-closed policy module and tests; registry data model; dashboard status.
- **Phase 2 — Per-game adapters:** implement read-only adapters first; add action adapters only after publisher permission is documented.
- **Phase 3 — Cloud task queue:** authenticated per-user jobs, RLS, leases, idempotency, bounded retries, kill switch.
- **Phase 4 — 24×7 operations:** Cron/Edge worker, monitoring, recovery and notification; validate on a permitted sandbox/game before production.
- **Phase 5 — Onboarding:** approval-gated official registration flow where supported.

## Release gates
- Automated tests prove default-deny and restriction blocks.
- Cross-user isolation and RLS tests pass.
- Scheduler duplicate-run, lease-expiry, pause, and retry tests pass.
- Live smoke tests use a publisher-approved sandbox or test account.
- No paid resource is enabled without explicit cost approval.
- A green build is not proof of production deployment or live gameplay.

## Current implementation checkpoint — 2026-12-03
- Phase 1 permission policy is merged to main and its CI passed.
- Phase 2 registry/task-queue schema is available as a draft and is tested only in disposable CI PostgreSQL.
- Authenticated clients may create read-only monitor tasks only; gameplay, registration and reward-claim tasks remain server-only and must pass a fresh publisher-evidence and approval check.
- No 24×7 gameplay worker is deployed. Do not present queued monitoring or a scheduler heartbeat as game-playing progress.
