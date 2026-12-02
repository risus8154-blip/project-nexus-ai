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
