# NOVARA Farming SQL Migration Inventory — 2026-12-16

## Repository inventory

The reviewed source branch `feature/novara-farming-quality-integrations` contains **47 Farming/Championship SQL files** under `supabase/changes/`.

All 47 Farming/Championship SQL files from the reviewed source branch, the preserved main-branch crop-unlock migration, and the recovered XP-cap claim-completion source are now present in the clean integration branch (49 relevant SQL files total) for review. The existing clean-main crop-unlock-levels migration is preserved as well. The catalogue migration already on the branch retains the reviewed quoting repair. Importing the source files does **not** mean they have been replayed or validated as an executable migration sequence; the base Farming schema migration is not present on current `main`.

## Critical dependency finding

`20261213_novara_farming_token_economy.sql` is the foundational schema migration. It creates core tables including `novara_farms`, plots, seeds, inventory, token ledger, and action records. Many other source migrations alter or reference these tables. The current `main` branch has only the crop catalogue and crop-unlock migration, so the Farming schema cannot be assumed to exist just because those two SQL files are present.

The migration folder's lexical filename order is **not** a safe execution order. Several files are forward patches that replace functions created earlier, while later files add tables/columns used by other migrations. Examples observed in source:
- XP daily cap and XP/land progression create/replace separate parts of the progression contract.
- Daily delivery/chore board creates tables and RPCs later replaced by season-aware delivery and seed-budget guards.
- Land reward schedule linking creates the reward schedule table later altered by the economy verification gate and used by daily-token reward schema/claim migrations.
- Animal, breeding, animal-care, health and cooldown files successively add columns/tables and replace animal-state/action functions.
- Fishing service creates gear/cast/action structures; fish-market extends market item constraints.
- Championship IP eligibility creates the claim table/RPC; the later championship completion patches replace eligibility/completion functions and attach first-completion behavior.
- Cooking, market, sale, fruit, workshop, and daily-board RPCs depend on core Farming tables and/or earlier item/ledger constraint expansions.

## Safe next migration-validation process

1. Start a disposable PostgreSQL 17 instance with a schema baseline matching current NOVARA primary schema. Never use shared Staging or Production for this validation.
2. Apply the existing main-branch migrations in their actual repository history order, then apply the Farming base schema and subsequent migrations in a dependency-reviewed sequence.
3. After each migration, verify expected relations, columns, constraints, indexes, triggers, RLS, grants, and function signatures.
4. Run all 13 Worker route RPC contracts plus XP/land, seed unlock/price, 45-day recovery, daily delivery, market concurrency, cooking, fishing, animal care, and championship eligibility tests.
5. Repeat from an empty disposable database to prove the migration set is replayable and idempotent where intended.
6. Only after a clean replay and explicit review should a separate, approved Staging migration batch be considered. Production remains a separate release decision.

## Explicitly not done

- No migrations were run against either connected Supabase project.
- The 47 source SQL files have been imported as review material, but no bulk replay was performed.
- No shared Staging or Production data/schema was modified.
- This inventory is a dependency-risk assessment, not a claim that the migration order is fully validated.

## Additional compatibility gate

The source Farming Worker uses `novara_farm_wallet_adjustment` for the player balance read, while current-main `/api/me` uses `novara_wallet_balance_adjustment`. Their definitions and overlap must be reconciled against the final schema before combining them; blindly adding both could double-count balances or omit Farming ledger changes.


## Live Staging history reconciliation — 2026-12-16

A read-only Supabase migration-history query returned **49 Farming/Championship entries** on NOVARA Staging. The integration branch now contains **49 SQL files under `supabase/changes/`**, plus one archived historical Animals source under `supabase/recovered/staging/`. The extra `supabase/changes/` file without its own Staging history row is the daily-token reward claim source. At the time of the first comparison, two history rows lacked distinct tracked sources: the two Animals versions and the XP-cap claim-completion migration. Both gaps have since been resolved through Git history and the canonical Staging bootstrap archive (see recovery notes below). Three source filenames have `z` ordering prefixes absent from their recorded history names. The daily-token-claim file has no separate history row, although its RPC exists on Staging. Both source-provenance gaps are now closed. The XP-cap completion source was recovered from the Staging bootstrap archive; the two Animals versions were recovered from successive Git commits whose commit times align with the two Staging migration-history timestamps. Full replay still requires dependency-order validation.

The Farming base migration and its wallet contract have now been replayed successfully on a disposable PostgreSQL 17.12 GitHub Actions service. That test validates the base migration and shared-wallet security/arithmetic only; it does not replace the full 49-entry chain replay.


## Follow-up function-definition reconciliation — 2026-12-16

A second read-only inspection queried the live Staging definitions of `public.novara_farm_claim_delivery(bigint,integer,uuid)` and `public.novara_farm_claim_chore(bigint,text,uuid)` using `pg_get_functiondef`.

- The tracked `20261213_novara_farming_daily_board_xp_cap_guard.sql` is a textual forward patch that inserts an `xp_daily_cap_reached` return immediately after the delivery-already-claimed check and immediately after the chore-completion check.
- Neither live Staging function currently contains that early `xp_daily_cap_reached` return. This confirms that Staging's final function definitions differ from the state produced by that tracked guard migration alone.
- The live definitions also contain later idempotency/concurrency behavior not present in the original `20261213_novara_farming_daily_delivery_chore_board.sql`: UUID advisory-lock serialization, cross-account action-ID conflict responses, and (for chores) a separate existing daily-claim lookup. These differences are evidence of subsequent function revisions, but they do **not** identify the exact missing migration body.
- At the time of this inspection, the history row `20261215171558_novara_farming_xp_cap_claim_completion` was not recoverable from the inspected branch trees. Its source was subsequently recovered from a Staging bootstrap archive and added to this branch as documented below.
- The tracked animal migration uses `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and `CREATE OR REPLACE FUNCTION`, so replaying that exact file twice is structurally idempotent for the objects it defines. However, the two Staging history versions could have carried different SQL bodies under the same migration name; the current single tracked file cannot prove equivalence of both applied versions.

**Disposition at the time:** the missing XP-cap completion source and second Animals source were blockers. Both have since been recovered from authoritative repository sources and archived on the integration branch. This inspection was read-only; no Staging or Production schema was changed.


## Second live-function inspection — 2026-12-16

A fresh read-only query of the live Staging definitions adds further concrete detail:

- `novara_farm_claim_delivery` checks action-ID reuse under per-player and UUID advisory locks, rejects cross-player action-ID collisions, and rejects a delivery row whose quantity is not exactly 1 with `delivery_board_refresh_required`. It then calls `novara_farm_award_xp` and returns the actual awarded amount as `xpReward`, alongside the requested amount as `xpRequested`.
- `novara_farm_claim_chore` checks both the general action log and the daily-chore claim table for idempotency/collisions. It inserts a provisional `xp_awarded=0` claim row before calling `novara_farm_award_xp`, then updates that row with the actual award and returns `xpReward` plus `xpRequested`.
- Both final live functions omit the tracked early `xp_daily_cap_reached` return. Thus the Staging behavior is not merely a deletion of that guard: it also includes actual-award reporting, stronger UUID collision handling, and (for delivery) a one-item quantity guard. This is consistent with completion being permitted when the daily XP cap is reached while the XP-award function determines the actual award, but the missing migration's exact source and intended response contract remain unverified.
- A direct fetch of the expected timestamped path from `feature/novara-farming-quality-integrations` returned 404. A later search of the `integration/novara-farming-main` tree found the exact historical SQL body preserved as `supabase/bootstrap/novara_farming_xp_cap_claim_completion.sql`.

**Next safe action:** source recovery is complete for the XP-cap claim-completion migration. Verify its source-to-live function parity and include it in the disposable PostgreSQL historical replay. Do not apply it to shared Staging or Production as a new migration; it is already recorded as applied in Staging.


## Expanded branch/path recovery sweep — 2026-12-16

The missing XP-cap completion migration was searched across all six discovered Farming-related branches: `feature/novara-farming-contracts-main`, `feature/novara-farming-prototype`, `feature/novara-farming-quality-integrations`, `fix/novara-farming-staging-workflow-gates`, `integration/novara-farming-clean-main`, and `integration/novara-farming-main`. Exact timestamped paths under both `supabase/changes/` and `supabase/migrations/`, plus a plausible un-timestamped `supabase/changes/` name, were checked on the four source/integration branches where direct file access was available. The exact missing SQL file was not found. A broader repository code search for the claim function also returned no indexed matches (GitHub code search indexes the default branch only), so it cannot establish historical absence.

The two Staging Animals history entries both use the same migration name, but their distinct source bodies have now been recovered from file history: commit `580d577535fddba80815da4c12a9cf47f90e17a2` added the original source at `2026-12-13T07:05:28Z`, and commit `5052c2025b753335a71bfc676f9b5cab872304db` revised it at `2026-12-13T07:07:08Z`. Those times align closely with Staging history versions `20261213070539` and `20261213070716`, respectively. The first source is archived at `supabase/recovered/staging/20261213070539_novara_farming_animals.sql`; the later source is byte-for-byte the existing `supabase/changes/20261213_novara_farming_animals.sql`. This provides a source-to-history mapping rather than assuming the two entries were identical.

The clean integration branch remains 65 commits ahead of the quality-integrations branch at the merge-base comparison, while the source branch has substantial unrelated history. Wholesale branch merging remains unsafe. The PR is still open, Draft, and unmerged. This sweep made no database changes and created no migration SQL.


## Recovered XP-cap claim-completion source — 2026-12-16

The missing historical SQL source has now been recovered from the canonical Staging bootstrap archive:

- Original source: `supabase/bootstrap/novara_farming_xp_cap_claim_completion.sql` on `integration/novara-farming-main`, commit `10abcd66d82de052ef8bbda06e362a6f4da4f4fa`.
- The bootstrap file explicitly identifies the patch as the Staging forward migration recorded as `20261215171558`.
- The full SQL body was copied without semantic edits into `supabase/changes/20261215171558_novara_farming_xp_cap_claim_completion.sql` on this clean integration branch. A provenance comment marks it as recovered historical source, not a new migration to apply.
- The recovered body replaces `novara_farm_claim_chore` and `novara_farm_claim_delivery`, removes the early board-level XP-cap rejection, keeps the XP award function authoritative for actual XP awarded, serializes action UUIDs, rejects cross-account action-ID reuse, and enforces one-item delivery rows. The chore claim constraint is widened to allow zero XP awarded when the cap has already been reached.
- This recovered source is consistent with the final Staging function behavior observed read-only. It has not yet been independently replayed as part of the full dependency-ordered 49-entry chain.

The repository now preserves both Animals source versions and the XP-cap claim-completion source. There are 49 SQL files under `supabase/changes/` plus the archived first Animals version; the 49 Staging history entries now have distinct source bodies, while the daily-token claim SQL remains an extra tracked helper with no separate history row. The source-provenance blocker is closed: a fresh read-only Staging history query and integration-branch tree audit map **49 of 49** history rows to 49 distinct source bodies. The complete dependency-ordered replay remains pending. No shared database changes were made.


## Recovered migration disposable replay test — 2026-12-16

A dedicated CI workflow and script have been added:

- Workflow: `.github/workflows/novara-farming-xp-cap-recovery.yml`.
- Script: `scripts/test-novara-farming-xp-cap-recovery.sh`.
- It starts a disposable PostgreSQL 17.12 service, restores the canonical schema-only Staging snapshot from `integration/novara-farming-main` commit `10abcd66d82de052ef8bbda06e362a6f4da4f4fa`, reapplies the recovered historical migration, and checks the XP-award constraint plus both claim-function contracts.
- The test explicitly verifies that the obsolete early board-level `xp_daily_cap_reached` return is absent after replay.
- This is a focused replay/idempotency check against a post-migration schema snapshot. It is **not** the full dependency-ordered replay of all 49 Staging history entries.
- The focused replay workflow passed on commit `939b9ee797bc5fb64b906eca6146bec0cc31b9b4` (run `49697204106`). The snapshot restore, recovered migration replay, constraint check, and claim-function contract assertions all succeeded. This does not validate the full 49-entry chain.

At the time this earlier note was written, the second `novara_farming_animals` history version was the remaining source-provenance blocker. It has since been recovered from Git file history and mapped to the Staging history timestamp. No shared Supabase database was modified.


## Recovered dual Animals migration history — 2026-12-16

The duplicate-name Staging history rows are now mapped to two different source versions:

| Staging history version | Git source commit | Commit time (UTC) | Source body |
|---|---|---|---|
| `20261213070539_novara_farming_animals` | `580d577535fddba80815da4c12a9cf47f90e17a2` | 2026-12-13 07:05:28 | Original animal-yard migration; expands inventory/market/token-ledger allow-lists, creates animal table and RPCs. |
| `20261213070716_novara_farming_animals` | `5052c2025b753335a71bfc676f9b5cab872304db` | 2026-12-13 07:07:08 | Follow-up version; removes redundant allow-list rewrites after the base catalogue already contains animal products. |

Evidence:
- The first commit adds the Animals SQL file; the second modifies the same path 100 seconds later.
- The Staging history timestamps follow the corresponding commit times by 11 seconds and 8 seconds, respectively.
- The later source blob `7adafe1b9924b56fb4fde22a24885c317dffb929` is an exact byte-for-byte match for the current tracked `supabase/changes/20261213_novara_farming_animals.sql`.
- The earlier source blob `0828221c198f583bc3854ef2f86c662829e30d22` is archived with provenance comments at `supabase/recovered/staging/20261213070539_novara_farming_animals.sql`.

Together with the recovered XP-cap claim-completion migration, the two previously missing historical source bodies are now preserved. This closes the source-provenance gap; it does **not** mean the complete migration chain has been replayed or approved for shared Staging/Production.


## Final read-only 49-entry source coverage audit — 2026-12-16

A fresh `mcp__Supabase list_migrations` read against NOVARA Staging and a recursive Git tree audit of the integration branch now confirm **49/49 Farming/Championship history entries map to 49 distinct SQL source bodies**. No history row remains unmapped. The complete row-by-row mapping, including normalized `z`-prefixed filenames and both distinct Animals versions, is recorded in [NOVARA Farming Migration Source Map](NOVARA_FARMING_MIGRATION_SOURCE_MAP_2026-12-16.md).

The one additional tracked helper, `supabase/changes/20261214_novara_farming_daily_token_reward_claim.sql`, has no separate Staging history row; its RPC exists on Staging. This is documented as an extra source helper, not a missing migration.

**Current migration status:** source recovery is complete; the focused XP-cap migration replay passes; and the complete 49-entry Farming/Championship history sequence plus the extra daily-reward helper passes on disposable PostgreSQL 17.12 at commit `4b16e82cba65ad46f8771bf406abaf9be3dd5ff8` (run 49698868011). The test asserts 27 Farming tables with RLS enabled and the key claim/XP/daily-reward RPCs. This is not a replay of all non-Farming Staging migrations. No shared Staging or Production changes have been made.


## Historical XP progression source correction — 2026-12-16

The first full disposable replay exposed a real historical-version mismatch: applying the current `supabase/changes/20261213_novara_farming_xp_land_progression.sql` made the next historical `novara_farming_daily_xp_cap` migration abort because its exact plant/water XP statements had already been rewritten. Git history identifies the Staging-era source: commit `000efb8795458d0874277af6d3820d755245db53` at 2026-12-13 04:51:49 UTC, immediately before history version `20261213045200`. The current file was modified on 2026-12-14 by commit `b10245554111b8ff6e2cf469458fa73ea127b968`, after Staging had applied the original version.

The original SQL body is now archived verbatim at `supabase/recovered/staging/20261213045200_novara_farming_xp_land_progression.sql`, and the disposable 49-entry replay script now uses that historical body. This demonstrates why current filenames alone do not prove historical migration-body identity. The next replay is pending; do not claim the full chain passes until it completes.


## Historical gathering/crafting source correction — 2026-12-16

The second full disposable replay reached the Staging migration `20261213070153_novara_farming_gathering_xp_award_fix` and failed because the current tracked gathering/crafting source already contained the later XP-award assignment that this forward patch expects to introduce. Git history shows the Staging-era source commit `629d30189910ff606992f57be4823cf84144595c` at 2026-12-13 06:58:24 UTC, before history version `20261213065935`. A later commit `123125533d896e26e7e1c6e8323322154945ad46` at 07:01:44 added the actual-award response behavior, followed by the recorded XP award fix at 07:01:53.

The earlier SQL body is now archived verbatim at `supabase/recovered/staging/20261213065935_novara_farming_gathering_crafting.sql`, and the full-chain disposable replay script now uses it. This is another example where a current source filename had drifted from the SQL body applied at its Staging history timestamp. The next replay is pending; no shared database was changed.


## Historical timing/sale-cap source correction — 2026-12-16

The third full disposable replay reached `20261214081025_novara_farming_sale_ledger_classification` and failed because the current timing/sale-cap file had already been edited to count `farm_shop_sale`, while the historical ledger-classification migration expects to rename two `farm_market_sale` references. Git history shows the Staging-era timing/sale-cap source commit `56cbe240a24ea53274c683a7cfd334e922e8c1cc` at 2026-12-14 07:53:35 UTC, immediately before history version `20261214075401`. A later commit `0b4471a5cfd525efcf61b399eb15a6b6f408a126` at 10:04:43 changed the current file after the ledger-classification migration.

The historical source is now archived verbatim at `supabase/recovered/staging/20261214075401_novara_farming_timing_sale_cap_guard.sql`, and the replay script now uses it. Read-only Staging inspection confirms the final `novara_farm_sell_crop` function has zero `farm_market_sale` and two `farm_shop_sale` references, as expected after the subsequent ledger-classification migration. The next replay is pending; no shared database changes were made.


## Historical season-aware delivery source correction — 2026-12-16

Git history shows the current season-aware delivery board file received a later 2026-12-15 change (`d599caacf639103f93279bcce6df977b389b670c`) to preserve delivery seed budgets. The Staging migration version `20261214071338` predates that change and maps to commit `aadcb6b3f28c691638be51da8f28f1822d8931e0` at 2026-12-14 07:13:14 UTC. The original body is now archived verbatim at `supabase/recovered/staging/20261214071338_novara_farming_season_aware_delivery_board.sql`, and the disposable replay script uses that historical source. The later seed-budget behavior remains represented by its own subsequent Staging migrations. No shared database changes were made.


## Final 49-entry disposable replay — PASS (2026-12-16)

- GitHub Actions run: `49698868011`, commit `4b16e82cba65ad46f8771bf406abaf9be3dd5ff8`.
- PostgreSQL version: `17.12`, disposable GitHub Actions service only.
- Baseline: current NOVARA core schema preview plus Telegram-account and token-ledger prerequisites.
- Replayed all 49 Farming/Championship Staging history entries in the exact read-only Staging order, using recovered historical source bodies where later Git revisions had drifted.
- Applied the additional tracked daily-token claim helper after the 49 history entries because its RPC exists on Staging but it has no separate migration-history row.
- Final assertions: exactly 27 `novara_farm%` tables, all 27 with RLS enabled; claim-chore, claim-delivery, XP-award, and daily-token reward claim RPCs exist.
- Result: **PASS**. This is a Farming/Championship chain replay from the stated core baseline, not a replay of all 69 total Staging migration-history rows.
- No shared Supabase database writes, Staging deployment, Production deployment, or Production schema changes occurred.

The remaining database work is separate from source recovery: compare the disposable schema/grants with Staging, prepare a forward-only privilege-remediation migration for the live Staging wallet-adjustment table, and reconcile Production before any future release.


## Wallet privilege remediation — prepared and tested, not applied

The existing Staging `novara_wallet_balance_adjustments` table's service_role ACL was confirmed read-only as `arwdDxtm`. A forward-only patch now retains service_role SELECT/INSERT/UPDATE/DELETE while revoking TRUNCATE/REFERENCES/TRIGGER/MAINTAIN and keeping anon/authenticated denied. Its disposable PostgreSQL 17.12 test passed on commit `a78b1b3a674c9926c7fdc40f6f368c25a8fe593e` (run 49699329759), including preservation of a pre-existing row and identity-sequence grants. The patch is not applied to shared Staging/Production; explicit approval and the normal Supabase migration workflow are still required.


### Latest-head CI confirmation

On current head `83622ff603e8a8f195f6df1be6cc9e9982d34d96`:
- Full Farming/Championship 49-entry disposable replay: **PASS**, run `49699804677`.
- Focused recovered XP-cap migration replay: **PASS**, run `49699804561`.
- Wallet-adjustment privilege-remediation disposable test: **PASS**, run `49699804523`.
- Farming Frontend CI, wallet PostgreSQL contract, retired multiplayer cleanup SQL test, NOVARA Security CI, supply-chain scan, full-history secret scan: **PASS**.
- CodeQL analysis/upload was still running at the time this note was added; do not call the complete check suite green until its final conclusion is available.
- Staging Worker E2E static checks passed, while its actual Staging deployment job was skipped by the PR safety guard.
