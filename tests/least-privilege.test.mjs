import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("NOVARA service_role does not retain unnecessary table-structure privileges", () => {
  const sql = fs.readFileSync(
    "supabase/changes/20261212_novara_revoke_service_role_ddl_privileges.sql",
    "utf8"
  ).toLowerCase();

  assert.match(sql, /revoke truncate, references, trigger, maintain on table/);
  assert.match(sql, /from service_role/);
  assert.match(sql, /where n\.nspname = 'public'/);
  assert.match(sql, /c\.relname like 'novara/);
  assert.doesNotMatch(sql, /revoke all privileges/);
  assert.match(sql, /select\/insert\/update\/delete permissions unchanged/);
});
