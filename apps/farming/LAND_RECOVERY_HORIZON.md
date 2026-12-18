# NOVARA Farming — Fixed Land Price Model

## Decision

The 45-day minimum recovery rule is removed. Land prices are no longer calculated from any player's profit, loss, task rewards, inventory, or daily net earnings.

Every destination land level (2–100) has one server-owned fixed NOVARA price. Every player pays exactly the same price for the same destination level.

## Pricing contract

- Price key: destination land level.
- Price source: `novara_farm_land_economy_config.fixed_upgrade_cost`.
- The price is configured once per destination level and shared globally.
- Prices are NOVARA-only, positive, and rounded/stored to 8 decimal places.
- Price progression is intentionally very difficult: the approved 99-level schedule must rise steeply by level, not use a player-specific multiplier or discount.
- XP eligibility remains a separate mandatory gate. A player must reach XP Level N and own Land Level N−1 before purchasing Land Level N.
- Upgrades are sequential, permanent, server-authorized, idempotent, and atomic with the token debit.
- No player can buy XP, skip a land level, or obtain a personal price based on earnings.

## Activation safety

The migration adds the fixed-price column and updates both the progression response and purchase RPC to read the same configured price. It removes the reward-schedule foreign-key requirement from land pricing because land prices are no longer derived from daily reward schedules.

The migration inserts no price rows and activates no land configuration. Existing empty Staging configuration remains fail-closed until a separately reviewed fixed-price schedule is populated. Do not invent or activate prices without checking the complete 99-level cost curve against the intended long-term game economy and shared NOVARA pool.

## Verification

Regression tests require:
- both RPCs to read `fixed_upgrade_cost`;
- no 45-day or `max_daily_net_earnings` formula in the land price path;
- active price rows to have a positive fixed cost;
- no price rows or active configuration to be inserted by this migration.

No Production database/Worker, Mining, wallet, referral, Telegram webhook, or real player data is changed by this feature branch.
