# NOVARA proposed tokenomics and supply allocation

## Status and important distinction

NOVARA currently records off-chain in-game units. The figures below are the project's **proposed 10 billion total token allocation plan**; they are not proof that an on-chain token has been created, minted, issued or listed. The real token contract, network, ticker, token utility, vesting and launch require separate legal, economic and technical approval.

## Proposed total supply allocation

| Allocation | Units | Share | Proposed purpose |
|---|---:|---:|---|
| Game mining and game rewards | 3,000,000,000 | 30% | The only player mining/reward allocation; total game distribution is capped at 3B. |
| NOVARA Cloud ecosystem | 2,000,000,000 | 20% | Build the NOVARA cloud platform; planned subscription utility payable in NOVARA, subject to product, legal and technical design. |
| Treasury and development | 1,500,000,000 | 15% | Project treasury, operations and ongoing platform development. |
| Team and developers | 1,000,000,000 | 10% | Team and developer allocation; vesting and release schedule not yet decided. |
| Liquidity | 1,000,000,000 | 10% | Potential liquidity allocation; exchange listing and liquidity arrangements are not guaranteed. |
| Partnerships and marketing | 1,000,000,000 | 10% | Partnerships, ecosystem outreach and marketing. |
| Security reserve | 500,000,000 | 5% | Dedicated reserve for security and resilience; detailed release controls to be defined. |
| **Total** | **10,000,000,000** | **100%** | **Proposed total supply** |

**Arithmetic check:** 3B + 2B + 1.5B + 1B + 1B + 1B + 0.5B = 10B. The 3B game allocation is 30% of the proposed total; the other 7B is allocated to non-mining project buckets. Those other buckets are not mineable by players under this plan.

### Game mining cap

- Only the 3,000,000,000 game allocation is intended for player mining/game distribution.
- The game allocation is a hard cap, not a recurring refill. Once the 3B game allocation has been fully distributed, new mining issuance stops unless a separately approved public tokenomics change is made.
- Any future legally approved referral incentive must be paid from within the same 3B game allocation and must never increase the 3B cap. Referral commission payouts are currently disabled pending Indian legal review and separate approval.
- The current app still records off-chain game units. The proposed allocation must not be presented as a live on-chain balance or minted token.

## Mining rules

- One successful claim awards 1 off-chain in-game unit.
- A new claim becomes available one hour after the previous successful claim.
- A player can collect at most 12 mining units in a rolling 24-hour window.
- Missed claim windows do not accumulate. Only one claim can be available at a time.
- The database is authoritative; the browser timer is presentation only.
- The public supply counter tracks the game allocation only: its issued amount and remaining balance. Other allocation buckets are shown as proposed allocations, not as minted or distributed balances.

## Referral model — payouts currently disabled

| Level | Proposed rate |
|---|---:|
| 1 — Direct inviter | 3% |
| 2 | 2% |
| 3 | 1% |
| 4 | 0.5% |
| 5 | 0.25% |
| 6 | 0.125% |
| 7 | 0.0625% |
| **Maximum combined rate** | **6.9375%** |

These rates are a proposal for transparency only. Referral attribution and network tracking can be tested, but payouts remain disabled pending Indian legal review and separate explicit approval. No referral commission is currently paid. If a future legal approval enables them, all such credits must come from within the 3B game allocation, not as extra supply above the cap.

## Planned NOVARA Cloud utility

A future NOVARA Cloud ecosystem is planned as a separate product phase. The intent is to build a cloud platform with services and subscriptions payable in NOVARA. Before accepting a real token for subscriptions, the project must decide and build the actual token/network integration, pricing and billing rules, service credits, refunds, accounting, support, uptime and security operations, and obtain legal/tax advice. The cloud service and subscription payments are planned, not currently available.

## Exchange listing objective

The project goal is to explore exchange listing after the 3B game allocation has been fully distributed through the game. This is a target, not a promise: listing depends on applicable law, regulatory compliance, token readiness, independent audits, exchange due diligence and the exchange's own decision. No listing, price, liquidity, return or launch date is guaranteed. The 1B liquidity allocation is a proposed bucket, not proof of available market liquidity.

## Transparency dashboard

The dashboard should distinguish:
- Proposed total supply: 10B.
- Proposed allocation by all seven categories and percentages.
- Game allocation: 3B, issued from game pool and remaining game pool.
- Total mining issued and any legally approved game/referral credits distributed from the same 3B cap.
- The current player's balance and their mining/referral history.

The public statistics endpoint must return aggregates only, never Telegram IDs, referral codes, usernames or personal account data. Other six non-mining allocations are not shown as live minted balances.

## Referral integrity

- The inviter is recorded only when a new verified Telegram account is first created.
- Each Telegram account can have only one inviter.
- Existing accounts cannot change or add an inviter later.
- Self-referrals, invalid codes and inactive inviters are rejected.
- Referral depth is limited to seven levels.
- Multiple Telegram accounts may belong to one person. NOVARA does not use fingerprint or device binding and does not claim to detect every multi-account user.

## Decisions still required before a real token

Token ticker, blockchain network, token contract, actual minting process, final token utility, team vesting, treasury governance, liquidity arrangements, partnership distribution, security-reserve controls, subscription billing mechanics, exchange selection, legal treatment, launch timing and independent audits are not finalized. The proposed allocation percentages and purposes may be changed only through a reviewed and publicly documented decision before token issuance.

## Legal and economic review

The seven-level activity-based commission model can raise pyramid/direct-selling regulatory questions. Obtain an Indian legal opinion before enabling any payout or any future cash, transfer, redemption, conversion or subscription-payment functionality. Obtain appropriate legal, tax and compliance advice before token issuance or exchange-listing activity. Do not market NOVARA as an investment, income guarantee or promised return.
