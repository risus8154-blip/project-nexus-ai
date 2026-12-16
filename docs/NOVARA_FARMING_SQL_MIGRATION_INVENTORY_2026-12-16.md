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

A read-only Supabase migration-history query returned **49 Farming/Championship entries** on NOVARA Staging. The integration branch now contains **49 relevant Farming/Championship SQL source files**. Two history rows lack distinct tracked sources: `20261213070539_novara_farming_animals` and `20261213070716_novara_farming_animals` share one tracked `novara_farming_animals.sql` file, and the source for `20261215171558_novara_farming_xp_cap_claim_completion` has since been recovered from the Staging bootstrap archive (see recovery note below). Three source filenames have `z` ordering prefixes absent from their recorded history names. The daily-token-claim file has no separate history row, although its RPC exists on Staging. The XP-cap completion source gap is closed for source tracking; the duplicate Animals history entry still needs its second applied version or an auditable equivalence proof before a full Staging-equivalent replay can be claimed.

The Farming base migration and its wallet contract have now been replayed successfully on a disposable PostgreSQL 17.12 GitHub Actions service. That test validates the base migration and shared-wallet security/arithmetic only; it does not replace the full 49-entry chain replay.


## Follow-up function-definition reconciliation — 2026-12-16

A second read-only inspection queried the live Staging definitions of `public.novara_farm_claim_delivery(bigint,integer,uuid)` and `public.novara_farm_claim_chore(bigint,text,uuid)` using `pg_get_functiondef`.

- The tracked `20261213_novara_farming_daily_board_xp_cap_guard.sql` is a textual forward patch that inserts an `xp_daily_cap_reached` return immediately after the delivery-already-claimed check and immediately after the chore-completion check.
- Neither live Staging function currently contains that early `xp_daily_cap_reached` return. This confirms that Staging's final function definitions differ from the state produced by that tracked guard migration alone.
- The live definitions also contain later idempotency/concurrency behavior not present in the original `20261213_novara_farming_daily_delivery_chore_board.sql`: UUID advisory-lock serialization, cross-account action-ID conflict responses, and (for chores) a separate existing daily-claim lookup. These differences are evidence of subsequent function revisions, but they do **not** identify the exact missing migration body.
- At the time of this inspection, the history row `20261215171558_novara_farming_xp_cap_claim_completion` was not recoverable from the inspected branch trees. Its source was subsequently recovered from a Staging bootstrap archive and added to this branch as documented below.
- The tracked animal migration uses `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and `CREATE OR REPLACE FUNCTION`, so replaying that exact file twice is structurally idempotent for the objects it defines. However, the two Staging history versions could have carried different SQL bodies under the same migration name; the current single tracked file cannot prove equivalence of both applied versions.

**Disposition:** the missing XP-cap completion source and second animals source remain blockers for a full historical replay. The live function comparison narrows the behavior to reconcile, but does not justify creating a replacement migration. This inspection was read-only; no Staging or Production schema was changed.


## Second live-function inspection — 2026-12-16

A fresh read-only query of the live Staging definitions adds further concrete detail:

- `novara_farm_claim_delivery` checks action-ID reuse under per-player and UUID advisory locks, rejects cross-player action-ID collisions, and rejects a delivery row whose quantity is not exactly 1 with `delivery_board_refresh_required`. It then calls `novara_farm_award_xp` and returns the actual awarded amount as `xpReward`, alongside the requested amount as `xpRequested`.
- `novara_farm_claim_chore` checks both the general action log and the daily-chore claim table for idempotency/collisions. It inserts a provisional `xp_awarded=0` claim row before calling `novara_farm_award_xp`, then updates that row with the actual award and returns `xpReward` plus `xpRequested`.
- Both final live functions omit the tracked early `xp_daily_cap_reached` return. Thus the Staging behavior is not merely a deletion of that guard: it also includes actual-award reporting, stronger UUID collision handling, and (for delivery) a one-item quantity guard. This is consistent with completion being permitted when the daily XP cap is reached while the XP-award function determines the actual award, but the missing migration's exact source and intended response contract remain unverified.
- A direct fetch of the expected timestamped path from `feature/novara-farming-quality-integrations` returned 404. A later search of the `integration/novara-farming-main` tree found the exact historical SQL body preserved as `supabase/bootstrap/novara_farming_xp_cap_claim_completion.sql`.

**Next safe action:** source recovery is complete for the XP-cap claim-completion migration. Verify its source-to-live function parity and include it in the disposable PostgreSQL historical replay. Do not apply it to shared Staging or Production as a new migration; it is already recorded as applied in Staging.


## Expanded branch/path recovery sweep — 2026-12-16

The missing XP-cap completion migration was searched across all six discovered Farming-related branches: `feature/novara-farming-contracts-main`, `feature/novara-farming-prototype`, `feature/novara-farming-quality-integrations`, `fix/novara-farming-staging-workflow-gates`, `integration/novara-farming-clean-main`, and `integration/novara-farming-main`. Exact timestamped paths under both `supabase/changes/` and `supabase/migrations/`, plus a plausible un-timestamped `supabase/changes/` name, were checked on the four source/integration branches where direct file access was available. The exact missing SQL file was not found. A broader repository code search for the claim function also returned no indexed matches (GitHub code search indexes the default branch only), so it cannot establish historical absence.

The two Staging Animals history entries both use the same migration name. The only tracked Animals source located on the source branch is `supabase/changes/20261213_novara_farming_animals.sql`; the timestamped second-source filename was not present at the tested path. The existing source's table/index/function DDL is replay-tolerant, but there is still no evidence that the two separately applied historical versions were identical. Do not silently collapse two migration-history entries into one during replay.

The clean integration branch remains 65 commits ahead of the quality-integrations branch at the merge-base comparison, while the source branch has substantial unrelated history. Wholesale branch merging remains unsafe. The PR is still open, Draft, and unmerged. This sweep made no database changes and created no migration SQL.


## Recovered XP-cap claim-completion source — 2026-12-16

The missing historical SQL source has now been recovered from the canonical Staging bootstrap archive:

- Original source: `supabase/bootstrap/novara_farming_xp_cap_claim_completion.sql` on `integration/novara-farming-main`, commit `10abcd66d82de052ef8bbda06e362a6f4da4f4fa`.
- The bootstrap file explicitly identifies the patch as the Staging forward migration recorded as `20261215171558`.
- The full SQL body was copied without semantic edits into `supabase/changes/20261215171558_novara_farming_xp_cap_claim_completion.sql` on this clean integration branch. A provenance comment marks it as recovered historical source, not a new migration to apply.
- The recovered body replaces `novara_farm_claim_chore` and `novara_farm_claim_delivery`, removes the early board-level XP-cap rejection, keeps the XP award function authoritative for actual XP awarded, serializes action UUIDs, rejects cross-account action-ID reuse, and enforces one-item delivery rows. The chore claim constraint is widened to allow zero XP awarded when the cap has already been reached.
- This recovered source is consistent with the final Staging function behavior observed read-only. It has not yet been independently replayed as part of the full dependency-ordered 49-entry chain.

The 49 tracked SQL files now match the 49 Staging history-row count numerically. **The duplicate Animals history issue remains unresolved:** two distinct Staging history rows still correspond to one tracked Animals source file. A matching count is not proof of one-to-one source provenance. Full replay remains blocked until the second Animals source is recovered or equivalence is established from authoritative backup evidence. No shared database changes were made.


## Recovered migration disposable replay test — 2026-12-16

A dedicated CI workflow and script have been added:

- Workflow: `.github/workflows/novara-farming-xp-cap-recovery.yml`.
- Script: `scripts/test-novara-farming-xp-cap-recovery.sh`.
- It starts a disposable PostgreSQL 17.12 service, restores the canonical schema-only Staging snapshot from `integration/novara-farming-main` commit `10abcd66d82de052ef8bbda06e362a6f4da4f4fa`, reapplies the recovered historical migration, and checks the XP-award constraint plus both claim-function contracts.
- The test explicitly verifies that the obsolete early board-level `xp_daily_cap_reached` return is absent after replay.
- This is a focused replay/idempotency check against a post-migration schema snapshot. It is **not** the full dependency-ordered replay of all 49 Staging history entries.
- The workflow was just added and its result is pending; do not report it as passed until GitHub Actions reports a successful run on the current branch head.

The only remaining source-provenance blocker identified in the 49-entry comparison is the second `novara_farming_animals` history version. The XP-cap completion migration source is now recovered and preserved verbatim. No shared Supabase database was modified.
