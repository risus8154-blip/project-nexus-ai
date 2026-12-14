# NOVARA historical migration dependency map

This is a partial dependency map based on direct inspection of the named SQL files.
It is deliberately **not** an executable migration-order manifest.

## Verified prerequisites

| SQL file | Observed dependency / behavior | Clean-install implication |
|---|---|---|
| `novara_core_schema_preview.sql` | Creates core player, Telegram binding, points-ledger and challenge objects; it does not create `novara_token_ledger` or `novara_farms`. | Not a complete base schema. |
| `20261212_novara_hourly_mining_referrals_supply.sql` | References existing `novara_players` and Telegram bindings; creates the six-level referral/token-ledger and `novara_game_economy` structures; seeds the 10B supply / 3B game pool singleton. | Must follow a complete core identity/profile base. |
| `20261213_novara_farming_token_economy.sql` | Requires core player profile/age fields, Telegram bindings and `novara_token_ledger`; creates Farming economy objects and the base Farming action RPC. | Cannot be first on an empty database. |
| `20261213_novara_farming_xp_land_progression.sql` | Reads `pg_get_functiondef(public.novara_farm_action(...))` and replaces a specific existing harvest-XP assignment. | Requires the exact earlier Farming RPC definition. |
| `20261213_novara_farming_zz_fruit_patch.sql` | Adds the Fruit Patch objects and extends existing Farming RPC behavior. | Requires the Farming base schema/RPC. |
| `20261214_novara_farming_growth_time_plus_30_percent.sql` | Patches the existing Farming action growth-time CASE map and inserts six inactive fruit timing rows. | Requires the existing action RPC and fruit timing table. |
| `20261214_novara_farming_field_action_rate_limit.sql` | Adds the per-player rate-limit table and patches the existing Farming action RPC. | Requires `novara_farms` and the base action RPC. |
| `20261214_novara_farming_progression_xp_status_forward_fix.sql` | Replaces the deployed progression RPC to restore XP daily status fields. | Forward repair, not a base object migration. |

## Rules for the next migration-baseline pass

1. Keep the validated Staging-derived schema snapshot + ACL restore as the current reproducible baseline.
2. Apply `novara_runtime_seed.sql` only after that schema is present.
3. Preserve Mining, token-ledger, referral and wallet contracts; do not rebuild them from incomplete preview files.
4. Convert function-text replacement patches into complete `CREATE OR REPLACE FUNCTION` definitions in the canonical baseline.
5. Keep forward repair files separate from first-install schema creation.
6. Verify every static configuration table has an explicit seed-or-intentionally-empty decision.
7. Replay the new canonical baseline on disposable PostgreSQL 17 and compare catalog/security invariants before considering any Staging rollout.

Do not infer a full historical order from the table above. Unlisted files and their cross-dependencies still require review.
