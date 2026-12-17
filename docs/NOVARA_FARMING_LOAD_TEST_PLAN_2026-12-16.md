# NOVARA Farming Load-Test Plan — 2026-12-16

## Status

**Plan prepared; no live load test has been run.** The current PR has a local desktop/Pixel 7 browser smoke test, but the authenticated Staging Worker deployment job is skipped by the PR safety guard. Production currently has no Farming schema. Do not point a load generator at Production.

## Preconditions

1. Create or approve a dedicated Staging Worker deployment bound only to NOVARA-STAGING.
2. Confirm the Staging schema is at the exact tested migration head and the Worker uses the same RPC contract.
3. Create synthetic Telegram test identities and isolated disposable player/farm fixtures. Never use real player accounts or real balances.
4. Capture baseline Supabase compute, connection/pool limits, Worker limits, rate limits, and the actual plan quotas before setting test ceilings.
5. Ensure every mutation test uses unique synthetic accounts and idempotency keys; provide a verified cleanup/reset path.
6. Establish abort controls for elevated 5xx/429, database saturation, lock waits, unexpected ledger changes, or any Production hostname resolution.

## Test sequence

| Stage | Concurrent virtual users | Purpose |
|---|---:|---|
| Smoke | 10 | Validate auth, health and Farming state request shape |
| Baseline | 100 | Establish latency and error baseline |
| Ramp 1 | 500 | Observe early saturation and rate limits |
| Ramp 2 | 1,000 | Validate normal burst behavior |
| Ramp 3 | 5,000 | Check Worker/RPC/database scaling |
| Ramp 4 | 10,000 | Identify the first capacity bottleneck |
| Distributed scale | 50,000+ | Run only with approved distributed load generators |
| Target validation | 500,000 active sessions | Separate session concurrency from simultaneous request concurrency; only after infrastructure provisioning and earlier gates pass |

These are test stages, not a claim that the current free-tier infrastructure can support them. Do not jump directly to the 500,000-session stage.

## Workload model

- Separate idle authenticated sessions from active request rate. A 500,000-session population does not mean 500,000 simultaneous database transactions.
- Exercise read-only state/progression/market reads first, then separately test synthetic-player planting, harvesting, delivery claims, market trades, and idempotent retries.
- Use realistic think-time and player activity distributions; include burst windows and UTC daily reset boundaries.
- Include contention tests for a single synthetic player's wallet/farm row and independent-player tests to expose global bottlenecks.
- Do not enable daily token rewards, land upgrades, or any inactive economy schedule for load tests until those policies are approved and the reward cap is live.

## Required measurements

Record throughput, active sessions, requests/second, p50/p95/p99 latency, timeout/429/5xx rates, Worker CPU/duration, Supabase database CPU/memory, connection pool saturation, query/RPC latency, lock waits, deadlocks, WAL growth, and ledger idempotency/consistency checks.

## Exit criteria

- No cross-account data access or identity confusion.
- No duplicate token/XP/item effects under retries or concurrency.
- No negative wallet balance, duplicate market sale, or pool-cap overrun.
- Error and latency thresholds are agreed from measured plan limits before the run; do not invent or advertise a capacity number from a small smoke test.
- Publish the exact tested commit, Worker version, Supabase plan/compute, region, load-generator topology, workload distribution, and observed limits.

## Current blocker

The Staging Worker is not deployed for authenticated end-to-end testing and no distributed load-generator infrastructure has been provisioned. The current browser smoke only confirms that the local frontend and Phaser canvas render at desktop and 412px Pixel 7 viewport sizes; it displays “Waiting for secure server time” and does not prove connected gameplay. Keep the 500,000-concurrent / 1,000,000-DAU claim unverified until this plan is executed against provisioned, isolated Staging infrastructure.
