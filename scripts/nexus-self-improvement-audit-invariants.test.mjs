import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildSelfImprovementAudit } from "./nexus-self-improvement-audit.mjs";

function fixture(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-si-invariants-"));
  for (const [relative, content] of Object.entries(files)) {
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, content, "utf8");
  }
  return root;
}

test("missing versioned database migrations remain a HIGH-severity finding", () => {
  const root = fixture({
    ".github/workflows/nexus-self-improvement-ci.yml": "permissions:\n  contents: read\n",
    ".github/workflows/nexus-ai-upstream-audit.yml": "on:\n  schedule:\n    - cron: '0 0 * * 1'\n",
    "scripts/nexus-source-upstream-audit.mjs": "// audit",
    "supabase/functions/nexus-model-discovery/index.ts": "export {};",
    "supabase/changes/example.sql": "select 1;",
  });

  try {
    const report = buildSelfImprovementAudit(root);
    const migrationFinding = report.findings.find(item => item.id === "versioned_database_migrations");
    assert.ok(migrationFinding, "missing migration history must remain visible");
    assert.equal(migrationFinding.severity, "high");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("missing tracked Cloudflare deployment config remains a HIGH-severity finding", () => {
  const root = fixture({
    ".github/workflows/nexus-self-improvement-ci.yml": "permissions:\n  contents: read\n",
    ".github/workflows/nexus-ai-upstream-audit.yml": "on:\n  schedule:\n    - cron: '0 0 * * 1'\n",
    "scripts/nexus-source-upstream-audit.mjs": "// audit",
    "supabase/functions/nexus-model-discovery/index.ts": "export {};",
  });

  try {
    const report = buildSelfImprovementAudit(root);
    const deploymentFinding = report.findings.find(item => item.id === "tracked_cloudflare_deployment_config");
    assert.ok(deploymentFinding, "missing deployment config must remain visible");
    assert.equal(deploymentFinding.severity, "high");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("audit recognizes a tracked Supabase Cron model-discovery schedule source", () => {
  const root = fixture({
    ".github/workflows/nexus-self-improvement-ci.yml": "permissions:\n  contents: read\n",
    ".github/workflows/nexus-ai-upstream-audit.yml": "on:\n  schedule:\n    - cron: '0 0 * * 1'\n",
    "scripts/nexus-source-upstream-audit.mjs": "// audit",
    "supabase/functions/nexus-model-discovery/index.ts": "export {};",
    "supabase/changes/schedule_nexus_model_discovery_every_six_hours.sql":
      "select cron.schedule('nexus-model-discovery-every-six-hours', '17 0,6,12,18 * * *', '/functions/v1/nexus-model-discovery');",
  });

  try {
    const report = buildSelfImprovementAudit(root);
    assert.equal(report.checks.find(item => item.id === "model_discovery_schedule").status, "present");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("proposal workflow uses --recount for validation and publishing", () => {
  const workflow = fs.readFileSync(".github/workflows/nexus-self-improvement-agent.yml", "utf8");
  const count = (text) => workflow.split(text).length - 1;
  const checkCommand = "git apply --recount --check --whitespace=error nexus-ai-proposal.patch";
  const applyCommand = "git apply --recount --whitespace=error nexus-ai-proposal.patch";
  assert.equal(count(checkCommand), 2, "both validation stages must check with --recount");
  assert.equal(count(applyCommand), 2, "both stages must apply with --recount");
  assert.equal(count("git apply --check --whitespace=error nexus-ai-proposal.patch"), 0);
  assert.equal(count("git apply --whitespace=error nexus-ai-proposal.patch"), 0);
});


test("proposal publisher reports the repository PR-creation setting without merging or deploying", () => {
  const workflow = fs.readFileSync(".github/workflows/nexus-self-improvement-agent.yml", "utf8");
  assert.match(workflow, /GitHub Actions is not permitted to create or approve pull requests/);
  assert.match(workflow, /Allow GitHub Actions to create and approve pull requests/);
  assert.match(workflow, /Settings → Actions → General → Workflow permissions/);
  assert.match(workflow, /compare_url=/);
  assert.match(workflow, /cannot approve, merge or deploy the proposal/);
});


test("partial recovered migration history remains a HIGH-severity finding", () => {
  const root = fixture({
    "supabase/migrations/202612030001_recovered.sql": "select 1;",
    "supabase/migrations/manifest.json": JSON.stringify({ history_complete: false, history_scope: "recovered-applied-migrations-only" }),
  });
  try {
    const report = buildSelfImprovementAudit(root);
    const migrationCheck = report.checks.find(item => item.id === "versioned_database_migrations");
    const migrationFinding = report.findings.find(item => item.id === "versioned_database_migrations");
    assert.equal(migrationCheck.status, "partial");
    assert.ok(migrationFinding, "partial migration history must remain visible");
    assert.equal(migrationFinding.severity, "high");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
