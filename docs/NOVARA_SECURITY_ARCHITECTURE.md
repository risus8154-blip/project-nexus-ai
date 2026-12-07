# NOVARA security architecture

## Trust boundaries

1. Telegram client: untrusted presentation layer. It sends raw Telegram.WebApp.initData; it never sends a trusted user ID or point balance.
2. Cloudflare Worker: verifies Telegram HMAC and auth_date, checks the fingerprint-only client gate, binds a hashed device/token, issues a 10-minute signed session, and exposes a small same-origin API.
3. Primary Supabase (`gpohkluapbxgwwaiauit`): stores players, hashed device bindings, points ledger and challenges. The public client has no direct table access. The Worker calls narrowly scoped RPCs with a server-only Primary service key.
4. RISUS1 Supabase (`bcocyuwlcwgewtpeiitp`): stores security events and AI findings only. The Worker writes minimal event metadata using a separate server-only RISUS1 service key.
4. AI reviewers: read-only analysis of scoped diffs, configuration, test outputs and security evidence. They cannot operate production systems.

## Telegram authentication

The Worker rebuilds Telegram's data-check string from all received fields except hash, sorts keys, derives the HMAC secret with WebAppData and the bot token, and compares the SHA-256 HMAC in constant time. It rejects missing, malformed, stale or future-dated auth_date values. It parses the user ID only after signature verification. The frontend's initDataUnsafe is never used as an authority.

## Fingerprint-only binding

The Mini App initializes Telegram's native BiometricManager, requires biometric type finger, requests biometric access and calls authenticate. A new per-app secret is enrolled with updateBiometricToken; subsequent authentication returns the saved token after local biometric verification. The server receives only the opaque device identifier and biometric token; it stores SHA-256 hashes only. Face and unknown types fail closed.

Important limit: Telegram's biometric API is client-side. The Worker cannot receive raw sensor data or independently prove that a physical fingerprint was presented. The Mini App requires Telegram to report finger and complete its native biometric prompt, then binds the opaque token/device. A modified client can attempt to bypass client-side checks, so this is a strong deterrent and device binding—not cryptographic proof of a human or a guarantee against a sophisticated modified client.

One Telegram ID can own one NOVARA player row. One registered device hash can belong to only one Telegram ID. Device replacement requires a support/review procedure; there is no silent reset endpoint. This cannot guarantee one natural person worldwide because a person can use another Telegram account and another device.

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

The roles in config/novara-security-team.json review Telegram auth, biometric/device binding, tap abuse, points integrity, RLS, Worker/API, privacy/supply-chain and an independent adjudication pass. Every finding must cite source lines or test evidence. AI can draft an isolated branch proposal but cannot merge, deploy, execute SQL, read production secrets/data or ban players.
