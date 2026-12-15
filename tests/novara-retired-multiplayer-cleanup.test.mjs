import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const mini = readFileSync(new URL("../scripts/novara-miniapp.js", import.meta.url), "utf8");
const worker = readFileSync(new URL("../worker/index.js", import.meta.url), "utf8");
const cleanup = readFileSync(new URL("../supabase/changes/20261215_remove_retired_multiplayer_objects.sql", import.meta.url), "utf8").toLowerCase();
const worker = readFileSync(new URL("../worker/index.js", import.meta.url), "utf8");
const schema = readFileSync(new URL("../supabase/bootstrap/novara_staging_schema.sql", import.meta.url), "utf8").toLowerCase();
const roadmap = JSON.parse(readFileSync(new URL("../config/novara-public-roadmap.json", import.meta.url), "utf8"));

test("retired multiplayer game has no client or Worker entry points", () => {
  assert.doesNotMatch(html, /data-tab="ludo"|panel-ludo|data-ludo-stake|ludoBoardGrid/i);
  assert.doesNotMatch(mini, /Ludo|ludo|\/api\/ludo/i);
  assert.doesNotMatch(worker, /handleLudo|\/api\/ludo|novara_ludo_/i);
});

test("clean-install schema and roadmap do not include the retired game", () => {
  assert.doesNotMatch(schema, /novara_ludo_/i);
  assert.equal(JSON.stringify(roadmap).toLowerCase().includes("ludo"), false);
});

test("forward cleanup removes only the retired game namespace", () => {
  assert.ok(cleanup.includes("insert into public.novara_wallet_balance_adjustments"));
  assert.ok(cleanup.includes("sum(delta)"));
  assert.ok(cleanup.includes("novara_wallet_balance_adjustment"));
  assert.ok(migration.includes("left(p.proname, 12) = 'novara_ludo_'"));
  assert.ok(migration.includes("left(tablename, 12) = 'novara_ludo_'"));
  assert.ok(migration.includes("left(sequence_name, 12) = 'novara_ludo_'"));
  assert.ok(cleanup.includes("drop function if exists"));
  assert.ok(cleanup.includes("drop table if exists"));
  assert.match(cleanup, /drop sequence if exists/);
  assert.doesNotMatch(cleanup, /drop table if exists public\.novara_token_ledger|drop table if exists public\.novara_farms/);
});
