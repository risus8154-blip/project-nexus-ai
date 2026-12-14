import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(new URL("../supabase/changes/20261214_novara_farming_fish_market.sql", import.meta.url), "utf8");
const worker = readFileSync(new URL("../worker/index.js", import.meta.url), "utf8");

test("Fish market migration adds every server-defined fish to the listing constraint", () => {
  for (const fish of ["silver_minnow","sunscale_perch","reed_carp","blueglass_trout","moonfin_koi"]) {
    assert.match(sql, new RegExp("'" + fish + "'"));
  }
  assert.match(sql, /novara_farm_market_listings_item_id_check/i);
  assert.match(sql, /novara_farm_market_action\(bigint,text,uuid,uuid,text,integer,numeric\)/i);
  assert.match(sql, /Expected current farm market item allow-list was not found/i);
});

test("Worker market allow-list accepts caught fish without accepting arbitrary items", () => {
  for (const fish of ["silver_minnow","sunscale_perch","reed_carp","blueglass_trout","moonfin_koi"]) {
    assert.match(worker, new RegExp('"' + fish + '"'));
  }
  assert.match(worker, /if \(!actions\.includes\(body\.action\).*crops\.includes\(body\.itemId\)/s);
});
