# NOVARA

**NOVARA is a Telegram Mini App game with server-verified hourly mining, seven-level referral accounting, a proposed off-chain game-supply pool and a read-only AI security review team.**

## Current game design

- Telegram Mini App authentication using server-verified Telegram.WebApp.initData only.
- No fingerprint, biometric, face recognition, physical-device identity or device binding.
- One NOVARA player record per verified Telegram user ID. This does not prove that one person owns only one Telegram account.
- One mining claim awards 1 in-game unit after a one-hour interval.
- Maximum 12 mining claims in any rolling 24-hour window. Missed hourly claims do not accumulate; the player can hold at most one available claim.
- Seven-level referral tracking with proposed commission rates of 3%, 2%, 1%, 0.5%, 0.25%, 0.125%, 0.0625%; commission payouts are disabled pending Indian legal review and separate approval.
- Referral commission payouts are currently disabled. If separately approved later, any payouts would be funded from the same proposed 3 billion game pool; referral credits would not generate further commissions.
- Proposed tokenomics display: 10 billion overall supply and 3 billion game allocation. The remaining 7 billion allocation is undecided.
- Cloudflare Turnstile challenge verification through Siteverify for periodic anti-abuse checks.
- Server-authoritative ledgers and supply accounting. Browser state is never authoritative.

## Important supply and token status

The 10 billion total and 3 billion game allocation are the **proposed off-chain in-game supply model for this release**. They are not a deployed blockchain token, mint, wallet or on-chain contract. No token symbol, network, market price, exchange listing, withdrawal, transfer, redemption or conversion is promised. Any future blockchain token would require a separate decision, legal review and technical/security release.

The game pool is consumed by both player mining credits and referral credits. The pool cannot be over-issued. Once there is insufficient allocation for a full mining claim plus its eligible referral commissions, new mining claims pause.

## Security facts

Telegram initData remains untrusted until the Worker verifies its HMAC and freshness using the bot token. The Worker binds the verified Telegram user ID and issues a short-lived signed session. The session token remains in browser memory only.

All public-schema game tables use RLS and direct anon/authenticated table access is revoked. Only narrowly scoped RPCs are executable by service_role. Database functions use an empty search_path. The browser cannot submit a Telegram user ID, token amount, commission amount or balance.

Referral attribution comes only from Telegram's signed start_param, is accepted at first account creation, and cannot be changed later. Self-referrals and invalid/inactive invite codes are rejected. Referral tree traversal is limited to seven ancestors.

AI agents are read-only security reviewers. They cannot access production secrets, alter production databases, ban users, merge pull requests or deploy.

## Supabase environments

- **NOVARA Staging:** hzritlnejleigokmrimy — gameplay and audit verification environment.
- **NOVARA Production Primary:** elsgnfjsvrbrkbakojno.
- **NOVARA Production Audit:** pnhdychwvhbbdcrfxvny.

## Repository layout

- index.html: Mining, Referral and Supply tabs plus the full project roadmap directly below the live supply counters.
- scripts/novara-miniapp.js: Telegram sign-in, hourly claim timer, referral link and dashboard rendering.
- worker/index.js: Telegram HMAC verification, signed sessions, Turnstile, mining and tokenomics APIs.
- supabase/changes/20261212_novara_hourly_mining_referrals_supply.sql: additive mining, referral, ledger and supply schema migration.
- docs/NOVARA_TOKENOMICS.md: game supply and commission rules.
- docs/NOVARA_ROADMAP.md: current implementation, security, community transparency, later advertising consideration and undecided future-token research phases.
- docs/NOVARA_COMMUNITY_UPDATES.md: transparent community reporting policy.
- config/novara-public-roadmap.json: approved public feature/token roadmap statuses, used in Telegram community updates.
- config/novara-security-team.json: read-only AI security roles.

Historical points remain in novara_points_ledger; the new in-game mining/referral units use the separate novara_token_ledger. No old points are deleted or silently converted.

## Telegram referrals

Invite links use this Mini App start parameter format:

https://t.me/NovaraTapGameBot?startapp=ref_<16-hex-code>

The Worker accepts the referral value only when it arrives inside signed Telegram initData. It never trusts a browser-submitted inviter ID.

## Community updates

The public statistics endpoint /api/public-stats returns aggregate counts only. Daily, weekly and monthly Telegram updates include these aggregate figures plus approved roadmap statuses. Roadmap/token-plan changes on main trigger a separate roadmap-only announcement. The bot must not publish token price, listing, launch-date or allocation claims unless formally approved and documented. The community chat ID is a deployment secret; it must not be hard-coded.

## Local validation

Requires Node.js 22+.

Run the repository checks: check:novara, test:novara, check:html and check:worker.

## Release policy

Mining/referral changes are developed on an isolated branch and must pass static checks, unit/security tests, Staging database migration and Staging gameplay tests before a separate Production approval. This development branch does not update Production. Advertising is deliberately out of scope for this phase.
