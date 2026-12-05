#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

// Inventory includes the deployed read-only MCP catalogue and Web3 gateway functions.
const root = "supabase/functions";
const errors = [];
const expected = [
  "nexus-binance-ws-ingest", "nexus-airdrop-discovery", "nexus-gateio-ingest",
  "nexus-bitget-ingest", "nexus-worker-runner", "nexus-email-reporter",
  "nexus-cloudflare-readonly", "nexus-binance-trades", "nexus-coinbase-ingest",
  "nexus-htx-ingest", "nexus-okx-ingest", "nexus-kucoin-ingest",
  "nexus-mexc-ingest", "nexus-upbit-ingest", "nexus-market-ingest",
  "nexus-kraken-ingest", "nexus-cryptocom-ingest", "nexus-ai-engine",
  "nexus-bybit-ingest", "nexus-model-discovery",
  "nexus-mcp-server", "nexus-web3-readonly"
];
const patterns = [
  ["PEM private key", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/],
  ["GitHub token", /gh[pousr]_[A-Za-z0-9_]{30,}/],
  ["AWS access key", /AKIA[0-9A-Z]{16}/],
  ["Resend API key", /re_[A-Za-z0-9]{25,}/],
  ["Google API key", /AIzaSy[A-Za-z0-9_-]{30,}/],
  ["OpenAI API key", /sk-[A-Za-z0-9_-]{20,}/],
  ["OpenRouter API key", /sk-or-v1-[A-Za-z0-9]{20,}/],
  ["JWT literal", /eyJhbGciOi[A-Za-z0-9_-]{20,}/],
  ["Slack token", /xox[baprs]-[A-Za-z0-9-]{20,}/]
];

for (const slug of expected) {
  const file = path.join(root, slug, "index.ts");
  if (!fs.existsSync(file)) {
    errors.push("Missing recovered function source: " + file);
    continue;
  }
  const content = fs.readFileSync(file, "utf8");
  for (const [label, pattern] of patterns) {
    if (pattern.test(content)) errors.push("Possible " + label + " in " + file);
  }
}

// New isolated source candidate is validated for credentials, but is not
// counted as a recovered/deployed function in the historical manifest.
for (const slug of ["nexus-paper-trading-runner", "nexus-memory-semantic", "nexus-paperclip-bridge"]) {
  const file = path.join(root, slug, "index.ts");
  if (!fs.existsSync(file)) {
    errors.push("Missing new isolated function source: " + file);
    continue;
  }
  const content = fs.readFileSync(file, "utf8");
  for (const [label, pattern] of patterns) {
    if (pattern.test(content)) errors.push("Possible " + label + " in " + file);
  }
}

const dirs = fs.readdirSync(root, { withFileTypes: true })
  .filter(entry => entry.isDirectory())
  .map(entry => entry.name)
  .sort();
const sourceOnly = ["nexus-paper-trading-runner", "nexus-game-discovery", "nexus-game-agent-runner", "nexus-game-strategy", "nexus-game-account-link", "nexus-memory-semantic", "nexus-paperclip-bridge"];
const unexpected = dirs.filter(name => name !== "_shared" && !expected.includes(name) && !sourceOnly.includes(name));
if (unexpected.length) errors.push("Unexpected function directories: " + unexpected.join(", "));

const databaseTypes = "supabase/database.types.ts";
if (!fs.existsSync(databaseTypes) || !fs.readFileSync(databaseTypes, "utf8").includes("export type Database =")) {
  errors.push("Generated public database type snapshot is missing or invalid.");
}

const manifest = fs.readFileSync(path.join(root, "SNAPSHOT_MANIFEST.md"), "utf8");
for (const slug of expected) {
  if (!manifest.includes("| " + slug + " |")) errors.push("Manifest entry missing: " + slug);
}

if (errors.length) {
  for (const error of errors) console.error("FAIL:", error);
  process.exit(1);
}
console.log("PASS: all " + expected.length + " recovered Edge Function files exist.");
console.log("PASS: snapshot manifest contains all deployed function entries.");
console.log("PASS: generated public database types are present.");
console.log("PASS: no high-confidence credential patterns found.");
console.log("Note: pattern scanning is not a guarantee that all secret formats are absent.");
