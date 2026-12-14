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

## 3. XP-tier delivery seed budget simulation

The Staging delivery selector now filters by the player's XP unlock, current server season and a maximum seed price per order. New delivery orders require exactly one harvested item, so the hard maximum cost of a full board is bounded by the level-tier budget below. Seed prices, crop sale prices and unlock levels are unchanged.

| XP band | Orders/day | Max seed price/order | Hard max board input |
|---|---:|---:|---:|
| 1–10 | 2 | 0.20 | 0.40 |
| 11–25 | 3 | 0.30 | 0.90 |
| 26–50 | 4 | 0.50 | 2.00 |
| 51–75 | 5 | 0.75 | 3.75 |
| 76–100 | 6 | 1.00 | 6.00 |

The actual Staging selector was sampled for 5 synthetic IDs (100001–100005), all 100 XP levels, all four seasons and each tier's order count: 2,000 boards and 8,800 order lines. All 8,800 orders returned an unlocked, in-season crop. No sampled board exceeded its hard budget.

Average total seed input per board in that sample:

| XP band | Spring | Summer | Autumn | Winter | Hard board budget |
|---|---:|---:|---:|---:|---:|
| 1–10 | 0.2160 | 0.3044 | 0.2540 | 0.2000 | 0.40 |
| 11–25 | 0.3100 | 0.3860 | 0.4000 | 0.3000 | 0.90 |
| 26–50 | 0.8660 | 0.4700 | 1.4000 | 0.4000 | 2.00 |
| 51–75 | 1.1280 | 0.5540 | 1.6200 | 0.5000 | 3.75 |
| 76–100 | 2.5400 | 0.6020 | 2.8000 | 4.0200 | 6.00 |

The selector uses a deterministic player/day/order hash, so repeated reads do not reroll orders. If the board is re-read after this migration, unfinished orders with a quantity other than one are replaced; completed orders remain immutable. The separate claim guard rejects any stale multi-item order with `delivery_board_refresh_required`, preventing direct claim RPC calls from bypassing the budget before refresh. Daily order counts remain 2/3/4/5/6. This is an XP progression sink, not a NOVARA payout. Daily token rewards remain inactive.

For comparison, the proposed token reward plus best-case net shop proceeds under a 0.25 gross sale cap (0.125 net at a 50% gross margin) totals 0.235, 0.275, 0.315, 0.355 and 0.395 NOVARA across the five XP bands. The sampled average delivery input exceeds that combined amount in most upper-tier seasons, while some entry-tier seasons are below it. The proposed reward schedule is still inactive and these figures do not establish a positive or guaranteed daily net income.

## 4. 45-day land pricing decision

The formula remains `ceil(45 × verified maximum daily net earnings)`, but the input must be **net of seed replacement costs for required daily deliveries**, not just gross crop sales.

The revised selector now bounds delivery input by XP tier, but this alone does not establish net daily NOVARA earnings: the daily token schedule is inactive, shop issuance has no active cap, and fruit remains disabled. Therefore:
- No land price rows were inserted.
- No `economy_verified` marker was set.
- No reward schedule was activated.
- No daily sale cap was activated.
- Fruit timing and direct shop sale remain fail-closed until reviewed configuration is approved.

## 5. Required design decision before pricing

The delivery seed-input budget and quantity reduction are now implemented in Staging. Remaining requirements before the 45-day guarantee can be calculated:
1. Decide whether the daily delivery XP sink remains optional and whether a NOVARA token reward should exist at all.
2. If token rewards are retained, fund them and set hard per-player and global issuance ceilings; then re-check 3B pool runway.
3. Activate and test a server-enforced direct-shop sale cap only after the earning model and pool limits are approved.
4. Run a full 24-hour simulation with real action delays, inventory stock, planting/watering/harvest cadence, season boundaries, cap behavior, pool exhaustion, replay and concurrent requests.
5. Only then calculate verified net earnings and land recovery prices.

Do not silently change seed prices, crop selling prices, delivery quantities, or the user's fixed seed-price rule as part of this audit.

## 6. Staging verification

- Direct shop sale RPC now writes and reads `farm_shop_sale`.
- Player-to-player market settlement still writes `farm_market_sale`.
- The ledger event constraint allows both event types.
- Daily sale-cap table has no active row.
- Fruit timing table has six inactive rows.
- Land economy config and daily reward schedule registry remain empty.
- No production project or production deployment was touched.


## 7. Action-limited 24-hour field-crop model (Staging, 2026-12-14)

The field-action RPC now enforces a 250 ms minimum interval between successful actions and a maximum of 10,000 successful field actions per player per UTC day. A standard repeatable crop cycle requires four field actions: buy one seed, plant, water, and harvest. This gives a hard action-budget ceiling of 2,500 complete crop cycles per day. Replayed action IDs and failed actions do not consume the quota.

The following **single-crop benchmark** applies the new action budget to 16 field plots and the current crop growth times, seed prices and sale prices. It assumes the player has the required XP unlock, all plots are available, crop cycles are scheduled without human downtime, and every harvested item can be sold immediately. It excludes mixed-crop scheduling, daily delivery inputs, tools, animal/fishing/crafting systems, market trades, and all other opportunity costs. Because it does not optimize crop mixes or leftover time, this table is not a global maximum across every possible planting schedule.

| Season | Single-crop benchmark | Minimum XP unlock | Natural 24h cycles across 16 plots | Cycles after 10,000-action cap | Modeled gross margin |
|---|---|---:|---:|---:|---:|
| Spring | Rhubarb | 1 | 1,760 | 1,760 | 158.40 NOVARA |
| Summer | Zucchini | 2 | 576 | 576 | 115.20 NOVARA |
| Autumn | Pumpkin | 2 | 576 | 576 | 115.20 NOVARA |
| Winter | Potato | 1 | 3,536 | 2,500 | 100.00 NOVARA |

The daily action cap is binding for the Winter Potato scenario and fast-cycle crops such as Sunflower. For example, Sunflower is limited to 2,500 cycles and 25.00 NOVARA theoretical margin rather than its 177.12 zero-action-limit ceiling. Mixed-crop schedules may produce different totals and require a separate time-and-inventory optimizer. These figures do not prove achievable player earnings: this is an idealized single-crop benchmark, not a measured player simulation.

### Payout and inventory reality check

- Staging currently has no active direct-shop sale cap. The direct-shop sale RPC remains fail-closed when no cap is configured, so **realized shop-sale token payout from this model is currently zero**.
- The Staging audit found no existing farm profiles, occupied plots, stored inventory, seed stock or Farming actions in the inspected 24-hour window. There is no live player history from which to estimate actual action cadence or stock availability.
- The current model does not simulate delivery inventory consumption, actual player idle time, daily sale-cap exhaustion, shared-pool exhaustion, concurrent sale transactions or replay attempts against a live farm. These remain mandatory before any economy schedule or land price can be activated.
- Do not use the modeled margins above as `max_daily_net_earnings`, sale-cap settings, or 45-day land-recovery prices.

### Staging implementation and verification

- XP curve restored to `ceil(1192.5 + 13 × current_level)`: 182,457 total XP, 7,299 days at the 25 XP/day cap (approximately 19.98 years).
- `novara_farm_action` now checks per-player UTC-day action count and 250 ms burst interval before applying a field action, then increments the counter only on successful completion.
- Idempotent replays return the stored result before quota checks; failed actions do not increment the successful-action count.
- The rate-limit table has RLS enabled and direct access revoked from `public`, `anon` and `authenticated`. The field RPC remains executable only by `service_role`.
- These changes are Staging-only. Sale caps, fruit timers, daily NOVARA rewards and land prices remain inactive.
