# NOVARA Land Upgrade Economy

Status: Staging implementation foundation added; land purchases remain disabled. The XP gate, separate land-level field, server-only upgrade RPC, locked economy-config table, shared 25 XP per UTC day cap, and reward-schedule version registry exist in Staging. Land configs now require a foreign-key link to a schedule version, and both progression display and purchase RPC require that exact schedule version to be active and within its validity window. The schedule registry and active land config remain empty; the aggregate daily NOVARA reward claim RPC is implemented in Staging but its schedule is inactive. Production has not been changed.

## Player-facing rule

- The farm has 100 land levels; level 1 starts with 16 plots.
- Level 100 is the initial maximum. Future special expansions may be designed separately.
- Land expansion is a long-term progression system, not a frequent purchase.
- Every upgrade is paid only in NOVARA Tokens. Do not introduce Farm Coins or another currency.
- The upgrade price must provide a **minimum 45-day recovery period**, with the configured period allowed to be longer (the schema default for future rows is 90 days) for a player who completes every available daily farming task, using the maximum legitimate net token earnings available at the destination level.
- Upgrades are permanent. The UI must show the next level, newly unlocked plots/area, exact price, and the configured recovery-period explanation before the player confirms.

## Mandatory price formula

For an upgrade from level L to L+1:

`upgrade_cost = ceil(recovery_days * destination_level_max_daily_net_earnings)`

The daily-net value must be calculated from the maximum server-authorized daily farming-task rewards at level L+1, minus unavoidable token costs needed to complete those tasks (for example, required seed purchases). It must be a server-owned, versioned economy configuration, never a client-supplied number.

The recovery estimate shown to players is:

`recovery_days = upgrade_cost / destination_level_max_daily_net_earnings`

The release rule rejects an upgrade if the configured daily-net value or recovery horizon is missing, zero, stale, outside the allowed 45–3,650 day range, or not tied to an active reward configuration. The server config stores the selected `recovery_days`; it is not a client-controlled input. The Staging schema now requires `reward_schedule_version` on every active land config and uses a foreign key to the server-only `novara_farm_daily_reward_schedules` registry. Both `novara_farm_get_progression` and `novara_farm_upgrade_land` join the exact version and require it to be active, already within `valid_from`, and not past `valid_until`. This closes the stale/version-link gap at the land-config boundary. However, the registry is deliberately empty because the actual daily token reward issuance RPCs, caps, and idempotency are not yet implemented. A registry row must not be activated until those reward controls are live and tested. No land config or prices are active, so upgrades remain fail-closed. Round prices upward; never round down. A price/configuration change must not retroactively change a player's already completed upgrade.

## What counts as daily net farming earnings

Count only recurring, server-authorized farming gameplay rewards that can be earned within the daily limits, minus required costs to earn them.

Do not count:
- NOVARA Tokens transferred through player-to-player market trades;
- gifts, referrals, manual adjustments, promotional grants, or one-off bonuses;
- tokens moved between wallets or ledgers;
- Points or rewards from retired multiplayer modes or other NOVARA games.

Market trades transfer existing NOVARA Tokens and must not mint tokens. Sale proceeds are excluded from the 45-day farming-task recovery calculation so players cannot manipulate the land price through wash trading or self-trading.

## XP eligibility gate

A land level is never granted automatically when XP increases. The player's XP level is the prerequisite for purchasing the matching land level:
- Start: XP level 1, land level 1.
- To purchase land level N, the player must have reached XP level N or higher, currently own land level N-1, and pay the full NOVARA Token price.
- Land upgrades are sequential; no skipping levels.
- XP may be ahead of land if the player chooses to save tokens, but land must never exceed XP level.
- Token payment cannot buy XP or bypass the XP requirement.
- Check XP level, land level, token balance and active price configuration atomically in the same server transaction as the token debit and land update.
- Display XP level and land level as separate values so players understand why a purchase is or is not available.

## Required implementation dependencies

The existing Farming prototype still does not have a complete, enforced daily token reward schedule and token issuance cap. XP has a separate shared 25 XP per UTC day cap. Therefore its true maximum daily net farming earnings are not yet defined. The Staging schema now contains a server-only configuration table and the upgrade RPC fails closed when no active destination-level earning cap exists. **Do not add a price, activate upgrades, or claim the 45-day guarantee until the daily reward schedule and caps are implemented and tested.**

Before enabling upgrades:
1. Define every daily task, its reward, eligibility, reset boundary, and per-player daily cap. Delivery counts must follow the agreed progression: levels 1–10 = 2/day; 11–25 = 3/day; 26–50 = 4/day; 51–75 = 5/day; 76–100 = 6/day.
2. Enforce task completion and reward issuance atomically on the server with idempotency.
3. Calculate the maximum daily net earnings for each destination land level from that versioned task configuration.
4. Add the 100-level land progression table, plot/area unlock schedule, and server-only upgrade transaction.
5. Lock the farm row and wallet ledger during an upgrade; debit NOVARA Tokens exactly once and update the level/plots atomically.
6. Prevent direct client writes, replay, concurrent double-upgrades, negative balances, and upgrades above level 100.
7. Add tests proving every configured upgrade uses its configured recovery horizon (at least 45 days), including rounding boundaries, zero/missing config, concurrent requests, duplicate action IDs, and insufficient balance.
8. Run staging migration and transactional tests. Do not apply to Production or deploy the Worker without the user's explicit production approval.

## Progression presentation

Use these five visual tiers while keeping individual levels 1–100:
- Levels 1–10: Starter Farm
- Levels 11–25: Village Farm
- Levels 26–50: Advanced Farm
- Levels 51–75: Grand Estate
- Levels 76–100: NOVARA Farming Kingdom

Character/farm XP progression is defined separately in `DAILY_TASKS_AND_DELIVERIES.md`. It uses an escalating server-authoritative XP curve and is intentionally separate from token earnings. Never let NOVARA Token purchases or market trades buy or grant XP.

The plot counts and unlock milestones must be stored in server-controlled level configuration. Do not trust plot counts, level numbers, prices, or rewards supplied by the browser.


## Reward schedule foreign-key integrity and indexing (Staging)

- Active land-economy rows must reference a version in the server-only daily reward schedule registry.
- Both the progression display and upgrade purchase RPC require that exact schedule to be active and inside its UTC-independent timestamp validity window.
- The reward-schedule foreign key has a partial B-tree index on `reward_schedule_version` for non-null values. The staging Performance Advisor no longer reports any unindexed foreign keys after this addition.
- Staging constraint probes verified that an active land config without a schedule version is rejected and that a non-existent schedule version is rejected by the foreign key. Probe rows were rolled back; no prices or reward schedules were activated.
- Performance Advisor may still report these new indexes as unused because the staging database has no representative workload yet. That is not evidence the indexes are unnecessary; validate with production-like query plans/load before pruning.


## Historical fixed-board input-cost audit (superseded 2026-12-14)

The fixed sunflower/wheat/potato/carrot/tomato board described below was the pre-redesign implementation. Its exact figures are retained as historical evidence only. The active Staging generator now uses XP- and season-filtered field crops; see the updated audit below.

The current daily board generator and server purchase functions were compared directly. This is a blocker for land pricing:

- Delivery items are generated in a fixed sequence: sunflower, wheat, potato, carrot, tomato, sunflower. Quantity is `1 + mod(order_no + XP_level, 2)`.
- Crop seed prices in the server RPC are: sunflower 0.01, wheat 5.00, potato 0.10, carrot 0.50 NOVARA per seed.
- Wheat requires XP level 5. The level 1–4 daily board nevertheless requests wheat, so those players cannot self-produce the required order item.
- Carrot requires XP level 2 but is only plantable in Spring/Autumn. It is still requested by every level-26+ board.
- Tomato is a fruit crop, requires XP level 13, costs 5 NOVARA per seed and yields 3–5 harvests per planted seed. It is requested by level-51+ boards. Tomato is only available in Spring/Autumn.
- The board generator does not filter delivery items by XP unlock or current season. A player might still complete an order from saved inventory or another player's market, but that is not a reliable daily self-production path.

### Illustrative minimum seed-input cost per generated board

Assumptions: all delivery items are self-produced; one seed produces one standard crop; tomato seed cost is amortized over its server-defined 3–5 harvests; chore actions are performed while growing one of the delivery crops, so no extra chore-only seed is added. These figures exclude tools, buildings, market purchases, and other opportunity costs.

| XP level band | Odd XP level: input cost | Even XP level: input cost | Daily token ceiling |
|---|---:|---:|---:|
| 1–10 | 10.01* | 5.02* | 0.11 |
| 11–25 | 10.11 | 5.22 | 0.15 |
| 26–50 | 11.11 | 5.72 | 0.19 |
| 51–75 | 12.11–12.78 | 7.72–9.05 | 0.23 |
| 76–100 | 12.13–12.80 | 7.73–9.06 | 0.27 |

* Levels 1–4 cannot actually produce the wheat order because wheat unlocks at level 5. The numeric seed-cost illustration is for the same board pattern once wheat is unlocked.

Even before other costs, the task reward ceiling is far below the required crop-seed input cost. The net task result is negative across the displayed level bands under this self-production model. The reward schedule therefore cannot be treated as positive daily net earnings, and gross reward × 45 is not a valid land price.

Season constraints make this worse: carrot and tomato are Spring/Autumn-only, while the board continues to request them during Summer/Winter. Current Staging season is Summer, so carrot and tomato cannot be planted from seed through their normal server actions today.

### Safety gate added

A Staging migration adds `economy_verified` and `economy_audit_version` to the schedule registry. The database now rejects setting a schedule to active unless a named economy audit has been marked verified. This gate is intentionally false for all current rows. It prevents accidental schedule activation and, because land config references the same active schedule, prevents land upgrades from being configured against an unaudited reward schedule.

**Decision:** no level 2–100 land prices are generated or activated. Before pricing, the daily board must be redesigned to generate only level-unlocked, in-season tasks, and the token reward/input-cost balance must be recalculated. The resulting per-level net must be positive and server-verifiable; otherwise the 45-day recovery formula has no valid positive input. No arbitrary reward increases or seed-price changes were made.


## Delivery-board eligibility correction (Staging, 2026-12-14)

The daily delivery generator was changed to choose only crops that are both unlocked at the player's XP level and plantable in the current server season. Selection is deterministic by player, UTC task day and order number. Unfinished stale/ineligible orders are replaced on board refresh; completed orders remain unchanged. A 2,400-case Staging matrix (levels 1–100, four seasons, six order positions) reported zero locked-crop, out-of-season, missing-selection or nondeterminism failures. This removes the prior impossible-order defect but does not make the current token reward schedule economically viable: seed/input costs and reward caps still require a separate audited balance before activation.


## Updated season-aware delivery input-cost sample (Staging, 2026-12-14)

After deploying the XP/season-aware crop selector, a fresh sample was calculated from the actual database helper across all 100 XP levels and four seasons, using one synthetic player ID and one UTC task date. Only the configured number of orders per level band was included; quantities followed the current server formula. Seed prices were read from the active server crop-price map. These are a deterministic sample, not a proven global maximum across all possible player IDs and dates, because the order selector intentionally varies with player/day identity.

| XP band | Sampled daily seed input min | Sampled daily seed input max | Sampled daily seed input average | Proposed gross daily reward ceiling |
|---|---:|---:|---:|---:|
| 1–10 | 0.03 | 21.00 | 6.7265 | 0.11 |
| 11–25 | 3.15 | 23.00 | 14.9947 | 0.15 |
| 26–50 | 9.02 | 26.20 | 20.4978 | 0.19 |
| 51–75 | 19.20 | 38.00 | 26.6397 | 0.23 |
| 76–100 | 23.20 | 43.51 | 34.5378 | 0.27 |

Even the lowest sampled seed-input cost in each XP band exceeds its entire proposed gross daily token reward ceiling. This excludes watering/tool costs and assumes all delivery items are grown by the player; it also excludes market purchases and sale proceeds from the recovery calculation. The sample is sufficient to show that the current reward proposal is not a positive-net self-production economy, but it is not a sufficient global audit to publish maximum net earnings or land prices.

**Decision unchanged:** keep the reward schedule and all land prices inactive. Next balance work must reduce required recurring inputs, redesign the reward/task relationship, or explicitly treat delivery tasks as optional inventory sinks rather than claim a positive net return. Do not silently increase token rewards or change crop prices without a separately reviewed economy proposal.


## Seed pricing and unlock audit (2026-12-14)

- Seed prices are fixed per crop and identical for every player. XP level controls whether a crop is unlocked; it does not multiply or increase the price of an already-unlocked seed.
- The current client crop catalogue and Staging `novara_farm_action` seed-purchase price map match for all 23 field crops. Existing values were not changed in this audit.
- Seed purchase already checks the server-derived XP level and returns `crop_locked` with the required level when a crop is locked.
- A separate server-side planting guard now repeats the XP unlock check. This is required because seeds can also enter a player's inventory through player-to-player market purchases; market acquisition must not bypass level progression.
- The planting guard changes no seed prices, XP curve, or season rules. It preserves server-authoritative validation and returns the same `crop_locked` response for a locked crop.
- Staging migration: `20261214_novara_farming_plant_xp_unlock_guard.sql`. Apply and verify on Staging before treating the guard as deployed. Production remains untouched.
