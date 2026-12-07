# NOVARA encrypted production database backup

This workflow creates an encrypted backup of both NOVARA production databases:

- Primary gameplay database: `NOVARA-PRODUCTION` (`elsgnfjsvrbrkbakojno`)
- Security/audit database: `NOVARA-AUDIT-PRODUCTION` (`pnhdychwvhbbdcrfxvny`)

It exports the `public` schema, table data, and custom roles for each database. Supabase-managed Auth/Storage schemas and Storage objects are not included. NOVARA currently uses Telegram authentication and does not use Supabase Storage for game data.

## Required GitHub Actions secrets

On GitHub, open **Settings → Secrets and variables → Actions → New repository secret** and add:

1. `NOVARA_PRIMARY_DB_URL` — PostgreSQL connection URI for `NOVARA-PRODUCTION`
2. `NOVARA_AUDIT_DB_URL` — PostgreSQL connection URI for `NOVARA-AUDIT-PRODUCTION`
3. `NOVARA_BACKUP_PASSPHRASE` — a strong, unique passphrase of at least 32 characters

Get each connection URI from the matching Supabase project's **Connect** panel. Use a PostgreSQL connection URI supported by the Supabase CLI. Never paste database URIs, passwords, or the backup passphrase into chat, source files, workflow inputs, or commit history. Keep the passphrase separately from the downloaded backup.

## Run it

Once this workflow is present on `main` and the three secrets are configured:

1. Open **Actions → NOVARA Encrypted Production Database Backup**.
2. Select **Run workflow** on `main`.
3. Wait for the workflow to finish successfully.
4. Download the artifact named `novara-encrypted-production-backup-<run id>`.
5. Verify its checksum with `sha256sum -c novara-production-backup.sha256`.
6. Store the encrypted archive and passphrase separately in secure off-site locations.

Only the GPG-encrypted archive and its checksum are uploaded. Plain SQL dumps are removed from the runner before artifact upload. The artifact expires after three days, so download it promptly.

## Restore and limitations

Do not restore into production as a test. First restore into a disposable, isolated Postgres/Supabase project and verify the tables, RPC functions, RLS, grants, and row counts. This workflow does not back up Cloudflare secrets, Telegram Bot configuration, Supabase Storage objects, or provider account settings.

The workflow and secret configuration cannot be considered verified until the GitHub secrets are configured and a successful run produces the encrypted artifact. Free Supabase projects should maintain their own off-site exports; automatic daily backups are included on Pro, Team, and Enterprise plans, not Free.
