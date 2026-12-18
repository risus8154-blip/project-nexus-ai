# NOVARA Farming — 45-Day Land Recovery Audit

**Audit date:** 2026-12-14  
**Branch:** `feature/novara-farming-quality-integrations`  
**Environment checked:** NOVARA-STAGING (`hzritlnejleigokmrimy`)  
**Status:** BLOCKED — no economy schedule or land prices activated.

## Decision

Do not calculate or activate land prices yet. The existing formula `ceil(45 × destination-level maximum daily net earnings)` is present in the server RPC, but the necessary maximum daily net-earnings value is not yet safe to calculate. The reward schedule registry and land economy config both contain zero rows in Staging. No daily Farming token rewards have been issued.

## Confirmed Staging state

- Shared game pool: 3,000,000,000 NOVARA; pool_used: 0.
- Daily reward schedule rows: 0.
- Land economy config rows: 0.
- Daily reward claim ledger is separate from Mining/Referral and remains gated by an active, audited schedule.
- Delivery board selects XP-unlocked and in-season field crops; counts remain 2/3/4/5/6 by XP bands.
- Delivery claims consume inventory and award XP, not NOVARA.
- Chore claims award XP, not NOVARA.
- The proposed daily reward schedule is 0.11 / 0.15 / 0.19 / 0.23 / 0.27 NOVARA by XP band, but it is inactive and is not net income.

## Critical production-economy findings

### 1. Field crops have positive direct-sale margin and very short server growth timers

The current canonical field catalogue and server RPC use matching fixed seed prices and sell prices. Every field crop's direct-sale price is above its seed cost. Examples:

| Crop | Seed cost | Direct sale | Net per harvested unit | Grow time |
|---|---:|---:|---:|---:|
| Sunflower | 0.01 | 0.02 | 0.01 | 78 sec |
| Potato | 0.10 | 0.14 | 0.04 | 390 sec |
| Rhubarb | 0.15 | 0.24 | 0.09 | 780 sec |
| Carrot | 0.50 | 0.80 | 0.30 | 4,680 sec |
| Artichoke | 7.00 | 12.00 | 5.00 | 168,480 sec |

The field system currently has 16 plots. If all 16 plots were continuously replanted and harvested with no player-action delay, a purely mathematical upper bound for the fastest profitable eligible field crop would already be hundreds of NOVARA/day (e.g. sunflower: 16 × (86,400 ÷ 78) harvest cycles × 0.01 = 177.23 NOVARA/day in Spring/Summer). This is not a realistic forecast; it demonstrates that the current growth timers and unrestricted action cadence cannot be used as a safe daily earning cap.

### 2. Fruit patch timings create a much larger potential arbitrage

Fruit timing is configured at 4,680 seconds (78 minutes) for both first harvest and each regrowth, with 3–5 harvests per planting and four fruit plots. The six configuration rows are all inactive in Staging, so fruit planting is currently fail-closed and actual fruit production is zero. If later activated without a daily sale cap, a five-harvest banana planting would have a 18 NOVARA seed-to-sale margin over 5 × 4,680 = 23,400 seconds; across four plots, the purely mathematical continuous-cycle upper bound is about 265.85 NOVARA/day before action delays. This is not a forecast or safe earnings cap.

### 3. Delivery rewards do not currently produce positive task net earnings

The proposed reward values remain inactive. Even if enabled at the documented amounts, delivery and chore completion have no individual token payouts; one aggregate daily claim is paid only after all three chores and the level-specific delivery quota. Required delivery inventory is consumed. The earlier unbounded season-aware selector produced excessive seed input and has since been replaced by an XP-tier budgeted selector. Its new hard board-input ceilings are 0.40, 0.90, 2.00, 3.75 and 6.00 NOVARA across the five XP bands. A 2,000-board Staging sample stayed within those budgets, but this does not establish positive net token earnings: the reward schedule remains inactive and there is still no active shop-sale cap.

### 4. Player-to-player market transfers are not system earnings

Market trades debit the buyer and credit the seller. They redistribute NOVARA between players and must not be counted as new system-wide farming earnings for the 45-day calculation. Direct crop-shop sales, by contrast, pay from the shared game pool and increase `pool_used`; they are a system issuance and require pool-aware controls.

## Required blockers before a 45-day price can be certified

1. The 30% longer field timers and 78-minute fruit timing baseline are now implemented; fruit config remains inactive. Validate actual player cadence and keep fruit disabled until the economy audit approves it.
2. Add server-side daily sale/issuance caps or another enforceable throughput limit. Client-only cooldowns are insufficient.
3. Recalculate crop margins after any timer/price changes and verify the shared pool reservation for all direct sales.
4. Decide whether land recovery is based only on task rewards after required task inputs, or on all legitimate farming issuance including direct crop sales. Do not mix player-to-player transfers into system issuance.
5. Run a complete 24-hour Staging simulation over every XP band and all four seasons, including task inputs, crop/fruit output, sell caps, market exclusion, pool exhaustion and replay/concurrency behavior.
6. Only then create a signed/versioned net-earnings audit and populate the 99 destination-level land config rows (levels 2–100). Enforce `upgrade_cost = ceil(45 × max_daily_net_earnings)` and verify every row.
7. Keep the economy verification gate false until independent review passes.

## Current safeguards retained

- No land prices or reward schedules inserted.
- No active reward schedule.
- Land upgrade RPC remains fail-closed with `land_economy_not_configured`.
- Seed prices remain fixed per crop for every player; XP level only controls unlock.
- The client catalogue now matches the server's Carrot harvest XP (2); all other field crops award 1 XP on harvest. Planting/watering each award 1 XP; fruit harvesting currently awards no XP.
- Full 29-item season, price, unlock, growth-time and XP reference: `apps/farming/CROP_MASTER_CATALOGUE.md`.
- No production database, production Worker, Mining, or wallet changes.

## References

- `apps/farming/src/game/crops.ts`
- `supabase/changes/20261213_novara_farming_complete_field_catalogue.sql`
- `supabase/changes/20261213_novara_farming_zz_fruit_patch.sql`
- `supabase/changes/20261214_novara_farming_land_reward_schedule_link.sql`
- `supabase/changes/20261214_novara_farming_economy_verification_gate.sql`

## 30% growth-time increase — 2026-12-14

The Farming growth timers were increased by exactly 30% in the feature branch and NOVARA-STAGING.

- All 23 field-crop server timers now use `ceil(previous_seconds × 1.30)`; the configured values are exact integer seconds (for the current catalogue, all values multiply cleanly).
- The client catalogue mirrors the server values; seed prices, sale prices, XP unlock levels, XP awards, crop yields, and seasonal rules are unchanged.
- Fruit Patch timing configuration now contains six rows (Tomato, Lemon, Blueberry, Orange, Apple, Banana), each set to 4,680 seconds (1 hour 18 minutes) for first harvest and regrowth. This applies the requested 30% increase to the existing 3,600-second minimum baseline.
- All six fruit timing rows remain `active=false`. Fruit planting/harvesting remains fail-closed until the wider economy audit approves activation. The legacy 24-second timer is not re-enabled.
- The direct-sale cap remains unconfigured and inactive. Land prices and daily rewards remain inactive.
- The longer growth cycle changes daily production capacity, so the prior 45-day recovery analysis must be recalculated against the new timings and a verified daily sale cap before land economy activation.

Staging verification confirmed the 23-crop server map contains the updated values, all six fruit rows are set to 4,680 seconds, and zero fruit rows are active.

## Fruit action safety follow-up — 2026-12-14

A server RPC ordering issue was found during the catalogue audit: when fruit timing was inactive, the old planting flow could decrement a seed before returning `fruit_timing_not_configured`; a repeat harvest could similarly credit inventory before validating the active regrowth config. The new migration `20261214_novara_farming_fruit_timing_guard_order.sql` reorders both checks so timing validation happens before seed debit or inventory credit. It is applied to NOVARA-STAGING. A read-only verification confirmed both ordering invariants and confirmed all six fruit timing rows remain configured at 4,680 seconds and inactive.

## Updated theoretical throughput after +30% timers

These are deliberately optimistic upper bounds, **not** measured player earnings or approved land prices. They assume continuous replant/harvest with zero player-action delay, all plots available, all harvests sold, no stock constraints, and no daily sale cap:

- Field-only: 16 sunflower plots, 78-second cycles, 0.01 NOVARA seed-to-sale margin each: (16 × 86,400 ÷ 78 × 0.01 = 177.23) NOVARA/day. A purely illustrative 45-day multiple would be 7,976 NOVARA.
- Fruit Patch if later activated: four banana plots, five harvests per planting, 78 minutes per harvest, 18 NOVARA net margin per five-harvest planting: (4 × 86,400 ÷ (5 × 4,680) × 18 = 265.85) NOVARA/day. A purely illustrative 45-day multiple would be 11,964 NOVARA.

The fruit figure is currently hypothetical because all fruit timing rows are inactive. The field figure also ignores mandatory water/plant/harvest action time and any daily cap. These figures must **not** be inserted as `max_daily_net_earnings` or used as land prices. Staging currently has zero daily sale-cap rows, zero land-economy rows, and zero daily reward schedules. No enforceable measured maximum daily net earning exists yet, so the 45-day price calculation remains blocked.

## Follow-up: 24-hour simulation and delivery economics (2026-12-14)

See [ECONOMY_24H_SALE_CAP_SIMULATION.md](./ECONOMY_24H_SALE_CAP_SIMULATION.md) for the updated production upper bounds, candidate cap scenarios, and Staging delivery cost sampling.

Key blocker: daily delivery seed replacement costs exceed the best-case net shop margin plus the proposed daily token reward in every sampled XP band/season. The 45-day recovery formula must use net earnings after these delivery inputs. Until delivery economics are redesigned, land prices, sale cap and token reward schedule remain inactive.

## XP-tier delivery seed budget follow-up — 2026-12-14

The new Staging migrations `20261214_novara_farming_delivery_seed_budget.sql` and `20261214_novara_farming_delivery_seed_budget_claim_guard.sql` apply a seed-price ceiling to each daily delivery order, set every new order quantity to one, replace unfinished legacy orders with quantity other than one on board refresh, and make the claim RPC reject stale multi-item orders until refresh. Completed orders remain immutable. The selector still enforces crop unlock level and current server season and remains deterministic by player, UTC date and order number.

| XP band | Orders | Max seed cost/order | Max board input |
|---|---:|---:|---:|
| 1–10 | 2 | 0.20 | 0.40 |
| 11–25 | 3 | 0.30 | 0.90 |
| 26–50 | 4 | 0.50 | 2.00 |
| 51–75 | 5 | 0.75 | 3.75 |
| 76–100 | 6 | 1.00 | 6.00 |

The Staging sample covered 5 synthetic IDs × 100 levels × 4 seasons = 2,000 boards and 8,800 order lines. It produced zero missing orders and zero budget overruns. Sampled average board input ranged from 0.20–0.3044 in levels 1–10, 0.30–0.40 in 11–25, 0.40–1.40 in 26–50, 0.50–1.62 in 51–75, and 0.602–4.02 in 76–100 depending on season. The hard cap is guaranteed by one item per order and the per-order seed-price ceiling; the sample is a distribution check, not the proof of the bound.

This change does not alter crop seed prices, sale prices, unlock levels, XP awards, or the 2/3/4/5/6 order progression. It also does not activate any NOVARA rewards, sale caps, fruit timing, or land prices. The delivery board remains an XP progression sink; token rewards are zero until a separately reviewed schedule is activated.

See [ECONOMY_24H_SALE_CAP_SIMULATION.md](./ECONOMY_24H_SALE_CAP_SIMULATION.md) for the updated seasonal sample, candidate cap scenarios and remaining blockers.


## Task-only net recovery re-check (2026-12-15)

**Decision remains BLOCKED.** The land-recovery contract explicitly excludes direct shop-sale proceeds and player-to-player market transfers. Therefore a task-only recovery calculation must compare the daily task reward against the recurring NOVARA cost of replacing mandatory delivery inventory; crop-shop margin cannot be used to make this particular calculation positive.

The current inactive daily reward schedule totals 0.11 / 0.15 / 0.19 / 0.23 / 0.27 NOVARA across the five XP bands. The deterministic delivery fixtures in `tests/novara-farming-mixed-economy-simulator.test.mjs` were re-evaluated using the canonical client crop seed prices. This is 28 fixture boards: the six representative XP levels across four seasons (24 boards), plus four additional level-5 checks. The same synthetic Telegram player's deterministic delivery board fixtures are not a population-wide forecast.

| XP band | Fixture boards | Daily task reward | Mandatory delivery seed replacement cost in fixtures | Task-only net range | Negative boards |
|---|---:|---:|---:|---:|---:|
| 1–10 | 12 | 0.11 | 0.20–0.40 | −0.29 to −0.09 | 12 / 12 |
| 11–25 | 4 | 0.15 | 0.30–0.50 | −0.35 to −0.15 | 4 / 4 |
| 26–50 | 4 | 0.19 | 0.40–1.60 | −1.41 to −0.21 | 4 / 4 |
| 51–75 | 4 | 0.23 | 0.50–1.70 | −1.47 to −0.27 | 4 / 4 |
| 76–100 | 4 | 0.27 | 0.81–4.20 | −3.93 to −0.54 | 4 / 4 |

All values are NOVARA per daily board. Seed costs are the canonical fixed per-crop prices multiplied by the required delivery quantities (one unit per order). This calculation excludes any extra seed/input cost for chores, tools, water, or other gameplay, so it is not an overstatement of costs. It also assumes delivery inventory must be sustainably replenished; a one-time existing inventory stockpile does not make recurring task earnings sustainable.

A new regression test, `task-only land recovery remains negative after mandatory delivery seed replacement costs`, now checks the task-only rule across all 28 fixtures and fails if a future reward/cost change is not re-audited. The test intentionally does **not** count shop-sale payouts or P2P market transfers as task earnings.

### What must change before the 45-day target can be met

1. The current reward schedule cannot support task-only positive net earnings at any sampled XP band. Do not populate the 99 land price rows from these values.
2. A redesigned task economy must make the verified maximum recurring task reward exceed all mandatory recurring task inputs at each destination level. It must also be capped and pool-funded server-side.
3. Re-run the complete season/XP matrix with the redesigned schedule, including chore inputs, inventory replenishment, task availability, UTC reset behavior, idempotency, and concurrent claims.
4. Only after task-only net earnings are positive and verified should the 45-day formula be applied: `ceil(45 × destination-level maximum daily task-only net earnings)`.
5. Until then, keep the reward schedule inactive, the economy verification gate false, and land upgrades fail-closed.

No crop seed prices, sale prices, unlock levels, task rewards, land prices, active schedules, shared Staging data, Production data, Mining, or wallet code were changed by this audit update.


## Superseding 45-day task-economy candidate — 2026-12-15 (inactive)

The original 0.11 / 0.15 / 0.19 / 0.23 / 0.27 NOVARA schedule remains inactive and is not sufficient to cover recurring delivery inputs. The following is a **simulation candidate only**; it does not modify the reward registry, land configuration, seed prices, or live balances.

### Candidate construction

- Preserve the existing delivery counts: 2 / 3 / 4 / 5 / 6 by XP band.
- Preserve every fixed seed price and unlock level.
- Use the server's existing eligible-crop selector: crop unlock level, current season, and the existing per-order seed-price budget all remain authoritative.
- For each XP band, find the maximum possible board input across every level in that band and all four seasons.
- Candidate aggregate daily reward = maximum eligible delivery input + 0.01 NOVARA. This leaves at least 0.01 NOVARA net after replacing even the most expensive eligible delivery inputs.
- The current reward claim remains one aggregate claim after all required deliveries and all three chores; it is not a per-order payout.

| XP band | Deliveries | Maximum eligible delivery input | Candidate daily reward | Minimum net after max delivery input |
|---|---:|---:|---:|---:|
| 1–10 | 2 | 0.40 | 0.41 | 0.01 |
| 11–25 | 3 | 0.60 | 0.61 | 0.01 |
| 26–50 | 4 | 2.00 | 2.01 | 0.01 |
| 51–75 | 5 | 2.50 | 2.51 | 0.01 |
| 76–100 | 6 | 6.00 | 6.01 | 0.01 |

### Why the land price uses the full daily reward

The 45-day rule must use the **maximum possible legitimate net earning**, not an average or an assumed seed-replacement cost. A player may already own inventory or acquire it through a low-cost player-market transfer. Therefore, for the recovery ceiling, this model assumes zero marginal acquisition cost and treats the entire daily task payout as the maximum possible daily net. This is deliberately more conservative than subtracting the nominal seed bill.

The current upgrade RPC permits `XP level >= next land level`; it does not require exact level equality. A level-100 player can therefore upgrade any destination land level from 2 through 100. Tier-specific prices such as 18.45 for early levels would violate the rule because a level-100 player could recover that cheaper upgrade in fewer than 45 days.

For every destination level 2–100, the maximum eligible daily task net is therefore the highest candidate reward available to any player who can make that upgrade: 6.01 NOVARA/day at XP level 76–100. The conservative candidate price is consequently **270.45 NOVARA for each of the 99 destination rows**:

`land price = ceil(45 × 6.01) = 270.45 NOVARA`

Any actual positive input cost makes recovery slower, never faster. Player-to-player transfers are not counted as newly issued system rewards; the zero-cost assumption is used only to avoid underestimating a buyer's possible net task payout.

### Coverage and assumptions

The new regression model evaluates all 100 player levels × four seasons = 400 level-season boards against the same server-side eligible crop, unlock, season, quantity, and seed-budget rules. It asserts that every board's worst-case delivery input is covered and that the candidate retains at least 0.01 NOVARA after those inputs.

The model assumes the three chores (plant, water, harvest) can be completed using a crop that is already part of the required delivery production, so they do not require an additional seed beyond the delivery inputs. This overlap must be confirmed in a disposable end-to-end gameplay test before activation. If the chores force an additional crop input, the candidate rewards must be recalculated upward. The automated land-price check also mirrors the current RPC's `v_xp_level >= next land level` eligibility: all 99 destination levels are priced against the level-100 reward ceiling, not the reward tier matching the destination.

### Shared-pool exposure — not yet funded

At 1,000,000 daily claimants all hypothetically in the highest tier, the candidate would reserve 6,010,000 NOVARA per day. A 3,000,000,000 NOVARA pool would cover about 499.17 days **if the entire pool were dedicated only to these task rewards**. The real game pool is shared with other Farming issuance, so this is not a funding or sustainability guarantee. A separate daily task-budget allocation and pool-exhaustion policy must be approved and tested before activation.

### Activation blockers retained

1. Confirm chore/delivery crop overlap in a disposable end-to-end test.
2. Add a configurable daily task-issuance budget that reserves pool funds atomically and does not overrun the shared game pool.
3. Test all 400 level-season boards, UTC-day boundaries, replay, concurrent claims, player-market acquisition edge cases, and pool exhaustion.
4. Generate and independently review all 99 destination-level land rows at no less than 270.45 NOVARA under the current XP eligibility rule; do not use cheaper destination-tier prices unless the upgrade eligibility rule is deliberately redesigned and approved.
5. Keep `economy_verified=false`, all reward schedules inactive, and land upgrades fail-closed until review and explicit activation approval.

No reward amount, land price, seed price, XP curve, shared Staging data, Production data, Mining, or wallet code was changed by this candidate model.


## Season-aware delivery selector parity correction — 2026-12-15

The 45-day candidate audit exposed a source-order hazard: `20261214_novara_farming_season_aware_delivery_board.sql` redefined the daily delivery selector after the seed-budget migration, but its older definition did not carry the per-order seed-cost ceiling and restored multi-item order quantities. That could make the final board differ from the budgeted selector used by the economy model.

The season-aware migration now carries the same XP-tier seed ceilings as the budget migration, emits quantity-one orders, and refreshes unfinished legacy orders whose quantity is not one. Regression tests require both migration definitions to retain the same seed-budget rules and final board invariants. The candidate model now reads the season-aware selector source directly.

This is a feature-branch source/test correction only. No shared Staging or Production database was changed. The 400-board model and all 45-day prices remain inactive proposals pending CI, disposable chore/delivery overlap verification, and a daily game-pool budget.


## Live Staging verification snapshot — 2026-12-18

**Repository main inspected:** `43c3559169c8af71542bfd1fb7b9b182fda8b92a`  
**Environment:** NOVARA-STAGING only (`hzritlnejleigokmrimy`)  
**Change type:** audit documentation only. No database writes, migrations, activation, or product-code changes were performed.

### Exact configuration state read from Staging

| Configuration | Rows | Active rows | Result |
|---|---:|---:|---|
| `novara_farm_land_economy_config` | 0 | 0 | Land pricing unavailable; upgrade remains fail-closed |
| `novara_farm_daily_reward_schedules` | 0 | 0 | No Farming daily NOVARA reward schedule |
| `novara_farm_daily_sale_cap_config` | 0 | 0 | Direct shop sale rejects with `daily_sale_cap_not_configured` |
| `novara_farm_fruit_timing_config` | 6 | 0 | All fruit timing rows inactive |
| `novara_farm_fruit_plots` with a planted crop | 0 | n/a | No active fruit crop timers |

The six fruit rows are Tomato, Lemon, Blueberry, Orange, Apple, and Banana. Each is configured for 4,680 seconds (78 minutes) for first harvest and regrowth, but none is active.

The shared pool row reports `game_pool = 3,000,000,000` and `pool_used = 1` NOVARA. This is a live configuration snapshot, not a forecast of future issuance. No Farming player rows, wallet balances, or ledger entries were modified during this audit.

### Server-side guard verification

Read-only inspection of the live database function definitions confirms:

- `novara_farm_sell_crop` locks the shared pool row, requires an active daily sale-cap row, counts only `farm_shop_sale` credits since UTC midnight, enforces the per-player cap, and then checks remaining shared-pool capacity. Player-to-player `farm_market_sale` transfers are excluded from the daily direct-shop cap.
- `novara_farm_fruit_action` requires an active timing row before seed debit on planting and before inventory credit on repeat harvest. Missing timing configuration returns `fruit_timing_not_configured`.
- `novara_farm_upgrade_land` requires the next land level's active economy row and an active, time-valid linked reward schedule; otherwise it returns `land_economy_not_configured`. The charge is `ceil(45 × max_daily_net_earnings)`.
- The delivery selector filters crops by XP unlock, current season, and the XP-band seed-price budget. Delivery claims are an XP sink, not NOVARA income.

### Economy decision — no safe activation values yet

The earlier candidate daily reward values (0.41 / 0.61 / 2.01 / 2.51 / 6.01 NOVARA by XP band), the 0.25 NOVARA/day gross direct-sale-cap scenario, and the 270.45 NOVARA land-upgrade candidate are simulations only. None is approved or active.

The candidate reward schedule covers the maximum eligible delivery-board seed-input ceiling plus a 0.01 positive-net floor; it does not establish the maximum net earning from every other Farming system. The candidate 270.45 land amount assumes a level-100 player can upgrade any destination level and applies the highest candidate daily amount to all 99 destinations. It is not a verified price because direct-shop sale throughput, all crop mixes, player action cadence, season transitions, inventory/seed availability, and the full pool budget have not been proven together.

The earlier 24-hour sale-cap simulation is an idealized upper-bound model, not observed player behavior. Its action-limited benchmark is still not a complete optimizer across mixed crops and competing activities. A safe land price requires a reproducible per-level/per-season simulation with:
1. the 10,000 successful field-action/day limit and minimum action interval,
2. crop timers, yields, XP unlocks, seasons, seed replacement costs, and inventory constraints,
3. direct-shop sale cap and shared-pool reservations,
4. required delivery inputs and the actual daily reward claim gate,
5. fruit remaining disabled until its timing and issuance budget are included,
6. market transfers excluded from system issuance,
7. replay, concurrent sale, UTC-day boundary, and pool-exhaustion tests.

**Decision:** retain all existing fail-closed guards. Do not insert land rows, activate a reward schedule, activate a sale cap, or enable fruit timing from the current simulations. Revisit configuration only after the full simulation and independent economy review pass.

### Safety boundary

This snapshot was read-only against NOVARA-STAGING. It did not touch Production, production secrets, the Production Worker, Mining, wallet balances, referrals, Telegram webhook, or real player records. No Staging configuration was activated or changed.


## Disposable live RPC smoke verification — 2026-12-18

**Environment:** NOVARA-STAGING only.  
**Disposable run:** `91712018`; helper-created identities were marked `NOVARA_STAGING_CI_FARMLOAD_91712018_`.  
**No real player identities or wallet balances were used.**

A fresh 25-player disposable set was prepared using the reserved Staging load-test helper. One synthetic player was used for live RPC guard checks. The player was temporarily given XP level 100 and one sunflower inventory unit so the tests could reach the intended server-side checks.

| RPC | Live result | Interpretation |
|---|---|---|
| `novara_farm_get_daily_board` | `ok=true`; level-100 player received 6 delivery slots in the current Summer season; three chores returned with progress 0 | Daily board read and level-band selection work |
| `novara_farm_sell_crop` | `daily_sale_cap_not_configured` | Sale remains blocked while no cap is active |
| `novara_farm_fruit_action` (plant Banana) | `fruit_timing_not_configured` | Fruit planting remains blocked before seed debit |
| `novara_farm_upgrade_land` | `land_economy_not_configured` | Land upgrade remains blocked without verified destination pricing |
| `novara_farm_claim_daily_token_reward` | `daily_chores_incomplete` | Reward cannot be claimed before all chores and delivery quota are met |
| `novara_farm_animal_action` (buy Cow) | `insufficient_tokens` after level eligibility | XP gate passed; no token-funded animal purchase was made |
| `novara_farm_cook` (Vegetable Stew) | `insufficient_ingredients` (Carrot required) | Recipe gate passed; ingredient validation prevented partial consumption |
| `novara_farm_fishing_action` (cast) | `fishing_rod_required` | Fishing correctly blocks casting without a purchased rod |

### Cleanup and residual verification

The exact-run cleanup helper removed all 25 disposable player records. A follow-up count confirmed:

- 0 disposable player rows
- 0 farm rows
- 0 farm action rows
- 0 Farming ledger rows
- 0 core token ledger rows

No temporary reward schedule, sale cap, land price, fruit activation, or token funding was inserted. This is a focused live RPC smoke test, not proof of successful end-to-end progression for Animals/Cooking/Fishing or a high-concurrency load test.

### Additional implementation review notes

- The current Cooking RPC validates all ingredients before debiting any, then inserts the cooked item and records a UUID action. Its recipes depend on higher-level fruit ingredients (for example Tomato, Apple, Banana, Orange), so some lower recipe-level gates rely on player-market access to those ingredients. This dependency needs a deliberate progression decision and full positive-path tests.
- Animal, Cooking, Fishing, Fruit and Daily Reward privileged RPCs were verified as `SECURITY DEFINER` with an empty search path and executable by `service_role` only; `anon` and `authenticated` execute privileges are false.
- No successful token issuance or real gameplay purchase was performed in this smoke test.


## Fruit Patch positive-path Staging transaction — 2026-12-18

**Environment:** NOVARA-STAGING only.  
**Disposable run:** `91712019`; 25 helper-created player identities.  
**Test player:** first reserved identity from that run.  
**Season/crop:** Summer / Orange, confirmed eligible by the live season function.

Inside a single explicit SQL transaction (rolled back after assertions), the test:
1. Temporarily set the Orange timing row active and inserted one disposable Orange seed.
2. Called `novara_farm_fruit_action(..., 'plant', ...)`; asserted success and verified the first-harvest timestamp used the configured 4,680-second duration.
3. Called the Water action and asserted success.
4. Advanced only the disposable plot's `next_harvest_at` inside the transaction, then called Harvest and asserted success.
5. Replayed the same Harvest action UUID and asserted `duplicate=true`.
6. Verified the Orange inventory quantity remained exactly one after the duplicate replay.

The transaction was rolled back, so no fruit timing row remained active and no seed/inventory/action data persisted. The 25 disposable player identities were then removed by the exact-run cleanup helper. Follow-up counts for players, farms, actions, Farming ledger and core token ledger were all zero.

This validates the current server function's configured first-harvest/regrowth timing path, watering, harvest, and idempotent replay. It does not activate Fruit Patch for players or prove long-duration real-time crop cycles.


## Daily progression and economy positive-path transaction — 2026-12-18

**Environment:** NOVARA-STAGING only.  
**Disposable run:** `91712021`; 25 helper-created identities.  
**Test player:** level-100 disposable identity.

Inside one explicit transaction (rolled back after assertions), the test:
- Read the live Summer daily board and asserted the level-100 quota is six deliveries.
- Seeded only the disposable player's delivery items, completed all six delivery claims, and replayed each action UUID to confirm duplicate responses without a second completion.
- Recorded the three required daily action types, claimed Plant / Water / Harvest chores, and replayed each chore claim to confirm idempotency.
- Inserted a temporary reward schedule with a test-only audit marker, claimed a 0.01 NOVARA daily reward, and verified the shared pool reservation increased by exactly 0.01 inside the transaction.
- Replayed the reward action UUID and verified only one daily reward claim existed.

The transaction rollback removed the temporary reward schedule, deliveries, chores, reward claim, Farming ledger entry and pool reservation. The exact-run cleanup helper then removed all 25 disposable player identities. Follow-up verification showed zero disposable player/farm/delivery/chore/reward/Farming-ledger/core-ledger rows, zero temporary schedules, and the shared pool usage restored to its pre-test value of 1.00000000.

## Animal, Cooking and Fishing positive-path transaction — 2026-12-18

**Environment:** NOVARA-STAGING only.  
**Disposable run:** `91712020`; 25 helper-created identities.

Inside a single rollback transaction, the test:
- Cooked one Vegetable Stew from the required ingredients and replayed the same action UUID; exactly one meal was present.
- Fed a mature disposable chicken, advanced only that disposable animal's product-ready timestamp within the transaction, collected one egg, and replayed the collect UUID; exactly one egg was present.
- Purchased no gear or tokens; a disposable rod and one bait were inserted only inside the rollback transaction. The test cast at the Pond, opened a deterministic Silver Minnow bite window, reeled successfully, and replayed the reel UUID; exactly one fish was present.

The transaction was rolled back. The exact-run cleanup helper removed all 25 disposable identities. Follow-up counts for players, farms, animals, cooking actions, fishing actions, Farming ledger and core token ledger were all zero.

These tests establish successful server RPC paths and duplicate replay safety under isolated transaction conditions. They do not prove long-duration animal production, full UI/Telegram end-to-end behavior, marketplace fish trading concurrency, or production-scale traffic.


## Combined shared-pool issuance scenario — planning only

The current Staging reward-schema defaults are 0.11 / 0.15 / 0.19 / 0.23 / 0.27 NOVARA per player per UTC day across the five XP bands. None of these schedule amounts is active in Staging.

For a conservative planning comparison only, combine the highest reward tier (0.27 NOVARA/day) with the **candidate, unapproved** direct-shop gross sale cap of 0.25 NOVARA/player/day:

- Maximum modeled pool outflow: 0.52 NOVARA/player/day.
- At 1,000,000 DAU all claiming the full Level 76–100 reward and selling the full cap: 520,000 NOVARA/day.
- Against the full 3,000,000,000 NOVARA game pool, arithmetic runway is approximately 5,769 days (15.8 years).

This deliberately assumes every player is in the highest reward band and receives the full gross sale cap every day. It ignores pool-funded rewards from any other game, operational reserves, and all possible token sinks; it is not a forecast or approval to activate the cap or reward schedule. Real player XP-band distribution, daily claim rates, global issuance limits and other shared-pool outflows must be modeled before activation. A global pool row lock prevents overspend of the 3B ceiling, but does not by itself guarantee a chosen multi-year runway.


## Direct crop-sale cap and shared-pool positive-path transaction — 2026-12-18

**Environment:** NOVARA-STAGING only.  
**Disposable run:** `91712022`; 25 helper-created identities.

Inside one explicit transaction, a temporary 0.02 NOVARA/player/day cap and two disposable Sunflower inventory units were used to test the server shop-sale RPC:
- First one-unit Sunflower sale succeeded and paid exactly 0.02 NOVARA.
- Replaying the same action UUID returned `duplicate=true` and did not debit inventory or issue another payout.
- A second sale with a different action UUID was rejected with `daily_sale_limit_reached`.
- The Farming shop-sale ledger total and shared `pool_used` increase were each exactly 0.02 NOVARA; one Sunflower remained in inventory.

The transaction was rolled back. Exact-run cleanup removed all 25 disposable identities. Follow-up verification showed zero player/farm/Farming-ledger/core-ledger rows, zero active sale-cap rows, and `pool_used` restored to 1.00000000.

This verifies the current per-player daily cap guard, idempotent replay, inventory debit, and shared-pool reservation on a successful path. It does not establish a global daily issuance throttle or concurrent cross-player cap test. The sale cap remains unconfigured and inactive in Staging.


## Additional Fruit Patch and XP boundary verification — 2026-12-18

**Environment:** NOVARA-STAGING only. **Disposable run:** `91712024` and `91712025`. Every test was executed inside an explicit SQL transaction and rolled back.

### Fruit Patch seasonal and progression edges

The live Staging season function reported Summer (UTC). With all six timing rows temporarily activated only inside the transaction and disposable seed inventory supplied:

- Lemon, Orange and Banana passed plant → water → ready harvest.
- Replaying each harvest UUID returned `duplicate=true`; no extra inventory was granted.
- A new harvest action immediately after the first harvest was rejected with `fruit_not_ready`, confirming the regrowth timer is enforced.
- Tomato, Blueberry and Apple planting were rejected with `fruit_out_of_season` during Summer.
- A level-1 disposable player attempting Lemon was rejected with `xp_level_required`.
- The transaction rollback restored all six fruit timing rows to inactive. No planted fruit plots, seeds, player actions or ledger rows remained.

This is transactional server-RPC coverage of the current season only; it does not certify all four seasons or physical-client timer behavior.

### XP daily cap, UTC reset and level boundaries

The live `novara_farm_award_xp` RPC was tested with disposable Staging farms:

- 20 XP followed by a request for 10 awarded 20 + 5, reaching exactly the 25 XP daily cap.
- A further request awarded 0 XP.
- A disposable XP ledger row for the previous UTC day did not consume the current day's allowance; a new 25 XP request awarded 25.
- Level function boundary checks passed: 1,205 XP = Level 1; 1,206 = Level 2; 11,321 = Level 9; 11,322 = Level 10; 182,457 = Level 100.

All test rows were rolled back. Follow-up Staging counts showed zero disposable players, fruit plots, seeds or farm actions, and zero active fruit timing configurations.

### Land price decision remains blocked

The current live Staging database still has zero land-economy rows and zero active reward schedules. The 90-day recovery horizon in PR #204 is a configurable default, not an audited daily-net earning value. No level-wise NOVARA price can responsibly be certified until the earning model is independently verified. Keep land upgrades fail-closed; do not activate prices from the current theoretical candidates.


### Delivery quota boundary matrix

The live `novara_farm_get_daily_board` RPC was also exercised for ten disposable XP boundary levels in a rollback-only Staging transaction. Every board returned the exact expected order count:

| XP level | Delivery orders |
|---:|---:|
| 1 / 10 | 2 |
| 11 / 25 | 3 |
| 26 / 50 | 4 |
| 51 / 75 | 5 |
| 76 / 100 | 6 |

Each test farm's XP was set to the cumulative threshold for the requested level, and the returned delivery array length and `deliveryOrderCount` were both asserted. All test-created board rows and identities were rolled back. This verifies the tier boundaries, not every possible crop-selection outcome across all seasons.


### Land upgrade fail-closed regression

A disposable Level-100 Staging farm attempted a land upgrade while the live land-economy table had no configured rows. The RPC returned `land_economy_not_configured`; the test asserted land level stayed at 1 and no Farming token-ledger row was written. The transaction was rolled back. This confirms that high XP alone cannot bypass the missing audited price/reward configuration.


## Five-area follow-up verification — 2026-12-18

### Seasonal crop mapping audit

The live Staging crop-season mapping was read for all six Fruit Patch crops. Each crop is assigned exactly two seasons, and the four seasons each have three eligible fruits:
- Summer: Banana, Lemon, Orange
- Autumn: Apple, Banana, Tomato
- Winter: Apple, Blueberry, Lemon
- Spring: Blueberry, Orange, Tomato

The season resolver was checked against dated UTC samples and returned the expected repeating sequence. Current active season at the verification timestamp was Summer. The crop-season mapping was read-only; this does not simulate the four live clock-dependent planting paths. Fruit timing rows remain inactive.

### Delivery and chore claim replay

A rollback-only Staging transaction verified:
- Delivery claim succeeds once; same account and same action UUID returns `duplicate=true`.
- Reusing that UUID from another player returns `action_id_conflict`.
- Chore claim succeeds once; exact retry returns `duplicate=true`.
- Reusing the chore UUID from another player returns `action_id_conflict`.

The daily token reward still requires all three chores, all level-required deliveries, and a valid active verified reward schedule. No reward schedule is active in Staging, so reward issuance remains fail-closed.

### Marketplace 12-pair settlement replay

A further rollback-only run (`91712029`) exercised 12 separate seller/buyer pairs through the live Staging marketplace RPCs. All 12 sellers listed one Sunflower for 0.01 NOVARA; all 12 buyers purchased; each buyer replayed the exact purchase action UUID and received the stored duplicate response. The Staging verifier asserted exactly 12 trades, 12 buyer debits, 12 seller credits, 12 temporary buyer funding rows, and zero core `novara_token_ledger` rows for the disposable identities. This is a 12-pair settlement/replay test, not a 12-way simultaneous concurrency benchmark; a separate same-listing concurrent-buyer test had already confirmed only one purchase can win.

All transactions rolled back. Final cleanup/read-only checks found zero disposable players, market trades, listings, actions, Farming ledger rows or temporary funding rows. Active fruit timers, land pricing rows and reward schedules remain zero.

### Land pricing remains intentionally unconfigured

No active land price rows or verified reward schedules exist in Staging. The 90-day recovery horizon is only a configurable policy default; without a verified level-specific maximum daily net earning model, a per-level NOVARA price cannot be responsibly populated. Land upgrades continue to reject with `land_economy_not_configured` rather than charge an unverified price.

## All-season Fruit Patch and simultaneous marketplace race — 2026-12-18

**Environment:** NOVARA-STAGING only. All Fruit Patch mutations were inside a single rollback-only transaction; marketplace race data was committed only for the concurrent RPC calls and then explicitly cleaned up.

### Fruit Patch: all 12 crop-season combinations

A disposable six-player transaction temporarily replaced the season resolver with a transaction-local test season selector, enabled the six existing 4,680-second timing rows only inside the transaction, and supplied two seeds per fruit. For each fruit, both seasons listed in the canonical crop-season mapping were exercised through the live `novara_farm_fruit_action` RPC:

| Fruit | Eligible seasons | Plant | Water | Harvest | Inventory assertion |
|---|---|---:|---:|---:|---:|
| Tomato | Spring, Autumn | PASS | PASS | PASS | +1 each run |
| Lemon | Summer, Winter | PASS | PASS | PASS | +1 each run |
| Blueberry | Spring, Winter | PASS | PASS | PASS | +1 each run |
| Orange | Spring, Summer | PASS | PASS | PASS | +1 each run |
| Apple | Autumn, Winter | PASS | PASS | PASS | +1 each run |
| Banana | Summer, Autumn | PASS | PASS | PASS | +1 each run |

All 12 eligible crop-season combinations passed. The test advanced only the disposable plot's `next_harvest_at` timestamp to exercise the ready-harvest branch; it did not wait 78 minutes or measure actual elapsed regrowth. The season resolver override, player/seed/plot/action/inventory changes, and temporary fruit-timing activation were rolled back together. The real season function was restored by transaction rollback. This is live RPC branch coverage for all mapping combinations, not a real-time clock transition test or approval to activate Fruit Patch.

### Marketplace: 12 simultaneous buyers, one listing

A disposable Staging seller listed one Sunflower for 0.01 NOVARA. Twelve separately authenticated disposable buyers issued purchase RPC calls concurrently through independent database requests against that exact same listing.

- Successful purchases: **1**
- Rejected competing buyers: **11**, each returned `listing_not_available`
- Market trade rows: **1**
- Buyer debit rows: **1**
- Seller credit rows: **1**
- Listing final state: `sold`
- Winning buyer: one of the 12 disposable buyers; no real player was involved.

The assertion query confirmed the single sold listing had exactly one trade, exactly one 0.01 buyer debit, and exactly one 0.01 seller credit. This is a genuine concurrent same-listing race against the currently deployed Staging RPC. It does not mean PR #205's unmerged cross-account action-UUID lock has been deployed; the new PR migration remains unmerged and unapplied.

### Cleanup and unchanged safety gates

All 12 buyer and seller disposable player identities, bindings, farms, plots, market actions, listings, trade, Farming ledger rows and temporary wallet adjustments were deleted after the race. Follow-up counts returned zero for every test marker and associated record. The Fruit Patch transaction left zero active fruit timing rows. Staging still has zero active land-economy rows and zero active daily reward schedules. No land prices were activated, no Production resources were touched, and Mining/wallet/referral systems were not changed.
