# NOVARA Farming clean-install and live-RPC verification status

## Scope

This is a readiness audit, not a claim that a blank Supabase project can currently be bootstrapped from `supabase/changes`.

## Verified against NOVARA-STAGING (2026-12-14)

Project: `hzritlnejleigokmrimy` (Staging only).

- `public.novara_farm_action(bigint,text,integer,text,uuid)` exists.
- It is `SECURITY DEFINER` and pins `search_path` to the empty string.
- `anon` and `authenticated` cannot execute it; `service_role` can.
- Staging contains the expected rate-limit table with a 0..10,000 action-count constraint.
- At the time of inspection, the Staging database had zero Farming profiles, zero rate-limit rows and zero Farming action rows. One existing core player was present; no user records were modified.
- Live Staging schema/RLS/RPC privilege audit run 49336219133 passed.
- The schema-only export now retains PostgreSQL ACL statements (while excluding object ownership and all table data).
- The exported Staging public schema and ACLs restored successfully into a fresh disposable PostgreSQL 17 database in run 49336219133.
- The restore smoke test verified all restored public tables have RLS, the Farming action RPC remains SECURITY DEFINER with an empty search_path, service_role-only execution is preserved, the rate-limit table is not directly available to client roles, explicit service_role table ACLs survive, and no player/token rows were exported.
- The bootstrap then applied `supabase/bootstrap/novara_runtime_seed.sql`: 10B total supply, 3B game pool, referral payouts disabled, six 4,680-second inactive fruit timing rows, and empty daily reward/sale-cap/land-economy configuration tables.
- The refreshed snapshot contains 39 public tables, 42 functions and 39 RLS-enabled tables after permanent Ludo removal.
- Actual live Staging RPC verification run 49333232144 passed: eight independent sessions raced the same action UUID and produced one fresh purchase plus seven duplicate responses; the 250ms guard, 10,000/day cap and replay-before-limit behavior also passed.
- The synthetic Staging player, farm, fruit plots, action/rate-limit rows and both token-ledger entries were removed. A follow-up read-only query confirmed zero remaining rows for the reserved synthetic identity.
- The isolated PostgreSQL concurrency harness remains a test-only imitation and is not evidence about the live RPC. Its deterministic 20-session same-key variant passed run 49336236867.
- Extended live Staging RPC verification run 49344610412 passed: eight independent sessions using the same action UUID produced one purchase and seven idempotent replays; eight distinct action UUIDs racing at the 9,999-action boundary produced one purchase and seven guarded rejections. The run also rechecked the 250ms guard, 10,000/day cap and replay-before-limit. The script's transactional purchase/ROLLBACK assertion passed, and the workflow completed successfully.

## Ludo retirement (2026-12-15)

- Ludo gameplay had already been retired. The earlier Staging retirement migration `20261215001056 / novara_ludo_permanent_removal` removed the game tables and legacy adjustment function after confirming the historical tables were empty.
- PR #176 then applied the final neutral-wallet cleanup as Staging migration `20261215034429 / novara_remove_retired_multiplayer_objects`. It created `novara_wallet_balance_adjustments`, retained Farming's wallet-adjustment reader using the neutral ledger, and rechecked that no `public.novara_ludo_%` relations/functions remained. The old Ludo ledger had no rows to transfer, so no player balances changed.
- The clean-install schema snapshot was regenerated without Ludo tables, indexes, constraints, ACLs, sequence, or wallet-adjustment function. The old Ludo implementation migrations have been removed from this feature branch's active `supabase/changes/` directory; their historical provenance remains in Git history. The forward cleanup migration remains as the neutral-wallet reconciliation and defensive removal step.
- Mining and Farming wallet contracts were not changed. The legacy Ludo adjustment function had no callers outside itself.
- The disposable PostgreSQL 17 restore script now explicitly fails if any `novara_ludo_%` table, relation, or function appears in a clean bootstrap.

## Latest clean-bootstrap verification boundary (2026-12-15)

- The tracked Staging-derived schema snapshot and guarded runtime seed have previously restored successfully into disposable PostgreSQL 17 (workflow run [49425218550](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49425218550)).
- The restore test enforces RLS on every public table, hardened SECURITY DEFINER functions, service-role-only Farming RPC execution, client-role access restrictions, empty player/token tables, expected 10B/3B economy values, six inactive fruit timing rows, and intentionally empty daily reward/sale-cap/land-economy configuration.
- The updated restore test now explicitly fails if any retired `public.novara_ludo_%` relation or function appears. The assertion passed in Canonical Schema Baseline run [49427792593](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49427792593), including schema-only export, PostgreSQL 17 restore, runtime-seed validation, and baseline artifact upload/commit.
- Historical `supabase/changes/` replay remains **NOT VERIFIED**. The supported reproducible clean-install path is the Staging-derived schema snapshot + runtime seed, not blind alphabetical replay.
\n## Why a blank-database migration-chain run is not safe yet

1. `supabase/changes/novara_core_schema_preview.sql` is a partial core preview. It creates core player, Telegram binding, points-ledger and challenge objects; it is not a full NOVARA core bootstrap and does not create the complete Mining/token-ledger foundation.
2. `20261213_novara_farming_token_economy.sql` depends on pre-existing core NOVARA objects and player eligibility columns. It cannot be treated as the first migration on an empty database.
3. `20261213_novara_farming_xp_land_progression.sql` modifies the already-existing Farming action function by reading and replacing fragments from `pg_get_functiondef('public.novara_farm_action(...)')`. That patch requires the earlier Farming base function to exist and to match the expected text.
4. Several subsequent changes are forward patches of deployed functions, so alphabetical replay on an empty database is not a substitute for a canonical ordered bootstrap.

## Remaining safe next steps

- Build a canonical ordered migration baseline from the verified snapshot and runtime seeds, preserving the existing Mining and wallet contracts.
- Separate base object creation from forward-only function patches; make patch preconditions explicit and fail closed.
- Continue the partial dependency inventory in `supabase/bootstrap/MIGRATION_DEPENDENCIES.md`, then replay the historical `supabase/changes` chain only after all dependencies and ordering are explicitly mapped. Do not blindly replay it on an empty database.
- Review any additional static data/config seeds not covered by the current game-economy and fruit-timing seed file.
- Expand live RPC verification to other Farming RPCs only with a dedicated synthetic account and guaranteed cleanup. Do not run a high-volume test against real player IDs or the live economy pool.

## Current decision

Schema snapshot + runtime seed restore: **PASS** on disposable PostgreSQL 17.

Canonical migration-chain replay: **NOT VERIFIED**. The snapshot restore is a schema-bootstrap smoke test, not proof that the repository's historical `supabase/changes` files replay cleanly in order. A complete ordered migration baseline and runtime seed-data plan are still needed.

Live Staging RPC idempotency/concurrency check: **PASS** for the tested eight-session same-key race, distinct-key quota-boundary race, transaction rollback assertion and specified rate-limit guards (workflow run 49344610412). This is not a 500,000-concurrent-player load test and does not prove every Farming RPC is concurrency-safe.

No production deployment or PR merge is authorized by this audit.


## Latest CI confirmation (2026-12-15)

- Canonical Schema Baseline run [49427792593](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49427792593) completed successfully. The exact branch version containing the retired-Ludo-object absence assertion was exported from Staging, validated as schema/ACL-only, restored into disposable PostgreSQL 17, checked against the Farming/security invariants, seeded, and committed to the feature branch.
- Farming Prototype CI run [49427820148](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49427820148) completed successfully, including desktop and mobile Playwright screenshot rendering and artifact upload.
- This does not certify replay of the historical `supabase/changes/` chain. No Production migration or deployment was performed.
