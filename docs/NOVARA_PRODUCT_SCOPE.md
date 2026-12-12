# NOVARA product scope

## One product only

NOVARA is a Telegram Mini App mining game with server-verified hourly claims, seven-level referral accounting, a proposed off-chain game-supply pool and a read-only multi-agent AI security review team.

### Included in this development phase

- Telegram Mini App launch and server-verified Telegram identity.
- Server-verified Telegram initData sign-in.
- One NOVARA player record per verified Telegram user ID.
- Short-lived signed game sessions held in memory by the Mini App.
- One mining claim awards 1 in-game unit every hour.
- Maximum 12 mining claims in a rolling 24-hour window; missed claims do not accumulate.
- Seven-level referral attribution and network tracking. Proposed commission rates are documented, but payouts are disabled by default pending Indian legal review and separate approval.
- Referral credit is calculated only on the referred player's successfully collected mining unit, never on a referral bonus.
- Fixed proposed in-game supply dashboard: 10,000,000,000 overall units, of which 3,000,000,000 are allocated to the game pool. Mining and referral credits both consume the same game pool.
- Cloudflare Turnstile validation through Siteverify for periodic anti-abuse challenges.
- Server-side mining/referral ledgers, public aggregate tokenomics statistics and read-only AI review roles.

### Explicitly excluded in this release

Blockchain token deployment, wallet connections, withdrawals, transfer, redemption, cash value, exchange listing, price promises, crypto trading, airdrops, rewards research, game discovery, third-party game accounts, game autoplay, Fractal Arena, leaderboards with cash value, fingerprint/biometric checks, physical-device uniqueness, advertisements and unrelated integrations.

The 7,000,000,000 units outside the game allocation have no finalized allocation yet. The 10B/3B figures are proposed off-chain game-tokenomics display values, not proof of an issued on-chain token.

## Telegram account uniqueness

The Worker verifies Telegram initData using the bot token and rejects forged, stale, malformed, duplicate-field or future-dated sessions. A verified Telegram user ID maps to one NOVARA player record. This prevents duplicate player rows for the same Telegram account, but does not prove one natural person worldwide: a person may use multiple Telegram accounts. NOVARA does not use fingerprint, face recognition, biometric tokens or device binding.

## Mining rules

The database is the only authority for claim availability. A successful claim credits exactly one unit. The next claim is available one hour after the previous successful claim, with a rolling maximum of 12 successful mining claims in 24 hours. Missed claim windows do not bank or accumulate. Client countdowns are display-only and refreshed from server state.

## Referral rules

An invitee is attributed to one inviter only at first account creation. The inviter must already be an active, verified Telegram account. Self-referrals and invalid/inactive codes are rejected. Existing players cannot attach, replace or re-parent an inviter. Referral tree depth is limited to seven ancestors. The referral tree can be displayed up to seven levels. No commission is paid while the payout flag is disabled. Any future commission requires Indian legal review and a separate controlled enablement approval. Referral bonuses never generate commissions.

The seven-level model requires an Indian legal review before any production enablement or any future cash/transfer/redemption functionality. It must not be represented as legally approved or as an investment return.

## Supply rules

The proposed total is 10B and the proposed game allocation is 3B. Player mining and referral rewards both consume the same 3B pool; referral rewards are additional to the miner's 1 unit and do not deduct units from the miner. The database serializes pool claims and prevents allocation overspend. The remaining 7B is unallocated until separately approved. These remain off-chain game units in this release.

## Release gates

No production feature rollout until the Staging schema migration, five repeated static/security test runs, Staging game smoke tests, referral attribution scenarios, pool-exhaustion scenarios, database security advisors, backup/rollback gates and final production health checks pass. Production changes require a separate explicit approval.
