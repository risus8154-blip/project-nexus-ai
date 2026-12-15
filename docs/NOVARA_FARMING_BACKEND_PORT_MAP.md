# NOVARA Farming backend port map

**Status:** source inventory only; no backend code or database state changed by this document.

## Why the backend is not copied as one file

The clean integration branch is based on current `main`. Its Worker exposes the production Mining/session/profile routes but does not expose the Farming API. The reviewed Farming feature branch contains additional Worker handlers and a much larger SQL change set. Copying its complete Worker file would also copy unrelated branch-era changes and could overwrite newer Mining/security behavior. The Farming routes must be ported as a reviewed, minimal patch against the current `main` Worker.

## Existing shared contracts to preserve

- `POST /api/session` remains the single Telegram `initData` verification/session path.
- `POST /api/me` remains the Mining/player stats endpoint. Preserve its response fields and existing `novara_wallet_balance_adjustment` semantics.
- `POST /api/mine` and `POST /api/tap` remain unchanged.
- Farming must use the same verified Telegram player ID; it must not create a second login/account.
- Mining's `novara_token_ledger` and Farming's `novara_farm_token_ledger` remain purpose-separated ledgers. The UI may show one aggregate NOVARA balance only when the server-side adjustment RPCs are available and validated.
- No fingerprinting, Ludo routes, or Ludo data model may be reintroduced.

## Farming API surface found on the reviewed feature branch

All routes below are POST routes and must require the same signed Worker session as the existing authenticated game APIs.

| Route | Handler | Required database contract |
|---|---|---|
| `/api/farming/state` | `handleFarmingState` | Progression, daily board, workshop, animal state RPCs |
| `/api/farming/upgrade` | `handleFarmingUpgrade` | XP-gated land progression and NOVARA debit RPC |
| `/api/farming/action` | `handleFarmingAction` | Field action RPC, crop/seed inventory, rate limits |
| `/api/farming/fruit-action` | `handleFarmingFruitAction` | Fruit plot/action and timing guards |
| `/api/farming/workshop` | `handleFarmingWorkshop` | Gathering/crafting RPCs and inventory |
| `/api/farming/fishing` | `handleFarmingFishing` | Fishing state/action RPCs and action UUID idempotency |
| `/api/farming/cook` | `handleFarmingCook` | Cooking RPCs and action UUID idempotency |
| `/api/farming/animals` | `handleFarmingAnimals` | Animal care, feed, breeding and building RPCs |
| `/api/farming/market` | `handleFarmingMarket` | Player-market state/list/cancel RPCs |
| `/api/farming/sell` | `handleFarmingSell` | Fixed shop-sale RPC and sale caps |
| `/api/farming/delivery/claim` | `handleFarmingDeliveryClaim` | Daily delivery board, seed budget and XP award guards |
| `/api/farming/chore/claim` | `handleFarmingChoreClaim` | Daily chore claim and XP cap |
| `/api/farming/daily-reward/claim` | `handleFarmingDailyTokenRewardClaim` | Claim table/RPC, active reward schedule, delivery quota and shared pool reservation |

The route list is not evidence that any endpoint is deployable on its own. Each handler must fail closed if a required RPC is missing or returns an error; it must not synthesize client-side balances, XP, inventory, rewards, or successful claims.

## Wallet integration guard

The reviewed Farming Worker reads a Farming-side wallet adjustment and adds it to the Mining balance returned by `/api/me`. The current `main` Worker already has its own neutral wallet adjustment reader. The port must reconcile those exact RPC contracts before changing `/api/me`; it must not simply add both readers or double-count an adjustment. Add regression tests proving:
1. existing Mining balance and points fields are unchanged when Farming has no adjustment;
2. a Farming adjustment is included exactly once;
3. the neutral adjustment is included exactly once;
4. failed adjustment RPCs fail closed according to the established Mining response contract;
5. Farming spend checks use the same aggregate balance as the displayed wallet.

## Database/migration gate

The reviewed branch contains the Farming foundation and many follow-up patches, but the repository's migration inventory is not a certified clean-install execution order. Several migrations patch exact existing function definitions; some Staging migration-history entries have provenance gaps; the canonical Staging-derived schema snapshot is a separate baseline artifact. Therefore:

- Do not replay `supabase/changes/*.sql` alphabetically or by filename timestamp.
- Do not copy the historical SQL folder into a purported bootstrap chain.
- Do not apply any migration to shared Staging or Production as part of this port.
- Start from the reviewed schema-only baseline plus runtime seeds on disposable PostgreSQL 17, then compare the exact catalog/function/ACL state needed by each endpoint.
- Keep daily reward schedules and land pricing empty/inactive until the 45-day economy, pool exposure and claim idempotency gates are independently proven.
- Preserve the accepted 453-day Level 1-to-10 XP target, fixed seed prices and 25 XP/day cap.

## Required implementation sequence

1. Snapshot current `main` Worker and tests; identify only the minimum handler/helper additions.
2. Port shared request validation/session retrieval helpers without altering Telegram verification, Mining, referral or profile semantics.
3. Add Farming handlers behind explicit route dispatch; reject unknown actions and malformed payloads.
4. Reconcile wallet adjustment RPCs and add double-counting regressions before enabling `/api/me` changes.
5. Restore the canonical schema + runtime seeds into disposable PostgreSQL 17; assert required tables, RPC signatures, RLS, ownership, empty `search_path`, and service-role-only EXECUTE grants.
6. Re-enable the preserved backend contract tests and add Worker integration tests for every route, auth failure, missing-RPC failure, idempotency and replay.
7. Only after all checks pass, consider a separate reviewable PR. No launch link, deploy, shared database write or merge is implied by this document.

## Current status

- Frontend extraction CI passes, including Vite build and desktop/mobile Playwright smoke tests.
- Backend route port: not started.
- Canonical baseline replay against disposable PostgreSQL 17 on this clean branch: not yet run.
- Farming backend contract tests: preserved under `apps/farming/tests/pending-backend/`, intentionally not counted as passing.
- Shared Staging/Production database and deployments: untouched by this clean integration branch.
