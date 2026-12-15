import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const progression = readFileSync(new URL("../supabase/changes/20261213_novara_farming_xp_land_progression.sql", import.meta.url), "utf8");
const dailyBoard = readFileSync(new URL("../supabase/changes/20261213_novara_farming_daily_delivery_chore_board.sql", import.meta.url), "utf8");
const economySpec = readFileSync(new URL("../apps/farming/LAND_UPGRADE_ECONOMY.md", import.meta.url), "utf8");
const dailySpec = readFileSync(new URL("../apps/farming/DAILY_TASKS_AND_DELIVERIES.md", import.meta.url), "utf8");

test("land upgrades remain disabled until a versioned server economy config is activated", () => {
  assert.match(progression, /active boolean not null default false/i);
  assert.match(progression, /where destination_land_level=v_next and active=true/i);
  assert.match(progression, /land_economy_not_configured/i);
  assert.match(progression, /v_cost:=ceil\(45\*v_daily\)/i);
  assert.doesNotMatch(progression, /insert into public\.novara_farm_land_economy_config/i);
  assert.match(economySpec, /Do not add a price, activate upgrades, or claim the 45-day guarantee until/i);
});

test("land upgrade checks sequential XP gates, locks player actions and debits atomically", () => {
  assert.match(progression, /pg_advisory_xact_lock\(p_telegram_user_id\)/i);
  assert.match(progression, /v_xp_level<v_next/i);
  assert.match(progression, /'xp_level_required'/i);
  assert.match(progression, /'insufficient_tokens'/i);
  assert.match(progression, /insert into public\.novara_farm_token_ledger[\s\S]*?'farm_land_upgrade'/i);
  assert.match(progression, /update public\.novara_farms set land_level=v_next/i);
  assert.match(progression, /action_id=p_action_id and telegram_user_id=p_telegram_user_id/i);
});

test("land XP curve is server-owned, increasing and bounded to levels 1 through 100", () => {
  assert.match(progression, /ceil\(1192\.5 \+ 13 \* p_current_level\)/i);
  assert.match(progression, /p_current_level between 1 and 99/i);
  assert.match(progression, /while v_level < 100 loop/i);
  assert.match(economySpec, /land must never exceed XP level/i);
});

test("daily delivery counts follow the five agreed progression bands", () => {
  assert.match(dailyBoard, /when v_level<=10 then 2 when v_level<=25 then 3 when v_level<=50 then 4[\s\S]*?when v_level<=75 then 5 else 6/i);
  assert.match(dailySpec, /1–10 \| 2/);
  assert.match(dailySpec, /11–25 \| 3/);
  assert.match(dailySpec, /26–50 \| 4/);
  assert.match(dailySpec, /51–75 \| 5/);
  assert.match(dailySpec, /76–100 \| 6/);
});

test("daily board resets on UTC date and delivery claims consume goods once before XP award", () => {
  assert.match(dailyBoard, /clock_timestamp\(\) at time zone 'UTC'/i);
  assert.match(dailyBoard, /primary key \(telegram_user_id,task_day,order_no\)/i);
  assert.match(dailyBoard, /pg_advisory_xact_lock\(p_telegram_user_id\)/i);
  assert.match(dailyBoard, /quantity=quantity-v_task\.quantity/i);
  assert.match(dailyBoard, /set completed_at=clock_timestamp\(\)/i);
  assert.match(dailyBoard, /novara_farm_award_xp\(p_telegram_user_id,v_task\.xp_reward\)/i);
  assert.match(dailyBoard, /action_id=p_action_id and telegram_user_id=p_telegram_user_id/i);
  assert.match(dailyBoard, /novara_farm_award_xp\(p_telegram_user_id,v_xp\)/i);
});

test("daily token issuance remains explicitly separate from XP task counts and 45-day pricing", () => {
  assert.match(dailySpec, /Daily NOVARA Token reward totals remain subject to server-enforced economy caps/i);
  assert.match(economySpec, /The existing Farming prototype still does not have a complete, enforced daily token reward schedule and token issuance cap/i);
  assert.match(economySpec, /Sale proceeds are excluded from the 45-day farming-task recovery calculation/i);
});

test("plant and water XP use the shared UTC daily cap instead of direct increments", () => {
  assert.equal(progression.split("perform public.novara_farm_award_xp(p_telegram_user_id,1)").length - 1, 2);
  assert.equal(progression.includes("update public.novara_farms set xp=xp+"), false);
});


test("documented XP curve numerically matches the 20-year level-100 target", () => {
  const required = (level) => Math.ceil(1192.5 + 13 * level);
  const cumulative = (targetLevel) => {
    let total = 0;
    for (let level = 1; level < targetLevel; level += 1) total += required(level);
    return total;
  };

  assert.equal(cumulative(10), 11_322);
  assert.equal(Math.ceil(cumulative(10) / 25), 453);
  assert.equal(cumulative(100), 182_457);
  assert.equal(Math.ceil(cumulative(100) / 25), 7_299);
  assert.match(dailySpec, /11,322 \| 453/);
  assert.match(dailySpec, /182,457 \| 7,299/);
  assert.match(dailySpec, /20\.00 years/);
  assert.match(readFileSync(new URL("../apps/farming/DAILY_REWARD_BALANCE.md", import.meta.url), "utf8"), /453 full-cap days/);
});


const animalHealthUtc = readFileSync(new URL("../supabase/changes/20261214_novara_farming_animal_health_utc.sql", import.meta.url), "utf8");

test("animal health daily checks use an explicit UTC calendar day, not the database session timezone", () => {
  assert.match(animalHealthUtc, /v_today date:=\(v_now at time zone 'UTC'\)::date/i);
  assert.match(animalHealthUtc, /md5\(a\.telegram_user_id::text\|\|':'\|\|a\.id::text\|\|':'\|\|v_today::text\)/i);
  assert.match(animalHealthUtc, /last_health_check_on=v_today/i);
  assert.match(animalHealthUtc, /a\.last_health_check_on<v_today/i);
  assert.doesNotMatch(animalHealthUtc, /current_date/i);
});


const animalTreatmentCooldown = readFileSync(new URL("../supabase/changes/20261214_novara_farming_animal_treatment_health_cooldown.sql", import.meta.url), "utf8");

test("treated animals cannot receive a second deterministic illness roll on the same UTC day", () => {
  assert.match(animalTreatmentCooldown, /a\.last_treated_at is null or \(a\.last_treated_at at time zone 'UTC'\)::date<v_today/i);
  assert.match(animalTreatmentCooldown, /a\.last_health_check_on<v_today/i);
  assert.match(animalTreatmentCooldown, /a\.disease_code is null/i);
  assert.doesNotMatch(animalTreatmentCooldown, /current_date/i);
});


const farmingFkIndexes = readFileSync(new URL("../supabase/changes/20261214_novara_farming_fk_performance_indexes.sql", import.meta.url), "utf8");

test("Farming foreign-key lookup paths have covering indexes without changing access policy", () => {
  assert.match(farmingFkIndexes, /on public\.novara_farm_animals \(mother_id\)/i);
  assert.match(farmingFkIndexes, /on public\.novara_farm_animals \(father_id\)/i);
  assert.match(farmingFkIndexes, /on public\.novara_farm_cook_actions \(telegram_user_id\)/i);
  assert.match(farmingFkIndexes, /on public\.novara_farm_fishing_actions \(telegram_user_id\)/i);
  assert.equal((farmingFkIndexes.match(/create index if not exists/gi) || []).length, 4);
  assert.doesNotMatch(farmingFkIndexes, /create policy|grant |revoke /i);
});


const landRewardScheduleLink = readFileSync(new URL("../supabase/changes/20261214_novara_farming_land_reward_schedule_link.sql", import.meta.url), "utf8");

test("land economy config must reference a currently active, in-window reward schedule version", () => {
  assert.match(landRewardScheduleLink, /create table if not exists public\.novara_farm_daily_reward_schedules/i);
  assert.match(landRewardScheduleLink, /reward_schedule_version text/i);
  assert.match(landRewardScheduleLink, /foreign key \(reward_schedule_version\)[\s\S]*?references public\.novara_farm_daily_reward_schedules\(version\)/i);
  assert.equal((landRewardScheduleLink.match(/s\.active=true/g) || []).length, 2);
  assert.equal((landRewardScheduleLink.match(/s\.valid_from<=clock_timestamp\(\)/g) || []).length, 2);
  assert.equal((landRewardScheduleLink.match(/s\.valid_until is null or s\.valid_until>clock_timestamp\(\)/g) || []).length, 2);
  assert.match(landRewardScheduleLink, /'land_economy_not_configured'/i);
  assert.match(landRewardScheduleLink, /Keep empty until reward issuance RPCs, caps and idempotency are deployed and tested/i);
  assert.doesNotMatch(landRewardScheduleLink, /insert into public\.novara_farm_daily_reward_schedules/i);
});


const landRewardScheduleIndex = readFileSync(new URL("../supabase/changes/20261214_novara_farming_land_reward_schedule_index.sql", import.meta.url), "utf8");

test("land reward schedule foreign key has a covering lookup index", () => {
  assert.match(landRewardScheduleIndex, /on public\.novara_farm_land_economy_config \(reward_schedule_version\)/i);
  assert.match(landRewardScheduleIndex, /where reward_schedule_version is not null/i);
  assert.match(landRewardScheduleIndex, /create index if not exists/i);
});



const dailyTokenRewardSchema = readFileSync(new URL("../supabase/changes/20261214_novara_farming_daily_token_reward_schema.sql", import.meta.url), "utf8");
const dailyTokenRewardRpc = readFileSync(new URL("../supabase/changes/20261214_novara_farming_daily_token_reward_claim.sql", import.meta.url), "utf8");

test("daily Farming token rewards are one-per-UTC-day, completion-gated and pool-capped", () => {
  for (const band of ["0.11", "0.15", "0.19", "0.23", "0.27"]) {
    assert.ok(dailyTokenRewardSchema.includes(`default ${band}`));
  }
  assert.match(dailyTokenRewardSchema, /farm_daily_task_reward/i);
  assert.match(dailyTokenRewardSchema, /primary key\s*\(telegram_user_id\s*,\s*reward_day\)/i);
  assert.match(dailyTokenRewardRpc, /pg_advisory_xact_lock\(p_telegram_user_id\)/i);
  assert.match(dailyTokenRewardRpc, /daily_chores_incomplete/i);
  assert.match(dailyTokenRewardRpc, /daily_deliveries_incomplete/i);
  assert.match(dailyTokenRewardRpc, /daily_reward_already_claimed/i);
  assert.match(dailyTokenRewardRpc, /game_reward_pool_exhausted/i);
  assert.match(dailyTokenRewardRpc, /pool_used=pool_used\+v_reward/i);
  assert.match(dailyTokenRewardRpc, /farm_daily_task_reward/i);
  assert.match(dailyTokenRewardRpc, /grant execute .* to service_role/i);
  assert.doesNotMatch(dailyTokenRewardSchema, /insert into public\.novara_farm_daily_reward_schedules/i);
  assert.doesNotMatch(dailyTokenRewardRpc, /insert into public\.novara_farm_daily_reward_schedules/i);
});

const farmingWorkerSource = readFileSync(new URL("../worker/index.js", import.meta.url), "utf8");
const farmingAppSource = readFileSync(new URL("../apps/farming/src/App.tsx", import.meta.url), "utf8");
const farmingProgressionRpc = dailyTokenRewardRpc;

test("daily reward claim is exposed through authenticated Worker and only shown when schedule is active", () => {
  assert.match(farmingWorkerSource, /handleFarmingDailyTokenRewardClaim/);
  assert.match(farmingWorkerSource, /novara_farm_claim_daily_token_reward/);
  assert.match(farmingWorkerSource, /\/api\/farming\/daily-reward\/claim/);
  assert.match(farmingAppSource, /submitFarmingDailyTokenRewardClaim/);
  assert.match(farmingAppSource, /snapshot\.dailyTokenRewardConfigured\?/);
  assert.match(farmingProgressionRpc, /dailyTokenRewardConfigured/);
});

const economyVerificationGate = readFileSync(new URL("../supabase/changes/20261214_novara_farming_economy_verification_gate.sql", import.meta.url), "utf8");
const dailyBoardMigration = readFileSync(new URL("../supabase/changes/20261213_novara_farming_daily_delivery_chore_board.sql", import.meta.url), "utf8");

test("land and reward schedules cannot activate before net-earnings audit verification", () => {
  assert.match(economyVerificationGate, /economy_verified boolean not null default false/i);
  assert.match(economyVerificationGate, /economy_audit_version text/i);
  assert.match(economyVerificationGate, /not active[\s\S]*economy_verified=true[\s\S]*economy_audit_version is not null/i);
  assert.match(dailyBoardMigration, /when 2 then 'wheat'/i);
  assert.match(dailyBoardMigration, /when 4 then 'carrot'/i);
  assert.match(dailyBoardMigration, /when 5 then 'tomato'/i);
  assert.match(dailyBoardMigration, /1 \+ mod\(n\+v_level,2\)/i);
});

const seasonAwareDelivery = readFileSync(new URL("../supabase/changes/20261214_novara_farming_season_aware_delivery_board.sql", import.meta.url), "utf8");

test("daily delivery generator only selects unlocked in-season crops deterministically", () => {
  assert.match(seasonAwareDelivery, /novara_farm_daily_delivery_crop/i);
  assert.match(seasonAwareDelivery, /p_season = any\(public\.novara_farm_crop_seasons\(c\.crop_id\)\)/i);
  assert.match(seasonAwareDelivery, /c\.required_level <= greatest\(1,least\(100,p_level\)\)/i);
  assert.match(seasonAwareDelivery, /hashtext\([\s\S]*p_telegram_user_id::text[\s\S]*p_task_day::text[\s\S]*p_order_no::text/i);
  assert.match(seasonAwareDelivery, /completed_at is null/i);
  assert.match(seasonAwareDelivery, /grant execute on function public\.novara_farm_get_daily_board\(bigint\) to service_role/i);
  assert.match(seasonAwareDelivery, /revoke all on function public\.novara_farm_get_daily_board\(bigint\) from public,anon,authenticated/i);
});


const plantUnlockGuard = readFileSync(new URL("../supabase/changes/20261214_novara_farming_plant_xp_unlock_guard.sql", import.meta.url), "utf8");
const cropCatalogue = readFileSync(new URL("../apps/farming/src/game/crops.ts", import.meta.url), "utf8");

test("market-acquired seeds cannot bypass server-side XP unlocks when planted", () => {
  assert.match(plantUnlockGuard, /if p_action='plant' then[\s\S]*?v_required_level:=case p_crop_id[\s\S]*?novara_farm_level_from_xp\(coalesce\(v_total_xp,0\)\)<v_required_level[\s\S]*?'crop_locked'/i);
  assert.match(plantUnlockGuard, /when 'barley' then 14/i);
  assert.match(plantUnlockGuard, /p_crop_id is null/i);
  assert.match(cropCatalogue, /seedCost:number;[\s\S]*?unlockLevel:number/);
  assert.match(cropCatalogue, /id:"barley".*seedCost:10.*unlockLevel:14/);
  assert.doesNotMatch(plantUnlockGuard, /v_cost:=case p_crop_id/i);
});


const workshopXpSource = readFileSync(new URL("../supabase/changes/20261213_novara_farming_gathering_crafting.sql", import.meta.url), "utf8");
const workshopXpReturnFix = readFileSync(new URL("../supabase/changes/20261213_novara_farming_gathering_xp_award_fix.sql", import.meta.url), "utf8");
const sharedDailyXpCap = readFileSync(new URL("../supabase/changes/20261213_novara_farming_daily_xp_cap.sql", import.meta.url), "utf8");

test("gathering and crafting XP use the shared daily cap and the docs match live rules", () => {
  assert.match(workshopXpSource, /v_xp:=1;\s*v_xp:=public\.novara_farm_award_xp\(p_telegram_user_id,v_xp\)/i);
  assert.match(workshopXpSource, /v_xp:=case p_item_id when 'sturdy_crate' then 2 else 1 end;\s*v_xp:=public\.novara_farm_award_xp\(p_telegram_user_id,v_xp\)/i);
  assert.match(workshopXpReturnFix, /v_new text:='v_xp:=public\.novara_farm_award_xp\(p_telegram_user_id,v_xp\);'/i);
  assert.match(sharedDailyXpCap, /least\(p_requested_xp, greatest\(0, 25-v_used\)\)/i);
  assert.match(dailySpec, /Successful gathering trip: 1 XP; successful crafting: 1 XP for ordinary recipes or 2 XP for a Sturdy Crate/i);
  assert.match(dailySpec, /Mining claims credit the shared NOVARA Token balance; they are not a Farming XP source/i);
  assert.doesNotMatch(dailySpec, /Gathering, crafting, animal-care and weekly milestone XP must remain disabled/i);
});
