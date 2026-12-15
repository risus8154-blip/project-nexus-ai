import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql = readFileSync(
  new URL("../supabase/changes/20261214_novara_farming_cooking.sql", import.meta.url),
  "utf8",
);

test("Cooking is restricted to the supported recipes and bounded quantities", () => {
  for (const recipe of ["vegetable_stew", "fruit_salad", "farmhouse_omelette"]) {
    assert.match(sql, new RegExp("'" + recipe + "'"));
  }
  assert.match(sql, /p_quantity not between 1 and 5/i);
  assert.match(sql, /p_recipe_id not in \('vegetable_stew','fruit_salad','farmhouse_omelette'\)/i);
});

test("Cooking requires an active adult Telegram-bound player", () => {
  assert.match(sql, /p\.status='active'/i);
  assert.match(sql, /declared_age_years between 18 and 120/i);
  assert.match(sql, /age_attested_at is not null/i);
  assert.match(sql, /b\.revoked_at is null/i);
});

test("Cooking serializes player actions and rejects cross-player action-id reuse", () => {
  assert.match(sql, /pg_advisory_xact_lock\(p_telegram_user_id\)/i);
  assert.match(sql, /pg_advisory_xact_lock\(pg_catalog\.hashtextextended\(p_action_id::text,0\)\)/i);
  assert.match(sql, /action_id=p_action_id and telegram_user_id=p_telegram_user_id/i);
  assert.match(sql, /action_id_conflict/i);
  assert.match(sql, /duplicate',true/i);
});

test("Cooking locks and validates all ingredients before consuming any", () => {
  assert.match(sql, /lock and validate every ingredient before changing any quantity/i);
  assert.match(sql, /from public\.novara_farm_inventory[\s\S]*?for update/i);
  assert.match(sql, /insufficient_ingredients/i);
  assert.match(sql, /set quantity=quantity-v_ingredient\.required/i);
});

test("Cooking grants recipe inventory only and cannot mint NOVARA", () => {
  assert.match(sql, /insert into public\.novara_farm_inventory\(telegram_user_id,item_id,quantity\)/i);
  assert.match(sql, /set quantity=public\.novara_farm_inventory\.quantity\+excluded\.quantity/i);
  assert.doesNotMatch(sql, /insert into public\.novara_farm_token_ledger/i);
  assert.doesNotMatch(sql, /insert into public\.novara_token_ledger/i);
});

test("Cooking tables and privileged RPC are inaccessible to public client roles", () => {
  assert.match(sql, /alter table public\.novara_farm_cook_actions enable row level security/i);
  assert.match(sql, /revoke all on public\.novara_farm_cook_actions from public,anon,authenticated/i);
  assert.match(sql, /security definer set search_path=''/i);
  assert.match(sql, /revoke all on function public\.novara_farm_cook\(bigint,text,integer,uuid\) from public,anon,authenticated/i);
  assert.match(sql, /grant execute on function public\.novara_farm_cook\(bigint,text,integer,uuid\) to service_role/i);
});
