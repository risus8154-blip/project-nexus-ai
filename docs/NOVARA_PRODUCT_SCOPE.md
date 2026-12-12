# NOVARA product scope

## One product only

NOVARA is a Telegram Mini App mining game with server-verified hourly claims, a mandatory 18+ player profile, six-level referral accounting, a proposed off-chain game-supply pool and a read-only multi-agent AI security review team.

### Included in this development phase

- Telegram Mini App launch and server-verified Telegram identity.
- Server-verified Telegram initData sign-in.
- One NOVARA player record per verified Telegram user ID.
- Short-lived signed game sessions held in memory by the Mini App.
- One mining claim awards 1 in-game unit every hour.
- Maximum 12 mining claims in a rolling 24-hour window; missed claims do not accumulate.
- Mandatory player display name and self-declared age (18–120) before gameplay; the Worker and database block gameplay until the profile is complete. The app does not collect DOB/ID documents, so age is self-attested rather than independently verified.
- Six-level referral attribution and network tracking, including a one-time code-entry option for existing accounts that have not yet selected an inviter. Proposed commission rates are documented, but payouts are disabled by default pending Indian legal review and separate approval.
- Referral credit is calculated only on the referred player's successfully collected mining unit, never on a referral bonus.
- Proposed 10B supply allocation: 3B game (30%), 2B Cloud ecosystem (20%), 1.5B treasury/development (15%), 1B team/developers (10%), 1B liquidity (10%), 1B partnerships/marketing (10%), and 500M security reserve (5%). Only the 3B game allocation is intended for player mining/game distribution; any future legally approved referral credits must fit inside this same 3B cap.
- Cloudflare Turnstile validation through Siteverify for periodic anti-abuse challenges.
- Server-side mining/referral ledgers, public aggregate tokenomics statistics and read-only AI review roles.

### Explicitly excluded in this release

Blockchain token deployment, wallet connections, withdrawals, transfers, redemption, cash value, exchange listing, price promises, NOVARA Cloud subscriptions, crypto trading, airdrops, rewards research, game discovery, third-party game accounts, game autoplay, Fractal Arena, leaderboards with cash value, fingerprint/biometric checks, physical-device uniqueness, advertisements and unrelated integrations.

The other 7,000,000,000 units have proposed category allocations but are not mineable by players. The 10B/3B figures remain proposed off-chain tokenomics display values, not proof of an issued on-chain token.

## Telegram account uniqueness

The Worker verifies Telegram initData using the bot token and rejects forged, stale, malformed, duplicate-field or future-dated sessions. A verified Telegram user ID maps to one NOVARA player record. This prevents duplicate player rows for the same Telegram account, but does not prove one natural person worldwide: a person may use multiple Telegram accounts. NOVARA does not use fingerprint, face recognition, biometric tokens or device binding.

## Mining rules

The database is the only authority for claim availability. A successful claim credits exactly one unit. The next claim is available one hour after the previous successful claim, with a rolling maximum of 12 successful mining claims in 24 hours. Missed claim windows do not bank or accumulate. Client countdowns are display-only and refreshed from server state.

## Referral rules

An invitee is attributed to one inviter only at first account creation. The inviter must already be an active, verified Telegram account. Self-referrals and invalid/inactive codes are rejected. Existing players with no inviter may attach one valid code from the Referral page; accounts with an inviter cannot replace or re-parent it. Referral tree depth is limited to six ancestors. The referral tree can be displayed up to six levels. No commission is paid while the payout flag is disabled. Any future commission requires Indian legal review and a separate controlled enablement approval. Referral bonuses never generate commissions.

Six-level referral tracking can run with payouts disabled. Indian legal review and separate approval are required before enabling any commission payout or future cash/transfer/redemption functionality. It must not be represented as legally approved or as an investment return.

## Supply rules

The proposed total is 10B and the proposed game allocation is 3B. Only the 3B game allocation is intended for mining/game distribution; no other allocation bucket is mineable. Any future legally approved referral rewards must come from within the same 3B cap, not on top of it. The database serializes pool claims and prevents overspend. The other 7B has proposed Cloud, treasury/development, team/developer, liquidity, partnerships/marketing and security-reserve categories but remains off-chain and undistributed in this release.

## Release gates

No production feature rollout until the Staging schema migration, five repeated static/security test runs, Staging game smoke tests, referral attribution scenarios, pool-exhaustion scenarios, database security advisors, backup/rollback gates and final production health checks pass. Production changes require a separate explicit approval.


## Planned future utility and listing objective

A future NOVARA Cloud service is planned with subscriptions intended to be payable in NOVARA. It is not live. Real token billing requires a blockchain/token design, secure payment integration, pricing, service credit/refund rules, accounting, compliance and operations.

The project objective is to explore exchange listing after the full 3B game allocation has been distributed. This is not guaranteed and depends on legal compliance, independent audits, token readiness and exchange approval. No listing, price or launch date is promised.
