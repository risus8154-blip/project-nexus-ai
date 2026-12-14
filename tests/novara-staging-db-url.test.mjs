import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";

const script = new URL("../scripts/validate-novara-staging-db-url.mjs", import.meta.url);
const base = "postgresql://postgres.hzritlnejleigokmrimy:do-not-print-this@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres";

function run(url) {
  return spawnSync(process.execPath, [script.pathname], {
    encoding: "utf8",
    env: { ...process.env, STAGING_DB_URL: url ?? "" },
  });
}

test("accepts the approved NOVARA Staging IPv4 session-pooler endpoint with SSL", () => {
  const result = run(base + "?sslmode=require");
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /IPv4 session-pooler target validated/);
  assert.doesNotMatch(result.stdout + result.stderr, /do-not-print-this/);
});

test("rejects direct IPv6 endpoints because GitHub-hosted runners are IPv4-only", () => {
  const direct = run("postgresql://postgres:pw@db.hzritlnejleigokmrimy.supabase.co:5432/postgres?sslmode=require");
  assert.notEqual(direct.status, 0);
  assert.match(direct.stderr, /staging_session_pooler_host/);
});

test("rejects a different pooler project username or region/host", () => {
  const wrongUser = run(base.replace("postgres.hzritlnejleigokmrimy", "postgres.otherproject") + "?sslmode=require");
  assert.notEqual(wrongUser.status, 0);
  assert.match(wrongUser.stderr, /staging_pooler_username/);
  const wrongHost = run(base.replace("aws-0-ap-southeast-1", "aws-0-us-east-1") + "?sslmode=require");
  assert.notEqual(wrongHost.status, 0);
  assert.match(wrongHost.stderr, /staging_session_pooler_host/);
});

test("rejects transaction pooler mode and non-PostgreSQL protocols", () => {
  const transaction = run(base.replace(":5432/", ":6543/") + "?sslmode=require");
  assert.notEqual(transaction.status, 0);
  assert.match(transaction.stderr, /session_mode_port/);
  assert.notEqual(run("https://postgres:pw@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require").status, 0);
});

test("rejects missing password, wrong database, missing SSL and URL fragments", () => {
  const noPassword = run("postgresql://postgres.hzritlnejleigokmrimy@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres?sslmode=require");
  assert.notEqual(noPassword.status, 0);
  assert.match(noPassword.stderr, /password_present/);
  assert.notEqual(run(base.replace(":5432/postgres", ":5432/template1") + "?sslmode=require").status, 0);
  assert.match(run(base).stderr, /sslmode/);
  assert.notEqual(run(base + "?sslmode=require#unexpected").status, 0);
});

test("rejects malformed or missing connection strings without echoing secrets", () => {
  for (const value of ["not-a-url", undefined]) {
    const result = run(value);
    assert.notEqual(result.status, 0);
    assert.doesNotMatch(result.stdout + result.stderr, /do-not-print-this/);
  }
});
