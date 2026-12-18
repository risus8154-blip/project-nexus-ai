# Configurable Land Recovery Horizon

The land upgrade charge must use an explicit, audited recovery horizon rather than a hard-coded 45-day assumption.

## Current implementation change

Migration `20261218_novara_farming_configurable_land_recovery_horizon.sql` adds `recovery_days` to `novara_farm_land_economy_config`:

- Default for newly created config rows: **90 days**.
- Allowed audited range: **45–3,650 days**.
- Land price: `ceil(recovery_days × max_daily_net_earnings)`.
- Both `novara_farm_upgrade_land` and `novara_farm_get_progression` use the same stored value.
- Progression output exposes `landUpgradeRecoveryDays` so the UI can explain the configured horizon.

The default is a schema default only. It does **not** activate any config row, reward schedule, sale cap, or land upgrade. The economy remains fail-closed until an independent, reproducible earning model is approved and the relevant config rows are populated with an audit version.

## Important

A 90-day default is a safe configurable starting point, not a certified price. Do not activate a land price until maximum daily net earnings have been independently verified across crop/season mixes, delivery sinks, action limits, inventory constraints, direct-sale caps, and the shared pool budget.
