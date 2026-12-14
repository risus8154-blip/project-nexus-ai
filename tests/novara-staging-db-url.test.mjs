import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const script = new URL("../scripts/validate-novara-staging-db-url.mjs", import.meta.url);
const base = "postgresql://postgres:do-not-print-this@db.hzritlnejleigokmrimy.supabase.co:5432/postgres";

function run(url) {
  return spawnSync(process.execPath, [script.pathname], {
    encoding: "utf8",
    env: { ...process.env, STAGING_DB_URL: url ?? "" },
  });
}

test("accepts only the approved Staging direct database endpoint with SSL", () => {
  const result = run(base + "?sslmode=require");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /target validated/);
  assert.doesNotMatch(result.stdout + result.stderr, /do-not-print-this/);
});

test("rejects a different Supabase project host", () => {
  assert.notEqual(run("postgresql://postgres:pw@db.otherproject.supabase.co:5432/postgres?sslmode=require").status, 0);
});

test("rejects pooler ports and non-PostgreSQL protocols", () => {
  assert.notEqual(run("postgresql://postgres:pw@db.hzritlnejleigokmrimy.supabase.co:6543/postgres?sslmode=require").status, 0);
  assert.notEqual(run("https://postgres:pw@db.hzritlnejleigokmrimy.supabase.co:5432/postgres?sslmode=require").status, 0);
});

test("rejects missing credentials and URL fragments", () => {
  assert.notEqual(run("postgresql://db.hzritlnejleigokmrimy.supabase.co:5432/postgres?sslmode=require").status, 0);
  assert.notEqual(run(base + "?sslmode=require#unexpected").status, 0);
});

test("rejects a missing SSL requirement or a different database", () => {
  assert.notEqual(run(base).status, 0);
  assert.notEqual(run(base.replace(":5432/postgres", ":5432/template1") + "?sslmode=require").status, 0);
});

test("rejects malformed or missing connection strings without echoing secrets", () => {
  for (const value of ["not-a-url", undefined]) {
    const result = run(value);
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stdout + result.stderr, /do-not-print-this/);
  }
});
