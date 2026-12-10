# NOVARA coding guardrails

## Product scope
NOVARA is a single Telegram Mini Game with server-authoritative off-chain points and a security-only multi-AI review team. Do not add crypto trading, market feeds, airdrop discovery, rewards research, general game discovery, third-party game automation, wallet signing, token launches, withdrawals or real-money features.

## Security invariants
- Verify Telegram initData on the server using the bot token, HMAC-SHA-256 and a strict auth_date freshness window. Never trust initDataUnsafe.
- Require Telegram BiometricManager with biometricType === "finger"; do not silently fall back to face, PIN, password or browser-only checks.
- Do not collect, infer, log or store fingerprint/face images, biometric templates or raw sensor data. Store only hashes of opaque Telegram device/token values.
- Bind one Telegram user ID to one registered Telegram device and one device ID to one Telegram user. Require a reviewed recovery flow for device changes.
- Be honest: Telegram device binding is not proof of one human worldwide; a person can use another account/device.
- The client must never calculate or write points. Award points only through the server/database transaction, with idempotency, user/device binding, cooldown and daily caps.
- Enable RLS on all NOVARA tables. Revoke direct anon and authenticated access; grant only the minimum service-role execution required by the Worker.
- Keep the service-role key, bot token and session-signing secret in Cloudflare secrets only. Never put them in Git, frontend files, Wrangler vars, logs or issue comments.
- AI reviewers are read-only. They may read scoped source diffs and test artifacts, write findings to a PR/report, and propose isolated patches. They may not access production secrets/data, run arbitrary SQL, ban users, merge, deploy or perform account actions.
- A security score or AI suspicion alone must never permanently ban a player. Require evidence, human review and an appeal path.
- Keep same-origin API requests, strict request-size limits, safe errors, bounded inputs, replay protection and security headers.
- Do not run untrusted third-party install scripts, binaries or lifecycle hooks. Review provenance, license, pinned version and compatibility before adoption.

## Change process
- Work on an isolated branch. Preserve main and production.
- Keep historical applied migrations intact. Put new schema proposals in supabase/changes/ until the target project and backup are verified.
- Add focused tests for authentication, replay/idempotency, race conditions, point limits and security policy.
- Do not claim that a migration, bot, biometric flow, database connection or deployment is live unless verified against the actual service.
- Production migration, data deletion, secret changes, PR merge and deployment require explicit approval.
