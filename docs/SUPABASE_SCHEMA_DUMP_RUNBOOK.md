# Supabase production schema dump runbook

Date: 2026-12-03  
Project ref: `wqhtyceefghgubfagcym`

## Current state

A read-only catalog snapshot is committed at `docs/SUPABASE_PUBLIC_SCHEMA_METADATA_SNAPSHOT_2026-12-03.md`. It records public relation metadata, columns, constraints, indexes, RLS policies, trigger metadata, views, public routine definitions, and table grants. It contains no row data or secret values.

This metadata snapshot is **not** a restorable SQL dump. The hosted project has no complete schema-only `pg_dump` export committed yet.

## Why the SQL dump is not generated from this session

- The available Supabase connector can query catalog metadata and generate client types, but it does not expose a `pg_dump`/remote schema-dump action.
- The execution container does not have the Supabase CLI or `pg_dump` installed.
- No database password or connection URI is available to this workflow. Do not paste credentials into chat or commit them to the repository.

No hosted database DDL, migration-history change, Edge Function replacement, or Cron schedule was performed.

## Safe schema-only export procedure

Use a trusted workstation or CI runner that has Supabase CLI v3, Docker-compatible runtime, and an authenticated Supabase CLI session. Run from a checkout of this repository:

```bash
supabase --version
supabase db dump --remote=wqhtyceefghgubfagcym --schema public --file docs/SUPABASE_PUBLIC_SCHEMA_2026-12-03.sql
```

The CLI v3 remote target is explicit so the command cannot silently default to a local database. The default dump is schema-only; do **not** add `--data-only` or `--role-only`. Supabase CLI runs `pg_dump` and excludes Supabase-managed schemas and extension-owned schemas. Review the generated SQL for unexpected statements before committing it.

If the application later owns additional non-managed schemas, add only those exact schema names to `--schema` after review. Do not include `auth`, `storage`, `vault`, or extension-managed schemas in a general application baseline without a separate security and restore plan.

## Reconciliation checklist

1. Compare the generated SQL against the two recovered migration ledger entries and the existing tracked migration files.
2. Confirm whether all 66 public base tables, five public views, twelve public routines, 81 RLS policies, and 328 constraints are represented.
3. Review index definitions, grants/default privileges, triggers, view security options, function ownership and execute grants.
4. Inspect all `SECURITY DEFINER` functions and ensure their search paths and execute privileges are intentional.
5. Verify the generated dump contains no production table rows, credentials, JWTs, API keys, or decrypted Vault values.
6. Build and restore-test the SQL only in an isolated disposable PostgreSQL environment; do not apply it to production as a migration.
7. Keep the original snapshot and the reviewed dump versioned separately, with a checksum and capture timestamp.

## Important CLI behavior

Supabase CLI v3 database commands default to the local stack unless `--remote` is explicitly supplied. Prefer `db dump --remote=<project-ref>` for a remote export. Avoid `db pull` for this backup-only task: it creates a migration and may update remote migration history when establishing an initial baseline.

## Repository manual workflow

A manual-only GitHub Actions workflow is available at `.github/workflows/supabase-schema-only-backup.yml`. It:
- runs only when manually dispatched; it is not triggered on every push or pull request;
- requires a repository Actions secret named `SUPABASE_DB_URL` containing the database connection URI;
- defaults to the `public` schema and exports schema-only SQL (never table row data);
- stores the SQL, SHA-256 checksum, and manifest as a workflow artifact for three days;
- does not commit the dump into the repository.

Before using it, add `SUPABASE_DB_URL` in the repository's Settings → Secrets and variables → Actions. Use a dedicated least-privilege read-only database role if the project supports the required catalog visibility; never paste the URI into chat or a commit. A run may consume GitHub Actions included minutes and could be billable if the allowance is exceeded. The workflow has deliberately not been dispatched because the required secret's presence and remaining Actions allowance are not visible from this environment.

The workflow currently lives on the draft feature branch. GitHub requires a `workflow_dispatch` workflow to exist on the repository's default branch before it can be manually run. Therefore, this repository workflow cannot produce the backup while PR #50 remains unmerged; do not merge the feature solely to obtain a backup without reviewing the full PR. Once the workflow is present on the default branch, add the secret, confirm the Actions allowance, dispatch it manually, and verify the artifact checksum and restore in a disposable PostgreSQL instance.
