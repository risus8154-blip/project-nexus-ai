import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const migration = readFileSync(
  new URL('../supabase/changes/20261218_novara_farming_market_cross_account_idempotency.sql', import.meta.url),
  'utf8',
);

test('market action IDs are serialized globally across player accounts', () => {
  assert.match(migration, /pg_advisory_xact_lock\(pg_catalog\.hashtextextended\(p_action_id::text, 0\)\)/);
});

test('same-account retries return the original result as duplicates', () => {
  assert.match(migration, /action_id=p_action_id and telegram_user_id=p_telegram_user_id[\s\S]*?jsonb_build_object\('duplicate',true\)/);
});

test('cross-account action ID reuse returns a controlled conflict before settlement', () => {
  const conflictAt = migration.indexOf("'action_id_conflict'");
  const patchApplyAt = migration.indexOf('execute v_def;');
  assert.notEqual(conflictAt, -1, 'controlled conflict response must be present');
  assert.notEqual(patchApplyAt, -1, 'patched function must be installed only after guards');
  assert.ok(conflictAt < patchApplyAt, 'conflict guard must be part of the function before it is applied');
});
