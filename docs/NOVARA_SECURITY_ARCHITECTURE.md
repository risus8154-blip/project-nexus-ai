# NOVARA security architecture

## Trust boundaries

1. **Telegram client:** untrusted presentation layer. It sends raw Telegram.WebApp.initData; it never sends a trusted user ID, inviter ID, token amount or balance.
2. **Cloudflare Worker:** verifies Telegram HMAC and auth_date for Mini App sessions, and validates referral payloads received through the Telegram-authenticated bot /start webhook before binding the verified Telegram user ID. It issues a 10-minute signed session and exposes same-origin APIs.
3. **Supabase Primary:** stores players, mandatory display-name/18+ age-attestation fields, Telegram account bindings, legacy points history, mining/referral token ledger, referral graph, game-supply counter and challenges. Public client table access is revoked. The Worker calls narrow RPCs with a server-only Primary key.
4. **Supabase Audit:** stores security events and AI findings only. The Worker writes minimal event metadata using a separate server-only Audit key.
5. **AI reviewers:** read-only analysis of scoped diffs, configuration, tests and security evidence. They cannot operate production systems.

## Environments

- NOVARA Staging: hzritlnejleigokmrimy.
- NOVARA Production Primary: elsgnfjsvrbrkbakojno.
- NOVARA Production Audit: pnhdychwvhbbdcrfxvny.

The original NEXUS Supabase project/data are separate and remain untouched.

## Telegram authentication and account binding

The Worker rebuilds Telegram's data-check string from all received fields except hash, sorts keys, derives the HMAC secret using WebAppData and the bot token, and compares the SHA-256 HMAC in constant time. It rejects duplicate fields, missing or malformed signatures, stale/future timestamps and invalid user IDs. The frontend's initDataUnsafe is never an authority.

The bot webhook verifies Telegram's secret webhook header and requires the sender ID to match the private chat ID. It passes a syntactically valid /start ref_<code> payload and the Telegram sender ID to novara_bind_telegram_account(bigint,text). The database validates the inviter code, creates the first-inviter-only edge and rejects self-referrals. The Mini App still uses signed Telegram initData as the only source of game-session identity; existing accounts cannot change their inviter. Session payloads contain the Telegram user ID, issue/expiry times and a random nonce—no device hash or biometric material.

One Telegram account maps to one NOVARA player record. Multiple Telegram accounts can still represent the same person; the product does not claim one-human worldwide uniqueness.

## Adult profile gate

Every player must provide a display name, self-declared age from 18 to 120, and explicit 18+ attestation before gameplay. The Worker derives the Telegram user ID from the signed session and calls the service-role-only profile RPC. The stats, mining-claim and challenge-solve RPCs reject incomplete profiles, so hiding the form in the browser is not a security boundary. Only the declared age and attestation time are stored; NOVARA does not collect DOB or identity documents in this flow, so this is self-attestation, not independent age verification.

## Mining and referral integrity

- New in-game units use a separate novara_token_ledger; legacy novara_points_ledger records are retained and not silently converted.
- Every mining claim has a UUID idempotency key and is processed inside one database transaction.
- The database enforces one unit per claim, one-hour intervals and a maximum of 12 mining claims in a rolling 24-hour window.
- Missed hourly claims do not accumulate. The browser's countdown is not an authorization control.
- Referral graph attribution is one-time and immutable after first successful attachment. New users may arrive through the authenticated bot /start payload; existing accounts with no inviter may use the in-app Referral page to add one. Accounts already attached cannot replace an inviter. Self-referrals, graph cycles and depth overflow are rejected; traversal is capped at six levels.
- Six proposed rates (3%, 2%, 1%, 0.5%, 0.25%, 0.125%) are informational only. Commission payouts stay disabled pending Indian legal review and separate approval; referral bonuses are never commission-bearing.
- A row lock on the single game economy record serializes all reward allocation. While referral payouts remain disabled, only the miner's one unit increments pool_used. If separately approved in the future, the miner's unit and eligible six-level credits must increment the same counter to prevent overspend above the 3B game allocation.
- The proposed total supply is 10B and game allocation is 3B. The remaining 7B is unallocated. These are off-chain game units, not an on-chain token.
- A Turnstile challenge is triggered periodically; Siteverify validates the token, action and hostname server-side. Challenge records expire after 90 seconds.
- These controls deter simple automation and abuse; they do not prove that one natural person worldwide has only one Telegram account.

## Database security

All public-schema NOVARA tables have RLS enabled. Direct anon and authenticated table grants are revoked. The new privileged RPCs are executable only by service_role and use an empty search_path:

- novara_bind_telegram_account(bigint,text)
- novara_get_player_stats(bigint)
- novara_get_public_tokenomics()
- novara_claim_mining(bigint,uuid)
- Existing novara_solve_challenge(bigint,uuid,text)

The obsolete point-award RPC is no longer used by the Worker. Mining/referral features are first applied to Staging. Production Primary and Production Audit remain unchanged until successful Staging verification and separate release approval.

## Audit fail-closed behavior

The Worker writes telegram_account_bound or telegram_account_binding_rejected to the separate Audit database. If the required audit write fails during login, the Worker does not issue a session. Mining limit events are also audited. Public tokenomics reads contain aggregate counts only and no player identifiers.

## Secrets

Store these only as Cloudflare Worker Secrets, never in browser code or Git:

- TELEGRAM_BOT_TOKEN
- SUPABASE_SERVICE_ROLE_KEY (Primary)
- SUPABASE_AUDIT_SERVICE_ROLE_KEY (Audit)
- NOVARA_SESSION_SECRET (random, at least 32 characters)
- NOVARA_TURNSTILE_SITE_KEY
- NOVARA_TURNSTILE_SECRET_KEY

Keep Supabase URLs and other non-secret settings in Worker environment configuration. Never expose a service key or bot token to browser code, telemetry or logs.

## AI security team

Roles in config/novara-security-team.json review Telegram auth, mining and referral accounting, pool exhaustion/overspend, RLS, Worker/API, privacy/supply-chain and independent adjudication. Findings must cite source lines or test evidence. AI can draft an isolated branch proposal but cannot merge, deploy, execute SQL, read production secrets/data or ban players.
