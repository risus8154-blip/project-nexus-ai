# NOVARA Farming — Daily Tasks, Deliveries & Progression

This is an original NOVARA gameplay specification. It uses broad cozy-farming conventions (produce resources, fulfil NPC orders, complete chores, care for animals, craft goods and progress over daily/weekly cycles) without copying Sunflower Land names, characters, art, code, maps, exact order tables, recipes or UI.

## Core daily loop

1. Check the Farm Notice Board for today's available orders and chores.
2. Plant, water and harvest crops; gather any available farm resources.
3. Use the Seed Stall, workshop and animal area to prepare requested goods.
4. Submit completed orders to original NOVARA NPCs from the Delivery Board.
5. Claim task XP, item rewards and the configured NOVARA Token rewards.
6. Use earned materials to craft, expand buildings and prepare for tomorrow.
7. Visit again after crops, production timers and daily/weekly boards reset.

All rewards, XP and order generation must be server-authoritative. Client clocks and browser-generated orders are never trusted.

## Daily delivery board

- One central board shows all available NPC requests, progress, required goods, reward breakdown and expiry/reset time.
- Each order requests a balanced combination of farm goods: crops, gathered materials, animal products, cooked/crafted goods, or tools/materials once those systems unlock.
- Early farms receive simple orders using only resources they can access. Later farm levels unlock additional original NPCs and more complex multi-item orders.
- Order difficulty and reward budgets scale by farm progression, but the server must never generate an order requiring an item the player cannot reasonably unlock or obtain.
- Completing an order atomically consumes the requested inventory, marks the order complete, and grants its configured XP/items/tokens once.
- The board must have a predictable daily reset at 00:00 UTC. Show a countdown in the UI; use server time for enforcement.
- Include a limited skip/reroll option with a cooldown (initial proposal: one order skip per 24 hours). A skipped order gives no reward and cannot be rerolled repeatedly to fish for high-value rewards.
- Prevent duplicate claims, concurrent double delivery, item duplication, self-trading exploits and replay attacks.

### Daily delivery count by farm level

| Farm level | Daily delivery orders | Order scope |
|---|---:|---|
| 1–10 | 2 | Basic crops and simple gathered goods |
| 11–25 | 3 | More crop variety and basic crafted goods |
| 26–50 | 4 | Mixed crop, resource and animal-product orders |
| 51–75 | 5 | Advanced crafted goods and multi-step production |
| 76–100 | 6 | Endgame recipes and multi-stage orders |

These are the requested daily order counts, not token amounts. Each order has its own difficulty-based XP and item reward. Daily NOVARA Token reward totals remain subject to server-enforced economy caps.

## Original NPC roles

Use original NOVARA characters and names, with distinct order themes:
- Seed keeper: basic crop and seed-related requests.
- Village grocer: vegetables, fruit and harvested produce.
- Carpenter: wood, stone and building materials.
- Cook: prepared food and crafted ingredients.
- Ranch caretaker: eggs, milk, wool and other animal products when animal systems unlock.
- Artisan: advanced crafted goods and rare resources at higher levels.
- Harbour/expedition coordinator: later-game mixed shipments and weekly challenges.

NPCs are functional order-givers, not copies of another game's named characters or visual identities.

## Daily chores

A separate Chore Board provides short optional activities, refreshed daily. Examples:
- Plant a specified number of seeds.
- Water growing plots.
- Harvest a crop.
- Gather wood/stone after those tools unlock.
- Feed or collect from animals after animals unlock.
- Craft an item after the relevant building unlocks.
- Complete one or more deliveries.
- List an eligible item on the NOVARA player market (listing itself gives no token reward; prevent spam).

Chores award XP and/or non-token materials. If a chore awards NOVARA Tokens, that reward must be included in the same daily maximum token budget used for the land-upgrade recovery formula. Repeating an action cannot repeatedly satisfy a one-time chore.

## XP, character levels and difficulty

NOVARA uses a deliberately slow, long-term progression system. XP rewards per action stay small; the player must complete many different farming activities over time. The curve and reward values are original NOVARA balancing, not a copy of another game's exact formula.

### XP sources and intentionally small awards

Current Staging implementation (server-calculated):
- Plant one eligible crop: 1 XP, once per valid plant action.
- Water one eligible growing crop: 1 XP, once per valid water action.
- Harvest one eligible crop: 1–2 XP based on the server-verified crop.
- Complete a delivery: 1–2 XP from the server-generated order.
- Complete a daily chore: 1 XP after the matching plant, water or harvest action is verified.
- Successful gathering trip: 1 XP; successful crafting: 1 XP for ordinary recipes or 2 XP for a Sturdy Crate. Both use the same server-side daily XP award function, and the response reports only the amount actually accepted under the cap.
- Animal-care and weekly milestone XP remain disabled until their server-side award rules and tests are implemented.
- Mining claims credit the shared NOVARA Token balance; they are not a Farming XP source in the current Farming progression rules.

These values are starting caps for Staging playtests. All XP sources share one server-enforced maximum of **25 XP per player per UTC day**; unused daily XP does not roll over. Planting, watering, harvests, and future delivery/chore/weekly rewards must all call the same award function. No XP for market trades, purchases, gifts, referrals, wallet transfers or merely opening/tapping the app. A single activity must not grant XP repeatedly through replay or duplicate claims.

### Field-action anti-abuse limits (Staging)

- The server field-action RPC accepts at most one successful field action per player every **250 milliseconds**.
- The same RPC enforces a maximum of **10,000 successful field actions per player per UTC day**. This includes seed purchases, planting, watering and harvesting.
- Replayed action IDs return the stored result and do not consume another rate-limit slot. Failed actions do not increment the successful-action counter.
- The rate-limit state is server-only; anonymous and authenticated clients cannot read or modify it directly. These controls are abuse protections, not a target gameplay speed or an earnings guarantee.


### Escalating level requirement

The active server migration defines the XP required to move from current XP level L to L+1 as:

`XP_to_next_level = ceil(1192.5 + 13 × L)`

The shared server-enforced cap is **25 XP per player per UTC day**. The total required to reach level 100 is **182,457 XP**, or **7,299 full-cap days (20.00 years)** from a fresh level-1 account. This is a theoretical minimum; missed tasks and days without the full 25 XP make progression slower.

Example requirements:
| Current XP level | XP needed for next level |
|---:|---:|
| 1 | 1,206 |
| 5 | 1,258 |
| 10 | 1,323 |
| 25 | 1,518 |
| 50 | 1,843 |
| 75 | 2,168 |
| 99 | 2,480 |

Cumulative XP needed to reach selected levels from a fresh level-1 account:
| Target XP level | Total XP required | Minimum full-cap days |
|---:|---:|---:|
| 2 | 1,206 | 49 |
| 5 | 4,902 | 197 |
| 10 | 11,322 | 453 |
| 11 | 12,645 | 506 |
| 25 | 32,532 | 1,302 |
| 50 | 74,382 | 2,976 |
| 75 | 124,357 | 4,975 |
| 100 | 182,457 | 7,299 |

These values are calculated from the same server-owned formula in `20261213_novara_farming_xp_land_progression.sql`. Do not use the older 100 + 25 × L^1.5 proposal or its obsolete level totals. Any future curve change must update the SQL, UI, documentation and regression tests together.

### XP level gates land upgrades

XP level and land level are linked, but they are not the same balance:
- A player starts at XP level 1 and land level 1.
- Reaching XP level 2 makes the level-2 land upgrade eligible; it does not upgrade the land automatically.
- To buy land level N, the player must already have XP level N or higher and pay the configured NOVARA Token upgrade price.
- A player may earn XP levels ahead of their land level, but cannot skip land levels; each land upgrade is purchased sequentially.
- Land level can never exceed the player's XP level.
- If the player has enough XP but insufficient NOVARA Tokens, the upgrade remains locked until they earn/obtain sufficient tokens.
- Paying NOVARA Tokens never grants XP and cannot bypass the XP-level requirement.
- The server must re-check XP level, current land level, token balance, price configuration and upgrade eligibility in one atomic transaction before debiting tokens and advancing land.
- The UI must show both values separately (for example, "XP Level 12" and "Land Level 8") and clearly show the next land level's XP requirement and NOVARA Token price.

### XP integrity and anti-grind rules
- The server calculates XP and level-ups. Never accept client-supplied XP, level, task difficulty or reward values.
- Every action/order/chore has a unique idempotency key and can award XP only once.
- Apply per-action and daily XP caps where repeatable actions exist; use diminishing returns or daily limits for low-effort repeated actions.
- No XP for market buying/selling, self-trades, gifts, wallet transfers, referrals, token purchases, or merely opening/tapping the app.
- Do not allow players to pay NOVARA Tokens to skip XP requirements.
- Level unlocks are server-authoritative and must not grant inaccessible items or bypass resource/building prerequisites.
- Keep XP progression separate from NOVARA Token issuance; XP must never create tokens automatically.
- Show current XP, XP needed for the next level, progress bar, and the next unlocks clearly in the UI.
- If the XP configuration is missing or invalid, fail closed rather than granting default or client-provided XP.

## Daily login and weekly board

- A daily visit reward may provide small materials/XP and, only if budgeted, NOVARA Tokens.
- Use a seven-day weekly cycle with milestone rewards for completing a reasonable mix of chores and deliveries.
- Missed days should not delete a player's farm, land, inventory or permanent progress. Streak bonuses must be modest, transparent and included in the token cap.
- Weekly rewards must not be a hidden uncapped source of NOVARA Tokens.
- Server reset and eligibility are based on UTC, not the player's device clock.

## Farming and production activities

Roll out as unlockable gameplay systems, not all at once:
1. Crops: seed purchase, planting, watering, growth, harvest and crop inventory.
2. Gathering: trees/wood, rocks/stone and other original resources using tools.
3. Crafting: recipes, ingredients, production timers and workshop buildings.
4. Animals: acquire, feed, care for and collect animal products.
5. Buildings: unlock production stations and storage; buildings may enable new order types.
6. Land expansion: unlock additional plots/areas and new resource zones.
7. Seasonal events: limited-time crops, decorations and optional event chores with pre-budgeted rewards.

Each action must have server-side eligibility, cooldowns, resource consumption, timestamps, idempotency and rate limits.

## NOVARA Token economy and 45-day land recovery guarantee

NOVARA Token is the only in-game currency. Do not create Farm Coins, secondary points, or another spendable currency.

For each upgrade from level L to L+1:

`upgrade_cost = ceil(45 × destination_level_max_daily_net_farming_earnings)`

Maximum daily net farming earnings must include the maximum legitimate NOVARA Token rewards a player can obtain from all available daily systems at the destination level:
- delivery orders;
- daily chores;
- daily visit reward;
- weekly reward, amortized into a daily maximum only when calculating a conservative daily earning ceiling;
- any other recurring farming-task reward.

Subtract unavoidable NOVARA Token costs required to earn those rewards. Do not subtract optional spending. Use the maximum attainable combination, not an average player's earnings.

Exclude market transfers, item-sale proceeds, gifts, referrals, manual/promotional grants, retired multiplayer modes and other non-farming games, and wallet transfers from the farming-task earning calculation. Market trades move existing NOVARA Tokens between players and never mint tokens.

The server must maintain a versioned economy configuration with per-level task counts, reward amounts, caps, required costs and reset rules. The upgrade endpoint must calculate and verify the price from that configuration; never accept a price or daily-earnings value from the client. Round the cost upward.

**Do not activate land upgrades or claim a 45-day guarantee until every recurring token reward source has a hard server-enforced daily/weekly cap and automated tests prove the guarantee for all destination levels 2–100.** Missing, stale or invalid economy configuration must fail closed.

## Land progression

- 100 levels maximum in the initial design; level 1 starts with 16 plots.
- Five progression tiers: Starter Farm (1–10), Village Farm (11–25), Advanced Farm (26–50), Grand Estate (51–75), NOVARA Farming Kingdom (76–100).
- Store level requirements, plot counts, unlocks and upgrade costs in server-owned configuration.
- Land upgrades permanently debit NOVARA Tokens and atomically update the player's level and unlocked land. Never mint tokens on upgrade.
- Show exact cost, unlocks, and the minimum 45-day recovery explanation before confirmation.
- Market trading cannot be used to manipulate the recovery calculation.

## Current Staging implementation (2026-12-13)

- The first Delivery Board version generates 2 daily crop orders for XP Levels 1–10, 3 for 11–25, 4 for 26–50, 5 for 51–75, and 6 for 76–100. Orders reset at 00:00 UTC and are generated/stored server-side.
- The initial chore board tracks one plant, one water and one harvest action per UTC day. Each chore can be claimed once.
- Delivery claims atomically consume the requested harvested crop, mark the order complete and request its small XP reward through the shared 25 XP/day cap. Chore claims also use the same cap.
- The first version intentionally awards XP only, not NOVARA Tokens. Token rewards remain disabled until the full recurring reward budget and 45-day land-recovery calculations are approved and hard-capped.
- Delivery and chore state is server-authoritative. The Worker derives player identity from the signed Telegram session; the browser cannot choose another player ID, item amount, reward, or XP.
- Staging migration: `novara_farming_daily_delivery_chore_board`. The new RPCs are executable by `service_role` only; anonymous and authenticated roles are denied.
- This is a first functional slice, not the full planned NPC, multi-item, gathering, crafting, animal-product or building delivery system. Do not describe those future systems as live.

## Implementation and release gates

1. Finalize all recurring daily/weekly tasks and define the exact maximum rewards and required costs per farm level.
2. Implement delivery-board generation using the 2/3/4/5/6 order-count tiers, inventory reservation/consumption, completion claims, skip cooldowns, reset boundaries and idempotency.
3. Implement chore and daily/weekly reward ledgers with hard caps.
4. Implement the server-side XP curve, task XP values, level-up transaction, unlock table, XP caps and anti-replay protections.
5. Add resource gathering, crafting, animals and buildings in staged releases.
6. Add server-side land level configuration and atomic upgrade RPC.
7. Add automated tests for impossible orders, duplicate claims, parallel requests, replay, reset boundaries, daily token/XP cap bypass, market wash trading, XP curve boundaries and every level's 45-day recovery calculation.
8. Validate the complete flow on Staging with test accounts and rolled-back/cleaned test data.
9. Keep the Farming PR draft until CI and security checks pass. Do not merge, apply migrations to Production or deploy Production without explicit user approval.

## Current implementation status

The existing Farming prototype/backend has a 4x4 crop loop, basic seed purchase/plant/water/harvest, a NOVARA Token ledger and a player market for harvested crops. The server-side XP progression foundation includes 1 XP for planting/watering, 1–2 XP for harvest, an escalating level curve, and a shared 25 XP per UTC day cap across all XP sources. Land level is stored separately, and the server upgrade RPC requires the matching XP level plus NOVARA Token payment. The upgrade RPC intentionally remains unavailable until a versioned, server-enforced daily net farming reward cap is configured; no land prices are active yet. The UI/Worker integration is in the draft PR and still requires CI/build and end-to-end Staging testing. The full NPC delivery board, daily chores, login/weekly rewards, resource gathering, crafting, animals and buildings are not yet implemented. Do not represent these planned systems as live.

## Current token-reward activation boundary

The committed Staging daily-delivery and chore RPCs currently award XP only. They do not issue NOVARA Tokens. No daily farming-token reward schedule, per-source token cap, or weekly token budget is activated. The configured farming-task token issuance ceiling is therefore **0 NOVARA/day** until a separately reviewed, versioned server economy schedule is approved and implemented. This is intentional: never infer token amounts from the 2/3/4/5/6 delivery counts or from XP rewards.

The existing 45-day land-upgrade RPC remains fail-closed while destination-level maximum daily net token earnings are absent. A positive upgrade price cannot be calculated from an earning ceiling of zero. Do not activate land prices until every recurring farming token source has a hard server-side cap, unavoidable task costs are accounted for, and automated tests prove the 45-day minimum at every destination level 2–100. The unrelated NOVARA tap-mining allowance is not a Farming task reward and is excluded from this calculation.


## Season- and XP-aware crop delivery generation (2026-12-14)

The Staging delivery generator now selects only field crops whose server-defined unlock level is at or below the player's current XP level and whose crop-season list contains the current server season. The crop selection is deterministic per player, UTC task day and order number, so repeated board reads do not reroll tasks. Daily order counts remain 2/3/4/5/6 across the agreed XP bands. Existing unfinished orders that become invalid for the player's current level/season are replaced; completed orders are retained. If a valid crop pool is unexpectedly empty, the generator fails closed by not inventing an unavailable item.

The migration was applied to NOVARA-STAGING. A database matrix checked all 100 XP levels × 4 seasons × 6 order slots (2,400 cases): zero missing crop selections, zero locked crops, zero out-of-season crops and zero nondeterministic selections. The helper and board RPC are not executable by anon/authenticated; service_role can execute the board RPC. This is a crop-only order-generation improvement; gathered goods, animals, crafting and mixed multi-item orders remain future work.

## XP-tier delivery seed-input budgets — 2026-12-14

The Staging delivery selector now applies a maximum seed cost per order while retaining the player's XP unlock gate, the current server season, deterministic player/day/order selection, and the existing 2/3/4/5/6 daily order counts.

| XP level | Orders/day | Max seed cost/order | Max total seed input/day |
|---|---:|---:|---:|
| 1–10 | 2 | 0.20 NOVARA | 0.40 NOVARA |
| 11–25 | 3 | 0.30 NOVARA | 0.90 NOVARA |
| 26–50 | 4 | 0.50 NOVARA | 2.00 NOVARA |
| 51–75 | 5 | 0.75 NOVARA | 3.75 NOVARA |
| 76–100 | 6 | 1.00 NOVARA | 6.00 NOVARA |

Each new order requests exactly one harvested crop. An unfinished older order with a quantity other than one is replaced when the board is refreshed; completed orders remain immutable. The delivery-claim RPC independently rejects any stale multi-item order with `delivery_board_refresh_required`, so a direct claim cannot bypass the new budget while waiting for refresh. The selector only chooses a crop if it is unlocked, in-season and at or below that XP tier's seed-price ceiling. This can mean that an expensive newly unlocked crop does not appear in the delivery board; the crop remains available for normal farming and trading. **Seed prices and sale prices do not change with XP level.**

Staging simulation sampled five synthetic player IDs over all 100 levels and four seasons (2,000 boards / 8,800 orders). All orders were generated, and no sampled board exceeded its tier budget. This is a hard input-cost bound, not a NOVARA reward or earning promise. Deliveries continue to award XP only. Daily token reward schedules and land upgrade prices remain disabled pending the separate net-earnings and issuance-cap audit.
