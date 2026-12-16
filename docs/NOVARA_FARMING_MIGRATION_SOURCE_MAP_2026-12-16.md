# NOVARA Farming / Championship Migration Source Map — 2026-12-16

## Result

**49 / 49 Staging history entries mapped to distinct source bodies.**

A fresh read-only `list_migrations` query against NOVARA Staging (`hzritlnejleigokmrimy`) returned 49 Farming/Championship history rows. Each row below has one distinct SQL source body in the clean integration branch. The source map normalizes the three known `z`-prefixed source filenames to their Staging history names and explicitly distinguishes the two Animals versions.

This is a **source-provenance map only**. It does not claim that all 49 SQL bodies have been replayed together in dependency order on a clean database. No shared Staging or Production database was modified.

## Complete mapping

| Staging version | History name | Recovered source |
|---|---|---|
| `20261213042436` | `novara_farming_token_economy` | `supabase/changes/20261213_novara_farming_token_economy.sql` |
| `20261213042546` | `novara_farming_market_hardening` | `supabase/changes/20261213_novara_farming_market_hardening.sql` |
| `20261213045200` | `novara_farming_xp_land_progression` | `supabase/recovered/staging/20261213045200_novara_farming_xp_land_progression.sql` |
| `20261213045331` | `novara_farming_land_price_precision` | `supabase/changes/20261213_novara_farming_land_price_precision.sql` |
| `20261213051840` | `novara_farming_daily_xp_cap` | `supabase/changes/20261213_novara_farming_daily_xp_cap.sql` |
| `20261213054942` | `novara_farming_market_cancel_ui` | `supabase/changes/20261213_novara_farming_market_cancel_ui.sql` |
| `20261213055356` | `novara_farming_daily_delivery_chore_board` | `supabase/changes/20261213_novara_farming_daily_delivery_chore_board.sql` |
| `20261213055600` | `novara_farming_daily_board_xp_cap_guard` | `supabase/changes/20261213_novara_farming_daily_board_xp_cap_guard.sql` |
| `20261213055841` | `novara_farming_uniform_crop_growth` | `supabase/changes/20261213_novara_farming_uniform_crop_growth.sql` |
| `20261213060515` | `novara_farming_reference_crop_timing` | `supabase/changes/20261213_novara_farming_reference_crop_timing.sql` |
| `20261213060638` | `novara_farming_fixed_shop_sales` | `supabase/changes/20261213_novara_farming_fixed_shop_sales.sql` |
| `20261213061318` | `novara_farming_expanded_field_crops` | `supabase/changes/20261213_novara_farming_expanded_field_crops.sql` |
| `20261213061401` | `novara_farming_crop_unlock_levels` | `supabase/changes/20261213_novara_farming_crop_unlock_levels.sql` |
| `20261213061633` | `novara_farming_complete_field_catalogue` | `supabase/changes/20261213_novara_farming_complete_field_catalogue.sql` |
| `20261213062153` | `novara_farming_live_season_calendar` | `supabase/changes/20261213_novara_farming_live_season_calendar.sql` |
| `20261213064502` | `novara_farming_fruit_patch` | `supabase/changes/20261213_novara_farming_zz_fruit_patch.sql` |
| `20261213065935` | `novara_farming_gathering_crafting` | `supabase/recovered/staging/20261213065935_novara_farming_gathering_crafting.sql` |
| `20261213070153` | `novara_farming_gathering_xp_award_fix` | `supabase/changes/20261213_novara_farming_gathering_xp_award_fix.sql` |
| `20261213070539` | `novara_farming_animals` | `supabase/recovered/staging/20261213070539_novara_farming_animals.sql` |
| `20261213070716` | `novara_farming_animals` | `supabase/changes/20261213_novara_farming_animals.sql` |
| `20261213071017` | `novara_farming_chicken_feed` | `supabase/changes/20261213_novara_farming_chicken_feed.sql` |
| `20261213071405` | `novara_farming_breeding_barns` | `supabase/changes/20261213_novara_farming_breeding_barns.sql` |
| `20261213071527` | `novara_farming_breeding_ledger` | `supabase/changes/20261213_novara_farming_breeding_ledger.sql` |
| `20261213073105` | `novara_farming_animal_care_buildings` | `supabase/changes/20261213_novara_farming_animal_care_buildings.sql` |
| `20261214052344` | `novara_farming_cooking` | `supabase/changes/20261214_novara_farming_cooking.sql` |
| `20261214052346` | `novara_farming_fishing_service` | `supabase/changes/20261214_novara_farming_fishing_service.sql` |
| `20261214052408` | `novara_farming_fish_market` | `supabase/changes/20261214_novara_farming_fish_market.sql` |
| `20261214052504` | `novara_championship_ip_eligibility` | `supabase/changes/20261214_novara_championship_ip_eligibility.sql` |
| `20261214052556` | `novara_championship_first_completion` | `supabase/changes/20261214_novara_championship_z_first_completion.sql` |
| `20261214052559` | `novara_championship_late_eligibility_completion` | `supabase/changes/20261214_novara_championship_zz_late_eligibility_completion.sql` |
| `20261214062015` | `novara_farming_animal_health_utc` | `supabase/changes/20261214_novara_farming_animal_health_utc.sql` |
| `20261214062649` | `novara_farming_animal_treatment_health_cooldown` | `supabase/changes/20261214_novara_farming_animal_treatment_health_cooldown.sql` |
| `20261214063350` | `novara_farming_fk_performance_indexes` | `supabase/changes/20261214_novara_farming_fk_performance_indexes.sql` |
| `20261214063513` | `novara_farming_land_reward_schedule_link` | `supabase/changes/20261214_novara_farming_land_reward_schedule_link.sql` |
| `20261214063813` | `novara_farming_land_reward_schedule_index` | `supabase/changes/20261214_novara_farming_land_reward_schedule_index.sql` |
| `20261214064142` | `novara_farming_daily_token_reward_schema` | `supabase/changes/20261214_novara_farming_daily_token_reward_schema.sql` |
| `20261214070713` | `novara_farming_economy_verification_gate` | `supabase/changes/20261214_novara_farming_economy_verification_gate.sql` |
| `20261214071338` | `novara_farming_season_aware_delivery_board` | `supabase/recovered/staging/20261214071338_novara_farming_season_aware_delivery_board.sql` |
| `20261214074100` | `novara_farming_plant_xp_unlock_guard` | `supabase/changes/20261214_novara_farming_plant_xp_unlock_guard.sql` |
| `20261214075401` | `novara_farming_timing_sale_cap_guard` | `supabase/recovered/staging/20261214075401_novara_farming_timing_sale_cap_guard.sql` |
| `20261214080028` | `novara_farming_growth_time_plus_30_percent` | `supabase/changes/20261214_novara_farming_growth_time_plus_30_percent.sql` |
| `20261214080336` | `novara_farming_fruit_timing_guard_order` | `supabase/changes/20261214_novara_farming_fruit_timing_guard_order.sql` |
| `20261214081025` | `novara_farming_sale_ledger_classification` | `supabase/changes/20261214_novara_farming_sale_ledger_classification.sql` |
| `20261214082035` | `novara_farming_delivery_seed_budget` | `supabase/changes/20261214_novara_farming_delivery_seed_budget.sql` |
| `20261214082521` | `novara_farming_delivery_seed_budget_claim_guard` | `supabase/changes/20261214_novara_farming_delivery_seed_budget_claim_guard.sql` |
| `20261214083218` | `novara_farming_restore_20_year_xp_curve` | `supabase/changes/20261214_novara_farming_restore_20_year_xp_curve.sql` |
| `20261214083259` | `novara_farming_field_action_rate_limit` | `supabase/changes/20261214_novara_farming_field_action_rate_limit.sql` |
| `20261214101833` | `novara_farming_progression_xp_status_forward_fix` | `supabase/changes/20261214_novara_farming_progression_xp_status_forward_fix.sql` |
| `20261215171558` | `novara_farming_xp_cap_claim_completion` | `supabase/changes/20261215171558_novara_farming_xp_cap_claim_completion.sql` |

## Special provenance notes

- **Animals first version:** Staging version `20261213070539` maps to Git commit `580d577535fddba80815da4c12a9cf47f90e17a2` (2026-12-13 07:05:28 UTC), archived as `supabase/recovered/staging/20261213070539_novara_farming_animals.sql`.
- **Animals second version:** Staging version `20261213070716` maps to Git commit `5052c2025b753335a71bfc676f9b5cab872304db` (2026-12-13 07:07:08 UTC). Its blob `7adafe1b9924b56fb4fde22a24885c317dffb929` exactly matches the tracked `supabase/changes/20261213_novara_farming_animals.sql`.
- **XP-cap claim completion:** Staging version `20261215171558` was recovered verbatim from `supabase/bootstrap/novara_farming_xp_cap_claim_completion.sql` at `integration/novara-farming-main` commit `10abcd66d82de052ef8bbda06e362a6f4da4f4fa`. It is preserved in `supabase/changes/20261215171558_novara_farming_xp_cap_claim_completion.sql`.
- **Filename normalization:** `novara_farming_zz_fruit_patch`, `novara_championship_z_first_completion`, and `novara_championship_zz_late_eligibility_completion` map to Staging names without the ordering `z` prefix.
- `supabase/changes/20261214_novara_farming_daily_token_reward_claim.sql` is an additional tracked source helper with no separate Staging history row; its RPC exists on Staging. It is not counted among the 49 history mappings.

## Disposable replay result — PASS

The full 49-entry Farming/Championship sequence passed on disposable PostgreSQL 17.12 at integration commit `4b16e82cba65ad46f8771bf406abaf9be3dd5ff8` (GitHub Actions run 49698868011).

The test uses the current NOVARA core schema preview, Telegram-account and token-ledger prerequisites, then applies all 49 Staging Farming/Championship history entries in the exact order above. It also applies the extra daily-token reward helper (which has no separate Staging history row but whose RPC exists on Staging) as a post-history overlay. Final assertions verify exactly 27 `novara_farm%` tables, RLS enabled on all 27, and the required claim/XP and daily-reward RPCs.

This validates the Farming/Championship migration sequence from the stated disposable core baseline. It is **not** a replay of every non-Farming Staging migration, nor a deployment test. Shared Staging and Production remain untouched.

## Remaining validation

1. Compare the disposable final schema and grants against the read-only Staging schema snapshot, especially the service_role structural privileges on `novara_wallet_balance_adjustments`.
2. Prepare a separate forward-only Staging privilege remediation migration and its disposable test; do not apply it without approval.
3. Reconcile Production schema before any future deployment; Production currently has no Farming schema in the connected project.
4. Keep shared Staging and Production untouched until a separate explicit approval.


- **XP/land progression historical body:** Staging version `20261213045200` maps to commit `000efb8795458d0874277af6d3820d755245db53` (2026-12-13 04:51:49 UTC), archived at `supabase/recovered/staging/20261213045200_novara_farming_xp_land_progression.sql`. The later current file was modified on 2026-12-14 to route plant/water XP through the daily cap and is not the original body expected by the next Staging migration.


- **Gathering/crafting historical body:** Staging version `20261213065935` maps to commit `629d30189910ff606992f57be4823cf84144595c` (2026-12-13 06:58:24 UTC), archived at `supabase/recovered/staging/20261213065935_novara_farming_gathering_crafting.sql`. The later current file was modified on 2026-12-13 07:01:44 to report the actual XP award; the separate Staging migration `20261213070153_novara_farming_gathering_xp_award_fix` performs that change. The original version is required for historical replay.


- **Timing/sale-cap historical body:** Staging version `20261214075401` maps to commit `56cbe240a24ea53274c683a7cfd334e922e8c1cc` (2026-12-14 07:53:35 UTC), archived at `supabase/recovered/staging/20261214075401_novara_farming_timing_sale_cap_guard.sql`. The current tracked file was subsequently changed on 2026-12-14 at 10:04:43 to count `farm_shop_sale` directly; the Staging-era version intentionally used `farm_market_sale`, which the later `sale_ledger_classification` migration renames in both locations.


- **Season-aware delivery board historical body:** Staging version `20261214071338` maps to commit `aadcb6b3f28c691638be51da8f28f1822d8931e0` (2026-12-14 07:13:14 UTC), archived at `supabase/recovered/staging/20261214071338_novara_farming_season_aware_delivery_board.sql`. The current tracked file was changed on 2026-12-15 to preserve later delivery seed budgets; that later patch is outside this original history row.


Latest rerun on the current integration head `83622ff603e8a8f195f6df1be6cc9e9982d34d96` also passed: GitHub Actions run `49699804677`. The run includes the exact 49-entry history order, the historical source archives, and the extra daily-token reward helper.
