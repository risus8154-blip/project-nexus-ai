# NEXUS Game Center — Release Gate Snapshot

Captured: 2026-12-03 (UTC)
Supabase project ref: `wqhtyceefghgubfagcym`

## Verified production state (read-only)

- Supabase project status: `ACTIVE_HEALTHY`; PostgreSQL 17.12.
- Public game-discovery tables present: **0 of 3** expected.
- Game-discovery Cron jobs present: **0**; total existing Cron jobs: 19.
- Supabase migration ledger rows: **2**:
  - `20261202235757 / nexus_server_paper_trading_foundation`
  - `20261202235909 / nexus_paper_rpc_invoker_security`
- `public.nexus_game_discovery` database routine: absent.
- Edge Function `nexus-game-discovery`: ACTIVE v1, `verify_jwt=true`.
- Latest PR #50 branch: `feature/web3-game-operations-center`; draft and unmerged at time of capture.

## Release blockers

1. The three game-center tables and their RLS policies are only in the reviewed draft SQL; they have not been applied to production.
2. No game-discovery Cron schedule is installed.
3. The current Edge Function is v1. The proposed v2 changes the auth boundary and must pass hosted signed-in Auth/PostgREST tests before replacing v1.
4. Signed-in cloud-sync and cross-user isolation have not been verified against hosted Auth/PostgREST.
5. The latest code-test revision `4fdd5bc17b95ad04e1d2c2d7a0d813ae424bc24d` passed Frontend Validation, Backend Source Validation, and NEXUS Self-Improvement CI. The subsequent documentation-only head `98b1d3b19806516bcc219c73b3b6c33cd7800de6` has no new code test result recorded.
6. The latest preview for the current branch head has not been independently verified in a real browser. The previously recorded Cloudflare preview belongs to an older code revision.
7. The schema-only backup workflow requires repository Actions secret `SUPABASE_DB_URL`; secret presence cannot be inspected through the available GitHub integration. No backup workflow run has been dispatched. The workflow is currently only on the draft feature branch; GitHub manual dispatch requires the workflow file to exist on the default branch.

## Safe next steps

- Configure `SUPABASE_DB_URL` directly in GitHub repository Settings → Secrets and variables → Actions. Never paste it into chat or commit it.
- Manually dispatch `.github/workflows/supabase-schema-only-backup.yml` and retain the short-lived artifact outside the repository if a durable backup is required.
- Restore the dump into a disposable PostgreSQL 17 instance and compare it with the captured catalog metadata and migration history.
- Run hosted signed-in and cross-user isolation tests with two controlled test accounts without sharing passwords, OTPs, or bearer tokens in chat.
- Verify the latest preview in a real browser before considering a release.
- Only then schedule a separately reviewed production migration, Edge Function replacement, and Cron activation.

## Explicit non-actions

This snapshot was captured with read-only production queries. No production DDL, migration-history writes, Edge Function deployment, Cron changes, real-money operations, or wallet actions were performed.


## Latest code validation update — 2026-12-03

- Code-test commit: `4fdd5bc17b95ad04e1d2c2d7a0d813ae424bc24d`.
- Frontend Validation: **success** — https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47095724482
- Backend Source Validation: **success** — https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47095724499. Includes 19 Chromium browser E2E assertions, UI/source safety checks, Deno feed tests, disposable PostgreSQL 17 draft-schema apply, RLS/grant/idempotency/Cron checks, and Edge Function type-checks.
- NEXUS Self-Improvement CI: **success** — https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47095724509. Includes the new manual backup workflow safety assertions.
- The first backup-safety assertion was too broad and failed because it treated a harmless error message containing the secret's variable name as secret output. The assertion was narrowed to detect actual secret-value expansion; the next run passed.
- Documentation-only follow-up commit: `98b1d3b19806516bcc219c73b3b6c33cd7800de6`; it clarifies that manual dispatch cannot run until the workflow exists on the default branch.
- No hosted Supabase schema, Auth/PostgREST, Edge Function v2, Cron, or production deployment was changed or tested by these CI runs.
