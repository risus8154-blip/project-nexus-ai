import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeMigrationContent, collectMigrationInventory } from '../scripts/audit-novara-migration-dependencies.mjs';

test('NOVARA migration inventory reports DDL, function patches, and security markers', () => {
  const sql = `
    begin;
    create table if not exists public.novara_farm_demo (id bigint);
    alter table public.novara_farm_demo enable row level security;
    create or replace function public.novara_farm_demo_action(p_id bigint)
      returns void language plpgsql security definer set search_path=''
      as $$ begin perform public.novara_farm_helper(p_id); end; $$;
    do $$ begin
      perform pg_get_functiondef('public.novara_farm_action(bigint)'::regprocedure);
    end $$;
    revoke all on function public.novara_farm_demo_action(bigint) from public;
    grant execute on function public.novara_farm_demo_action(bigint) to service_role;
    commit;
  `;

  const result = analyzeMigrationContent('demo.sql', sql);
  assert.deepEqual(result.statements.createsTables, ['novara_farm_demo']);
  assert.deepEqual(result.statements.altersTables, ['novara_farm_demo']);
  assert.deepEqual(result.statements.createsFunctions, ['novara_farm_demo_action']);
  assert.equal(result.patchesExistingFunctionText, true);
  assert.equal(result.transactionWrapped, true);
  assert.equal(result.usesCatalogIntrospection, true);
  assert.ok(result.statements.securityMarkers.includes('rls-enable'));
  assert.ok(result.statements.securityMarkers.includes('security-definer'));
  assert.ok(result.statements.securityMarkers.includes('revoke'));
  assert.ok(result.statements.securityMarkers.includes('grant-execute'));
});

test('NOVARA migration inventory does not claim a dependency order', () => {
  const result = analyzeMigrationContent('simple.sql', 'create table public.novara_farm_demo(id int);');
  assert.equal(result.patchesExistingFunctionText, false);
  assert.equal(result.usesDynamicSql, false);
  assert.deepEqual(result.statements.createsTables, ['novara_farm_demo']);
});

test('NOVARA migration inventory scans the complete tracked SQL change set', async () => {
  const inventory = await collectMigrationInventory();
  assert.equal(inventory.length, 61);
  assert.ok(inventory.some(item => item.file === '20261213_novara_farming_token_economy.sql'));
  assert.ok(inventory.some(item => item.file === '20261214_novara_farming_field_action_rate_limit.sql' && item.patchesExistingFunctionText));
  assert.ok(inventory.some(item => item.file === '20261214_novara_farming_progression_xp_status_forward_fix.sql'));
  assert.ok(inventory.some(item => item.file === '20261215_remove_retired_multiplayer_objects.sql'));
});
