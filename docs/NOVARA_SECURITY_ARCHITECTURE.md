# NOVARA security architecture

## Trust boundaries

1. Telegram client: untrusted presentation layer. It sends raw Telegram.WebApp.initData; it never sends a trusted user ID or point balance.
2. Cloudflare Worker: verifies Telegram HMAC and auth_date, derives a stable account-binding hash from the verified Telegram user ID, issues a 10-minute signed session, and exposes a small same-origin API.
3. Primary Supabase (`gpohkluapbxgwwaiauit`): stores players, hashed device bindings, points ledger and challenges. The public client has no direct table access. The Worker calls narrowly scoped RPCs with a server-only Primary service key.
4. RISUS1 Supabase (`bcocyuwlcwgewtpeiitp`): stores security events and AI findings only. The Worker writes minimal event metadata using a separate server-only RISUS1 service key.
4. AI reviewers: read-only analysis of scoped diffs, configuration, test outputs and security evidence. They cannot operate production systems.

## Telegram authentication

The Worker rebuilds Telegram's data-check string from all received fields except hash, sorts keys, derives the HMAC secret with WebAppData and the bot token, and compares the SHA-256 HMAC in constant time. It rejects missing, malformed, stale or future-dated auth_date values. It parses the user ID only after signature verification. The frontend's initDataUnsafe is never used as an authority.

## Telegram account binding

The Mini App sends only Telegram.WebApp.initData. The Worker verifies its HMAC and freshness before deriving a stable, server-side account-binding hash from the verified Telegram user ID. No fingerprint, face recognition, biometric permission, biometric token, or client-supplied device ID is used. One Telegram account maps to one NOVARA player record; multiple Telegram accounts can still represent the same person, so the product does not claim one-human worldwide uniqueness.

The existing database binding RPC and hash column names are retained for backward-compatible schema use. The value stored in the legacy token-hash field is a deterministic, one-way account-binding digest—not biometric material. It must never be described as fingerprint verification.

## Game integrity

- Session tokens are signed with a server-only secret, expire after 10 minutes and are kept in JavaScript memory only.
- Every tap has a client-generated UUID for retry/idempotency; the database awards at most one point for that ID.
- Database transaction locks serialize a player's point decisions.
- The database enforces a minimum interval between accepted taps and a UTC daily cap.
- The browser cannot submit a point amount or user ID.
- The current preview uses an 800 ms minimum interval, 500 accepted taps per UTC day, and a random visual multiple-choice challenge every 20 accepted points with a 90-second expiry and three attempts. These measures deter simple AutoTap tools; they do not guarantee that advanced automation is impossible.
- AI anomaly findings can trigger additional verification or a temporary review state, never an automatic permanent ban.

## Database

All NOVARA tables have RLS enabled. Direct anon and authenticated table grants are revoked. Only a limited set of security-definer RPCs is granted to service_role. Each security-definer function fixes its search_path and validates every input.

The Primary core SQL and RISUS1 audit SQL under supabase/changes/ have been applied to their designated projects. The Primary legacy table schema metadata snapshot is retained under supabase/backups/.

## Secrets

Set these only as Cloudflare Worker secrets:
- TELEGRAM_BOT_TOKEN
- SUPABASE_SERVICE_ROLE_KEY (Primary)
- SUPABASE_AUDIT_SERVICE_ROLE_KEY (RISUS1)
- NOVARA_SESSION_SECRET (random, at least 32 characters)

Keep SUPABASE_URL as a non-secret deployment variable. Confirm the project ref before changing it. Never expose the service key or bot token to browser code, Git, Wrangler vars, telemetry or logs.

## AI security team

The roles in config/novara-security-team.json review Telegram auth and account binding, tap abuse, points integrity, RLS, Worker/API, privacy/supply-chain and an independent adjudication pass. Every finding must cite source lines or test evidence. AI can draft an isolated branch proposal but cannot merge, deploy, execute SQL, read production secrets/data or ban players.
