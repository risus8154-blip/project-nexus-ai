# NOVARA proposed in-game tokenomics

## Status

This is the proposed tokenomics display for the current game phase. NOVARA currently records off-chain in-game units. This document does not announce or constitute a blockchain token, mint, wallet, token contract, exchange listing, market price, cash value, withdrawal, transfer, redemption or conversion.

## Supply

| Category | Units | Status |
|---|---:|---|
| Proposed overall supply | 10,000,000,000 | Proposed fixed display value |
| Game mining and referral pool | 3,000,000,000 | Proposed game allocation |
| Remaining allocation | 7,000,000,000 | Unallocated; decision pending |

The game pool pays mining claims and, only if separately enabled after legal review, referral commissions. Every unit actually awarded reduces the remaining game pool. While referral payouts are disabled, each successful mining claim consumes exactly one game-pool unit. The system pauses new mining when the pool cannot cover the required award.

## Mining

- One successful claim awards 1 in-game unit.
- A new claim becomes available one hour after the previous successful claim.
- A player can collect at most 12 mining units in a rolling 24-hour window.
- Missed claim windows do not accumulate. Only one claim can be available at a time.
- The database is authoritative; the browser timer is presentation only.

## Seven-level referral model (payouts currently disabled)

| Level | Commission rate |
|---|---:|
| 1 — Direct inviter | 3% |
| 2 | 2% |
| 3 | 1% |
| 4 | 0.5% |
| 5 | 0.25% |
| 6 | 0.125% |
| 7 | 0.0625% |
| **Maximum combined rate** | **6.9375%** |

These are proposed rates for design transparency only. Referral attribution and network tracking can be tested, but commission payouts are disabled by default pending Indian legal review and a separate explicit enablement approval. No referral commission is currently paid. If a future legal approval enables them, each rate would apply only to the referred user's successfully collected mining unit, funded as an additional credit from the same game pool; it would not be deducted from the miner's earned unit. Referral bonuses would not themselves generate commissions.

If the proposed model is legally approved and separately enabled, a claim with all seven eligible ancestors would allocate up to 0.069375 additional units to the upline. Until then, the actual referral distribution remains zero and a mining claim consumes exactly 1 game-pool unit.

## Referral integrity

- The inviter is recorded only when a new verified Telegram account is first created.
- Each Telegram account can have only one inviter.
- Existing accounts cannot change or add an inviter later.
- Self-referrals, invalid codes and inactive inviters are rejected.
- Referral depth is limited to seven levels.
- The referral code is carried in Telegram's signed Mini App start parameter and verified server-side.
- Multiple Telegram accounts may belong to one person. NOVARA does not use fingerprint or device binding and does not claim to detect every multi-account user.

## Transparency dashboard

The game dashboard is intended to show:
- Proposed total supply and game allocation.
- Total pool amount issued.
- Remaining mining/referral pool.
- Total mining units issued.
- Total referral units distributed.
- The current player's mining, direct referral, network and level-by-level rewards.

The public statistics endpoint must return aggregates only, never Telegram IDs, referral codes, usernames or personal account data.

## Future decisions not yet made

The following are not finalized: ticker, blockchain network, actual on-chain contract, allocation of the remaining 7B, token utility, conversion or withdrawal rules, token distribution/vesting, burn mechanics, listing, price and launch timing.

Any future blockchain token requires a separate legal/economic design, independent contract audit, explicit release approval and published documentation.

## Legal and economic review

A seven-level activity-based commission structure can raise pyramid/direct-selling regulatory questions. Obtain an Indian legal opinion before production activation or any future cash, transfer, redemption or conversion functionality. Do not market the system as an investment, income guarantee or promised return.
