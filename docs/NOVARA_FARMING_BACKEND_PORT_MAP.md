# NOVARA Farming backend integration status

**Branch:** `integration/novara-farming-main`  
**Status:** frontend and Worker route CI passed; wallet aggregation is feature-gated; disposable PostgreSQL 17 verification is now in CI and awaiting its first result. This is not deployable or production-ready.

## Shared identity and Mining contracts

- `POST /api/session` remains the only Telegram `initData` verification/session path.
- `POST /api/me` retains the existing `novara_get_player_stats` response contract.
- `POST /api/mine` and `POST /api/tap` remain unchanged.
- Farming uses the same signed Worker session and verified Telegram player ID; it does not create a second login/account.
- Mining's `novara_token_ledger` and Farming's `novara_farm_token_ledger` remain purpose-separated ledgers.
- No fingerprinting or Ludo routes/data model are included.

## Farming API routes ported

All routes are authenticated POST handlers and validate server-side payloads/action IDs before calling their Supabase RPC:

| Route | Handler |
|---|---|
| `/api/farming/state` | `handleFarmingState` |
| `/api/farming/upgrade` | `handleFarmingUpgrade` |
| `/api/farming/action` | `handleFarmingAction` |
| `/api/farming/fruit-action` | `handleFarmingFruitAction` |
| `/api/farming/workshop` | `handleFarmingWorkshop` |
| `/api/farming/fishing` | `handleFarmingFishing` |
| `/api/farming/cook` | `handleFarmingCook` |
| `/api/farming/animals` | `handleFarmingAnimals` |
| `/api/farming/market` | `handleFarmingMarket` |
| `/api/farming/sell` | `handleFarmingSell` |
| `/api/farming/delivery/claim` | `handleFarmingDeliveryClaim` |
| `/api/farming/chore/claim` | `handleFarmingChoreClaim` |
| `/api/farming/daily-reward/claim` | `handleFarmingDailyTokenRewardClaim` |

Initial Worker tests cover session rejection, malformed action rejection and missing-RPC fail-closed behavior. A forward-only SQL patch now makes daily chore claims retry-safe: an exact repeated action ID returns the committed result with `duplicate=true`, while an action ID owned by another operation/account returns a conflict rather than reaching a unique-constraint exception. Daily token reward claims now return the original reward amount/version on exact retry and reject cross-account action-ID reuse, including a concurrent unique-key collision. The PostgreSQL CI test checks both patched functions' empty search paths, service-role-only grants and duplicate/conflict branches. These tests do not claim all 13 routes are end-to-end functional yet.

## Wallet reconciliation: exact-once aggregation

The reviewed current-main migration `20261215_remove_retired_multiplayer_objects.sql` creates `novara_wallet_balance_adjustments` and replaces `novara_farm_wallet_adjustment(bigint)` so it returns:

`SUM(novara_farm_token_ledger.delta) + novara_wallet_balance_adjustment(telegram_user_id)`

The core Mining balance still comes from `novara_get_player_stats` / `novara_token_ledger`. Therefore the player-facing aggregate in Farming-enabled mode must add **only** the Farming RPC result once. It must not separately add the neutral adjustment RPC, because that amount is already included inside `novara_farm_wallet_adjustment`.

The Worker now uses a fail-safe rollout switch:

- Default/off: `NOVARA_FARMING_WALLET_ENABLED` unset or not equal to `true`; existing `novara_wallet_balance_adjustment` behavior remains unchanged.
- Enabled: `NOVARA_FARMING_WALLET_ENABLED=true`; `/api/me` calls `novara_farm_wallet_adjustment` once and does not call the neutral adjustment separately.
- If the combined Farming RPC fails while enabled, the Worker does not silently fall back to the neutral-only RPC. This avoids showing a partial balance as if it were complete.

Tests cover neutral-only legacy mode, a combined example (neutral +7 and Farming ledger -3 yields +4, added once to Mining's base 100), and no fallback on RPC failure. The feature flag is not configured in Cloudflare, and no deployment has occurred.

## Disposable PostgreSQL 17 baseline and wallet proof

The branch now carries:
- `supabase/bootstrap/novara_staging_schema.sql`: schema-only Staging-derived PostgreSQL 17 snapshot; no player or token rows.
- `supabase/bootstrap/novara_runtime_seed.sql`: guarded runtime configuration (10B total supply, 3B game pool, referral payouts disabled, six inactive fruit timing rows; daily rewards, sale caps and land-economy config remain empty).
- Existing `supabase/changes/20261215_remove_retired_multiplayer_objects.sql`: forward migration that creates the neutral wallet adjustment ledger and updates Farming's aggregate wallet RPC.

`scripts/test-novara-farming-main-postgres.sh` restores the snapshot into a disposable PostgreSQL 17 CI service, applies the forward wallet migration and runtime seed, verifies RLS/ACL/empty-search_path on the wallet RPCs, and uses a synthetic transaction to prove that neutral +7 and Farming -3 are exposed as one +4 aggregate. The synthetic fixture is rolled back and checked for residue.

This is a schema snapshot restore plus a specific forward migration, **not** a certified replay of all historical `supabase/changes` files.

## Remaining database and release gates

1. Get a green CI result for the first PostgreSQL 17 restore + wallet aggregation test.
2. Complete route-by-route behavior tests for all 13 endpoints; static comparison currently confirms 29 Worker RPC references exist in the schema snapshot and their named parameters match.
3. Extend route-by-route Worker integration tests, including missing-RPC, replay/idempotency and authorization cases.
4. Re-enable preserved backend contract tests only when their required database contracts exist and pass.
5. Validate wallet spend RPCs against the same aggregate used by `/api/me`; verify no second balance path or double counting.
6. Keep daily reward schedules and land prices empty/inactive until the 45-day economy, pool exposure and claim idempotency gates are proven.
7. Preserve 453-day Level 1–10 progression, fixed seed prices and the 25 XP/day cap.

No shared Staging/Production database writes, Cloudflare deployment, merge or launch-link change is included in this work.
