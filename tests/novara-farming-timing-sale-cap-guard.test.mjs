import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(
  new URL("../supabase/changes/20261214_novara_farming_timing_sale_cap_guard.sql", import.meta.url),
  "utf8",
);

test("fruit timing is server-configured and fail-closed until audited", () => {
  assert.match(migration, /first_harvest_seconds integer not null check \(first_harvest_seconds between 3600 and 2592000\)/);
  assert.match(migration, /regrowth_seconds integer not null check \(regrowth_seconds between 3600 and 2592000\)/);
  assert.match(migration, /fruit_timing_not_configured/);
  assert.match(migration, /make_interval\(secs=>v_first_harvest_seconds\)/);
  assert.match(migration, /make_interval\(secs=>v_regrowth_seconds\)/);
  assert.doesNotMatch(migration, /insert into public\.novara_farm_fruit_timing_config/i);
});

test("direct shop sale cap is per-player, UTC-day, serialized and fail-closed", () => {
  assert.match(migration, /daily_sale_cap_not_configured/);
  assert.match(migration, /daily_sale_limit_reached/);
  assert.match(migration, /event_type=''farm_market_sale''/);
  assert.match(migration, /date_trunc\(''day'',clock_timestamp\(\) at time zone ''UTC''\)/);
  assert.match(migration, /pg_advisory_xact_lock\(p_telegram_user_id\)/);
  assert.match(migration, /for update;/);
  assert.doesNotMatch(migration, /insert into public\.novara_farm_daily_sale_cap_config/i);
});

test("configuration controls do not alter fixed seed prices or player-to-player market settlement", () => {
  assert.match(migration, /Player-market transfers are\s*--\s*intentionally excluded/i);
  assert.doesNotMatch(migration, /update public\.novara_farm_seeds/i);
  assert.doesNotMatch(migration, /novara_farm_market_action/i);
});
