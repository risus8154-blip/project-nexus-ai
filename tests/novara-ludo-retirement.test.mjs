import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [html, client, worker, migration, schema, ludoBase] = await Promise.all([
  readFile(new URL("../index.html", import.meta.url), "utf8"),
  readFile(new URL("../scripts/novara-miniapp.js", import.meta.url), "utf8"),
  readFile(new URL("../worker/index.js", import.meta.url), "utf8"),
  readFile(new URL("../supabase/changes/20261215_novara_ludo_permanent_removal.sql", import.meta.url), "utf8"),
  readFile(new URL("../supabase/bootstrap/novara_staging_schema.sql", import.meta.url), "utf8"),
  readFile(new URL("../supabase/changes/20261212_novara_ludo_1v1.sql", import.meta.url), "utf8")
]);

test("NOVARA Mini App no longer exposes Ludo UI or client gameplay", () => {
  assert.doesNotMatch(html, /1v1 Ludo|panel-ludo|data-ludo-stake|ludoBoardGrid/i);
  assert.doesNotMatch(client, /Ludo|ludo|\/api\/ludo/i);
});

test("NOVARA Worker no longer exposes Ludo gameplay endpoints or handlers", () => {
  assert.doesNotMatch(worker, /handleLudo|\/api\/ludo|novara_ludo_queue|novara_ludo_get_state|novara_ludo_roll|novara_ludo_move|novara_ludo_cancel_waiting/i);
});

test("Worker preserves the shared Farming wallet without Ludo dependencies", () => {
  assert.match(worker, /novara_farm_wallet_adjustment/);
  assert.match(worker, /addFarmWalletAdjustment/);
  assert.doesNotMatch(worker, /ludo/i);
});

test("planned 1v1 Ludo schema is retained without enabling Worker gameplay", () => {
  assert.match(ludoBase, /create table if not exists public\\.novara_ludo_matches/i);
  assert.match(ludoBase, /create table if not exists public\\.novara_ludo_wallet_ledger/i);
  assert.match(ludoBase, /stake_amount in \\(1, 3, 5\\)/i);
  assert.doesNotMatch(schema, /novara_ludo/i); // Current Staging snapshot predates Ludo activation.
  assert.doesNotMatch(migration, /drop\\s+(table|function)/i);
  assert.match(migration, /schema preservation guard/i);
  assert.match(migration, /comment on table public\\.novara_ludo_matches/i);
  assert.match(migration, /comment on table public\\.novara_ludo_wallet_ledger/i);
});
