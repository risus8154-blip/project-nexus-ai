# NOVARA Farming backend port map

**Status:** Worker route handlers are now ported to the clean integration branch. Database RPCs, wallet aggregation, and SQL bootstrap remain gated; this is not deployable.

## Existing shared contracts preserved

- `POST /api/session` remains the only Telegram `initData` verification/session path.
- `POST /api/me` remains the Mining/player stats endpoint; its existing `novara_wallet_balance_adjustment` behavior is unchanged.
- `POST /api/mine` and `POST /api/tap` are unchanged.
- Farming uses the same signed Worker session and verified Telegram player ID; it does not create another login/account.
- Mining's `novara_token_ledger` and Farming's `novara_farm_token_ledger` remain purpose-separated.
- No fingerprinting or Ludo routes/data model are included.

## Worker routes now ported

The clean branch now contains authenticated POST handlers for:

| Route | Handler | Database contract |
|---|---|---|
| `/api/farming/state` | `handleFarmingState` | Farming state, progression, daily board, workshop and animal-state RPCs |
| `/api/farming/upgrade` | `handleFarmingUpgrade` | XP-gated land progression and NOVARA debit RPC |
| `/api/farming/action` | `handleFarmingAction` | Field action, crop/seed inventory and rate-limit RPC |
| `/api/farming/fruit-action` | `handleFarmingFruitAction` | Fruit plot/action and timing guards |
| `/api/farming/workshop` | `handleFarmingWorkshop` | Gathering/crafting RPCs and inventory |
| `/api/farming/fishing` | `handleFarmingFishing` | Fishing state/action RPCs and action UUID idempotency |
| `/api/farming/cook` | `handleFarmingCook` | Cooking RPCs and action UUID idempotency |
| `/api/farming/animals` | `handleFarmingAnimals` | Animal care, feed, breeding and building RPCs |
| `/api/farming/market` | `handleFarmingMarket` | Player-market state/list/cancel RPCs |
| `/api/farming/sell` | `handleFarmingSell` | Fixed shop-sale RPC and sale caps |
| `/api/farming/delivery/claim` | `handleFarmingDeliveryClaim` | Daily delivery board, seed budget and XP guards |
| `/api/farming/chore/claim` | `handleFarmingChoreClaim` | Daily chore claim and XP cap |
| `/api/farming/daily-reward/claim` | `handleFarmingDailyTokenRewardClaim` | Claim table/RPC, active reward schedule, delivery quota and pool reservation |

All routes reuse the existing signed Worker session, validate payloads and action UUIDs, and call server-side Supabase RPCs. Missing RPCs fail closed through the Worker error path; no client-supplied balance, XP, inventory or reward is trusted.

### Worker test coverage added

`tests/novara-farming-worker-routes.test.mjs` verifies:
1. Farming state rejects requests without the shared signed session.
2. Invalid Farming action payloads are rejected before a database mutation.
3. Farming state returns a service error when its required RPC is missing.

This is initial route/auth coverage, not proof that all 13 RPCs or game mutations work end-to-end.

## Wallet integration is deliberately not changed

The old Farming Worker branch used `novara_farm_wallet_adjustment` as its balance adjustment. Current `main` already uses `novara_wallet_balance_adjustment`. Their overlap and ledger inclusion have not yet been proven against the canonical schema. Therefore:

- `/api/me` and its current balance/points fields remain untouched.
- No second adjustment reader is added; doing so could double-count NOVARA.
- Before the Farming UI is enabled, prove Mining and Farming spend/display use one aggregate balance, and test zero, positive, negative and RPC-failure cases.
- Until then, this backend route port is an integration checkpoint only, not a user-facing launch.

## Database/migration gate

The reviewed feature branch contains a large sequence of Farming migrations. The repository's migration inventory is not a certified clean-install execution order: some migrations patch exact function definitions, some Staging migration-history entries have provenance gaps, and the canonical Staging-derived schema snapshot is a separate baseline artifact.

- Do not replay `supabase/changes/*.sql` alphabetically or by filename timestamp.
- Do not copy the historical SQL folder into a purported bootstrap chain.
- Do not apply any migration to shared Staging or Production.
- Restore the reviewed schema-only baseline plus runtime seeds into disposable PostgreSQL 17; validate required tables, RPC signatures, RLS, ownership, empty `search_path`, and service-role-only EXECUTE grants.
- Keep daily reward schedules and land pricing empty/inactive until the 45-day economy, pool exposure and claim idempotency gates are proven.
- Preserve the accepted 453-day Level 1-to-10 XP target, fixed seed prices and 25 XP/day cap.

## Next required sequence

1. Reconcile Mining/Farming wallet adjustment functions against the canonical schema and add exact-once balance regressions.
2. Build a dependency-ordered SQL bootstrap from the schema-only baseline, then replay it on disposable PostgreSQL 17.
3. Compare every Worker RPC name/argument signature with the restored database catalog.
4. Add integration tests for every route, authorization failure, malformed payload, missing-RPC failure, idempotency and replay.
5. Re-enable the preserved backend SQL contract tests only after their dependencies exist and pass.
6. Only after all gates pass, consider a separate reviewable PR. No launch link, deploy, shared database write or merge is implied.

## Current status

- Frontend extraction CI: passed, including Vite build and desktop/mobile Playwright smoke tests.
- Worker route handlers: ported on `integration/novara-farming-main`.
- Initial Worker route/auth tests: added; CI result pending.
- Database RPCs and clean PostgreSQL 17 replay: not yet ported or certified.
- Shared wallet aggregation: intentionally unchanged and unresolved.
- Daily reward schedule and land prices: inactive.
- Shared Staging/Production database and deployments: untouched.
