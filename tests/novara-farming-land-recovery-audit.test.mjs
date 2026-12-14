import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const cropsSource = readFileSync(new URL("../apps/farming/src/game/crops.ts", import.meta.url), "utf8");
const fieldSql = readFileSync(new URL("../supabase/changes/20261213_novara_farming_complete_field_catalogue.sql", import.meta.url), "utf8");
const fruitSql = readFileSync(new URL("../supabase/changes/20261213_novara_farming_zz_fruit_patch.sql", import.meta.url), "utf8");
const landSql = readFileSync(new URL("../supabase/changes/20261214_novara_farming_land_reward_schedule_link.sql", import.meta.url), "utf8");
const gateSql = readFileSync(new URL("../supabase/changes/20261214_novara_farming_economy_verification_gate.sql", import.meta.url), "utf8");

function clientCatalog(source) {
  const rows = new Map();
  const pattern = /\{id:"([^"]+)"[^}]*?seedCost:([0-9.]+),sellPrice:([0-9.]+),(?:growSeconds|firstHarvestSeconds):([0-9]+)[^}]*?unlockLevel:([0-9]+)/g;
  for (const m of source.matchAll(pattern)) rows.set(m[1], {
    seed: Number(m[2]), sell: Number(m[3]), seconds: Number(m[4]), level: Number(m[5])
  });
  return rows;
}

function serverCaseMap(source, variable, endMarker) {
  const start = source.lastIndexOf(variable + ":=case p_crop_id");
  assert.notEqual(start, -1, `Missing server map: ${variable}`);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(end, -1, `Missing server map end: ${variable}`);
  const body = source.slice(start, end);
  const rows = new Map();
  for (const m of body.matchAll(/when\s+'([^']+)'\s+then\s+([0-9.]+)/gi)) rows.set(m[1], Number(m[2]));
  return rows;
}

test("all field and fruit seed prices and unlock levels match the canonical server maps", () => {
  const client = clientCatalog(cropsSource);
  const fieldPrice = serverCaseMap(fieldSql, "v_cost", "else 999999 end;");
  const fieldLevel = serverCaseMap(fieldSql, "v_required_level", "else 100 end;");
  const fruitPrice = serverCaseMap(fruitSql, "v_cost", "end;");
  const fruitLevel = serverCaseMap(fruitSql, "v_required_level", "end;");
  const fieldIds = [...client.keys()].filter(id => !["tomato","lemon","blueberry","orange","apple","banana"].includes(id));
  const fruitIds = ["tomato","lemon","blueberry","orange","apple","banana"];
  assert.equal(fieldIds.length, 23);
  for (const id of fieldIds) {
    assert.equal(fieldPrice.get(id), client.get(id).seed, `${id} field seed price mismatch`);
    assert.equal(fieldLevel.get(id), client.get(id).level, `${id} field unlock mismatch`);
  }
  for (const id of fruitIds) {
    assert.equal(fruitPrice.get(id), client.get(id).seed, `${id} fruit seed price mismatch`);
    assert.equal(fruitLevel.get(id), client.get(id).level, `${id} fruit unlock mismatch`);
  }
});

test("seed pricing is fixed per crop and independent of player XP level", () => {
  assert.doesNotMatch(fieldSql, /v_cost\s*:=\s*[^;]*(?:p_level|v_level|xp_level)[^;]*\*/i);
  assert.doesNotMatch(fruitSql, /v_cost\s*:=\s*[^;]*(?:p_level|v_level|xp_level)[^;]*\*/i);
});

test("land recovery remains fail-closed until audited reward and land schedules are activated", () => {
  assert.match(landSql, /v_cost:=ceil\(45\*v_daily\)/i);
  assert.match(landSql, /'land_economy_not_configured'/i);
  assert.match(gateSql, /economy_verified boolean not null default false/i);
  assert.match(gateSql, /not active[\s\S]*economy_verified=true[\s\S]*economy_audit_version is not null/i);
  assert.doesNotMatch(landSql, /insert into public\.novara_farm_land_economy_config/i);
  assert.doesNotMatch(landSql, /insert into public\.novara_farm_daily_reward_schedules/i);
});

test("catalogue exposes positive instant crop margins that must be included in future daily-net caps", () => {
  const catalog = clientCatalog(cropsSource);
  for (const [id, crop] of catalog) {
    if (["tomato","lemon","blueberry","orange","apple","banana"].includes(id)) continue;
    assert.ok(crop.sell > crop.seed, `${id} has no positive direct-sale margin; re-audit its economics`);
  }
});
