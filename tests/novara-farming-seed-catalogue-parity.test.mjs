import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const crops = readFileSync(new URL("../apps/farming/src/game/crops.ts", import.meta.url), "utf8");
const fieldSql = readFileSync(new URL("../supabase/changes/20261213_novara_farming_complete_field_catalogue.sql", import.meta.url), "utf8");
const fruitSql = readFileSync(new URL("../supabase/changes/20261213_novara_farming_zz_fruit_patch.sql", import.meta.url), "utf8");

function frontendCatalog(source) {
  const rows = new Map();
  const pattern = /\{id:"([^"]+)"[^}]*?seedCost:([0-9.]+)[^}]*?unlockLevel:([0-9]+)/g;
  for (const match of source.matchAll(pattern)) {
    rows.set(match[1], { price: Number(match[2]), level: Number(match[3]) });
  }
  return rows;
}

function sqlCaseMap(source, variable) {
  const escaped = variable.replace(/[.*+?^\x24{}()|[\]\\]/g, "\\$&");
  const block = source.match(new RegExp(escaped + String.raw`:=case p_crop_id([\\s\\S]*?)end;`, "i"));
  assert.ok(block, `Missing server-side ${variable} map`);
  const rows = new Map();
  for (const match of block[1].matchAll(/when\s+'([^']+)'\s+then\s+([0-9.]+)/gi)) {
    rows.set(match[1], Number(match[2]));
  }
  return rows;
}

test("field seed prices and XP unlock levels match the canonical client catalogue", () => {
  const client = frontendCatalog(crops);
  const prices = sqlCaseMap(fieldSql, "v_cost");
  const levels = sqlCaseMap(fieldSql, "v_required_level");
  const fieldIds = [...client.keys()].filter(id => !["tomato", "lemon", "blueberry", "orange", "apple", "banana"].includes(id));

  assert.equal(fieldIds.length, 23, "expected all 23 field crops");
  for (const id of fieldIds) {
    assert.equal(prices.get(id), client.get(id).price, `${id} seed price differs between client and server`);
    assert.equal(levels.get(id), client.get(id).level, `${id} XP unlock differs between client and server`);
  }
});

test("fruit seed prices and XP unlock levels match the canonical client catalogue", () => {
  const client = frontendCatalog(crops);
  const prices = sqlCaseMap(fruitSql, "v_cost");
  const levels = sqlCaseMap(fruitSql, "v_required_level");
  const fruitIds = ["tomato", "lemon", "blueberry", "orange", "apple", "banana"];

  for (const id of fruitIds) {
    assert.ok(client.has(id), `${id} missing from client catalogue`);
    assert.equal(prices.get(id), client.get(id).price, `${id} seed price differs between client and server`);
    assert.equal(levels.get(id), client.get(id).level, `${id} XP unlock differs between client and server`);
  }
});

test("seed pricing is crop-fixed, not multiplied by the player's current XP level", () => {
  assert.doesNotMatch(fieldSql, /v_cost\s*:=\s*[^;]*(?:p_level|v_level|xp_level)[^;]*\*/i);
  assert.doesNotMatch(fruitSql, /v_cost\s*:=\s*[^;]*(?:p_level|v_level|xp_level)[^;]*\*/i);
});
