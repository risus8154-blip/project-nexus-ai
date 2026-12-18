# NOVARA Land Upgrade Economy

Status: Fixed global-price implementation and 99-level price curve proposed on the Staging feature branch. The price curve is versioned but **inactive**. No Staging or Production database has been changed by this proposal.

## Player-facing rule

- The farm has 100 land levels; Level 1 starts with 16 plots.
- Every upgrade is paid only in NOVARA Tokens.
- The 45-day and 90-day recovery rules are removed completely.
- Every destination level has one fixed NOVARA price. Every player pays exactly the same price for the same destination level, regardless of profit, loss, daily earnings, inventory, or market activity.
- The proposed curve increases by 8% at every level. This is intentionally very hard, long-term progression.
- XP eligibility remains mandatory and separate from price: to purchase Land Level N, a player must have XP Level N or higher and currently own Land Level N−1.
- Upgrades are sequential; no skipping levels. Tokens cannot buy XP or bypass the XP gate.
- The server checks XP, current land level, configured fixed price, and token balance atomically with the debit and land update.
- A fixed price change must never retroactively alter an already completed upgrade.

## Fixed 99-level price curve — version 1

Source of truth: `apps/farming/land-price-curve-v1.json`.

- Destination levels: 2–100 (99 upgrades).
- Level 2 price: 1.00000000 NOVARA.
- Growth: 8% per destination level.
- Formula: `round(1.08^(destination_land_level - 2), 8)`.
- Level 100 price: 1,885.94072046 NOVARA.
- Cumulative cost from Land Level 1 to Land Level 100: **25,447.69972616 NOVARA**.
- Prices are rounded to 8 decimal places and are identical for every player.

| Progression segment | Upgrade levels included | Segment cost (NOVARA) |
|---|---:|---:|
| Starter | 2–10 | 12.48755784 |
| Village | 11–25 | 54.27720138 |
| Advanced | 26–50 | 463.57797822 |
| Grand Estate | 51–75 | 3,174.80228524 |
| Farming Kingdom | 76–100 | 21,742.55470348 |
| **All upgrades** | **2–100** | **25,447.69972616** |

Selected individual prices:

| Destination land level | Fixed price (NOVARA) |
|---:|---:|
| 2 | 1.00000000 |
| 10 | 1.85093021 |
| 25 | 5.87146365 |
| 50 | 40.21057314 |
| 75 | 275.38111279 |
| 100 | 1,885.94072046 |

## Difficulty and affordability stress scenarios

These are arithmetic scenarios, not forecasts or promises of player earnings. They assume every token earned is saved and none is spent on seeds, tools, market purchases, or other game features.

| Assumed NOVARA saved per day | Time to accumulate full 25,447.69972616 NOVARA |
|---:|---:|
| 0.27/day | ~94,251 days / 258.2 years |
| 0.52/day | ~48,938 days / 134.0 years |
| 12/day | ~2,121 days / 5.8 years |

This is deliberately a very difficult curve. Actual progress depends on future game earning sources, player activity, trading, and spending. Mining rewards are not changed by this feature. The scenarios do not authorize or assume that Mining rewards can be spent on land.

## Server-owned price contract

Each destination level 2–100 has one row in `novara_farm_land_economy_config` with:
- `destination_land_level`: unique target level;
- `fixed_upgrade_cost`: one positive NOVARA amount shared globally;
- `config_version`: immutable audit/version identifier;
- `active`: server-controlled activation flag.

The price must not depend on `max_daily_net_earnings`, `recovery_days`, task completion, player profit/loss, player inventory, or market history. The progression RPC and purchase RPC read the same `fixed_upgrade_cost` value. The client never supplies the price.

Reward schedules remain separately governed by their own issuance and shared-pool protections; they are not a prerequisite for fixed land pricing.

## Activation and safety

- The migration changes the schema and server RPC price source but inserts no rows and activates no price.
- The JSON curve is a proposed, versioned schedule; it is not automatically loaded into the database.
- The Staging config was verified empty (0 rows, 0 active rows). Until a separately approved seed/activation operation is applied, upgrades remain fail-closed with `land_economy_not_configured`.
- Do not activate the curve without reviewing its long-run difficulty and confirming the desired NOVARA earning/spending sources.
- Production must remain untouched unless separately approved.

## Atomicity and security

- Lock the farm row and wallet ledger during an upgrade.
- Debit NOVARA exactly once and update the land level atomically.
- Reject missing, zero, negative, or inactive fixed prices.
- Prevent direct client writes, replay, concurrent double-upgrades, negative balances, and upgrades above Level 100.
- Keep XP and land level as separate values in the UI.
- Preserve Mining, the core wallet, referrals, and Production infrastructure.

## Progression tiers

- Levels 1–10: Starter Farm
- Levels 11–25: Village Farm
- Levels 26–50: Advanced Farm
- Levels 51–75: Grand Estate
- Levels 76–100: NOVARA Farming Kingdom

Plot counts and unlock milestones must remain server-controlled. Never trust plot counts, levels, prices, or rewards supplied by the browser.

## Verification

Automated tests verify all 99 levels exist exactly once, every price is positive and strictly increasing, the 8% progression is maintained, milestone and cumulative totals match, and the schedule remains inactive. The schema/RPC regression tests verify both server functions read the same fixed configured price and no recovery formula remains.

No real price rows have been inserted, no land price has been activated, no migration has been applied to Staging/Production, and no Production, Mining, wallet, referral, or Telegram webhook systems have been changed by this proposal.
