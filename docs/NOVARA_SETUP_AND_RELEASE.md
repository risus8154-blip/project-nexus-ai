# NOVARA setup and release checklist

## Required Cloudflare Worker secrets

Set secrets in the existing Worker settings; do not place values in wrangler.jsonc:
- TELEGRAM_BOT_TOKEN: token from BotFather.
- SUPABASE_SERVICE_ROLE_KEY: service key for Primary project `gpohkluapbxgwwaiauit` only.
- SUPABASE_AUDIT_SERVICE_ROLE_KEY: service key for RISUS1 project `bcocyuwlcwgewtpeiitp` only.
- NOVARA_SESSION_SECRET: cryptographically random value with at least 32 characters.

Keep SUPABASE_URL and SUPABASE_AUDIT_URL as non-secret Worker variables. Primary stores player/device bindings, points and challenges; RISUS1 stores security events and AI findings. The repository configuration now points to the two connected projects.

## Production deployment gate

The GitHub deployment workflow is restricted to main. A manual dispatch also requires the explicit YES input. Deployments are skipped unless the repository variable NOVARA_PRODUCTION_READY is exactly true, and Cloudflare deployment credentials are configured.

Set NOVARA_PRODUCTION_READY=true only after a restore-capable backup is available, all four Worker secrets and both project URLs are configured, the Worker health endpoint reports configured:true and auditConfigured:true, and Telegram fingerprint/device-binding tests pass on a real supported device. The two schemas are already applied. The read-only `/api/health` (also available at `/health`) endpoint reports `configured`, `auditConfigured`, `primaryReachable`, and `auditReachable`; all four must be true. The first two check secret/config presence; the latter two perform bounded, read-only requests to the Primary RPC and RISUS1 audit table. Until backup/rollback and physical Telegram fingerprint checks pass, leave the variable unset or set to false.

## Database state (2026-12-07)

- Primary project `gpohkluapbxgwwaiauit`: NOVARA player, device-binding, points-ledger and challenge tables plus four restricted server RPCs are applied.
- The five legacy NEXUS Games Center tables were all verified empty, locked and rechecked inside the cleanup migration, then removed.
- RISUS1 project `bcocyuwlcwgewtpeiitp`: security-event and AI-finding tables are applied with RLS enabled and no public/anon/authenticated table grants.
- `supabase/backups/primary_legacy_games_snapshot_2026-12-07.md` records the removed schema metadata and policies. It is a reconstruction snapshot, not a provider-managed full backup or PITR restore point.
- Do not delete Supabase-managed schemas, Auth users, storage data, or secrets as part of application cleanup.

## Telegram setup

1. Create or select the NOVARA bot in BotFather.
2. Set the Mini App URL to the HTTPS NOVARA Worker domain only after the backend and schema are ready.
3. Store the bot token as a Cloudflare secret.
4. Test in a supported Telegram client with a fingerprint sensor and Telegram BiometricManager enabled.
5. Confirm face/unknown biometric types and browsers outside Telegram are rejected.

## Release tests

- Telegram initData valid signature, invalid signature, missing user and stale/future auth_date.
- Fingerprint type exactly finger; face, unknown, unsupported and denied access rejected.
- One user cannot bind a second device without review.
- One device cannot bind to a second Telegram user.
- Replayed tap UUID does not add points twice.
- Cooldown, daily cap, simultaneous requests and UTC day rollover.
- Random challenge creation every 20 accepted points, expiry and 3-attempt lockout.
- RLS and RPC grants deny anonymous/authenticated direct access.
- AI team outputs evidence-based findings and cannot change production.
- Security headers, request size, origin and error handling.

## Rollback

Do not delete legacy migration history. If the preview schema is later applied, use a separately reviewed forward-fix/rollback plan and restore point. Do not roll back by deleting point history or player records.
