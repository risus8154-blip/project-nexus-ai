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

function matchingClose(source, openIndex, openChar, closeChar) {
  let depth = 0;
  let quote = null;
  for (let index = openIndex; index < source.length; index += 1) {
    const char = source[index];
    if (quote) {
      if (char === quote && source[index + 1] === quote) {
        index += 1;
      } else if (char === quote && source[index - 1] !== "\\") {
        quote = null;
      }
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      continue;
    }
    if (char === openChar) depth += 1;
    if (char === closeChar && --depth === 0) return index;
  }
  return -1;
}

function splitTopLevel(value) {
  const parts = [];
  let start = 0;
  let depth = 0;
  let quote = null;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (quote) {
      if (char === quote && value[index + 1] === quote) index += 1;
      else if (char === quote && value[index - 1] !== "\\") quote = null;
      continue;
    }
    if (char === "'" || char === '"') quote = char;
    else if (char === "(") depth += 1;
    else if (char === ")") depth -= 1;
    else if (char === "," && depth === 0) {
      parts.push(value.slice(start, index).trim());
      start = index + 1;
    }
  }
  const tail = value.slice(start).trim();
  if (tail) parts.push(tail);
  return parts;
}

function collectWorkerCalls(source) {
  const calls = [];
  const pattern = /supabaseRpc\(\s*env\s*,\s*["'`]([a-z][a-z0-9_]*)["'`]\s*,\s*\{/g;
  for (const match of source.matchAll(pattern)) {
    const open = match.index + match[0].lastIndexOf("{");
    const close = matchingClose(source, open, "{", "}");
    assert.notEqual(close, -1, "Unclosed RPC argument object for " + match[1]);
    const objectSource = source.slice(open + 1, close);
    const keys = [...new Set(
      [...objectSource.matchAll(/\b(p_[a-z0-9_]+)\s*:/g)].map((item) => item[1])
    )].sort();
    calls.push({ name: match[1], keys });
  }
  return calls;
}

function collectSqlSignatures(files) {
  const signatures = new Map();
  const pattern = /create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-z][a-z0-9_]*)\s*\(/gi;
  for (const file of files) {
    const sql = fs.readFileSync(file, "utf8");
    for (const match of sql.matchAll(pattern)) {
      const open = match.index + match[0].lastIndexOf("(");
      const close = matchingClose(sql, open, "(", ")");
      if (close === -1) continue;
      const args = splitTopLevel(sql.slice(open + 1, close)).map((arg) => {
        const parsed = arg.match(/^(?:(?:inout|in|out|variadic)\s+)?["']?([a-z_][a-z0-9_]*)["']?\s+/i);
        return parsed ? parsed[1].toLowerCase() : null;
      });
      if (args.some((arg) => !arg)) continue;
      const name = match[1].toLowerCase();
      if (!signatures.has(name)) signatures.set(name, []);
      signatures.get(name).push({ args: args.sort(), file });
    }
  }
  return signatures;
}

test("every statically referenced Farming Worker RPC has a tracked SQL function source", () => {
  const workerSource = fs.readFileSync(routePath, "utf8");
  const sqlFiles = migrationRoots.flatMap(walkSqlFiles);
  assert.ok(sqlFiles.length > 0, "Farming SQL migration sources must be present");

  const calls = collectWorkerCalls(workerSource);
  const signatures = collectSqlSignatures(sqlFiles);
  const missing = [...new Set(calls.map((call) => call.name))]
    .filter((name) => !signatures.has(name));

  assert.ok(calls.length >= 20, "Expected the complete Farming route RPC surface");
  assert.deepEqual(
    missing,
    [],
    "Worker RPCs missing tracked SQL function definitions: " + missing.join(", ")
  );
});

test("Worker RPC argument names match a tracked SQL function signature", () => {
  const workerSource = fs.readFileSync(routePath, "utf8");
  const sqlFiles = migrationRoots.flatMap(walkSqlFiles);
  const signatures = collectSqlSignatures(sqlFiles);
  const mismatches = [];

  for (const call of collectWorkerCalls(workerSource)) {
    const candidates = signatures.get(call.name) || [];
    if (!candidates.some((candidate) =>
      JSON.stringify(candidate.args) === JSON.stringify(call.keys)
    )) {
      mismatches.push({
        function: call.name,
        workerArguments: call.keys,
        sqlSignatures: candidates.map((candidate) => ({
          arguments: candidate.args,
          file: path.relative(root, candidate.file)
        }))
      });
    }
  }

  assert.deepEqual(mismatches, [], "Worker/SQL RPC argument contract mismatches");
});

test("the Farming RPC source contract includes read, claim, progression, market and gameplay actions", () => {
  const names = new Set(collectWorkerCalls(fs.readFileSync(routePath, "utf8")).map((call) => call.name));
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
