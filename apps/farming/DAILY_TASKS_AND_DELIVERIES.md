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

All rewards and order generation must be server-authoritative. Client clocks and browser-generated orders are never trusted.

## Daily delivery board

- One central board shows all available NPC requests, progress, required goods, reward breakdown and expiry/reset time.
- Each order requests a balanced combination of farm goods: crops, gathered materials, animal products, cooked/crafted goods, or tools/materials once those systems unlock.
- Early farms receive simple orders using only resources they can access. Later farm levels unlock additional original NPCs and more complex multi-item orders.
- Order difficulty and reward budgets scale by farm progression, but the server must never generate an order requiring an item the player cannot reasonably unlock or obtain.
- Completing an order atomically consumes the requested inventory, marks the order complete, and grants its configured XP/items/tokens once.
- The board must have a predictable daily reset at 00:00 UTC. Show a countdown in the UI; use server time for enforcement.
- Include a limited skip/reroll option with a cooldown (initial proposal: one order skip per 24 hours). A skipped order gives no reward and cannot be rerolled repeatedly to fish for high-value rewards.
- Prevent duplicate claims, concurrent double delivery, item duplication, self-trading exploits and replay attacks.

### Initial order count and unlock progression (proposal)

| Farm level | Daily delivery orders | Order scope |
|---|---:|---|
| 1–5 | 2 | Basic crops and simple gathered goods |
| 6–10 | 3 | More crop variety and basic crafted goods |
| 11–25 | 4 | Mixed crop, resource and animal-product orders |
| 26–50 | 5 | Advanced crafted goods and multi-step production |
| 51–75 | 6 | Larger mixed orders and rare farm resources |
| 76–100 | 6 | Endgame recipes and multi-stage orders |

The board count is a proposal for balancing, not a live feature. Daily token reward totals must be capped by the server's versioned economy configuration.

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

Exclude market transfers, item-sale proceeds, gifts, referrals, promotional/manual grants, Ludo/game rewards and wallet transfers from the farming-task earning calculation. Market trades move existing NOVARA Tokens between players and never mint tokens.

The server must maintain a versioned economy configuration with per-level task counts, reward amounts, caps, required costs and reset rules. The upgrade endpoint must calculate and verify the price from that configuration; never accept a price or daily-earnings value from the client. Round the cost upward.

**Do not activate land upgrades or claim a 45-day guarantee until every recurring token reward source has a hard server-enforced daily/weekly cap and automated tests prove the guarantee for all destination levels 2–100.** Missing, stale or invalid economy configuration must fail closed.

## Land progression

- 100 levels maximum in the initial release; level 1 starts with 16 plots.
- Five progression tiers: Starter Farm (1–10), Village Farm (11–25), Advanced Farm (26–50), Grand Estate (51–75), NOVARA Farming Kingdom (76–100).
- Store level requirements, plot counts, unlocks and upgrade costs in server-owned configuration.
- Land upgrades permanently debit NOVARA Tokens and atomically update the player's level and unlocked land. Never mint tokens on upgrade.
- Show exact cost, unlocks, and the minimum 45-day recovery explanation before confirmation.
- Market trading cannot be used to manipulate the recovery calculation.

## Implementation and release gates

1. Finalize all recurring daily/weekly tasks and define the exact maximum rewards and required costs per farm level.
2. Implement delivery-board generation, inventory reservation/consumption, completion claims, skip cooldowns, reset boundaries and idempotency.
3. Implement chore and daily/weekly reward ledgers with hard caps.
4. Add resource gathering, crafting, animals and buildings in staged releases.
5. Add server-side land level configuration and atomic upgrade RPC.
6. Add automated tests for impossible orders, duplicate claims, parallel requests, replay, reset boundaries, daily cap bypass, market wash trading and every level's 45-day recovery calculation.
7. Validate the complete flow on Staging with test accounts and rolled-back/cleaned test data.
8. Keep the Farming PR draft until CI and security checks pass. Do not merge, apply migrations to Production or deploy Production without explicit user approval.

## Current implementation status

This document is a design specification. The existing Farming prototype/backend currently has a 4x4 crop loop, basic seed purchase/plant/water/harvest, a NOVARA Token ledger and a player market for harvested crops. The full NPC delivery board, daily chores, login/weekly rewards, resource gathering, crafting, animals, buildings and land upgrade transactions are not yet implemented. Do not represent these planned systems as already live.
