# Supabase public-schema backup (manual)

The repository's default branch contains a manual-only workflow at
`.github/workflows/supabase-schema-only-backup.yml`.

## One-time setup

1. Open the repository on GitHub.
2. Go to **Settings → Secrets and variables → Actions → New repository secret**.
3. Set the name to `SUPABASE_DB_URL`.
4. Paste the project's PostgreSQL connection URI into the secret value and save it.
5. Never put the URI in chat, source files, workflow inputs, or commit history.

Use a dedicated read-only database role where possible. The workflow needs sufficient catalog access to run Supabase CLI's schema dump.

## Run the backup

1. Open **Actions → Supabase schema-only backup**.
2. Choose **Run workflow** on the `main` branch.
3. Wait for the run to complete successfully.
4. Download the private workflow artifact and verify it contains:
   - `supabase-schema.sql`
   - `supabase-schema.sha256`
   - `supabase-schema-manifest.txt`

The workflow is manual-only and exports only the `public` schema. It does not export table rows or custom roles. The artifact is retained for three days, so download it to a secure location if a durable backup is required.

## Current limitations

The secret's existence cannot be inspected through the connected GitHub integration. No backup run has been dispatched and no dump has been produced yet. Restore-test the dump in a disposable PostgreSQL environment before relying on it. Do not restore it into production as a migration.
