# NOVARA Land Upgrade Economy

Status: Fixed-price Staging implementation proposed; land purchases remain fail-closed until the fixed 99-level price schedule is separately reviewed and populated. No Production changes.

## Player-facing rule

- The farm has 100 land levels; Level 1 starts with 16 plots.
- Every upgrade is paid only in NOVARA Tokens.
- The 45-day recovery rule is removed completely.
- Land prices are fixed by destination level. Every player pays the same price for the same land level, regardless of profit, loss, daily earnings, inventory, or market activity.
- Prices must rise steeply across levels. This is an intentionally very hard, long-term progression system.
- XP eligibility remains mandatory and separate from price: to purchase Land Level N, a player must have XP Level N or higher and currently own Land Level N−1.
- Upgrades are sequential; no skipping levels. Tokens cannot buy XP or bypass the XP gate.
- The server must check XP, current land level, configured fixed price, and token balance atomically with the debit and land update.
- A fixed price change must never retroactively alter an already completed upgrade.

## Server-owned price contract

Each destination level 2–100 has one row in `novara_farm_land_economy_config` with:
- `destination_land_level`: unique target level;
- `fixed_upgrade_cost`: one positive NOVARA amount shared by every player;
- `config_version`: immutable audit/version identifier;
- `active`: server-controlled activation flag.

The price must not depend on `max_daily_net_earnings`, `recovery_days`, task completion, player profit/loss, player inventory, or market history. The progression RPC and purchase RPC read the same `fixed_upgrade_cost` value. The client never supplies the price.

The migration removes the land config's reward-schedule dependency. Reward schedules remain separately governed by their own issuance and shared-pool protections; they are not a prerequisite for a fixed land price.

## Very-hard progression requirement

The 99-level schedule must be steeply increasing and reviewed as a whole before activation. Review the cumulative NOVARA required from Land Level 1 through 100, not just individual upgrade prices. Test early-, middle-, and late-game affordability, token balance edge cases, concurrent upgrades, replay, insufficient balance, and pool/accounting invariants.

No arbitrary price schedule is activated by this change. The current Staging land config is empty, so the upgrade RPC must continue to return `land_economy_not_configured` until all intended level prices have been reviewed and loaded.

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

## Verification limits

This branch changes the schema/RPC price source and UI contract only. It does not populate prices, activate land upgrades, change reward schedules, or deploy to Staging/Production. Staging migration dry-run and transactional tests are required before considering a Staging application. Production requires separate explicit approval.
