import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const migrationPath = path.join(
  root,
  "supabase/changes/20261218_novara_farming_configurable_land_recovery_horizon.sql"
);

test("land recovery horizon is configurable, bounded, and defaults to a conservative 90 days", () => {
  const sql = fs.readFileSync(migrationPath, "utf8");
  assert.match(sql, /add column if not exists recovery_days integer not null default 90/i);
  assert.match(sql, /recovery_days between 45 and 3650/i);
  assert.match(sql, /ceil\(v_recovery_days\*v_daily\)/i);
  assert.match(sql, /v_old:='v_cost:=ceil\(45\*v_daily\);'/i);
});

test("both land upgrade charging and progression display use the same recovery horizon", () => {
  const sql = fs.readFileSync(migrationPath, "utf8");
  assert.match(sql, /novara_farm_upgrade_land\(bigint,uuid\)/);
  assert.match(sql, /novara_farm_get_progression\(bigint\)/);
  assert.match(sql, /landUpgradeRecoveryDays/);
  assert.equal((sql.match(/ceil\(v_recovery_days\*v_daily\)/gi) || []).length, 2);
});

test("migration never activates economy rows or daily reward schedules", () => {
  const sql = fs.readFileSync(migrationPath, "utf8");
  assert.doesNotMatch(sql, /insert\s+into\s+public\.novara_farm_(land_economy_config|daily_reward_schedules)/i);
  assert.doesNotMatch(sql, /set\s+active\s*=\s*true/i);
});
