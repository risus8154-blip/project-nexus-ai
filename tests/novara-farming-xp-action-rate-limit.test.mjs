import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const root = new URL("../", import.meta.url);
const xpMigration = readFileSync(new URL("supabase/changes/20261214_novara_farming_restore_20_year_xp_curve.sql", root), "utf8");
const rateMigration = readFileSync(new URL("supabase/changes/20261214_novara_farming_field_action_rate_limit.sql", root), "utf8");

test("canonical XP curve reaches level 100 in approximately 20 years at the daily cap", () => {
  assert.match(xpMigration, /ceil\(1192\.5 \+ 13 \* p_current_level\)/i);
  let total = 0;
  const required = (level) => Math.ceil(1192.5 + 13 * level);
  for (let level = 1; level <= 99; level += 1) total += required(level);
  assert.equal(total, 182457);
  assert.equal(Math.ceil(total / 25), 7299);
  assert.ok(Math.abs(7299 / 365.25 - 20) < 0.03);
  assert.match(xpMigration, /novara_farm_level_from_xp/i);
});

test("field action rate limiter is per-player, UTC-day scoped, and counts successful actions only", () => {
  assert.match(rateMigration, /telegram_user_id bigint primary key references public\.novara_farms/i);
  assert.match(rateMigration, /action_day date not null/i);
  assert.match(rateMigration, /action_count integer not null default 0 check \(action_count between 0 and 10000\)/i);
  assert.match(rateMigration, /at time zone ''UTC''/i);
  assert.match(rateMigration, /interval '250 milliseconds'/i);
  assert.match(rateMigration, /field_action_daily_limit/i);
  assert.match(rateMigration, /field_action_rate_limited/i);
  assert.match(rateMigration, /action_count=action_count\+1,last_action_at=clock_timestamp\(\)/i);
  assert.ok(rateMigration.indexOf("v_season:=public.novara_farm_get_season") < rateMigration.indexOf("v_rate_now:=clock_timestamp()"));
  assert.match(rateMigration, /on conflict\(telegram_user_id\) do nothing/i);
});

test("rate-limit state is private and existing idempotency logic is preserved by definition patching", () => {
  assert.match(rateMigration, /enable row level security/i);
  assert.match(rateMigration, /revoke all on table public\.novara_farm_action_rate_limits from public, anon, authenticated/i);
  assert.match(rateMigration, /pg_get_functiondef\('public\.novara_farm_action\(bigint,text,integer,text,uuid\)'::regprocedure\)/i);
});
