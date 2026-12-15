# NOVARA Farming PR 1 — database baseline gate

Date: 2026-12-15
Status: **BLOCKED — read-only evidence is insufficient for a safe additive migration**

## Scope of this review

This is a repository-source review only. No Supabase connector query, database DDL, migration-history write, Staging/Production operation, or deployment was performed. The purpose is to prevent Farming schema work from being built against an assumed or stale baseline.

## Verified repository evidence on `main`

1. `docs/SECURITY_REMEDIATION_AND_SCHEMA_BASELINE.md` records an audit date of 2026-12-02, PostgreSQL 17.12, project ref `wqhtyceefghgubfagcym`, 63 public tables, 5 views, 74 RLS policies, and zero recorded Supabase migrations. It explicitly says this is a remediation plan and that no production changes were made.
2. `docs/SUPABASE_SCHEMA_DUMP_RUNBOOK.md` says the metadata snapshot is not a restorable SQL dump, that a complete schema-only dump has not been committed, and that a disposable restore is required before establishing a migration baseline. It describes an older project ref `wqhtyceefghgubfagcym`.
3. `docs/SUPABASE_PUBLIC_SCHEMA_BACKUP.md` identifies separate production primary and audit projects as `elsgnfjsvrbrkbakojno` and `pnhdychwvhbbdcrfxvny`. This conflicts with the older runbook/audit reference and must be reconciled by an owner using the Supabase project dashboard; this review does not infer which ref is current.
4. The expected file `docs/SUPABASE_PUBLIC_SCHEMA_METADATA_SNAPSHOT_2026-12-03.md` is referenced by the runbook but is not present at that path on the reviewed `main` commit.
5. `supabase/changes/novara_core_schema_preview.sql` is an application preview/migration-like script, not a complete schema-only dump. It includes guarded legacy-table drops and NOVARA core DDL; it cannot establish the complete live schema baseline.
6. The Farming SQL files on `main` alter existing Farming RPC definitions using text replacements and alter existing constraints. They are not an additive, clean-install baseline and must not be applied directly as PR 1.
7. The existing schema-backup workflow is manual-only and uses a repository secret. Secret presence, target correctness, a successful export, and a successful disposable restore are not verified by this source review.

## Required evidence before PR 1 migration work

- Owner confirms the authoritative primary gameplay project ref and separate audit project ref from Supabase dashboards. Never place database URLs/passwords in Git or chat.
- Capture fresh read-only catalog inventories for both projects: relations/columns, constraints, indexes, sequences, enum types, views, functions/procedures, triggers, RLS enablement/policies, grants/default privileges, extensions, and migration history.
- Export schema-only SQL for the authoritative gameplay database with an explicitly selected target; no row data, credentials, auth users, Vault contents, or provider secrets.
- Reconcile the export against the catalog inventory and check all function bodies, SECURITY DEFINER owners/search_path/EXECUTE grants, RLS policies, trigger dependencies, and extension dependencies.
- Restore the export to an isolated disposable PostgreSQL 17 environment with matching roles/extensions; record restore logs and compare object counts/definitions.
- Run existing NOVARA Worker/auth/wallet contract tests against the baseline, then test candidate Farming-owned DDL only in that disposable database.
- PR 1 must add only Farming-owned tables, indexes, constraints, RLS policies, and narrowly scoped service-role RPCs. Existing Telegram identity, Mining, wallet and token ledger contracts remain untouched. Any shared-balance integration must be explicit and transactionally reconciled.
- Include rollback and concurrency/idempotency tests. No shared Staging or Production write is implied by a green CI run.

## Current decision

**Do not author or apply PR 1 SQL yet.** The correct next artifact is the verified, redacted schema-only export plus disposable PostgreSQL 17 restore evidence. Until then, PR 1 remains blocked. PR 0 remains documentation/tests only and must remain draft/unmerged until its checks and review gates are complete.


## Fresh live inventory update — 2026-12-15

A read-only inventory has now been captured in [NOVARA_FARMING_PR1_LIVE_READONLY_INVENTORY_2026-12-15.md](NOVARA_FARMING_PR1_LIVE_READONLY_INVENTORY_2026-12-15.md). It supersedes the older project-reference and migration-count observations in the audit document above for current connected projects:

- Primary gameplay: `NOVARA-PRODUCTION`, ref `elsgnfjsvrbrkbakojno`, 10 public tables and 15 recorded migrations.
- Audit: `NOVARA-AUDIT-PRODUCTION`, ref `pnhdychwvhbbdcrfxvny`, 2 public tables and 5 recorded migrations.
- Staging: `NOVARA-STAGING`, ref `hzritlnejleigokmrimy`.
- Both production projects are PostgreSQL 17.12.0.002.
- RLS is enabled on all 12 public tables, while the catalog query returned zero public policies. Production has 9 SECURITY DEFINER routines; the inventory records their grants and notes one legacy routine without service_role EXECUTE.
- The two Ludo tables still exist in Production (zero rows in the table inventory) and are out of scope for Farming PR 1.

The schema-only backup workflow has also been corrected on this branch. It is manual-only, exports only the `public` schema from the two explicitly verified project URLs using `supabase db dump --db-url`, uses the CLI's default schema-only behavior (no table rows/custom roles), encrypts both dumps and the manifest, and uploads only encrypted artifacts. It requires repository secrets `NOVARA_PRIMARY_DB_URL`, `NOVARA_AUDIT_DB_URL`, and `NOVARA_BACKUP_PASSPHRASE`. The workflow validates that each URL contains its expected project ref and does not run any DDL or migration.

**Still outstanding:** the workflow has not been manually dispatched, so secret availability, actual schema dump generation, decryption/checksum, and successful PostgreSQL 17 restore remain unverified. No disposable restore environment is available in the current execution environment. PR 1 remains blocked until those steps are completed.
