# NOVARA proposed in-game tokenomics

## Status

This is the proposed tokenomics display for the current game phase. NOVARA currently records off-chain in-game units. This document does not announce or constitute a blockchain token, mint, wallet, token contract, exchange listing, market price, cash value, withdrawal, transfer, redemption or conversion.

## Supply

| Category | Units | Status |
|---|---:|---|
| Proposed overall supply | 10,000,000,000 | Proposed fixed display value |
| Game mining and referral pool | 3,000,000,000 | Proposed game allocation |
| Remaining allocation | 7,000,000,000 | Unallocated; decision pending |

The game pool pays both mining claims and referral commissions. Every unit awarded to a player or a referrer reduces the remaining game pool. The system pauses new mining when the pool cannot cover one full mining unit plus all eligible referral commissions.

## Mining

- One successful claim awards 1 in-game unit.
- A new claim becomes available one hour after the previous successful claim.
- A player can collect at most 12 mining units in a rolling 24-hour window.
- Missed claim windows do not accumulate. Only one claim can be available at a time.
- The database is authoritative; the browser timer is presentation only.

## Seven-level referral commissions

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

Each rate applies to the referred user's successfully collected mining unit. It is an additional credit from the same game pool; it is not deducted from the miner's earned unit. Referral bonuses do not themselves generate referral commissions.

For a single mining claim with every seven ancestor levels active, the player receives 1 unit and the eligible upline receives a combined 0.069375 units. The total game-pool deduction is therefore 1.069375 units for that claim. When fewer ancestors qualify, the deduction is lower.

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
