import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("NOVARA migration removes structural table privileges and unsafe default grants", () => {
  const sql = fs.readFileSync(
    "supabase/changes/20261212_novara_revoke_service_role_ddl_privileges.sql",
    "utf8"
  ).toLowerCase();

  assert.match(sql, /revoke truncate, references, trigger, maintain on table/);
  assert.match(sql, /from anon, authenticated, service_role/);
  assert.match(sql, /where n\.nspname = 'public'/);
  assert.match(sql, /c\.relname like 'novara/);
  assert.match(sql, /alter default privileges for role postgres in schema public/);
  assert.match(sql, /revoke all on tables from public, anon, authenticated, service_role/);
  assert.match(sql, /revoke all on sequences from public, anon, authenticated, service_role/);
  assert.match(sql, /alter default privileges for role postgres in schema public\s+revoke execute on functions from public, anon, authenticated, service_role/);
  assert.match(sql, /alter default privileges for role postgres\s+revoke execute on functions from public, anon, authenticated, service_role/);
  assert.doesNotMatch(sql, /revoke all privileges on table/);
  assert.match(sql, /audit service_role select\/insert grants remain intact/);
});
