# NOVARA setup and release checklist

## Supabase projects

Use these current projects (the project IDs below supersede earlier setup notes):

- **NOVARA-PRODUCTION** (Primary): `elsgnfjsvrbrkbakojno`, Singapore — `https://elsgnfjsvrbrkbakojno.supabase.co`
- **NOVARA-AUDIT-PRODUCTION**: `pnhdychwvhbbdcrfxvny`, India South — `https://pnhdychwvhbbdcrfxvny.supabase.co`
- **NOVARA-STAGING**: `hzritlnejleigokmrimy`, Singapore — `https://hzritlnejleigokmrimy.supabase.co`

The staging project is intentionally a single combined database containing both the gameplay schema/RPCs and the audit tables. Production keeps gameplay and audit in separate projects.

The clean `supabase/changes/novara_core_schema_preview.sql` defines the current Telegram-account-only gameplay schema for a new Staging setup. NOVARA-STAGING already has the equivalent schema and the follow-up account-only migration applied; do not reapply the core SQL there. Production Primary still has the legacy device-binding schema. Its account-only migration must be reviewed and applied only after backup/restore and explicit Production release approval.

## Cloudflare Production secrets

In Cloudflare Dashboard → Workers & Pages → `project-nexus-ai` → Settings → Variables and Secrets → Production, store these as **Secret** values (never in `wrangler.jsonc` or browser code):

- `TELEGRAM_BOT_TOKEN` — the token for the NOVARA Telegram bot.
- `SUPABASE_SERVICE_ROLE_KEY` — preferably the new Supabase `sb_secret_...` key from NOVARA-PRODUCTION. The Worker also supports the legacy `service_role` JWT while migrating.
- `SUPABASE_AUDIT_SERVICE_ROLE_KEY` — preferably the new Supabase `sb_secret_...` key from NOVARA-AUDIT-PRODUCTION. The Worker also supports the legacy `service_role` JWT.
- `NOVARA_SESSION_SECRET` — a unique random value of at least 32 characters.
- `NOVARA_TURNSTILE_SITE_KEY` — the public sitekey from a Cloudflare Turnstile widget restricted to the NOVARA Worker hostname.
- `NOVARA_TURNSTILE_SECRET_KEY` — the private Turnstile secret key; keep it only as a Cloudflare Worker Secret.

Keep these non-secret Production variables in `wrangler.jsonc`:
- `SUPABASE_URL=https://elsgnfjsvrbrkbakojno.supabase.co`
- `SUPABASE_AUDIT_URL=https://pnhdychwvhbbdcrfxvny.supabase.co`

Do not paste any key or bot token into chat, GitHub files, or browser code. Supabase recommends new `sb_secret_...` keys for server-side components; legacy `service_role` keys remain supported during migration. The Worker now sends modern secret keys only in the `apikey` header (not as a Bearer JWT), and sends legacy JWT keys in both headers.

## Isolated Cloudflare Previews

The `previews.vars` block in `wrangler.jsonc` points both Primary and Audit URLs to the combined **NOVARA-STAGING** project. This is intentional: that one staging project contains the gameplay RPCs and audit tables.

Previews do **not** inherit Production settings. Configure the following under Cloudflare → Worker → Settings → Variables and Secrets → **Previews** (or Previews Base):
- `SUPABASE_SERVICE_ROLE_KEY`: staging project's server-side key.
- `SUPABASE_AUDIT_SERVICE_ROLE_KEY`: the same staging key, because both schemas are in the same staging project.
- `TELEGRAM_BOT_TOKEN`: preferably a separate test bot token.
- `NOVARA_SESSION_SECRET`: a different random value from Production, at least 32 characters.
- `NOVARA_TURNSTILE_SITE_KEY` and `NOVARA_TURNSTILE_SECRET_KEY`: create a separate Turnstile widget for the Preview hostname and configure its matching sitekey and secret in Preview settings.

Do not copy Production keys into Previews. The old Version URLs are not isolated and can run against Production resources; this config disables Version URLs. Use a Cloudflare **Worker Preview** for branch testing, not a Version URL. Cloudflare's Preview configuration is maintained separately from Production. See https://developers.cloudflare.com/workers/previews/configuration/ and https://developers.cloudflare.com/workers/versions-and-deployments/version-urls/.

## Telegram-account-only database migration

Apply `supabase/changes/novara_telegram_account_only.sql` after the core preview schema on Staging. It creates the Telegram-account binding table, preserves existing Telegram account IDs, removes the obsolete biometric/device-hash table and challenge field, and replaces all four game RPC signatures. The migration retains player, points-ledger and challenge rows. It has been applied and verified on NOVARA-STAGING only. Do not apply it to Production Primary or Production Audit until the explicit Production release gate is approved. The Production Audit database separately requires the Telegram event-code constraint migration.

## Hourly mining, referral and off-chain game-pool migration

The original additive migration supabase/changes/20261212_novara_hourly_mining_referrals_supply.sql and its source-user index companion have been applied and transaction-tested on NOVARA-STAGING only. They create a separate token ledger, referral codes/edges, hourly mining claim RPC and the proposed 10B/3B game-economy counters while preserving historical novara_points_ledger data. The six-level follow-up migration in this change tightens the referral depth, adds per-level network counts and pairs with the Telegram bot /start referral webhook. Apply it to Staging and verify new-user attribution, all six network levels, immutable inviter binding, self-referral rejection and payout-disabled accounting before any Production release. The adult-profile/referral-join and referral-graph-serialization migrations must also be applied to Staging and tested: all players complete a required 18+ self-attested profile before gameplay, age 17 is rejected, age 18 passes, existing players with no inviter may attach one code once, existing inviters cannot be changed, and graph cycles/depth overflow are rejected. Production needs its own backup/restore, release-gate checks and separate approval; commission payouts remain disabled pending legal review.

## Database and health checks

- NOVARA-PRODUCTION has four gameplay tables and four restricted server RPCs; all gameplay tables have RLS enabled.
- NOVARA-AUDIT-PRODUCTION has `novara_security_events` and `novara_ai_findings`; RLS is enabled and direct `anon`/`authenticated` table access is revoked.
- NOVARA-STAGING has all six NOVARA tables and the four gameplay RPCs; RLS is enabled.
- The latest Supabase issue checks completed with no warning-or-higher findings for all three projects.

The read-only Worker endpoints `/api/health` and `/health` report `ok`, `configured`, `auditConfigured`, `primaryReachable`, `auditReachable`, and `turnstileConfigured`. All six must be true on the intended environment. Gameplay challenges use Cloudflare Turnstile: the browser token is validated server-side through Siteverify, with action and hostname checks, before the database challenge is marked solved. Tokens are single-use and expire after five minutes; the client-visible challenge response never includes its correct answer. The database tests use a bounded read-only RPC and an audit-table read.

## Backup and release gate

The encrypted production backup workflow requires GitHub Actions secrets:
- `NOVARA_PRIMARY_DB_URL` — session-pooler PostgreSQL URI for NOVARA-PRODUCTION.
- `NOVARA_AUDIT_DB_URL` — session-pooler PostgreSQL URI for NOVARA-AUDIT-PRODUCTION.
- `NOVARA_BACKUP_PASSPHRASE` — unique, random passphrase of at least 32 characters.

A backup is **not complete** until the workflow succeeds, the encrypted artifact is downloaded, checksum verification passes, and the archive is restored into a disposable isolated database with tables, RPCs, RLS, grants, and row counts verified. The artifact expires after three days. The workflow excludes Supabase-managed Auth/Storage schemas and Storage objects.

The fingerprint/biometric verification requirement was removed at the user's request. The app binds a Telegram account using server-verified Telegram `initData`; this does not establish a one-human/one-account guarantee. A real authenticated Telegram client login and gameplay smoke test is still required before release. Do not set `NOVARA_PRODUCTION_READY=true`, merge for a production release, or deploy Production until the real Telegram test, Production Primary account-only migration, Production Audit event-code migration, backup/restore, secrets, branch protection and live health gates are complete. The production deploy workflow fails closed unless readiness is explicitly true and the manual release confirmation is YES.

## Telegram tests still outstanding

Test the official Telegram client with a valid signed `initData`, freshness checks, one real gameplay tap, duplicate/replayed taps, cooldown, daily cap, challenge expiry and lockout. Fingerprint, biometric and physical-device uniqueness checks are intentionally not part of this release. Telegram account binding cannot prove that one human worldwide has only one account.

## Rollback

Keep the previous Worker deployment/version available for rollback. Do not delete legacy migration history, production player records, points history, or Supabase-managed schemas as a rollback method.
