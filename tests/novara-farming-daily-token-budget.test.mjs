import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dailySql = readFileSync(new URL("../supabase/changes/20261213_novara_farming_daily_delivery_chore_board.sql", import.meta.url), "utf8");
const dailySpec = readFileSync(new URL("../apps/farming/DAILY_TASKS_AND_DELIVERIES.md", import.meta.url), "utf8");
const economySql = readFileSync(new URL("../supabase/changes/20261213_novara_farming_xp_land_progression.sql", import.meta.url), "utf8");

test("daily deliveries and chores award XP but never mint NOVARA Tokens", () => {
  assert.match(dailySql, /perform public\.novara_farm_award_xp\(p_telegram_user_id,v_task\.xp_reward\)/i);
  assert.match(dailySql, /perform public\.novara_farm_award_xp\(p_telegram_user_id,v_xp\)/i);
  assert.doesNotMatch(dailySql, /insert\s+into\s+public\.novara_farm_token_ledger/i);
  assert.doesNotMatch(dailySql, /farm_daily_reward|token_reward|novara_token_ledger/i);
  assert.match(dailySpec, /currently award XP only\. They do not issue NOVARA Tokens/i);
  assert.match(dailySpec, /ceiling is therefore \*\*0 NOVARA\/day\*\*/i);
});

test("land upgrades fail closed without a positive server-configured daily net token earning", () => {
  assert.match(economySql, /if v_daily is null or v_daily<=0 or v_version is null then[\s\S]*?'land_economy_not_configured'/i);
  assert.match(economySql, /v_cost:=ceil\(45\*v_daily\)/i);
  assert.match(dailySpec, /A positive upgrade price cannot be calculated from an earning ceiling of zero/i);
});
