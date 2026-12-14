# NOVARA Land Upgrade Economy

Status: Staging implementation foundation added; land purchases remain disabled. The XP gate, separate land-level field, server-only upgrade RPC, locked economy-config table, shared 25 XP per UTC day cap, and reward-schedule version registry exist in Staging. Land configs now require a foreign-key link to a schedule version, and both progression display and purchase RPC require that exact schedule version to be active and within its validity window. The schedule registry and active land config remain empty; daily NOVARA reward issuance is not yet implemented. Production has not been changed.

## Player-facing rule

- The farm has 100 land levels; level 1 starts with 16 plots.
- Level 100 is the initial maximum. Future special expansions may be designed separately.
- Land expansion is a long-term progression system, not a frequent purchase.
- Every upgrade is paid only in NOVARA Tokens. Do not introduce Farm Coins or another currency.
- The upgrade price must provide a **minimum 45-day recovery period** for a player who completes every available daily farming task, using the maximum legitimate net token earnings available at the destination level.
- Upgrades are permanent. The UI must show the next level, newly unlocked plots/area, exact price, and the 45-day recovery explanation before the player confirms.

## Mandatory price formula

For an upgrade from level L to L+1:

`upgrade_cost = ceil(45 * destination_level_max_daily_net_earnings)`

The daily-net value must be calculated from the maximum server-authorized daily farming-task rewards at level L+1, minus unavoidable token costs needed to complete those tasks (for example, required seed purchases). It must be a server-owned, versioned economy configuration, never a client-supplied number.

The recovery estimate shown to players is:

`recovery_days = upgrade_cost / destination_level_max_daily_net_earnings`

The release rule rejects an upgrade if the configured daily-net value is missing, zero, stale, or not tied to an active reward configuration. The Staging schema now requires `reward_schedule_version` on every active land config and uses a foreign key to the server-only `novara_farm_daily_reward_schedules` registry. Both `novara_farm_get_progression` and `novara_farm_upgrade_land` join the exact version and require it to be active, already within `valid_from`, and not past `valid_until`. This closes the stale/version-link gap at the land-config boundary. However, the registry is deliberately empty because the actual daily token reward issuance RPCs, caps, and idempotency are not yet implemented. A registry row must not be activated until those reward controls are live and tested. No land config or prices are active, so upgrades remain fail-closed. Round prices upward; never round down. A price/configuration change must not retroactively change a player's already completed upgrade.

## What counts as daily net farming earnings

Count only recurring, server-authorized farming gameplay rewards that can be earned within the daily limits, minus required costs to earn them.

Do not count:
- NOVARA Tokens transferred through player-to-player market trades;
- gifts, referrals, manual adjustments, promotional grants, or one-off bonuses;
- tokens moved between wallets or ledgers;
- Ludo points or rewards from other NOVARA games.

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
7. Add tests proving every configured upgrade has `recovery_days >= 45`, including rounding boundaries, zero/missing config, concurrent requests, duplicate action IDs, and insufficient balance.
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
