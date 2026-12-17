# NOVARA Farming Wallet and Supabase Reconciliation — 2026-12-16

## Live project inventory (read-only)

- The connected Primary account contains the NOVARA Staging project on PostgreSQL 17.12.
- The connected RISUS1 account contains NOVARA Production and the separate audit project, also on PostgreSQL 17.12.
- Staging reports **49 applied Farming/Championship migration-history entries** and **27 `novara_farm*` tables**. Every returned Farming table has RLS enabled.
- Production reports **zero Farming/Championship migration-history entries** and **zero Farming tables**. Its current schema is not ready for the Farming Worker routes.
- No migration, DDL, data write, branch creation, merge, or deployment was performed during this inspection.

## Shared wallet finding

The intended balance is:

`sum(novara_token_ledger.amount) + sum(novara_farm_token_ledger.delta) + sum(novara_wallet_balance_adjustments.amount)`

The Staging database's live `novara_farm_wallet_adjustment(bigint)` function already returns the Farming ledger sum plus `novara_wallet_balance_adjustment(bigint)`. Its `novara_farm_get_state` RPC then adds that combined adjustment to the base token-ledger sum.

The committed Farming base migration did not match this live contract: it defined `novara_farm_wallet_adjustment` as the Farming ledger sum only. A clean replay from the repository would therefore omit legacy wallet adjustments from the Farming state. The base migration has now been aligned to:
1. Create the shared wallet-adjustment table if it is absent, preserving existing rows when it is present.
2. Define the service-role-only `novara_wallet_balance_adjustment` RPC.
3. Define `novara_farm_wallet_adjustment` as Farming ledger deltas plus the legacy wallet adjustment.
4. Enable RLS, withhold table access from public/anon/authenticated, and revoke structural table privileges from service_role while retaining server-side DML.

The actual Staging table uses an ALWAYS identity column and the expected sequence name; the new migration matches that structure.

## Worker balance correction

- `/api/me` and `/api/mine` now use `novara_farm_wallet_adjustment`, so Farming purchases/sales and legacy adjustments are reflected in the same displayed NOVARA balance.
- `/api/farming/state` continues to use the balance computed inside `novara_farm_get_state`; the Worker does not add the adjustment again. This avoids double-counting.
- Added a runtime contract test for `/api/me` and `/api/mine`, plus a guard that Farming state does not call the adjustment RPC a second time.

## Live security observations

- On Staging, all 27 Farming tables have RLS enabled and **zero** anon/authenticated table DML grants.
- The 25 public Farming SECURITY DEFINER functions returned by the catalog check have no anon/authenticated EXECUTE grants.
- Supabase Security Advisor reports 40 informational `rls_enabled_no_policy` notices. These are currently paired with no anon/authenticated table DML grants, so the tables are not exposed through those roles; keep the server-only RPC model.
- The live Staging `novara_wallet_balance_adjustments` table currently still grants service_role structural privileges. The updated base migration revokes those privileges on a fresh replay, but Staging needs a separate forward migration to remediate its already-applied table. That forward migration is not applied here.
- The performance advisor reported six unused indexes. No indexes were removed because usage data alone is insufficient evidence that they are unnecessary.

## Migration source completeness gap

Staging has **49 applied Farming/Championship migration-history entries**, while the integration branch tracks **48 relevant SQL source files**. Two history rows lack distinct tracked sources: `20261213070539_novara_farming_animals` and `20261213070716_novara_farming_animals` share one tracked `novara_farming_animals.sql` file, and `20261215171558_novara_farming_xp_cap_claim_completion` has no source file in the inspected Git branches. Three tracked filenames use `z` ordering prefixes absent from the recorded history names; these are naming mismatches, not evidence of missing live functions. The tracked `novara_farming_daily_token_reward_claim` file has no separate history row, although its RPC exists on Staging. The duplicate animals migration must be proven idempotent/redundant or its second version recovered, and the XP-cap completion migration must be recovered/reconstructed before a full-chain replay can be claimed.

## Release and replay gates

1. Production has no Farming schema. The complete Farming migration batch must be reviewed and replayed in a disposable PostgreSQL 17 database before a production release.
2. The repository's core baseline does not yet fully describe every pre-existing wallet adjustment object. Confirm the final schema baseline and table/function history so a truly empty replay is reproducible.
3. Apply a reviewed forward migration to Staging to remove structural privileges from its existing wallet adjustment table, then re-run advisors and RPC tests.
4. Confirm Cloudflare Worker `SUPABASE_URL` points to the intended project before any deployment. The connected Production project currently lacks the wallet adjustment table/function and all Farming schema.
5. Do not deploy or merge until the disposable replay, wallet integration tests, Worker route tests, and Staging E2E checks pass.

## Disposable PostgreSQL verification

A GitHub Actions job now starts a throwaway PostgreSQL 17.12 service, creates only the minimal NOVARA core tables/roles required by the Farming base migration, replays `20261213_novara_farming_token_economy.sql`, and verifies the wallet arithmetic, RLS, function grants, and service-role structural privilege boundary. The job passed on 2026-12-16. This is a real disposable PostgreSQL replay of the Farming base migration and wallet contract, **not** a full replay of all 49 historical Staging migrations.

The local execution environment has no Supabase CLI, `psql`, or PostgreSQL server. A paid Supabase development branch was not created. Staging and Production were inspected read-only; no shared database was changed.


## Prepared Staging wallet privilege remediation — 2026-12-16

A fresh read-only catalog query confirmed the existing Staging table is owned by `postgres`, has RLS enabled, and currently grants `service_role` the full table ACL (`arwdDxtm`), including `TRUNCATE`, `REFERENCES`, `TRIGGER`, and PostgreSQL 17 `MAINTAIN`. The identity sequence is `public.novara_wallet_balance_adjustments_id_seq`; `service_role` currently has the expected `USAGE, SELECT` sequence privileges.

Prepared forward-only patch:
- `supabase/changes/20261216_novara_wallet_adjustment_privilege_remediation.sql`
- It does not recreate, truncate, or rewrite wallet rows.
- It retains `service_role` SELECT/INSERT/UPDATE/DELETE, revokes structural/maintenance privileges, withholds table access from PUBLIC/anon/authenticated, and preserves service_role identity-sequence USAGE/SELECT.

A disposable PostgreSQL 17.12 test was added at `scripts/test-novara-wallet-adjustment-privileges.sh` with workflow `.github/workflows/novara-wallet-adjustment-privileges.yml`. It seeds an existing wallet row, simulates the broad ACL, applies the patch, and verifies row preservation, RLS, least-privilege table grants, and sequence grants.

**Not applied to Staging or Production.** The Supabase CLI is not installed in the current execution environment, so this is a prepared SQL change under the repository's existing `supabase/changes` convention, not a CLI-generated/applied migration. Wait for its disposable test to pass and a separate explicit release approval before applying to Staging.


## Forward privilege remediation disposable test — PASS (2026-12-16)

- Read-only Staging catalog result: table owner is `postgres`; RLS is enabled; `service_role` currently has `arwdDxtm` on the table (including TRUNCATE, REFERENCES, TRIGGER, and MAINTAIN).
- The identity sequence is `public.novara_wallet_balance_adjustments_id_seq`; service_role has the intended USAGE/SELECT sequence privileges.
- Prepared forward-only patch: `supabase/changes/20261216_novara_wallet_adjustment_privilege_remediation.sql`.
- Disposable PostgreSQL 17.12 test: `49699329759`, commit `a78b1b3a674c9926c7fdc40f6f368c25a8fe593e` — **PASS**.
- The test seeds a pre-existing wallet row, simulates broad table grants, applies the patch, and verifies row preservation, RLS, service_role DML-only table privileges, no anon/authenticated access, and service_role sequence USAGE/SELECT.
- The patch was **not** applied to Staging or Production. Supabase CLI is not installed in this execution environment; the SQL patch is prepared under the repository's existing `supabase/changes` convention and awaits explicit approval and the project's normal migration-creation/application process.


Latest-head rerun: the forward wallet privilege remediation test also passed on `83622ff603e8a8f195f6df1be6cc9e9982d34d96` (GitHub Actions run `49699804523`). It remains prepared only; no shared Staging/Production apply occurred.


## Migration packaging hardening — 2026-12-16

- Supabase's current changelog announces CLI v3 as a breaking change (local-first behavior and hosted-change confirmation). The official setup-cli v3 action supports explicitly installing the v2 maintenance line.
- Added a branch-scoped workflow that runs `supabase migration new novara_wallet_adjustment_privilege_remediation` using the official setup action pinned to commit `689adcfb80d947100a1eab127289b97d1fb07b13`, with CLI `v2.stable`.
- The workflow only generates a local timestamped file under `supabase/migrations/`; it does not log in, link a Supabase project, connect to a database, or run `db push`.
- The generated migration is populated from the reviewed forward-only SQL in `supabase/changes/` and committed to the integration branch. A subsequent disposable PostgreSQL workflow tests the generated migration itself.
- Tightened the patch to reset service_role table and sequence ACLs before granting only the intended DML and sequence privileges. Added local lock and statement timeouts so a future application fails quickly rather than waiting indefinitely on a lock.
- This packaging workflow is branch-only and cannot deploy or alter Staging/Production. Staging apply remains blocked pending a separate explicit approval.


## CLI-generated migration file — 2026-12-16

- Supabase CLI command executed successfully by the official setup-cli action: `supabase migration new novara_wallet_adjustment_privilege_remediation`.
- Installed CLI line: `v2.stable` (explicitly selected because the current Supabase changelog marks CLI v3 as a breaking change with local-first/hosted-change behavior).
- Generated timestamped migration: `supabase/migrations/20261216022745_novara_wallet_adjustment_privilege_remediation.sql`.
- Generator workflow: run `49701684737`, **PASS**. Its only database-related action was local filename generation; no Supabase project was linked and no remote SQL was run.
- The generated migration is byte-for-byte populated from the reviewed source patch at `supabase/changes/20261216_novara_wallet_adjustment_privilege_remediation.sql`.
- The disposable PostgreSQL test passed on the source patch after ACL hardening (run `49701684504` on pre-generation commit `be246ba1c595122f15e59b1524b54d97bc039ff0`). A follow-up push validation is being triggered against the actual CLI-generated file.
- Still **not applied** to shared Staging or Production.


## CLI-generated migration disposable validation — PASS

- Generated migration: `supabase/migrations/20261216022745_novara_wallet_adjustment_privilege_remediation.sql`.
- Exact content comparison with reviewed source patch: `MATCH`.
- Disposable PostgreSQL 17.12 validation of the actual CLI-generated file: **PASS**, run `49701883956`, tested head `b63d4b03620036de4ffb2ccd5657c9bffd356557`.
- The test preserves a seeded wallet row, verifies RLS, asserts service_role's direct table ACL is exactly SELECT/INSERT/UPDATE/DELETE (no grant option), verifies sequence ACL is exactly USAGE/SELECT, and checks anon/authenticated cannot access the table or sequence.
- No Supabase project was linked and no remote database was contacted by the generator/test workflows.
- This migration is ready for review in PR #178; it has **not** been applied to shared Staging or Production. Explicit approval is still required before a Staging apply.
