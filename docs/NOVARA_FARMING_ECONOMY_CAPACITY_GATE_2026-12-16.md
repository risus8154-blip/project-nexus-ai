# NOVARA Farming — Economy Capacity Compatibility Gate

**Date:** 2026-12-16  
**Branch:** `integration/novara-farming-clean-main`  
**Scope:** Analysis only; no reward schedule, sale cap, land price, or database change is activated.

## Verified inputs

- Farming daily reward candidate for XP 76–100: **6.01 NOVARA/player/day**.
- Maximum delivery seed-input budget for that band: **6.00 NOVARA/day**.
- The 45-day model currently uses the highest eligible daily net amount for all 99 destination land levels because a level-100 XP player may purchase any lower sequential land level.
- Candidate price: `ceil(45 × 6.01) = 270.45 NOVARA` for each destination level 2–100.
- Shared game pool referenced by the existing economy model: **3,000,000,000 NOVARA**.
- The candidate schedule, land prices, direct-sale cap and fruit timing are all inactive.

## Capacity arithmetic

If 1,000,000 DAU all qualify for the highest reward tier and claim every day:

- Daily issuance: `1,000,000 × 6.01 = 6,010,000 NOVARA/day`.
- Theoretical pool runway with no other issuance: `3,000,000,000 ÷ 6,010,000 = 499.17 days` (about 1.37 years).
- This excludes Mining, other games, promotions, and any other use of the shared pool. It is a ceiling scenario, not a player forecast.

For comparison, spreading the same 3B pool evenly across 20 years gives:

- Maximum average total issuance: `3,000,000,000 ÷ 7,300 = 410,958.90 NOVARA/day`.
- At 1,000,000 DAU, that is only `0.4109589 NOVARA/player/day` on average if Farming alone consumed the entire 20-year budget.

The top-tier candidate therefore consumes about **14.62×** that illustrative 20-year per-DAU daily budget. The actual allowed Farming budget must be lower if Mining and other game features share the same 3B pool.

## Release decision

These calculations do not prove the candidate is wrong; they expose a product-level trade-off that must be resolved before activation:

1. Keep the 45-day minimum recovery rule and candidate rewards, accepting a much shorter pool runway at very high DAU; or
2. Set an explicit Farming share of the 3B pool and reduce issuance, then redesign recurring task inputs/rewards so the daily tasks remain economically viable; or
3. Fund Farming from a separately authorized allocation with its own hard cap and accounting, without silently treating it as additional supply.

Do not silently choose among these policies. No token amount, pool allocation, land price, seed price, XP rule, or Mining/Wallet behavior was changed by this audit.

## Required tests before activation

- Per-player UTC-day idempotency and concurrent duplicate-claim tests.
- Global daily issuance budget reservation under concurrent claims.
- Shared-pool exhaustion and rollback tests.
- 1M-DAU issuance arithmetic with realistic XP-tier distribution, plus worst-case all-high-tier stress.
- A signed, versioned schedule whose total Farming budget cannot exceed its authorized pool allocation.
- Recompute all 99 land destination prices from the approved maximum net earning and assert recovery is at least 45 days for every eligible XP/land combination.
- Keep the reward schedule and land-upgrade RPC fail-closed until the budget policy and independent review are complete.

## Evidence

The source inputs are documented in:
- `apps/farming/DAILY_REWARD_BALANCE.md`
- `apps/farming/DAILY_TASKS_AND_DELIVERIES.md`
- `apps/farming/ECONOMY_24H_SALE_CAP_SIMULATION.md`
- `apps/farming/LAND_UPGRADE_ECONOMY.md`
- `apps/farming/LAND_RECOVERY_45_DAY_AUDIT.md`

This document is an analytical release gate, not an activation approval or production-readiness claim.
