# NOVARA Farming SQL Migration Review — 2026-12-16

## Scope
Review of the Farming crop catalogue migration while preparing the clean-main integration PR. This is a source review only; no Supabase database was modified and no migration was executed.

## Finding: malformed SQL quoting in the main-branch migration
File: `supabase/changes/20261213_novara_farming_complete_field_catalogue.sql`

The main-branch copy used ordinary single-quoted PL/pgSQL string literals for replacement fragments that themselves contained unescaped single-quoted crop identifiers. For example, the `v_new` assignment for the crop allow-list opened a string and then prematurely terminated it at `'sunflower'`. The same defect appeared in multiple allow-list replacement fragments. This can make the migration fail to parse before it can safely alter the farming functions and constraints.

## Correction made on the integration branch
The migration was updated on `integration/novara-farming-clean-main` using PostgreSQL dollar-quoted text fragments (`$q$...$q$`) for both old and new function-body fragments. This preserves the embedded SQL quotes without escaping errors.

Commit: `c44397a40972b65f048ded9b292f0b4c965d2ae8`

## Behavioral invariants checked in the corrected source
- Existing crop unlock levels, seed costs, growth times, harvest yield, XP map, market allow-list, and shop sale values are preserved from the reviewed Farming source branch.
- Seed costs remain fixed per crop; XP level gates availability and does not dynamically increase a crop's seed price.
- No separate game currency is introduced; values remain denominated in NOVARA.
- The migration remains a transactional schema/function update with explicit anchor checks that raise exceptions if expected function definitions do not match.

## Verification still required before merge or database application
1. Run the migration against a disposable PostgreSQL 17 database initialized from the exact current-main schema.
2. Verify all referenced function signatures and constraints exist before applying.
3. Run the Farming SQL regression tests, including seed purchase, planting, harvest, market listing, and fixed-price shop sale for every crop.
4. Confirm migration idempotency/replay expectations and review migration ordering against the complete Farming migration set.
5. Run the integrated Worker/API and browser E2E tests against the clean-main branch.

## Safety status
- Corrected file committed only to the clean-main integration branch.
- No merge to `main`.
- No Cloudflare deploy.
- No write to shared Staging or Production Supabase.
- No claim that SQL runtime verification has passed.


## Verification update — 2026-12-16

The numbered items above record the initial review's then-pending checks. The follow-up full-chain disposable PostgreSQL job subsequently passed: all **49 Staging Farming/Championship migration history entries** were replayed in dependency order in isolated CI run [49702440021](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49702440021). This verifies the replay fixture and SQL chain in disposable PostgreSQL; it does not apply migrations to either shared Supabase project.

The same PR head also passed Farming frontend build + 126 tests, wallet PostgreSQL contract, wallet privilege-remediation SQL, XP-cap recovery, CodeQL, Security CI, supply-chain analysis, secret scan, and retired-multiplayer cleanup SQL. The Worker Staging E2E deployment job remains skipped by the PR safety guard, so live Worker/RPC and browser gameplay integration are still unverified. The correction remains on the integration branch only; no merge, shared Staging/Production write, or deployment occurred.
