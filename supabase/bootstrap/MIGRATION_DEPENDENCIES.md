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


## Staging migration-history reconciliation (read-only, 2026-12-15)

A fresh read-only comparison of the tracked directory and the Primary-linked NOVARA Staging migration history found:

- 61 tracked SQL files in `supabase/changes/`.
- 72 applied migration-history rows, representing 70 distinct names.
- Duplicate history names: `novara_telegram_audit_events` (2 rows) and `novara_farming_animals` (2 rows).
- The following names differ between repository filenames and history, and must be treated as explicit aliases rather than inferred execution order:

| Tracked SQL file | Staging history name | Reconciliation note |
|---|---|---|
| `novara_core_schema_preview.sql` | `novara_staging_core_schema` | Related core-schema preview; preview remains partial and is not a full baseline. |
| `novara_audit_schema.sql` | `novara_staging_audit_schema` | Name differs; compare contents before treating as equivalent. |
| `20261213_novara_farming_zz_fruit_patch.sql` | `novara_farming_fruit_patch` | Suffix differs; history row exists. |
| `20261214_novara_championship_z_first_completion.sql` | `novara_championship_first_completion` | Suffix differs; history row exists. |
| `20261214_novara_championship_zz_late_eligibility_completion.sql` | `novara_championship_late_eligibility_completion` | Suffix differs; history row exists. |

History-only names with no exact tracked filename include `novara_hourly_mining_referrals_supply_safe`, `retired multiplayer timeout history entry`, and `novara_farming_crop_unlock_levels`. The original timeout source remains unavailable. Its historical objects were retired by the earlier Staging cleanup; the current forward migration additionally reconciles signed player-balance adjustments into the neutral wallet-adjustment ledger before dropping the retired namespace. The old history row remains provenance only.

The tracked file `20261214_novara_farming_daily_token_reward_claim.sql` has no exact matching history name. Read-only catalog checks confirmed that Staging contains `novara_farm_daily_token_claims`, `novara_farm_claim_daily_token_reward(bigint,uuid)`, and `novara_farm_get_progression(bigint)`; the claim table has RLS enabled. The deployed claim RPC contains the expected daily-chore, delivery-quota, pool-exhaustion and claim-table guards, and the progression RPC exposes the expected daily-reward and land-upgrade status fields. Therefore this is a **migration-history provenance gap**, not evidence that the objects are absent or that the file should be blindly applied. Full function-body and table-constraint equivalence still needs a direct normalized comparison before deciding how to represent it in future migrations.

A fresh read-only security catalog audit also found 39 public tables, all with RLS enabled, and 37 public `SECURITY DEFINER` functions; all 37 had an empty `search_path` and none were executable by `anon` or `authenticated`.

The strengthened clean-restore test now enforces those SECURITY DEFINER invariants for every public function, in addition to the existing table-RLS, Farming RPC, ACL, clean-data and runtime-seed assertions. It passed against a fresh PostgreSQL 17 restore in workflow run [49425218550](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49425218550). The parallel Staging schema export audit also passed its restore and live catalog checks in run [49425218525](https://github.com/risus8154-blip/project-nexus-ai/actions/runs/49425218525).


## Daily reward migration source verification (read-only, 2026-12-15)

A deeper comparison was performed between the tracked daily-reward SQL and the Primary-linked Staging catalog:

| Tracked SQL | Staging history version/name | Verification |
|---|---|---|
| `20261214_novara_farming_land_reward_schedule_link.sql` | `20261214063513 / novara_farming_land_reward_schedule_link` | Schedule registry, active-schedule uniqueness, RLS and land-config FK/check present. |
| `20261214_novara_farming_land_reward_schedule_index.sql` | `20261214063813 / novara_farming_land_reward_schedule_index` | Index migration recorded. |
| `20261214_novara_farming_daily_token_reward_schema.sql` | `20261214064142 / novara_farming_daily_token_reward_schema` | Claim table primary key, action UUID unique index, schedule index, checks, foreign keys and RLS match the tracked schema. Reward-level columns and positive-amount check are present. |
| `20261214_novara_farming_economy_verification_gate.sql` | `20261214070713 / novara_farming_economy_verification_gate` | `economy_verified`, `economy_audit_version` and the activation guard check are present. |
| `20261214_novara_farming_sale_ledger_classification.sql` | `20261214081025 / novara_farming_sale_ledger_classification` | Ledger event check includes `farm_shop_sale`; deployed `novara_farm_sell_crop(bigint,text,integer,uuid)` has exactly two `farm_shop_sale` references and no `farm_market_sale` reference. |
| `20261214_novara_farming_progression_xp_status_forward_fix.sql` | `20261214101833 / novara_farming_progression_xp_status_forward_fix` | Deployed `novara_farm_get_progression(bigint)` function body matches this forward-fix source after whitespace normalization. |

The deployed body of `novara_farm_claim_daily_token_reward(bigint,uuid)` also matches `20261214_novara_farming_daily_token_reward_claim.sql` exactly after whitespace normalization. Its eligibility checks, UTC-day idempotency, three-chore requirement, level-band delivery quota, active-schedule requirement, shared game-pool reservation and Farming token-ledger write are present. Its function ACL is service-role-only, with no execute for `anon` or `authenticated`.

**Outstanding provenance gap:** `20261214_novara_farming_daily_token_reward_claim.sql` has no matching row in the Staging migration history, even though its exact RPC body is deployed. The schema migration is recorded, but this RPC file is not. Do not re-run the file against Staging and do not invent a historical migration row. Preserve the evidence and resolve the missing migration-history provenance through a separately reviewed forward-only migration-ledger repair plan, if needed.

The daily reward schedule table currently has **zero rows**, zero active schedules, and the land economy configuration has zero active rows. The claim table has RLS enabled and no direct table privileges for `PUBLIC`, `anon`, `authenticated` or `service_role`; the claim RPC is callable by `service_role` only. No reward schedule or land pricing was activated during this audit.


## Remaining history-only migrations and source gaps

The read-only history comparison also found three applied Staging names with no exact tracked SQL file:

| Staging version/name | Tracked source status | What can be established |
|---|---|---|
| `20261212075525 / novara_hourly_mining_referrals_supply_safe` | No matching file | The tracked base `20261212_novara_hourly_mining_referrals_supply.sql` is not equivalent to current Staging definitions for `novara_bind_telegram_account(bigint,text)` and `novara_claim_mining(bigint,uuid)`. Current bind logic includes a global referral-graph advisory lock and ancestor-depth/cycle guard; current mining claim enforces the adult profile, locks the game-economy row before pool reservation, and rejects insufficient remaining pool. Preserve these deployed definitions; the missing safe-migration source must be recovered from version control/history or reconstructed as a reviewed forward-only document, not inferred by replaying the base file. |
| `20261212174004 / retired multiplayer timeout history entry` | No matching file | Original source remains unrecovered. The prior Staging cleanup removed the game objects; the new forward migration preserves net historical balance adjustments in the neutral wallet-adjustment ledger before dropping any remaining objects. Keep the old history row for provenance only. |
| `20261213061401 / novara_farming_crop_unlock_levels` | Recovered from Git history | Original source was recovered from commit `e7417033de5dd7816337ef0f17873bd87ceee169` (source blob `8c5ae484aabafc75c71a80803495c212ae599d74`) and archived at `docs/migration-history-archive/20261213_novara_farming_crop_unlock_levels.sql`. It is an archival reference only, not part of the clean-install replay path. Later tracked `complete_field_catalogue` and `plant_xp_unlock_guard` migrations extend/guard its crop-level behavior. |

A fourth provenance gap remains: `20261214_novara_farming_daily_token_reward_claim.sql` has an exact deployed RPC-body match but no applied-history row. This source must not be re-applied to the live Staging database merely to make the history look complete.

The remaining unresolved source gap is `novara_hourly_mining_referrals_supply_safe`; the daily token reward claim file also still has no applied-history row despite an exact deployed RPC-body match. The unrecovered timeout history entry is retired; the prior Staging catalog and clean-install schema snapshot contain no retired-game objects. The crop unlock source is now recovered and preserved in the archive. These remaining gaps mean a full historical migration replay still cannot be certified. The verified schema snapshot is the supported clean-install baseline and excludes all retired multiplayer game objects. Historical SQL files and migration history are evidence to reconcile, not an ordered executable replay bundle.

## Rules for the next migration-baseline pass

1. Keep the validated Staging-derived schema snapshot + ACL restore as the current reproducible baseline.
2. Apply `novara_runtime_seed.sql` only after that schema is present.
3. Preserve Mining, token-ledger, referral and wallet contracts; do not rebuild them from incomplete preview files.
4. Convert function-text replacement patches into complete `CREATE OR REPLACE FUNCTION` definitions in the canonical baseline.
5. Keep forward repair files separate from first-install schema creation.
6. Verify every static configuration table has an explicit seed-or-intentionally-empty decision.
7. Replay the new canonical baseline on disposable PostgreSQL 17 and compare catalog/security invariants before considering any Staging rollout.

Do not infer a full historical order from the table above. Unlisted files and their cross-dependencies still require review.
