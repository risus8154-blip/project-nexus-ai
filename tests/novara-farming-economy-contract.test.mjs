import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/bootstrap/novara_staging_schema.sql", import.meta.url), "utf8");

function functionBody(name) {
  const start = sql.indexOf(`CREATE FUNCTION public.${name}(`);
  assert.ok(start >= 0, `SQL function ${name} exists`);
  const end = sql.indexOf("\nCREATE FUNCTION public.", start + 30);
  return sql.slice(start, end < 0 ? undefined : end);
}

test("NOVARA Farming reward and land economy safety contract", async (t) => {
  await t.test("keeps reward schedules inactive until an economy audit is recorded", () => {
    assert.ok(sql.includes("CONSTRAINT novara_farm_reward_schedule_economy_verified"));
    assert.ok(sql.includes("NOT active) OR ((economy_verified = true)"));
    assert.ok(sql.includes("economy_audit_version IS NOT NULL"));
    assert.doesNotMatch(sql, /INSERT\s+INTO\s+public\.novara_farm_daily_reward_schedules/i);
  });

  await t.test("keeps land upgrade pricing disabled unless a matching active audited schedule exists", () => {
    const upgrade = functionBody("novara_farm_upgrade_land");
    for (const fragment of ["c.active=true", "s.active=true", "s.valid_from<=clock_timestamp()", "s.valid_until is null or s.valid_until>clock_timestamp()", "v_cost:=ceil(45*v_daily)", "'land_economy_not_configured'"]) {
      assert.ok(upgrade.includes(fragment), `missing SQL contract: ${fragment}`);
    }
    assert.doesNotMatch(sql, /INSERT\s+INTO\s+public\.novara_farm_land_economy_config/i);
  });

  await t.test("requires the player's XP level before charging the 45-day land upgrade cost", () => {
    const upgrade = functionBody("novara_farm_upgrade_land");
    const levelCheck = upgrade.indexOf("if v_xp_level<v_next");
    const priceCalculation = upgrade.indexOf("v_cost:=ceil(45*v_daily)");
    assert.ok(levelCheck >= 0);
    assert.ok(levelCheck < priceCalculation);
    assert.ok(upgrade.includes("if v_balance<v_cost"));
    assert.ok(upgrade.includes("insert into public.novara_farm_token_ledger"));
  });

  await t.test("requires all three chores and the level-based delivery quota before daily NOVARA rewards", () => {
    const claim = functionBody("novara_farm_claim_daily_token_reward");
    for (const fragment of ["count(*) from public.novara_farm_daily_chore_claims", ")<3", "when v_level<=10 then 2 when v_level<=25 then 3 when v_level<=50 then 4 when v_level<=75 then 5 else 6", "daily_deliveries_incomplete"]) {
      assert.ok(claim.includes(fragment), `missing SQL contract: ${fragment}`);
    }
  });

  await t.test("caps daily reward issuance to the shared pool and uses an idempotent action id", () => {
    const claim = functionBody("novara_farm_claim_daily_token_reward");
    for (const fragment of ["for update", "game_pool,pool_used", "v_pool-v_used<v_reward", "on conflict(action_id) do nothing", "farm_daily_task_reward"]) {
      assert.ok(claim.includes(fragment), `missing SQL contract: ${fragment}`);
    }
  });

  await t.test("keeps XP progression bounded to 25 per UTC day and level 100", () => {
    assert.ok(functionBody("novara_farm_award_xp").includes("least(p_requested_xp,greatest(0,25-v_used))"));
    assert.ok(functionBody("novara_farm_level_from_xp").includes("while v_level < 100 loop"));
    assert.ok(functionBody("novara_farm_xp_required").includes("ceil(1192.5 + 13 * p_current_level)"));
  });

  await t.test("rounds the 45-day land price upward to a whole NOVARA token", () => {
    const dailyNet = 6.01;
    const price = Math.ceil(45 * dailyNet);
    assert.equal(price, 271);
    assert.ok(price / dailyNet >= 45);
    assert.equal(price - 45 * dailyNet, 0.55);
  });

  await t.test("keeps the economy audit inputs as explicit per-land-level configuration, not inferred guesses", () => {
    for (const fragment of ["max_daily_net_earnings numeric(24,8) NOT NULL", "destination_land_level integer NOT NULL", "reward_schedule_version text", "CONSTRAINT novara_farm_land_config_active_schedule_required", "COMMENT ON COLUMN public.novara_farm_daily_reward_schedules.economy_audit_version"]) {
      assert.ok(sql.includes(fragment), `missing SQL contract: ${fragment}`);
    }
  });
});
