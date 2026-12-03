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
5. Latest PR head does not have a recorded CI run in the workflow-run lookup at capture time.
6. Live browser preview for the latest commit has not been verified.
7. The schema-only backup workflow requires repository Actions secret `SUPABASE_DB_URL`; secret presence cannot be inspected through the available GitHub integration. No backup workflow run has been dispatched.

## Safe next steps

- Configure `SUPABASE_DB_URL` directly in GitHub repository Settings → Secrets and variables → Actions. Never paste it into chat or commit it.
- Manually dispatch `.github/workflows/supabase-schema-only-backup.yml` and retain the short-lived artifact outside the repository if a durable backup is required.
- Restore the dump into a disposable PostgreSQL 17 instance and compare it with the captured catalog metadata and migration history.
- Run hosted signed-in and cross-user isolation tests with two controlled test accounts without sharing passwords, OTPs, or bearer tokens in chat.
- Verify the latest preview in a real browser before considering a release.
- Only then schedule a separately reviewed production migration, Edge Function replacement, and Cron activation.

## Explicit non-actions

This snapshot was captured with read-only production queries. No production DDL, migration-history writes, Edge Function deployment, Cron changes, real-money operations, or wallet actions were performed.
