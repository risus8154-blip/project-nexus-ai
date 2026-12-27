#!/usr/bin/env bash
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
ROOT="${GITHUB_WORKSPACE:-$(pwd)}"
SQL="$ROOT/supabase/changes"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_admin') THEN CREATE ROLE supabase_admin NOLOGIN; END IF;
END
$roles$;
CREATE EXTENSION IF NOT EXISTS pgcrypto;
SQL

# Minimal current-main core baseline plus the Staging Telegram-account and token-ledger prerequisites.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SQL/novara_core_schema_preview.sql"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SQL/novara_telegram_account_only.sql"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SQL/20261212_novara_hourly_mining_referrals_supply.sql"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SQL/20261212_novara_token_ledger_source_index.sql"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SQL/20261212_novara_adult_profile_referral_join.sql"

# Exact Staging Farming/Championship history order from list_migrations.
migrations=(
  "$SQL/20261213_novara_farming_token_economy.sql"
  "$SQL/20261213_novara_farming_market_hardening.sql"
  "$ROOT/supabase/recovered/staging/20261213045200_novara_farming_xp_land_progression.sql"
  "$SQL/20261213_novara_farming_land_price_precision.sql"
  "$SQL/20261213_novara_farming_daily_xp_cap.sql"
  "$SQL/20261213_novara_farming_market_cancel_ui.sql"
  "$SQL/20261213_novara_farming_daily_delivery_chore_board.sql"
  "$SQL/20261213_novara_farming_daily_board_xp_cap_guard.sql"
  "$SQL/20261213_novara_farming_uniform_crop_growth.sql"
  "$SQL/20261213_novara_farming_reference_crop_timing.sql"
  "$SQL/20261213_novara_farming_fixed_shop_sales.sql"
  "$SQL/20261213_novara_farming_expanded_field_crops.sql"
  "$SQL/20261213_novara_farming_crop_unlock_levels.sql"
  "$SQL/20261213_novara_farming_complete_field_catalogue.sql"
  "$SQL/20261213_novara_farming_live_season_calendar.sql"
  "$SQL/20261213_novara_farming_zz_fruit_patch.sql"
  "$ROOT/supabase/recovered/staging/20261213065935_novara_farming_gathering_crafting.sql"
  "$SQL/20261213_novara_farming_gathering_xp_award_fix.sql"
  "$ROOT/supabase/recovered/staging/20261213070539_novara_farming_animals.sql"
  "$SQL/20261213_novara_farming_animals.sql"
  "$SQL/20261213_novara_farming_chicken_feed.sql"
  "$SQL/20261213_novara_farming_breeding_barns.sql"
  "$SQL/20261213_novara_farming_breeding_ledger.sql"
  "$SQL/20261213_novara_farming_animal_care_buildings.sql"
  "$SQL/20261214_novara_farming_cooking.sql"
  "$SQL/20261214_novara_farming_fishing_service.sql"
  "$SQL/20261214_novara_farming_fish_market.sql"
  "$SQL/20261214_novara_championship_ip_eligibility.sql"
  "$SQL/20261214_novara_championship_z_first_completion.sql"
  "$SQL/20261214_novara_championship_zz_late_eligibility_completion.sql"
  "$SQL/20261214_novara_farming_animal_health_utc.sql"
  "$SQL/20261214_novara_farming_animal_treatment_health_cooldown.sql"
  "$SQL/20261214_novara_farming_fk_performance_indexes.sql"
  "$SQL/20261214_novara_farming_land_reward_schedule_link.sql"
  "$SQL/20261214_novara_farming_land_reward_schedule_index.sql"
  "$SQL/20261214_novara_farming_daily_token_reward_schema.sql"
  "$SQL/20261214_novara_farming_economy_verification_gate.sql"
  "$ROOT/supabase/recovered/staging/20261214071338_novara_farming_season_aware_delivery_board.sql"
  "$SQL/20261214_novara_farming_plant_xp_unlock_guard.sql"
  "$ROOT/supabase/recovered/staging/20261214075401_novara_farming_timing_sale_cap_guard.sql"
  "$SQL/20261214_novara_farming_growth_time_plus_30_percent.sql"
  "$SQL/20261214_novara_farming_fruit_timing_guard_order.sql"
  "$SQL/20261214_novara_farming_sale_ledger_classification.sql"
  "$SQL/20261214_novara_farming_delivery_seed_budget.sql"
  "$SQL/20261214_novara_farming_delivery_seed_budget_claim_guard.sql"
  "$SQL/20261214_novara_farming_restore_20_year_xp_curve.sql"
  "$SQL/20261214_novara_farming_field_action_rate_limit.sql"
  "$SQL/20261214_novara_farming_progression_xp_status_forward_fix.sql"
  "$SQL/20261215171558_novara_farming_xp_cap_claim_completion.sql"
)

for migration in "${migrations[@]}"; do
  if [[ ! -f "$migration" ]]; then
    echo "Missing migration source: $migration" >&2
    exit 1
  fi
  echo "Applying $(basename "$migration")"
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration"
done

# Additional tracked helper with no separate Staging history row; its RPC is present on Staging.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SQL/20261214_novara_farming_daily_token_reward_claim.sql"

# Forward-only account-scoped cosmetic layout persistence, isolated from game economy state.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SQL/20261220_novara_farming_world_layout_cloud_sync.sql"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$SQL/20261226_novara_player_avatar_persistence.sql"

psql "$DATABASE_URL" -v ON_ERROR_STOP=1 <<'SQL'
DO $verify$
DECLARE
  v_tables integer;
  v_unprotected integer;
BEGIN
  SELECT count(*) INTO v_tables
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE 'novara_farm%';

  SELECT count(*) INTO v_unprotected
  FROM pg_class c
  JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind='r' AND c.relname LIKE 'novara_farm%'
    AND NOT c.relrowsecurity;

  IF v_tables <> 28 THEN
    RAISE EXCEPTION 'Expected 28 Farming tables including the world layout store, found %', v_tables;
  END IF;
  IF v_unprotected <> 0 THEN
    RAISE EXCEPTION 'Found % Farming tables without RLS', v_unprotected;
  END IF;
  IF has_table_privilege('service_role','public.novara_farm_world_layouts','SELECT')
     OR has_table_privilege('anon','public.novara_farm_world_layouts','SELECT')
     OR has_table_privilege('authenticated','public.novara_farm_world_layouts','SELECT') THEN
    RAISE EXCEPTION 'World layout table must be accessible only through the reviewed security-definer RPCs';
  END IF;
  IF to_regclass('public.novara_player_avatars') IS NULL
     OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.novara_player_avatars'::regclass)
     OR has_table_privilege('service_role','public.novara_player_avatars','SELECT')
     OR has_table_privilege('anon','public.novara_player_avatars','SELECT')
     OR has_table_privilege('authenticated','public.novara_player_avatars','SELECT') THEN
    RAISE EXCEPTION 'Avatar store must exist with RLS and no direct table access';
  END IF;
  IF NOT has_function_privilege('service_role','public.novara_player_avatar_get(bigint)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.novara_player_avatar_save(bigint,jsonb,integer)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.novara_player_avatar_reset(bigint,integer)','EXECUTE')
     OR has_function_privilege('anon','public.novara_player_avatar_get(bigint)','EXECUTE')
     OR has_function_privilege('authenticated','public.novara_player_avatar_get(bigint)','EXECUTE')
     OR has_function_privilege('anon','public.novara_player_avatar_save(bigint,jsonb,integer)','EXECUTE')
     OR has_function_privilege('authenticated','public.novara_player_avatar_save(bigint,jsonb,integer)','EXECUTE')
     OR has_function_privilege('anon','public.novara_player_avatar_reset(bigint,integer)','EXECUTE')
     OR has_function_privilege('authenticated','public.novara_player_avatar_reset(bigint,integer)','EXECUTE') THEN
    RAISE EXCEPTION 'Avatar RPC grants must be restricted to service_role';
  END IF;
  IF NOT has_function_privilege('service_role','public.novara_farm_world_layout_get(bigint)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.novara_farm_world_layout_save(bigint,jsonb)','EXECUTE')
     OR has_function_privilege('anon','public.novara_farm_world_layout_get(bigint)','EXECUTE')
     OR has_function_privilege('authenticated','public.novara_farm_world_layout_get(bigint)','EXECUTE')
     OR has_function_privilege('anon','public.novara_farm_world_layout_save(bigint,jsonb)','EXECUTE')
     OR has_function_privilege('authenticated','public.novara_farm_world_layout_save(bigint,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'World layout RPC grants are not restricted to service_role';
  END IF;
  IF to_regprocedure('public.novara_farm_claim_chore(bigint,text,uuid)') IS NULL
     OR to_regprocedure('public.novara_farm_claim_delivery(bigint,integer,uuid)') IS NULL
     OR to_regprocedure('public.novara_farm_award_xp(bigint,integer)') IS NULL
     OR to_regprocedure('public.novara_farm_claim_daily_token_reward(bigint,uuid)') IS NULL
      OR to_regclass('public.novara_farm_world_layouts') IS NULL
      OR to_regprocedure('public.novara_farm_world_layout_get(bigint)') IS NULL
      OR to_regprocedure('public.novara_farm_world_layout_save(bigint,jsonb)') IS NULL THEN
    RAISE EXCEPTION 'Required Farming claim/XP/world-layout RPC is missing';
  END IF;
END
$verify$;

DO $avatar_runtime_test$
DECLARE
  v_user_id bigint := 8999999999999999;
  v_result jsonb;
  v_default jsonb := jsonb_build_object(
    'schemaVersion', 2,
    'faceWidth', 50, 'jaw', 48, 'eyeScale', 50, 'eyeSpacing', 50, 'eyeShape', 50, 'browShape', 50,
    'nose', 50, 'noseWidth', 50, 'mouthWidth', 50, 'lipFullness', 50, 'earSize', 50,
    'bodyHeight', 50, 'bodyBuild', 50, 'shoulderWidth', 50, 'torsoLength', 50, 'legLength', 50,
    'skin', '#b97855', 'hair', '#493027', 'hairStyle', 'short',
    'browStyle', 'soft', 'facialHair', 'none', 'outfitStyle', 'traveler',
    'outfitColor', '#355c78', 'accessory', 'none'
  );
  v_custom jsonb := jsonb_build_object(
    'schemaVersion', 2,
    'faceWidth', 72, 'jaw', 61, 'eyeScale', 64, 'eyeSpacing', 56, 'eyeShape', 45, 'browShape', 60,
    'nose', 43, 'noseWidth', 48, 'mouthWidth', 55, 'lipFullness', 52, 'earSize', 40,
    'bodyHeight', 55, 'bodyBuild', 58, 'shoulderWidth', 62, 'torsoLength', 51, 'legLength', 57,
    'skin', '#dba47d', 'hair', '#795039', 'hairStyle', 'braided',
    'browStyle', 'arched', 'facialHair', 'stubble', 'outfitStyle', 'guard',
    'outfitColor', '#3f6b4f', 'accessory', 'shoulder-guard'
  );
BEGIN
  INSERT INTO public.novara_players
    (telegram_user_id, status, display_name, declared_age_years, age_attested_at)
  VALUES (v_user_id, 'active', 'Avatar QA', 18, clock_timestamp());
  INSERT INTO public.novara_telegram_account_bindings (telegram_user_id)
  VALUES (v_user_id);

  v_result := public.novara_player_avatar_get(v_user_id);
  IF v_result->>'ok' IS DISTINCT FROM 'true'
     OR (v_result->>'version')::integer <> 0
     OR v_result->'appearance' <> v_default THEN
    RAISE EXCEPTION 'Avatar get did not return the v2 default appearance: %', v_result;
  END IF;

  v_result := public.novara_player_avatar_save(v_user_id, v_custom, 0);
  IF v_result->>'ok' IS DISTINCT FROM 'true'
     OR (v_result->>'version')::integer <> 1
     OR v_result->'appearance' <> v_custom THEN
    RAISE EXCEPTION 'Avatar save did not create version one: %', v_result;
  END IF;

  v_result := public.novara_player_avatar_save(v_user_id, v_custom, 0);
  IF v_result->>'code' IS DISTINCT FROM 'avatar_version_conflict'
     OR (v_result->>'version')::integer <> 1 THEN
    RAISE EXCEPTION 'Avatar stale-version write was not rejected: %', v_result;
  END IF;

  v_result := public.novara_player_avatar_save(v_user_id, v_custom || jsonb_build_object('extra', true), 1);
  IF v_result->>'code' IS DISTINCT FROM 'invalid_avatar_appearance' THEN
    RAISE EXCEPTION 'Avatar unexpected-key payload was not rejected: %', v_result;
  END IF;

  v_result := public.novara_player_avatar_reset(v_user_id, 1);
  IF v_result->>'ok' IS DISTINCT FROM 'true'
     OR (v_result->>'version')::integer <> 2
     OR v_result->'appearance' <> v_default THEN
    RAISE EXCEPTION 'Avatar reset did not restore the default at version two: %', v_result;
  END IF;

  v_result := public.novara_player_avatar_get(v_user_id);
  IF (v_result->>'version')::integer <> 2
     OR v_result->'appearance' <> v_default THEN
    RAISE EXCEPTION 'Avatar get did not return the reset appearance: %', v_result;
  END IF;

  DELETE FROM public.novara_player_avatars WHERE telegram_user_id = v_user_id;
  DELETE FROM public.novara_telegram_account_bindings WHERE telegram_user_id = v_user_id;
  DELETE FROM public.novara_players WHERE telegram_user_id = v_user_id;
END
$avatar_runtime_test$;

SELECT 'NOVARA Farming/Championship migration replay plus world-layout and avatar persistence migrations: PASS' AS result;
SQL
