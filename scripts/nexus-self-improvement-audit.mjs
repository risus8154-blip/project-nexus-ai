import fs from "node:fs";
import path from "node:path";

const IGNORED = new Set([".git", "node_modules", ".next", "dist", "build"]);

function walkFiles(root, relative = "") {
  const directory = path.join(root, relative);
  if (!fs.existsSync(directory)) return [];

  const files = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (IGNORED.has(entry.name)) continue;
    const child = path.posix.join(relative.split(path.sep).join("/"), entry.name);
    if (entry.isDirectory()) files.push(...walkFiles(root, child));
    else if (entry.isFile()) files.push(child);
  }
  return files;
}

function hasFile(files, candidate) {
  return files.includes(candidate);
}

/**
 * Read-only inventory of the repository's self-improvement foundations.
 * The audit intentionally does not call external services or mutate project state.
 */
export function buildSelfImprovementAudit(root, metadata = {}) {
  const files = walkFiles(root).sort();
  const workflowFiles = files.filter(file => file.startsWith(".github/workflows/") && /\.ya?ml$/i.test(file));
  const functionFiles = files.filter(file => /^supabase\/functions\/[^/]+\/index\.ts$/.test(file));
  const sqlChangeFiles = files.filter(file => /^supabase\/changes\/.*\.sql$/i.test(file));
  const migrationFiles = files.filter(file => /^supabase\/migrations\/.*\.sql$/i.test(file));
  const migrationManifestPath = path.join(root, "supabase/migrations/manifest.json");
  let migrationHistoryComplete = false;
  if (fs.existsSync(migrationManifestPath)) {
    try {
      migrationHistoryComplete = JSON.parse(fs.readFileSync(migrationManifestPath, "utf8")).history_complete === true;
    } catch {
      migrationHistoryComplete = false;
    }
  }
  const migrationHistoryStatus = migrationFiles.length === 0
    ? "missing"
    : migrationHistoryComplete ? "present" : "partial";

  const checks = [
    {
      id: "self_improvement_ci",
      status: hasFile(files, ".github/workflows/nexus-self-improvement-ci.yml") ? "present" : "missing",
      detail: "PR baseline checks and change-report validation",
    },
    {
      id: "upstream_source_audit",
      status: hasFile(files, ".github/workflows/nexus-ai-upstream-audit.yml") && hasFile(files, "scripts/nexus-source-upstream-audit.mjs") ? "present" : "missing",
      detail: "Scheduled read-only metadata audit of allow-listed upstream repositories",
    },
    {
      id: "model_discovery_schedule",
      status: workflowFiles.some(file => {
        const content = fs.readFileSync(path.join(root, file), "utf8");
        return /nexus-model-discovery/.test(content) && /^\s*schedule\s*:/m.test(content);
      }) || sqlChangeFiles.some(file => {
        const content = fs.readFileSync(path.join(root, file), "utf8");
        return /cron\.schedule\s*\(/i.test(content) && /nexus-model-discovery/.test(content);
      }) ? "present" : "missing",
      detail: "A tracked GitHub Actions or Supabase Cron schedule source for NEXUS model discovery; live job activity must be verified separately",
    },
    {
      id: "controlled_code_proposal_agent",
      status: !workflowFiles.some(file => /nexus-self-improvement-agent|nexus-code-proposal/.test(file))
        ? "missing"
        : (metadata.codegenKeyConfigured === true || process.env.NEXUS_CODEGEN_KEY_CONFIGURED === "true")
          ? "present"
          : "gated",
      detail: !workflowFiles.some(file => /nexus-self-improvement-agent|nexus-code-proposal/.test(file))
        ? "Isolated AI draft-proposal workflow is not tracked"
        : (metadata.codegenKeyConfigured === true || process.env.NEXUS_CODEGEN_KEY_CONFIGURED === "true")
          ? "Free-model proposal workflow has a non-empty credential configured; provider validity is checked during model requests"
          : "Isolated AI draft-proposal workflow exists but this audit run was not given a non-secret credential-presence flag",
    },
    {
      id: "versioned_database_migrations",
      status: migrationHistoryStatus,
      detail: "Complete, explicitly attested Supabase migration history (a recovered subset alone is partial)",
    },
    {
      id: "application_build_manifest",
      status: hasFile(files, "package.json") || hasFile(files, "deno.json") || hasFile(files, "deno.jsonc") ? "present" : "missing",
      detail: "A tracked build/dependency manifest for repeatable application validation",
    },
    {
      id: "tracked_cloudflare_deployment_config",
      status: hasFile(files, "wrangler.toml") || hasFile(files, "wrangler.json") || hasFile(files, "wrangler.jsonc") ? "present" : "missing",
      detail: "A repository-tracked Cloudflare Worker deployment manifest",
    },
  ];

  const findings = [];
  for (const check of checks) {
    if (check.status !== "present") {
      const severity = check.status === "gated"
        ? "medium"
        : ["versioned_database_migrations", "tracked_cloudflare_deployment_config"].includes(check.id)
          ? "high"
          : "medium";
      findings.push({ id: check.id, severity, detail: check.detail });
    }
  }

  const hasSafeCiPermissions = workflowFiles.some(file => {
    const content = fs.readFileSync(path.join(root, file), "utf8");
    return /permissions\s*:\s*[\s\S]{0,200}contents\s*:\s*read/.test(content);
  });

  return {
    schema_version: 1,
    audited_at: metadata.auditedAt || new Date().toISOString(),
    commit: metadata.commit || process.env.GITHUB_SHA || "local",
    repository: metadata.repository || process.env.GITHUB_REPOSITORY || "local checkout",
    inventory: {
      tracked_files: files.length,
      edge_function_entrypoints: functionFiles.length,
      sql_change_scripts: sqlChangeFiles.length,
      versioned_migrations: migrationFiles.length,
      migration_history_complete: migrationHistoryComplete,
      github_workflows: workflowFiles.length,
      model_discovery_function_tracked: functionFiles.some(file => file === "supabase/functions/nexus-model-discovery/index.ts"),
    },
    checks,
    findings,
    safeguards: {
      read_only_audit: true,
      no_provider_credentials_used: true,
      no_production_database_access: true,
      no_repository_writes: true,
      detected_read_only_ci_permissions: hasSafeCiPermissions,
      production_deployments_are_not_performed: true,
    },
    next_steps: [
      "Bring the current production database schema into a reviewed, versioned migration history before automating schema changes.",
      "Review every model-generated proposal against protected risk invariants; never downgrade a HIGH-severity finding or weaken a safety gate.",
      "Verify the tracked Cloudflare manifest and exact commit-to-production provenance for every release.",
      "Review discovered model candidates for license, maintenance, security and provider quotas before any integration; discovery does not install or activate models.",
      "Keep merge and production deployment behind explicit owner approval.",
    ],
  };
}

export function renderMarkdown(report) {
  const rows = report.checks.map(check => `| ${check.id} | ${check.status.toUpperCase()} | ${check.detail} |`);
  const findings = report.findings.length
    ? report.findings.map(item => `- **${item.severity.toUpperCase()} — ${item.id}:** ${item.detail}`).join("\n")
    : "No repository-level gaps were detected by this inventory.";

  return [
    "# NEXUS Self-Improvement Readiness Audit",
    "",
    `- Audited at: ${report.audited_at}`,
    `- Repository: ${report.repository}`,
    `- Commit: ${report.commit}`,
    "- Mode: read-only; no code, database, secrets, provider settings or deployment targets were changed",
    "",
    "## Repository inventory",
    "",
    `- Tracked files: ${report.inventory.tracked_files}`,
    `- Supabase Edge Function entrypoints: ${report.inventory.edge_function_entrypoints}`,
    `- SQL change scripts: ${report.inventory.sql_change_scripts}`,
    `- Versioned migrations: ${report.inventory.versioned_migrations}`,
    `- GitHub Actions workflows: ${report.inventory.github_workflows}`,
    `- Model discovery function entrypoint tracked: ${report.inventory.model_discovery_function_tracked ? "yes" : "no"}`,
    "",
    "## Readiness checks",
    "",
    "| Check | Status | Meaning |",
    "|---|---|---|",
    ...rows,
    "",
    "## Gaps requiring engineering work",
    "",
    findings,
    "",
    "## Safety controls",
    "",
    "- Read-only audit: enabled",
    "- Provider credentials used: no",
    "- Production database accessed: no",
    "- Repository writes performed: no",
    "- Production deployment performed: no",
    `- Read-only CI permission pattern detected: ${report.safeguards.detected_read_only_ci_permissions ? "yes" : "no"}`,
    "",
    "## Next steps",
    "",
    ...report.next_steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    "## Interpretation",
    "",
    "This report measures repository readiness only. It does not prove that deployed Supabase functions, database state, Cloudflare production releases, provider credentials or end-user runtime behavior match this source tree.",
    "",
  ].join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.env.GITHUB_WORKSPACE || process.cwd();
  const report = buildSelfImprovementAudit(root, { codegenKeyConfigured: process.env.NEXUS_CODEGEN_KEY_CONFIGURED === "true" });
  const markdown = renderMarkdown(report);
  const output = process.env.NEXUS_AUDIT_OUTPUT || "";

  if (output) fs.writeFileSync(path.resolve(root, output), markdown, "utf8");
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, markdown, "utf8");
  }

  console.log(JSON.stringify(report, null, 2));
}
