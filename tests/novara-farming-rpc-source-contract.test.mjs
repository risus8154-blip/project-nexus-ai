import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const routePath = path.join(root, "worker", "farming-routes.js");
const migrationRoots = [
  path.join(root, "supabase", "changes"),
  path.join(root, "supabase", "recovered", "staging")
];

function walkSqlFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return walkSqlFiles(fullPath);
    return entry.isFile() && entry.name.endsWith(".sql") ? [fullPath] : [];
  });
}

function collectWorkerRpcNames(source) {
  return [...new Set(
    [...source.matchAll(/supabaseRpc\(\s*env\s*,\s*["'`]([a-z][a-z0-9_]*)["'`]/g)]
      .map((match) => match[1])
  )].sort();
}

function collectSqlFunctionNames(files) {
  const names = new Set();
  for (const file of files) {
    const sql = fs.readFileSync(file, "utf8");
    for (const match of sql.matchAll(
      /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z][a-z0-9_]*)\s*\(/gi
    )) {
      names.add(match[1].toLowerCase());
    }
  }
  return names;
}

test("every statically referenced Farming Worker RPC has a tracked SQL function source", () => {
  const workerSource = fs.readFileSync(routePath, "utf8");
  const sqlFiles = migrationRoots.flatMap(walkSqlFiles);
  assert.ok(sqlFiles.length > 0, "Farming SQL migration sources must be present");

  const workerRpcs = collectWorkerRpcNames(workerSource);
  const sqlFunctions = collectSqlFunctionNames(sqlFiles);
  const missing = workerRpcs.filter((name) => !sqlFunctions.has(name));

  assert.ok(workerRpcs.length >= 20, "Expected the complete Farming route RPC surface");
  assert.deepEqual(
    missing,
    [],
    "Worker RPCs missing tracked SQL function definitions: " + missing.join(", ")
  );
});

test("the Farming RPC source contract includes read, claim, progression, market and gameplay actions", () => {
  const workerSource = fs.readFileSync(routePath, "utf8");
  const names = new Set(collectWorkerRpcNames(workerSource));

  for (const name of [
    "novara_farm_get_state",
    "novara_farm_get_progression",
    "novara_farm_get_daily_board",
    "novara_farm_claim_delivery",
    "novara_farm_claim_chore",
    "novara_farm_claim_daily_token_reward",
    "novara_farm_upgrade_land",
    "novara_farm_action",
    "novara_farm_fishing_action",
    "novara_farm_cook",
    "novara_farm_market_action",
    "novara_farm_sell_crop"
  ]) {
    assert.ok(names.has(name), "Missing expected Worker RPC reference: " + name);
  }
});
