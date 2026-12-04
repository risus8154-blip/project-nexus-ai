import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const errors = [];
const warnings = [];

function fail(message) {
  errors.push(message);
}

function exists(relativePath) {
  return fs.existsSync(path.join(root, relativePath));
}

function walk(directory, output = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if ([".git", "node_modules", ".next", "dist", "build"].includes(entry.name)) {
      continue;
    }

    const absolute = path.join(directory, entry.name);
    const relative = path.relative(root, absolute);

    if (entry.isDirectory()) {
      walk(absolute, output);
    } else if (entry.isFile()) {
      output.push(relative);
    }
  }

  return output;
}

const requiredFiles = ["README.md", "index.html"];

for (const file of requiredFiles) {
  if (!exists(file)) fail(`Required repository file is missing: ${file}`);
}

if (exists("index.html")) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

  const requiredHtmlChecks = [
    [/<!doctype html>/i, "HTML doctype"],
    [/<html\b/i, "html root element"],
    [/<\/html\s*>/i, "closing html element"],
    [/<meta\s+[^>]*name=["']viewport["']/i, "viewport meta tag"],
    [/<title\b[^>]*>[\s\S]*?<\/title>/i, "document title"],
  ];

  for (const [pattern, label] of requiredHtmlChecks) {
    if (!pattern.test(html)) fail(`index.html is missing ${label}.`);
  }

  // Syntax-check inline JavaScript without executing browser code.
  const scriptPattern = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let match;
  let scriptNumber = 0;

  while ((match = scriptPattern.exec(html)) !== null) {
    const attributes = match[1] || "";
    const code = match[2] || "";

    if (/\bsrc\s*=/.test(attributes) || !code.trim()) continue;

    scriptNumber += 1;
    const isModule = /\btype\s*=\s*["']module["']/i.test(attributes);
    const extension = isModule ? ".mjs" : ".cjs";
    const tempFile = path.join(
      os.tmpdir(),
      `nexus-inline-${process.pid}-${scriptNumber}${extension}`,
    );

    try {
      fs.writeFileSync(tempFile, code, "utf8");
      const check = spawnSync(process.execPath, ["--check", tempFile], {
        encoding: "utf8",
        timeout: 15000,
      });

      if (check.status !== 0) {
        fail(
          `Inline JavaScript block ${scriptNumber} failed syntax check: ${(
            check.stderr || check.stdout || "unknown syntax error"
          ).trim().slice(0, 1200)}`,
        );
      }
    } finally {
      try {
        fs.unlinkSync(tempFile);
      } catch {
        // Temporary-file cleanup is best effort.
      }
    }
  }

  if (scriptNumber === 0) {
    warnings.push("No inline JavaScript blocks were syntax-checked.");
  }
}

// Validate the new Agent Control Center browser module and its fail-closed guardrails.
const agentControlPath = "scripts/nexus-agent-control.mjs";
if (!exists(agentControlPath)) {
  fail("Agent Control Center browser module is missing.");
} else {
  const agentModule = fs.readFileSync(path.join(root, agentControlPath), "utf8");
  const syntax = spawnSync(process.execPath, ["--check", path.join(root, agentControlPath)], {
    encoding: "utf8",
    timeout: 15000,
  });
  if (syntax.status !== 0) {
    fail("Agent Control Center module failed syntax check: " + (syntax.stderr || syntax.stdout || "unknown syntax error").trim().slice(0, 1200));
  }
  for (const required of [
    'const REQUIRED_PERMISSIONS = ["read_assigned_task", "public_web_research", "write_task_result", "write_worker_logs"]',
    'rest("nexus_ai_tasks"',
    "user_id: session.user.id",
    'task_type: "public_research"',
    'execution_scope: "public_web_research_only"',
  ]) {
    if (!agentModule.includes(required)) fail("Agent Control Center is missing required guardrail: " + required);
  }
  if (/SUPABASE_SERVICE_ROLE_KEY|service_role|worker_key|private_key|seed_phrase/i.test(agentModule)) {
    fail("Agent Control Center browser module must not contain privileged credentials or wallet-secret references.");
  }
  if (!exists(".assetsignore") || !fs.readFileSync(path.join(root, ".assetsignore"), "utf8").includes("!scripts/nexus-agent-control.mjs")) {
    fail("Agent Control Center module is not included in the Cloudflare static asset allowlist.");
  }
}

// Validate navigation targets and duplicate HTML IDs in the single-page app.
if (exists("index.html")) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const ids = new Set();
  const duplicateIds = new Set();
  const idPattern = /\bid\s*=\s*["']([^"']+)["']/gi;
  let idMatch;

  while ((idMatch = idPattern.exec(html)) !== null) {
    const id = idMatch[1];
    if (ids.has(id)) duplicateIds.add(id);
    ids.add(id);
  }

  for (const id of duplicateIds) {
    fail("Duplicate HTML id detected: " + id);
  }

  const pagePattern = /\bdata-page\s*=\s*["']([a-zA-Z0-9_-]+)["']/gi;
  let pageMatch;

  while ((pageMatch = pagePattern.exec(html)) !== null) {
    const pageId = "page-" + pageMatch[1];
    if (!html.includes('id="' + pageId + '"') && !html.includes("id='" + pageId + "'")) {
      fail("Navigation item points to a missing page section: " + pageId);
    }
  }
}

// Fail on high-confidence private credentials in tracked source files.
// Supabase publishable keys are intentionally not treated as secrets.
const secretPatterns = [
  ["Supabase secret key", /\bsb_secret_[A-Za-z0-9_-]{20,}\b/g],
  ["Supabase service-role secret assignment", /(?:SUPABASE_SERVICE_ROLE_KEY|service_role)\s*[:=]\s*['"][^'"]{20,}['"]/gi],
  ["Cloudflare API token assignment", /CLOUDFLARE_API_TOKEN\s*[:=]\s*['"][^'"]{20,}['"]/gi],
  ["GitHub classic token", /\bgh[pousr]_[A-Za-z0-9]{30,}\b/g],
  ["GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{35,}\b/g],
  ["Resend API key", /\bre_[A-Za-z0-9]{20,}\b/g],
  ["Private key block", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
];

const files = walk(root);

for (const relativePath of files) {
  const basename = path.basename(relativePath);

  if (
    (basename === ".env" || basename.startsWith(".env.")) &&
    basename !== ".env.example"
  ) {
    fail(`Environment file must not be committed: ${relativePath}`);
    continue;
  }

  if (!/\.(html?|m?js|cjs|json|md|yml|yaml|css|txt)$/i.test(relativePath)) {
    continue;
  }

  let content;
  try {
    content = fs.readFileSync(path.join(root, relativePath), "utf8");
  } catch {
    continue;
  }

  for (const [label, pattern] of secretPatterns) {
    pattern.lastIndex = 0;
    if (pattern.test(content)) {
      fail(`Potential ${label} detected in ${relativePath}. Secret value is not printed.`);
    }
  }
}

// A known repository anomaly: do not silently treat this file as application code.
if (exists("supabase-client.js")) {
  const candidate = fs.readFileSync(
    path.join(root, "supabase-client.js"),
    "utf8",
  );

  if (/^\s*<!doctype html>/i.test(candidate)) {
    warnings.push(
      "supabase-client.js begins with an HTML document rather than JavaScript. It is excluded from automatic edits until an owner reviews it.",
    );
  }
}

// This repository currently has no package manifest or Supabase source tree.
// Keep the report explicit so a green static check is not mistaken for a full build.
if (!exists("package.json")) {
  warnings.push("No package.json exists; this run is a static repository check, not a full application build.");
}

if (!exists("supabase/functions")) {
  warnings.push("supabase/functions is not tracked in this repository yet; deployed Edge Functions are outside this CI check.");
}

if (!exists("supabase/migrations")) {
  warnings.push("supabase/migrations is not tracked in this repository yet; database migrations are outside this CI check.");
}


 // Server-side paper trading release gates. Keep these checks in sync with production migrations. Static checks only; they do not
 // prove that a database migration, Edge Function, scheduler or live service
 // has been deployed.
const paperSqlPath = "supabase/changes/20261202_server_paper_trading.sql";
const paperRunnerPath = "supabase/functions/nexus-paper-trading-runner/index.ts";
if (exists(paperSqlPath) && exists(paperRunnerPath)) {
  const paperSql = fs.readFileSync(path.join(root, paperSqlPath), "utf8");
  const runner = fs.readFileSync(path.join(root, paperRunnerPath), "utf8");
  if (/@supabase\/supabase-js|from\s+["']npm:/i.test(runner)) {
    fail("Paper runner must use the reviewed dependency-free REST client.");
  }
  if (!runner.includes("createDatabaseClient") || !runner.includes('Authorization: "Bearer " + serviceRoleKey')) {
    fail("Paper runner is missing its server-only authenticated REST client.");
  }
  const sqlLower = paperSql.toLowerCase();
  const paperRequired = [
    ["enabled boolean not null default false", "paper bot must default to disabled"],
    ["user_paused boolean not null default false", "explicit pause state is stored separately from exit management"],
    ["unique(setting_id, candle_open_time)", "one decision per bot/candle idempotency"],
    ["enable row level security", "RLS enabled for paper tables"],
    ["create table if not exists public.paper_runner_status", "global runner heartbeat table"],
    ["authenticated users can read paper runner health", "authenticated read-only runner health policy"],
    ["users can read own paper bot settings", "owner-scoped paper settings policy"],
    ["users can read own paper bot events", "owner-scoped paper event policy"],
    ["users can create own paper accounts", "owner-scoped account insert policy"],
    ["users can update own paper bot settings", "owner-scoped settings update policy"],
    ["security invoker", "user-facing RPCs run with invoker rights"],
    ["grant execute on function public.nexus_process_paper_candle", "service-only execution RPC grant"],
    ["to service_role", "service role is granted execution"],
    ["vault.create_secret", "dedicated runner secret provisioned in Vault"],
    ["verify_nexus_paper_runner_secret", "Vault secret verification RPC"],
    ["execution_mode", "paper execution mode field"],
    ["daily loss limit reached", "daily loss guard"],
    ["for update", "row locking for concurrent processing"],
  ];
  for (const [needle, label] of paperRequired) {
    if (!sqlLower.includes(needle)) fail("Paper trading SQL missing " + label + ".");
  }
  const runnerChecks = [
    [/verify_nexus_paper_runner_secret/, "Vault-backed private runner authentication"],
    [/SUPABASE_SERVICE_ROLE_KEY/, "server-only service role"],
    [/STALE_AFTER_MS/, "stale market-data guard"],
    [/paper_runner_status/, "persistent runner heartbeat status"],
    [/MAX_CANDLES_PER_BOT/, "bounded candle processing"],
    [/nexus_process_paper_candle/, "atomic database execution RPC"],
    [/ENTRY_LONG/, "long-entry strategy signal"],
    [/EXIT_LONG/, "exit strategy signal"],
    [/user_paused/, "pause state prevents new entries while managing open positions"],
  ];
  for (const [pattern, label] of runnerChecks) {
    if (!pattern.test(runner)) fail("Paper runner missing " + label + ".");
  }
} else {
  warnings.push("Server paper-trading implementation files are not both present; deployment remains unverified.");
}

if (exists("index.html")) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const retiredPages = ["page-markets", "page-orderflow", "page-patterns", "page-trading", "page-history"];
  for (const id of retiredPages) {
    if (new RegExp(`<section[^>]*id=["']${id}["']`, "i").test(html)) {
      fail("Retired trading page is still rendered: " + id + ".");
    }
  }
  if (/class=["'][^"']*chartcard/i.test(html)) {
    fail("Retired live chart interface is still present.");
  }
  if (/class=["'][^"']*botbody/i.test(html)) {
    fail("Retired browser paper-bot controls are still present.");
  }
  if (!/id=["']nexus-retired-compat["'][^>]*hidden/.test(html)) {
    fail("Legacy compatibility placeholders must remain hidden.");
  }
  if (/data-page=["'](?:markets|orderflow|patterns|trading|history)["']/.test(html)) {
    fail("Retired trading navigation is still present.");
  }
}

console.log("NEXUS baseline repository check");
console.log(`Files inspected: ${files.length}`);

for (const warning of warnings) {
  console.warn(`WARNING: ${warning}`);
}

if (errors.length) {
  for (const error of errors) console.error(`FAIL: ${error}`);
  console.error(`NEXUS checks failed: ${errors.length} error(s).`);
  process.exit(1);
}

console.log("NEXUS baseline repository checks passed.");
