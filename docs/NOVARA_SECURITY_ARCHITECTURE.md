# NOVARA security architecture

## Trust boundaries

1. **Telegram client:** untrusted presentation layer. It sends raw `Telegram.WebApp.initData`; it never sends a trusted user ID or point balance.
2. **Cloudflare Worker:** verifies Telegram HMAC and `auth_date`, binds the verified Telegram user ID, issues a 10-minute signed session and exposes a same-origin API.
3. **Supabase Primary:** stores players, Telegram account bindings, points ledger and challenges. Public client table access is revoked. The Worker calls narrow RPCs with a server-only Primary key.
4. **Supabase Audit:** stores security events and AI findings only. The Worker writes minimal event metadata using a separate server-only Audit key.
5. **AI reviewers:** read-only analysis of scoped diffs, configuration, test outputs and security evidence. They cannot operate production systems.

## Environments

- NOVARA Staging (combined gameplay + audit): `hzritlnejleigokmrimy`.
- NOVARA Production Primary: `elsgnfjsvrbrkbakojno`.
- NOVARA Production Audit: `pnhdychwvhbbdcrfxvny`.

The original NEXUS Supabase project/data are separate and remain untouched.

## Telegram authentication and account binding

The Worker rebuilds Telegram's data-check string from all received fields except `hash`, sorts keys, derives the HMAC secret using `WebAppData` and the bot token, and compares the SHA-256 HMAC in constant time. It rejects duplicate fields, missing or malformed signatures, stale/future timestamps and invalid user IDs. The frontend's `initDataUnsafe` is never an authority.

After signature verification, the Worker calls `novara_bind_telegram_account` with only the verified Telegram user ID. The database stores the account binding in `novara_telegram_account_bindings`. Session payloads contain the Telegram user ID, issue/expiry times and a random nonce—no device hash or biometric material. The old `novara_device_bindings` table, biometric hash and challenge device hash were removed from Staging.

One Telegram account maps to one NOVARA player record. Multiple Telegram accounts can still represent the same person; the product does not claim one-human worldwide uniqueness.

## Game integrity

- Session tokens are HMAC-signed with a server-only secret, expire after 10 minutes and are kept in JavaScript memory only.
- Every tap has a client-generated UUID for retry/idempotency; the database awards at most one point for that ID.
- Database advisory locks serialize a player's point decisions.
- The database enforces an 800 ms minimum interval between accepted taps and a 500-tap UTC daily cap.
- The browser cannot submit a point amount or trusted user ID.
- A Turnstile challenge is triggered at the configured interval; Siteverify validates the token, action and hostname server-side. Challenge records expire after 90 seconds.
- These controls deter simple AutoTap tools; they do not guarantee advanced automation is impossible.
- AI anomaly findings may recommend additional verification or review, never an automatic permanent ban.

## Database security

All NOVARA tables have RLS enabled. Direct `anon` and `authenticated` table grants are revoked. Only four narrowly scoped security-definer RPCs are granted to `service_role`:

- `novara_bind_telegram_account(bigint)`
- `novara_get_player_stats(bigint)`
- `novara_award_tap(bigint, uuid)`
- `novara_solve_challenge(bigint, uuid, text)`

Each function fixes `search_path` to empty and validates its inputs. The Telegram-account-only migration is applied and verified on Staging. Production Primary and Production Audit remain unchanged pending the release gate.

## Audit fail-closed behavior

The Worker writes `telegram_account_bound` or `telegram_account_binding_rejected` to the separate Audit database. If the required audit write fails during login, the Worker does not issue a session. Gameplay audit events are also recorded for configured risk events.

## Secrets

Store these only as Cloudflare Worker Secrets, never in browser code or Git:

- `TELEGRAM_BOT_TOKEN`
- `SUPABASE_SERVICE_ROLE_KEY` (Primary)
- `SUPABASE_AUDIT_SERVICE_ROLE_KEY` (Audit)
- `NOVARA_SESSION_SECRET` (random, at least 32 characters)
- `NOVARA_TURNSTILE_SITE_KEY`
- `NOVARA_TURNSTILE_SECRET_KEY`

Keep the Supabase URLs and other non-secret settings in Worker environment configuration. Never expose a service key or bot token to browser code, telemetry or logs.

## AI security team

Roles in `config/novara-security-team.json` review Telegram auth, tap abuse, points integrity, RLS, Worker/API, privacy/supply-chain and independent adjudication. Findings must cite source lines or test evidence. AI can draft an isolated branch proposal but cannot merge, deploy, execute SQL, read production secrets/data or ban players.
