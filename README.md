# NOVARA

**NOVARA is a Telegram Mini App game with server-verified hourly mining, six-level referral accounting, a proposed off-chain game-supply pool and a read-only AI security review team.**

## Current game design

- Telegram Mini App authentication using server-verified Telegram.WebApp.initData only.
- No fingerprint, biometric, face recognition, physical-device identity or device binding.
- One NOVARA player record per verified Telegram user ID. Every player must complete a display-name and self-declared age profile and attest that they are 18 or older before gameplay; the server enforces profile completion on account stats, mining claims and security-challenge solves. This does not prove that one person owns only one Telegram account.
- One mining claim awards 1 in-game unit after a one-hour interval.
- Maximum 12 mining claims in any rolling 24-hour window. Missed hourly claims do not accumulate; the player can hold at most one available claim.
- Player onboarding stores a display name, declared age (18–120) and attestation time. NOVARA does not collect date of birth or ID documents in this flow; self-declared age is not independent identity/age verification.
- Six-level referral tracking with proposed rates of 3%, 2%, 1%, 0.5%, 0.25% and 0.125%; invite attribution and network counts are tracked, while commission payouts remain disabled pending Indian legal review and separate approval.
- Referral commission payouts are currently disabled. If separately approved later, any payouts would be funded from the same proposed 3 billion game pool; referral credits would not generate further commissions.
- Proposed 10B allocation: 3B game/mining (30%), 2B NOVARA Cloud ecosystem (20%), 1.5B treasury/development (15%), 1B team/developers (10%), 1B liquidity (10%), 1B partnerships/marketing (10%) and 500M security reserve (5%). Only the 3B game bucket is intended for mining/game distribution; other buckets are not mineable by players.
- Cloudflare Turnstile challenge verification through Siteverify for periodic anti-abuse checks.
- The former Ludo Arena is retired: no Ludo UI, matchmaking or gameplay API remains available. Historical match and wallet-ledger records are retained privately so prior balances remain accurate.
- Server-authoritative ledgers and supply accounting. Browser state is never authoritative.

## Important supply and token status

The 10B supply breakdown is NOVARA's **planned allocation roadmap**. The live game currently records off-chain units. The upcoming blockchain-token phase will define the token symbol, network, contract, utility, minting model and launch milestones. After the full 3B game allocation has been distributed, NOVARA plans to progress exchange-readiness and pursue suitable exchange applications through the required legal reviews, independent audits, liquidity planning and exchange due diligence. Each exchange determines its own listing decisions and timelines. Wallet, withdrawal, transfer, redemption and conversion capabilities are planned as future milestones alongside token implementation and operational readiness.

The game pool is the only allocation intended for player mining/game rewards and is hard-capped at 3B. Any future legally approved referral credits must fit inside this same 3B cap and cannot add supply above it. New mining claims pause when the remaining game pool cannot cover the award.

## Planned NOVARA Cloud ecosystem

The project intends to build a Supabase-style cloud platform with managed database, authentication, storage, APIs, serverless/edge functions and a developer dashboard. Its proposed allocation is 2B NOVARA (20%). The product plan is to let customers pay cloud subscriptions in NOVARA after a real token, secure billing and payment integration, service-credit/refund policies, operations and legal checks are completed. This Cloud product and subscription-payment utility are not live.

## Upcoming exchange roadmap

NOVARA's upcoming objective is to complete the 3B game distribution, advance token readiness and pursue exchange applications. Preparation includes compliance reviews, independent audits, liquidity planning and exchange due diligence; each exchange sets its own admission decisions and timelines.

## Security facts

Telegram initData remains untrusted until the Worker verifies its HMAC and freshness using the bot token. The Worker binds the verified Telegram user ID and issues a short-lived signed session. The session token remains in browser memory only.

All public-schema game tables use RLS and direct anon/authenticated table access is revoked. Only narrowly scoped RPCs are executable by service_role. Database functions use an empty search_path. The browser cannot submit a Telegram user ID, token amount, commission amount or balance.

Referral attribution can come from the Telegram-authenticated bot /start payload or the in-app Referral page for an existing account that has no inviter. It can be attached only once and cannot be replaced after linking. Self-referrals, cycles, depth overflow and invalid/inactive invite codes are rejected. Referral tree traversal is limited to six ancestors.

AI agents are read-only security reviewers. They cannot access production secrets, alter production databases, ban users, merge pull requests or deploy.

## Supabase environments

- **NOVARA Staging:** hzritlnejleigokmrimy — gameplay and audit verification environment.
- **NOVARA Production Primary:** elsgnfjsvrbrkbakojno.
- **NOVARA Production Audit:** pnhdychwvhbbdcrfxvny.

## Repository layout

- index.html: Mining, Referral and Supply tabs, plus a launch link to NOVARA Farming World.
- scripts/novara-miniapp.js: Telegram sign-in, hourly claim timer, referral link and dashboard rendering.
- worker/index.js: Telegram HMAC verification, signed sessions, Turnstile, mining, tokenomics and Farming APIs. Ludo gameplay endpoints have been retired.
- supabase/changes/20261212_novara_hourly_mining_referrals_supply.sql: additive mining, referral, ledger and supply schema migration.
- docs/NOVARA_TOKENOMICS.md: game supply and commission rules.
- docs/NOVARA_ROADMAP.md: current implementation, security, community transparency, later advertising consideration and undecided future-token research phases.
- docs/NOVARA_COMMUNITY_UPDATES.md: transparent community reporting policy.
- config/novara-public-roadmap.json: approved public feature/token roadmap statuses, used in Telegram community updates.
- config/novara-security-team.json: read-only AI security roles.

Historical points remain in novara_points_ledger; the new in-game mining/referral units use the separate novara_token_ledger. The retired Ludo wallet ledger is retained as read-only historical balance accounting so existing player balances are not changed. No old points are deleted or silently converted.

## Telegram referrals

Invite links use this Mini App start parameter format:

https://t.me/NovaraTapGameBot?start=ref_<16-hex-code>

The Telegram webhook accepts the referral payload from Telegram's authenticated private-chat update, validates it against a live inviter, and binds it only when the invitee's Telegram account is first created. The Mini App's signed initData remains the sole source of the game-session identity. It never trusts a browser-submitted inviter ID.

## Community updates

The public statistics endpoint /api/public-stats returns aggregate counts only. Daily, weekly and monthly Telegram updates include these aggregate figures plus approved roadmap statuses. Roadmap/token-plan changes on main trigger a separate roadmap-only announcement. The bot must not publish token price, listing, launch-date or allocation claims unless formally approved and documented. The community chat ID is a deployment secret; it must not be hard-coded.

## Local validation

Requires Node.js 22+.

Run the repository checks: check:novara, test:novara, check:html and check:worker.

## Release policy

Mining/referral and advertising changes are developed on isolated branches and must pass static checks, unit/security tests and Staging gameplay checks before a separate Production approval. The Monetag In-App Interstitial integration is non-rewarded and starts automatically when an eligible player enters the game on the exact Production hostname. A provider/data-practice disclosure and Monetag Privacy Policy link appear before Telegram sign-in. The SDK is configured for at most two ads per one-hour SDK session, at least 30 minutes apart, with a 60-second initial delay. Ad views never affect game balances. Actual ad delivery depends on Monetag inventory and Telegram WebView compatibility; an SDK schedule being enabled does not guarantee an impression.
