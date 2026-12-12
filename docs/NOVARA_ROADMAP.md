# NOVARA roadmap

## Current production baseline

The existing Telegram Mini App and Worker are already deployed. Production should remain on its current version while this feature branch is reviewed and tested.

## Development phase — mining, referral and supply dashboard

- Replace repeated tap scoring with server-authoritative hourly claims.
- Award 1 in-game unit per successful claim.
- Limit mining to 12 successful claims in a rolling 24-hour window.
- Keep missed claims from accumulating.
- Add immutable first-invite referral attribution and a maximum six-level referral tree.
- Keep the proposed six-level proposed commission rates visible as a design proposal; keep all payouts disabled pending Indian legal review and separate approval.
- Keep the entire game mining/reward issuance within the single 3B game allocation; any future legally approved referral credits must come from this same cap.
- Display the full proposed 10B allocation: 3B game (30%), 2B Cloud ecosystem (20%), 1.5B treasury/development (15%), 1B team/developers (10%), 1B liquidity (10%), 1B partnerships/marketing (10%) and 500M security reserve (5%).
- Show the game pool's live issued/remaining counter; other buckets remain proposed allocations, not live minted balances.
- Preserve the historical points ledger without converting or deleting old points.
- Add aggregate-only statistics for transparent community reports.
- Validate the schema and all feature paths in Staging before any Production release.

## Product roadmap shown in the Mini App

### Live foundation
- Telegram Mini App with server-verified Telegram identity and short-lived sessions.
- Cloudflare Turnstile anti-abuse checks.
- Cloudflare Worker backend with Supabase Primary and Audit logging.
- Read-only AI security reviewers. Agents cannot deploy, merge, access production secrets, or alter player balances.

### Current development
- Server-authoritative mining: one in-game unit per successful hourly claim, maximum 12 claims in a rolling 24-hour window; missed claims do not accumulate.
- First-inviter-only referral attribution and six-level network tracking.
- Supply dashboard with automatically refreshed aggregate game-pool counters.
- Referral commission payouts remain disabled by default pending Indian legal review and separate approval. Six-level referral links and network counts are tracked while commission payouts remain disabled.

### Next reliability and transparency work
- Complete functional Staging checks for mining cooldown, daily cap, referral attribution, pool accounting and exhaustion.
- Complete database security/performance advisor review and backup/restore checks.
- Activate aggregate-only daily, weekly and monthly community reports after a dedicated announcement bot and community destination are configured.
- Improve gameplay, retention, accessibility and performance after core mining is stable.

### Upcoming ecosystem plans
- Build a separate NOVARA Cloud platform, with a proposed 2B allocation (20%). The planned product utility is paying cloud-service subscriptions in NOVARA after a real token and secure billing integration are approved and built.
- Keep the other proposed non-mining allocations reserved for treasury/development (1.5B), team/developers (1B), liquidity (1B), partnerships/marketing (1B) and security reserve (500M).
- NOVARA's upcoming objective is to complete the 3B game distribution, progress token readiness and pursue suitable exchange applications. Preparation includes legal and compliance reviews, independent audits, liquidity planning and exchange due diligence; each exchange sets its own admission decisions and timelines.
- Before any real token launch, decide network, ticker, token contract, minting, utility, team vesting, treasury governance, liquidity controls, security reserve controls and independent audits.
- Develop automatic, non-rewarded Monetag In-App Interstitial ads. Show a provider/data-practice disclosure and Monetag Privacy Policy link before Telegram sign-in; do not insert a separate ad-choice screen. Load the supplied zone only on the exact Production hostname and never change game balances for ad views. Initial limits: at most two ads per one-hour SDK session, at least 30 minutes between ads, and a 60-second delay before the first ad is eligible. Use a separate Monetag zone for development; test in Telegram WebView on iOS and Android, review publisher/platform policies, and obtain separate Production approval before activation.
- Wallets, withdrawals, transfers, conversion, subscription payments and exchange listing are planned as future ecosystem milestones, following token implementation, operational readiness and the relevant reviews.

## Community transparency phase

- Publish daily aggregate activity reports.
- Publish a weekly development and release report.
- Publish a monthly supply and security report.
- Include only data returned by the approved aggregate statistics endpoint.
- Clearly label planned, testing, live and not-decided items.
- Never invent a price, listing, launch date, supply allocation or partnership.

## Upcoming NOVARA token launch preparation

The upcoming blockchain-token phase builds on the planned 10B allocation: Game 3B, Cloud ecosystem 2B, Treasury/development 1.5B, Team/developers 1B, Liquidity 1B, Partnerships/marketing 1B and Security reserve 500M. Only the 3B game bucket is intended for mining/game distribution; the remaining 7B is allocated to non-mining ecosystem purposes. Token preparation will cover the blockchain, ticker, minting model, vesting, distribution controls, contract design, legal review and launch planning.

After the 3B game allocation has been fully distributed, NOVARA plans to advance token readiness and pursue suitable exchange applications. Exchange decisions and timelines follow each platform's review and applicable requirements.

## Release gates

1. Static policy, syntax, HTML and unit/security tests pass repeatedly.
2. Staging migration applies successfully and schema matches the migration.
3. Mining tests cover immediate first claim, hourly cooldown, 12-in-24h cap, non-accumulating missed windows, duplicate claim replay and pool exhaustion.
4. Referral tests cover up-to-six-level attribution, immutable inviter binding, self-referral rejection, invalid/inactive codes, and zero commission credits while payouts are disabled. Any future enabled payout path must also prove no commission-on-commission.
5. Supply tests prove mining-only pool usage while referral payouts are disabled, and prove mining plus referral credits cannot exceed 3B if a separately approved future release enables payouts.
6. Supabase security/performance advisors are reviewed and critical issues resolved.
7. Staging Telegram gameplay and rollback/backup checks pass.
8. Production migration/deployment occurs only after a separate explicit approval.
