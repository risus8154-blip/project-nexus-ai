import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const migration = readFileSync(new URL("../supabase/changes/20261215_remove_retired_multiplayer_objects.sql", import.meta.url), "utf8").toLowerCase();

test("forward migration removes only the retired multiplayer object namespace", () => {
  assert.ok(migration.includes("left(p.proname, 12) = 'novara_ludo_'"));
  assert.ok(migration.includes("left(tablename, 12) = 'novara_ludo_'"));
  assert.ok(migration.includes("left(sequence_name, 12) = 'novara_ludo_'"));
  assert.ok(migration.includes("insert into public.novara_wallet_balance_adjustments"));
  assert.ok(migration.includes("sum(delta)"));
  assert.ok(migration.includes("novara_wallet_balance_adjustment"));
  assert.ok(migration.includes("drop function if exists"));
  assert.ok(migration.includes("drop table if exists"));
  assert.match(migration, /drop sequence if exists/);
  assert.match(migration, /begin;/);
  assert.match(migration, /commit;/);
  assert.doesNotMatch(migration, /drop table if exists public\.novara_token_ledger/);
  assert.doesNotMatch(migration, /drop table if exists public\.novara_players/);
});
