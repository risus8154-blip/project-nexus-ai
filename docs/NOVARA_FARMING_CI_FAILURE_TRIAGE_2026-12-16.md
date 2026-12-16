# NOVARA Farming CI Failure Triage — 2026-12-16

## First CI result
Workflow: `NOVARA Farming Frontend CI`
Run: `49687069526`
Commit: `523617ef3ae1b18e253994e96e45ac79cfa1b490`

- Dependency installation: passed.
- TypeScript + Vite production build: passed.
- Unit tests: failed, 11 test files passed and 2 failed (114 individual tests passed before suite collection stopped).
- Both failing suites initially stopped because their referenced SQL files were not present on the clean integration branch:
  - `20261213_novara_farming_xp_land_progression.sql`
  - `20261214_novara_farming_progression_xp_status_forward_fix.sql`
  - `20261214_novara_farming_cooking.sql`

## Changes made
- Added only those three SQL source files needed by the existing frontend contract tests, preserving their source blob contents.
- Updated the CI path filters so changes to `supabase/changes/**` and `worker/index.js` also trigger the workflow.
- No SQL was executed. These files are present for source review and contract testing only, not an approved migration batch.

## Next expected test gate
The cooking test also checks the Worker source for its server-side route/RPC contract. Current-main Worker is still missing the Farming route implementation, so the next CI run may reveal this as a separate real integration failure. Do not weaken or skip that contract test to obtain a green badge.

## Safety
No database writes, no Staging or Production deployment, no merge to main. Existing Mining and wallet Worker source remains untouched.
