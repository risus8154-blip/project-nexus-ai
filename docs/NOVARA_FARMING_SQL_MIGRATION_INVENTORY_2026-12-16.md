# NOVARA Farming SQL Migration Inventory — 2026-12-16

## Repository inventory

The reviewed source branch `feature/novara-farming-quality-integrations` contains **47 Farming/Championship SQL files** under `supabase/changes/`.

All 47 Farming/Championship SQL files from the reviewed source branch plus the preserved main-branch crop-unlock migration are now present in the clean integration branch (48 relevant SQL files total) for review. The existing clean-main crop-unlock-levels migration is preserved as well. The catalogue migration already on the branch retains the reviewed quoting repair. Importing the source files does **not** mean they have been replayed or validated as an executable migration sequence; the base Farming schema migration is not present on current `main`.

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

A read-only Supabase migration-history query returned **49 Farming/Championship entries** on NOVARA Staging. The integration branch contains **48 relevant Farming/Championship SQL source files**. Two history rows lack distinct tracked sources: `20261213070539_novara_farming_animals` and `20261213070716_novara_farming_animals` share one tracked `novara_farming_animals.sql` file, and `20261215171558_novara_farming_xp_cap_claim_completion` has no source file in the inspected Git branches. Three source filenames have `z` ordering prefixes absent from their recorded history names. The daily-token-claim file has no separate history row, although its RPC exists on Staging. The duplicate animals migration must be proven idempotent/redundant or its second version recovered, and the XP-cap completion migration must be recovered/reconstructed before a full Staging-equivalent replay can be claimed.

The Farming base migration and its wallet contract have now been replayed successfully on a disposable PostgreSQL 17.12 GitHub Actions service. That test validates the base migration and shared-wallet security/arithmetic only; it does not replace the full 49-entry chain replay.
