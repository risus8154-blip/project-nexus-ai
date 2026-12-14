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
4. Validate this mixed-crop model against real player action timing, seed wallet float, inventory stock, season-boundary windows, concurrent sales, pool exhaustion and replay behavior.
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

## 8. Mixed-crop 24-hour sale-cap simulation (2026-12-14)

A deterministic mixed-crop simulator and regression test were added at `tests/novara-farming-mixed-economy-simulator.test.mjs`. It reads the current 23-crop TypeScript catalogue and the SQL season/delivery catalogues directly, so crop price, grow-time, unlock or season drift fails the test.

### Model boundaries

- 16 plots, 24 hours within one season, no starting seed inventory, and all crop cycles buy one seed from the player's opening NOVARA wallet float.
- One field crop cycle uses four successful field actions: buy seed, plant, water and harvest. The 10,000-action daily limit therefore permits at most 2,500 cycles; the 250 ms cooldown requires 41.7 minutes to execute 10,000 actions, which fits inside the 24-hour window.
- Daily delivery orders are mandatory inventory sinks: one harvested crop unit per order is consumed, earns only its configured XP, and is not counted as a shop sale.
- The delivery items are the actual deterministic Staging RPC results for synthetic Telegram ID `100001`, task day `2026-12-14`, at representative levels 5, 18, 38, 63 and 88 in each season (20 boards total).
- For each candidate gross sale cap, the simulator uses an integer-cent unbounded optimizer to choose a low-seed-cost sale-crop mix, then verifies all selected crop cycles can be scheduled across 16 individual 24-hour plot windows. It respects XP unlocks and season availability.
- Net is defined as gross direct-shop payout minus seed purchases for both delivery items and sale inventory. A sufficient opening NOVARA balance is assumed; the required seed float is reported as seed spend. No extra token reward is assumed.
- This is a deterministic best-case planning model, not a measured player forecast or a proof of a globally optimal schedule. It does not include human idle time, other game systems, inventory already held, or season transitions inside the 24-hour window. Shop sales are modeled one unit at a time so the transaction-level daily cap is never exceeded.

### Results across 24 sampled boards

| Candidate gross sale cap | Net range across 20 boards | Boards with negative net |
|---:|---:|---:|
| No active cap (current Staging) | No shop payout; delivery seed spend only | 20 |
| 0.25 NOVARA | -4.16 to -0.08 | 24 / 24 |
| 0.50 NOVARA | -4.08 to 0.05 | 22 / 24 |
| 1.00 NOVARA | -3.92 to 0.30 | 13 / 24 |
| 2.00 NOVARA | -3.58 to 0.80 | 6 / 24 |
| 5.00 NOVARA | -2.58 to 2.30 | 3 / 24 |
| 10.00 NOVARA | -0.92 to 4.80 | 1 / 24 |

At level 88 in Winter, the sampled six-order board consumes four Cabbage and two Potato units. At a 10 NOVARA gross cap, the model can sell 9.98 NOVARA of produce but requires 10.90 NOVARA in seed purchases, resulting in a -0.92 NOVARA net for that day. This is a concrete example of delivery inputs overwhelming shop margin even at a much higher cap.

The simulator includes both XP level 1 and level 2 so the initial unlock of Pumpkin/Zucchini is represented, plus one representative level in each higher delivery/reward band. These results are tied to one synthetic player's deterministic delivery boards; the separate 2,000-board Staging selector sample remains the broader eligibility/budget check. The results must not be presented as every player's guaranteed outcome.

### Shared 3B pool runway

The current Staging economy row reports a 3,000,000,000 NOVARA game pool and zero used. If 1,000,000 DAU each received the full gross cap every day, with no other pool-funded issuance:

| Gross cap per player/day | Maximum pool issuance/day | Theoretical 3B pool runway |
|---:|---:|---:|
| 0.25 | 250,000 | 12,000 days / 32.9 years |
| 0.50 | 500,000 | 6,000 days / 16.4 years |
| 1.00 | 1,000,000 | 3,000 days / 8.2 years |
| 2.00 | 2,000,000 | 1,500 days / 4.1 years |
| 5.00 | 5,000,000 | 600 days / 1.64 years |
| 10.00 | 10,000,000 | 300 days / 0.82 years |

This is a pool ceiling, not a forecast. It excludes daily rewards, other games and any other issuance. It also does not model 500,000 peak concurrent sales, database lock contention, transaction retries or simultaneous pool exhaustion.

### Decision

The simulator confirms that small sale caps can leave even best-case sampled players with negative net after required delivery seed inputs. Higher caps improve some outcomes but do not eliminate the high-level Winter deficit and consume the shared pool faster. **Do not activate any cap, token reward, fruit timer or land price from these model results.** Keep the 45-day land-recovery formula blocked until real player action/stock observations and isolated concurrency/replay tests validate the model.


## 9. Rollback-only Staging RPC verification (2026-12-14)

A single-transaction synthetic-player test was executed against NOVARA-STAGING inside a PL/pgSQL exception subtransaction. The test deliberately raised a sentinel exception after assertions so **all test writes were rolled back**. It verified:

- One valid seed purchase succeeds and increments the field-action counter once.
- Replaying the same action UUID returns the stored response with `duplicate=true` and does not consume another action slot.
- A forced future `last_action_at` is rejected with `field_action_rate_limited`.
- A counter set to 10,000 is rejected with `field_action_daily_limit`.
- An invalid crop is rejected without incrementing the successful-action count.
- A simulated exhausted shared pool returns `shop_token_pool_unavailable`; the crop inventory is not debited.

Post-test read-only verification returned zero synthetic player, farm, rate-limit, action, wallet-ledger and farm-ledger rows; zero active sale-cap rows; and `pool_used=0`. This confirms the rollback boundary worked.

This is a sequential RPC/idempotency/guard test, **not a true concurrent multi-session stress test**. Concurrent identical requests, two-player pool races and database lock contention still require a dedicated multi-connection test environment before release.
