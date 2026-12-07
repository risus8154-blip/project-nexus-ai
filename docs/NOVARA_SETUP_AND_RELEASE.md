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

Set NOVARA_PRODUCTION_READY=true only after the correct Supabase project has been verified, a restore-capable backup has been made, the NOVARA schema has been reviewed/applied, all four Worker secrets and both correct Supabase URLs are configured, and Telegram fingerprint/device-binding tests pass on a real supported device. Until then, leave the variable unset or set to false.

## Database preview

Review supabase/changes/novara_core_schema_preview.sql against a fresh schema-only backup of the selected database. Apply it only after explicit production approval. The file is not an active Supabase migration and has not been executed.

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
