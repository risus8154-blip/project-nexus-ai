# NOVARA Farming 24-hour economy and sale-cap audit

Date: 2026-12-14
Environment: NOVARA-STAGING only
Branch: `feature/novara-farming-quality-integrations`

## Executive result

**Do not activate a daily sale cap, daily token reward schedule, or land prices yet.** The proposed daily delivery system consumes crop inventory whose seed replacement cost is far above the proposed daily token reward. Under a best-case sale-cap scenario, players who complete every delivery still have negative daily net earnings. A 45-day land-recovery price cannot be truthfully calculated from negative net earnings.

A separate accounting bug was corrected in Staging: direct shop issuance is now `farm_shop_sale`; player-to-player seller credits remain `farm_market_sale`. The cap query now counts only new shop issuance, not transferred tokens.

## 1. Server-authoritative 24-hour production upper bounds

The following calculations use the updated 30%-longer timers, 16 field plots, 4 fruit plots, current fixed seed/sell prices, and immediate replanting. They assume no player action delay, no downtime, full season availability, and uninterrupted operation. They are mathematical ceilings, **not realistic player forecasts**.

### Field crop output in a full 24-hour window

| Crop | Completed cycles per plot | Gross shop value across 16 plots | Seed replacement cost | Gross margin |
|---|---:|---:|---:|---:|
| Sunflower | 1,107 | 354.24 | 177.12 | 177.12 |
| Potato | 221 | 495.04 | 353.60 | 141.44 |
| Rhubarb | 110 | 422.40 | 264.00 | 158.40 |
| Pumpkin / Zucchini | 36 | 230.40 | 115.20 | 115.20 |
| Carrot / Yam | 18 | 230.40 | 144.00 | 86.40 |
| Cabbage / Broccoli | 9 | 216.00 | 144.00 | 72.00 |
| Soybean | 6 | 220.80 | 144.00 | 76.80 |
| Beetroot | 4 | 179.20 | 128.00 | 51.20 |
| Pepper | 4 | 192.00 | 128.00 | 64.00 |
| Cauliflower | 2 | 136.00 | 96.00 | 40.00 |
| Parsnip | 1 | 104.00 | 80.00 | 24.00 |
| Eggplant | 1 | 128.00 | 96.00 | 32.00 |
| Corn, Onion, Radish, Wheat, Turnip, Kale, Artichoke, Barley | 0 | 0 in first 24h | 0 | 0 |

The model counts only harvests completed inside the 24-hour window. Long crops that take more than 24 hours have no first harvest in this window.

### Fruit Patch upper bound

Fruit first and repeat harvest timers are 4,680 seconds. With immediate replanting and no action delay, each of the four plots can produce 18 harvest events in 24 hours (first harvest after 4,680 seconds, then every 4,680 seconds). That is 72 harvested fruit units total. The server randomly assigns 3–5 harvests per planting. A renewal calculation for 18 harvests with equally likely 3/4/5 yields gives an expected 4.9012 plantings per plot (19.6049 across four plots); actual counts vary by random sequence.

| Fruit | Gross shop value (72 units) | Expected seed replacement cost | Expected gross margin |
|---|---:|---:|---:|
| Tomato | 144.00 | 98.02 | 45.98 |
| Lemon | 230.40 | 156.84 | 73.56 |
| Blueberry | 288.00 | 196.05 | 91.95 |
| Orange | 345.60 | 235.26 | 110.34 |
| Apple | 432.00 | 294.07 | 137.93 |
| Banana | 518.40 | 352.89 | 165.51 |

Fruit timers remain inactive on Staging. These are model-only outputs and do not mean fruit gameplay has been enabled.

## 2. Candidate cap scenarios — not activated

The sale cap is a **gross direct-shop payout limit per player per UTC day**. Under the best available field-crop margin (Sunflower/Pumpkin: 50% gross margin), the optimistic net shop earnings are half the cap.

| Candidate gross cap / player / day | Best-case net shop earnings / day | 45-day recovery amount | 3B pool runway at 1M DAU if this were the only issuance |
|---:|---:|---:|---:|
| 0.25 | 0.125 | 6 | 32.9 years |
| 0.50 | 0.250 | 12 | 16.4 years |
| 1.00 | 0.500 | 23 | 8.2 years |
| 2.00 | 1.000 | 45 | 4.1 years |
| 5.00 | 2.500 | 113 | 1.6 years |
| 10.00 | 5.000 | 225 | 0.8 years |

These are upper bounds only. Pool runway assumes 1,000,000 daily active players all receive the full cap every day and ignores every other pool-funded reward. It is not a forecast. No cap value has been approved or activated.

## 3. Delivery cost simulation

The actual Staging selector `novara_farm_daily_delivery_crop` was called for 5 synthetic IDs (100001–100005), all 100 XP levels, all four seasons, and each level's actual 2/3/4/5/6 delivery slots. This is 2,000 player-level-season boards and approximately 12,000 order lines. For each order, the current server quantity rule (1 or 2 items) was multiplied by the canonical seed cost.

Average seed replacement cost for all daily deliveries in the sample:

| XP band | Spring | Summer | Autumn | Winter | Proposed daily reward |
|---|---:|---:|---:|---:|---:|
| 1–10 | 5.07 | 9.00 | 3.43 | 6.88 | 0.11 |
| 11–25 | 9.88 | 17.44 | 9.23 | 15.85 | 0.15 |
| 26–50 | 13.16 | 22.81 | 14.40 | 22.88 | 0.19 |
| 51–75 | 20.93 | 25.35 | 17.33 | 28.55 | 0.23 |
| 76–100 | 28.76 | 26.94 | 19.07 | 37.87 | 0.27 |

The sample's lowest and highest per-board seed costs ranged from 0.03–21.00 in level band 1–10, 0.82–35.00 in 11–25, 0.83–37.00 in 26–50, 1.68–47.00 in 51–75, and 4.34–58.00 in 76–100.

Even granting a candidate 0.25 gross shop cap (0.125 best-case net shop margin) and the proposed daily token reward, the sampled average delivery seed cost exceeds both combined in every XP band and season. This excludes additional action costs and foregone sale value. The proposed daily token rewards are inactive; no rewards were issued.

## 4. 45-day land pricing decision

The formula remains `ceil(45 × verified maximum daily net earnings)`, but the input must be **net of seed replacement costs for required daily deliveries**, not just gross crop sales.

The current delivery input costs make daily net negative in the tested scenarios. Therefore:
- No land price rows were inserted.
- No `economy_verified` marker was set.
- No reward schedule was activated.
- No daily sale cap was activated.
- Fruit timing and direct shop sale remain fail-closed until reviewed configuration is approved.

## 5. Required design decision before pricing

At least one of these systems must be redesigned and re-simulated before the 45-day guarantee can be calculated:
1. Lower delivery item quantities and constrain the selector to a controlled seed-cost budget.
2. Increase delivery payouts enough to cover actual replacement costs (then re-check 3B pool runway).
3. Make delivery progression XP-only and remove token rewards, then explicitly decide whether the required crop input is an intentional NOVARA sink.
4. Add a separate, funded delivery-payout budget with a hard per-player/global issuance ceiling.

Do not silently change seed prices, crop selling prices, delivery quantities, or the user's fixed seed-price rule as part of this audit.

## 6. Staging verification

- Direct shop sale RPC now writes and reads `farm_shop_sale`.
- Player-to-player market settlement still writes `farm_market_sale`.
- The ledger event constraint allows both event types.
- Daily sale-cap table has no active row.
- Fruit timing table has six inactive rows.
- Land economy config and daily reward schedule registry remain empty.
- No production project or production deployment was touched.
