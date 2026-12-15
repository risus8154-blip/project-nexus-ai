import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/bootstrap/novara_staging_schema.sql", import.meta.url), "utf8");

function functionBody(name) {
  const start = sql.indexOf(`CREATE FUNCTION public.${name}(`);
  expect(start, `SQL function ${name} exists`).toBeGreaterThanOrEqual(0);
  const end = sql.indexOf("\nCREATE FUNCTION public.", start + 30);
  return sql.slice(start, end < 0 ? undefined : end);
}

describe("NOVARA Farming reward and land economy safety contract", () => {
  it("keeps reward schedules inactive until an economy audit is recorded", () => {
    expect(sql).toContain("CONSTRAINT novara_farm_reward_schedule_economy_verified");
    expect(sql).toContain("NOT active OR ((economy_verified = true)");
    expect(sql).toContain("economy_audit_version IS NOT NULL");
    expect(sql).not.toMatch(/INSERT\s+INTO\s+public\.novara_farm_daily_reward_schedules/i);
  });

  it("keeps land upgrade pricing disabled unless a matching active audited schedule exists", () => {
    const upgrade = functionBody("novara_farm_upgrade_land");
    expect(upgrade).toContain("c.active=true");
    expect(upgrade).toContain("s.active=true");
    expect(upgrade).toContain("s.valid_from<=clock_timestamp()");
    expect(upgrade).toContain("s.valid_until is null or s.valid_until>clock_timestamp()");
    expect(upgrade).toContain("v_cost:=ceil(45*v_daily)");
    expect(upgrade).toContain("'land_economy_not_configured'");
    expect(sql).not.toMatch(/INSERT\s+INTO\s+public\.novara_farm_land_economy_config/i);
  });

  it("requires the player's XP level before charging the 45-day land upgrade cost", () => {
    const upgrade = functionBody("novara_farm_upgrade_land");
    expect(upgrade.indexOf("if v_xp_level<v_next")).toBeGreaterThan(-1);
    expect(upgrade.indexOf("if v_xp_level<v_next")).toBeLessThan(upgrade.indexOf("v_cost:=ceil(45*v_daily)"));
    expect(upgrade).toContain("if v_balance<v_cost");
    expect(upgrade).toContain("insert into public.novara_farm_token_ledger");
  });

  it("requires all three chores and the level-based delivery quota before daily NOVARA rewards", () => {
    const claim = functionBody("novara_farm_claim_daily_token_reward");
    expect(claim).toContain("count(*) from public.novara_farm_daily_chore_claims");
    expect(claim).toContain(")<3");
    expect(claim).toContain("when v_level<=10 then 2 when v_level<=25 then 3 when v_level<=50 then 4 when v_level<=75 then 5 else 6");
    expect(claim).toContain("daily_deliveries_incomplete");
  });

  it("caps daily reward issuance to the shared pool and uses an idempotent action id", () => {
    const claim = functionBody("novara_farm_claim_daily_token_reward");
    expect(claim).toContain("for update");
    expect(claim).toContain("game_pool,pool_used");
    expect(claim).toContain("v_pool-v_used<v_reward");
    expect(claim).toContain("on conflict(action_id) do nothing");
    expect(claim).toContain("farm_daily_task_reward");
  });

  it("keeps XP progression bounded to 25 per UTC day and level 100", () => {
    const award = functionBody("novara_farm_award_xp");
    const level = functionBody("novara_farm_level_from_xp");
    const requirement = functionBody("novara_farm_xp_required");
    expect(award).toContain("least(p_requested_xp,greatest(0,25-v_used))");
    expect(level).toContain("while v_level < 100 loop");
    expect(requirement).toContain("ceil(1192.5 + 13 * p_current_level)");
  });

  it("keeps the economy audit inputs as explicit per-land-level configuration, not inferred guesses", () => {
    expect(sql).toContain("max_daily_net_earnings numeric(24,8) NOT NULL");
    expect(sql).toContain("destination_land_level integer NOT NULL");
    expect(sql).toContain("reward_schedule_version text");
    expect(sql).toContain("CONSTRAINT novara_farm_land_config_active_schedule_required");
    expect(sql).toContain("COMMENT ON COLUMN public.novara_farm_daily_reward_schedules.economy_audit_version");
  });
});
