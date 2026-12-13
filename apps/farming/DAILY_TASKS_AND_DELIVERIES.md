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

NOVARA uses a long-term level progression inspired by the general activity-based progression loop of farming games, but with original NOVARA values and balancing. XP comes from verified gameplay—not purchases or market transfers.

### XP sources
- Completing a delivery order: XP based on order difficulty and the number/rarity of required goods.
- Daily chores: XP based on Easy, Medium and Hard difficulty; Hard chores grant more XP.
- Planting, watering and harvesting: modest XP, with harvest XP based on crop grow time/difficulty rather than allowing rapid low-value crop spam to dominate.
- Gathering, crafting and animal care/products: XP only after those systems are unlocked, weighted by effort, resource cost and production time.
- Weekly milestones: a bounded XP bonus for completing a mix of activities.

### Escalating level requirement

For the first balancing pass, the XP required to move from current level L to L+1 is:

`XP_to_next_level = ceil(100 + 25 × L^1.5)`

Examples (rounded up):
| Current level | XP needed for next level |
|---:|---:|
| 1 | 125 |
| 5 | 380 |
| 10 | 891 |
| 25 | 3,225 |
| 50 | 8,939 |
| 75 | 16,338 |
| 99 | 24,726 |

This is a deliberately steep draft curve for playtesting, not a claim about Sunflower Land's exact formula. XP requirements rise at every level; high-level progression should take sustained play over many days/weeks, not a short burst. Tune the constants only through measured Staging playtests, with a versioned server-owned XP table/formula.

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

Exclude market transfers, item-sale proceeds, gifts, referrals, manual/promotional grants, Ludo/other games, and wallet transfers from the farming-task earning calculation. Market trades move existing NOVARA Tokens between players and never mint tokens.

The server must maintain a versioned economy configuration with per-level task counts, reward amounts, caps, required costs and reset rules. The upgrade endpoint must calculate and verify the price from that configuration; never accept a price or daily-earnings value from the client. Round the cost upward.

**Do not activate land upgrades or claim a 45-day guarantee until every recurring token reward source has a hard server-enforced daily/weekly cap and automated tests prove the guarantee for all destination levels 2–100.** Missing, stale or invalid economy configuration must fail closed.

## Land progression

- 100 levels maximum in the initial design; level 1 starts with 16 plots.
- Five progression tiers: Starter Farm (1–10), Village Farm (11–25), Advanced Farm (26–50), Grand Estate (51–75), NOVARA Farming Kingdom (76–100).
- Store level requirements, plot counts, unlocks and upgrade costs in server-owned configuration.
- Land upgrades permanently debit NOVARA Tokens and atomically update the player's level and unlocked land. Never mint tokens on upgrade.
- Show exact cost, unlocks, and the minimum 45-day recovery explanation before confirmation.
- Market trading cannot be used to manipulate the recovery calculation.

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

This document is a design specification. The existing Farming prototype/backend currently has a 4x4 crop loop, basic seed purchase/plant/water/harvest, a NOVARA Token ledger and a player market for harvested crops. The full NPC delivery board, daily chores, XP progression/level-up system, login/weekly rewards, resource gathering, crafting, animals, buildings and land upgrade transactions are not yet implemented. Do not represent these planned systems as already live.
