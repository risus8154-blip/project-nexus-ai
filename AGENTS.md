# NOVARA coding guardrails

## Product scope
NOVARA is a single Telegram Mini Game with server-authoritative hourly in-game mining units, six-level referral accounting, a proposed off-chain 10B/3B supply display and an optional non-rewarded Monetag In-App Interstitial integration. Ads must be disclosed before the SDK is loaded, the player must be able to continue without ads, the production zone must run only on the exact Production hostname, and ad views must never create game rewards or affect balances. Keep the frequency moderate and use HTTPS. Blockchain deployment, wallets, withdrawals and real-money features remain out of scope. Do not reintroduce crypto trading, market feeds, airdrop discovery, unrelated game research, third-party game automation or other legacy NEXUS features.

## Security invariants
- Verify Telegram initData on the server using the bot token, HMAC-SHA-256 and a strict auth_date freshness window. Never trust initDataUnsafe.
- Do not implement fingerprinting, biometrics, face recognition, device binding or physical-device uniqueness. Telegram user ID is the sole account identity in this release.
- Be honest: one Telegram account maps to one player record, but one person can control multiple Telegram accounts.
- The client must never calculate or write mining amounts, referral commissions, inviter IDs or balances. All rewards are server/database transactions.
- Enforce one mining unit every hour, at most 12 claims in a rolling 24-hour window, no accumulation of missed claims, UUID idempotency, and a shared 3B game-pool limit.
- Keep proposed six-level rates (3%, 2%, 1%, 0.5%, 0.25%, 0.125%) informational only while payouts are disabled. Do not pay commissions until Indian legal review and separate approval. Referral bonuses never generate further commission.
- Accept an inviter from the Telegram-authenticated bot `/start ref_<code>` webhook payload or from the in-app Referral page only when the signed-in account has no inviter. The inviter is immutable after first successful attachment. Reject self-referrals, graph cycles and depth overflow. Cap referral traversal at six levels.
- Enable RLS on all NOVARA tables. Revoke direct anon and authenticated access; grant only the minimum service-role execution required by the Worker.
- Keep the service-role key, bot token and session-signing secret in Cloudflare secrets only. Never put them in Git, frontend files, Wrangler vars, logs or issue comments.
- AI reviewers are read-only. They may read scoped source diffs and test artifacts, write findings to a PR/report, and propose isolated patches. They may not access production secrets/data, run arbitrary SQL, ban users, merge, deploy or perform account actions.
- A security score or AI suspicion alone must never permanently ban a player. Require evidence, human review and an appeal path.
- Keep same-origin API requests, strict request-size limits, safe errors, bounded inputs, replay protection and security headers.
- Do not run untrusted third-party install scripts, binaries or lifecycle hooks. Review provenance, license, pinned version and compatibility before adoption.

## Change process
- Work on an isolated branch. Preserve main and production.
- Keep historical applied migrations intact. Put new schema proposals in supabase/changes/ until the target project and backup are verified.
- Add focused tests for Telegram authentication, referral attribution, reward idempotency, mining cooldown, rolling limits, concurrency, pool exhaustion and access controls.
- Do not claim that a migration, bot, database connection or deployment is live unless verified against the actual service.
- Production migration, data deletion, secret changes, PR merge and deployment require explicit approval.
