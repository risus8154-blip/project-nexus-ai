import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildSelfImprovementAudit, renderMarkdown } from "./nexus-self-improvement-audit.mjs";

function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-si-test-"));
  for (const [relative, content] of Object.entries(files)) {
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, "utf8");
  }
  return root;
}

test("audit finds core repo files and reports missing automation foundations", () => {
  const root = fixture({
    ".github/workflows/nexus-self-improvement-ci.yml": "permissions:\n  contents: read\n",
    ".github/workflows/nexus-ai-upstream-audit.yml": "on:\n  schedule:\n    - cron: '0 0 * * 1'\n",
    "scripts/nexus-source-upstream-audit.mjs": "// audit",
    "supabase/functions/nexus-model-discovery/index.ts": "export {};",
    "supabase/functions/nexus-worker-runner/index.ts": "export {};",
    "supabase/changes/example.sql": "select 1;",
  });
  try {
    const report = buildSelfImprovementAudit(root, { auditedAt: "2026-12-03T00:00:00.000Z", commit: "test-sha" });
    assert.equal(report.inventory.edge_function_entrypoints, 2);
    assert.equal(report.inventory.sql_change_scripts, 1);
    assert.equal(report.inventory.model_discovery_function_tracked, true);
    assert.equal(report.safeguards.read_only_audit, true);
    assert.equal(report.safeguards.detected_read_only_ci_permissions, true);
    assert.ok(report.findings.some(item => item.id === "controlled_code_proposal_agent"));
    assert.ok(report.findings.some(item => item.id === "versioned_database_migrations"));
    assert.match(renderMarkdown(report), /no code, database, secrets, provider settings or deployment targets were changed/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("audit recognizes the expected gated foundations when present", () => {
  const root = fixture({
    ".github/workflows/nexus-self-improvement-ci.yml": "permissions:\n  contents: read\n",
    ".github/workflows/nexus-ai-upstream-audit.yml": "on:\n  schedule:\n    - cron: '0 0 * * 1'\n",
    ".github/workflows/nexus-model-discovery.yml": "on:\n  schedule:\njobs:\n  run:\n    steps:\n      - run: call nexus-model-discovery\n",
    ".github/workflows/nexus-self-improvement-agent.yml": "name: gated code proposal\n",
    "scripts/nexus-source-upstream-audit.mjs": "// audit",
    "supabase/functions/nexus-model-discovery/index.ts": "export {};",
    "supabase/migrations/202612030001_baseline.sql": "select 1;",
    "package.json": "{}",
    "wrangler.toml": "name = 'nexus-test'\n",
  });
  try {
    const report = buildSelfImprovementAudit(root);
    assert.equal(report.inventory.versioned_migrations, 1);
    assert.equal(report.checks.find(item => item.id === "versioned_database_migrations").status, "partial");
    assert.equal(report.checks.find(item => item.id === "model_discovery_schedule").status, "present");
    assert.equal(report.checks.find(item => item.id === "controlled_code_proposal_agent").status, "gated");
    assert.equal(report.checks.find(item => item.id === "application_build_manifest").status, "present");
    assert.equal(report.checks.find(item => item.id === "tracked_cloudflare_deployment_config").status, "present");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("audit keeps the code proposal workflow gated when credential presence is not supplied", () => {
  const root = fixture({
    ".github/workflows/nexus-self-improvement-agent.yml": "name: gated code proposal\\n",
  });
  try {
    const report = buildSelfImprovementAudit(root);
    assert.equal(report.checks.find(item => item.id === "controlled_code_proposal_agent").status, "gated");
    assert.ok(report.findings.some(item => item.id === "controlled_code_proposal_agent"));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("audit recognizes a configured free-model credential using only a boolean", () => {
  const root = fixture({
    ".github/workflows/nexus-self-improvement-agent.yml": "name: free-model code proposal\\n",
  });
  try {
    const report = buildSelfImprovementAudit(root, { codegenKeyConfigured: true });
    assert.equal(report.checks.find(item => item.id === "controlled_code_proposal_agent").status, "present");
    assert.equal(report.findings.some(item => item.id === "controlled_code_proposal_agent"), false);
    assert.doesNotMatch(JSON.stringify(report), /API_KEY|secret value|Bearer /i);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});


test("audit only marks migration history complete when the manifest explicitly attests it", () => {
  const root = fixture({
    "supabase/migrations/202612030001_baseline.sql": "select 1;",
    "supabase/migrations/manifest.json": JSON.stringify({ history_complete: true }),
  });
  try {
    const report = buildSelfImprovementAudit(root);
    assert.equal(report.checks.find(item => item.id === "versioned_database_migrations").status, "present");
    assert.equal(report.inventory.migration_history_complete, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
