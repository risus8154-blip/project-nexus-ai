import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const migrationPath = path.join(
  root,
  "supabase/changes/20261218_novara_farming_configurable_land_recovery_horizon.sql"
);

test("land configuration stores a fixed NOVARA price per destination level", () => {
  const sql = fs.readFileSync(migrationPath, "utf8");
  assert.match(sql, /add column if not exists fixed_upgrade_cost numeric\(24,8\)/i);
  assert.match(sql, /fixed_upgrade_cost is null or fixed_upgrade_cost > 0/i);
  assert.match(sql, /not active or fixed_upgrade_cost is not null/i);
  assert.match(sql, /same value applies to every player/i);
});

test("both server progression and upgrade charge use the fixed configured price", () => {
  const sql = fs.readFileSync(migrationPath, "utf8");
  assert.match(sql, /novara_farm_upgrade_land\(bigint,uuid\)/);
  assert.match(sql, /novara_farm_get_progression\(bigint\)/);
  assert.equal((sql.match(/select c\.fixed_upgrade_cost,c\.config_version/gi) || []).length, 2);
  assert.equal((sql.match(/into v_cost,v_version/gi) || []).length, 2);
  assert.doesNotMatch(sql, /ceil\s*\([^)]*max_daily_net_earnings/i);
  assert.doesNotMatch(sql, /recovery_days|45\s*\*\s*v_daily/i);
});

test("migration removes reward-schedule dependency but does not activate any prices", () => {
  const sql = fs.readFileSync(migrationPath, "utf8");
  assert.match(sql, /drop constraint if exists novara_farm_land_config_reward_schedule_fk/i);
  assert.match(sql, /drop constraint if exists novara_farm_land_config_active_schedule_required/i);
  assert.doesNotMatch(sql, /insert\s+into\s+public\.novara_farm_land_economy_config/i);
  assert.doesNotMatch(sql, /set\s+active\s*=\s*true/i);
});
