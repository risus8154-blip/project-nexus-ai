import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/changes/20261214_novara_farming_fishing_service.sql", import.meta.url), "utf8");

test("Fishing migration keeps fishing tables private and RPC execution server-only", () => {
  assert.match(sql, /enable row level security/i);
  assert.match(sql, /revoke all on public\.novara_farm_fishing_gear,public\.novara_farm_fishing_casts,public\.novara_farm_fishing_actions from public,anon,authenticated/i);
  assert.match(sql, /security definer set search_path=''/i);
  assert.match(sql, /grant execute on function public\.novara_farm_fishing_action\(bigint,text,text,integer,uuid,uuid\) to service_role/i);
});

test("Fishing migration enforces adult-bound Telegram players and per-player serialization", () => {
  assert.match(sql, /declared_age_years between 18 and 120/i);
  assert.match(sql, /age_attested_at is not null/i);
  assert.match(sql, /b\.revoked_at is null/i);
  assert.match(sql, /pg_advisory_xact_lock\(p_telegram_user_id\)/i);
  assert.match(sql, /pg_advisory_xact_lock\(pg_catalog\.hashtextextended\(p_action_id::text,0\)\)/i);
});

test("Fishing catches are server-timed, bait-consuming and catch-window gated", () => {
  assert.match(sql, /v_bite_at:=v_now\+make_interval\(secs=>4\+floor\(random\(\)\*9\)::integer\)/i);
  assert.match(sql, /v_bite_at\+interval '2 seconds'/i);
  assert.match(sql, /set quantity=quantity-1/i);
  assert.match(sql, /rod_durability=rod_durability-1/i);
  assert.match(sql, /if v_now>v_cast\.expires_at or v_cast\.fish_id is null then/i);
  assert.match(sql, /novara_farm_award_xp\(p_telegram_user_id,v_xp\)/i);
});

test("Fishing actions are replay-safe and cannot select their own catch", () => {
  assert.match(sql, /create table if not exists public\.novara_farm_fishing_actions/i);
  assert.match(sql, /action_id=p_action_id and telegram_user_id=p_telegram_user_id/i);
  assert.match(sql, /action_id_conflict/i);
  assert.match(sql, /v_fish:=case when random\(\)</i);
  assert.match(sql, /p_cast_id uuid/i);
  assert.doesNotMatch(sql, /p_fish_id/i);
});


test("Fishing ledger constraint preserves prior animal and building economy events", () => {
  for (const event of [
    "farm_harvest","farm_seed_purchase","farm_market_buy","farm_market_sale",
    "farm_land_upgrade","farm_tool_purchase","farm_tool_repair",
    "farm_animal_purchase","farm_animal_breeding","farm_barn_upgrade",
    "farm_vet_treatment","farm_building_upgrade","farm_fishing_purchase"
  ]) assert.match(sql, new RegExp("'" + event + "'"));
});
