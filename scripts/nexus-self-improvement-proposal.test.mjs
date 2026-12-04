import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { buildProposalSource, classifyProviderQuotaResponse, extractProposal, normalizeUnifiedDiff, ProposalFormatError, sanitizeProviderErrorMessage, validateAndApplyProposal, validateProposalOrSkip } from "./nexus-self-improvement-proposal.mjs";

function makeRepo() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-proposal-test-"));
  fs.mkdirSync(path.join(root, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(root, "docs"), { recursive: true });
  fs.writeFileSync(path.join(root, "scripts/nexus-self-improvement-audit.test.mjs"), "const value = 1;\n");
  fs.writeFileSync(path.join(root, "README.md"), "unchanged\n");
  fs.writeFileSync(path.join(root, "index.html"), "<!doctype html>\n<html><body>safe</body></html>\n");
  spawnSync("git", ["init", "-q"], { cwd: root });
  spawnSync("git", ["config", "user.email", "test@example.invalid"], { cwd: root });
  spawnSync("git", ["config", "user.name", "NEXUS Tests"], { cwd: root });
  spawnSync("git", ["add", "."], { cwd: root });
  spawnSync("git", ["commit", "-qm", "fixture"], { cwd: root });
  return root;
}


test("proposal context includes exact overview table markup and matching renderers within a bounded source window", () => {
  const root = makeRepo();
  try {
    const html = [
      "<html><body>",
      '<table><tbody id="moversTable"><tr><td colspan="4">Loading...</td></tr></tbody></table>',
      '<table><tbody id="marketsTable"></tbody></table>',
      "</body></html>",
      "function renderMovers(){const body=$('moversTable');body.innerHTML='';}",
      "function renderMarketTable(){const body=$('marketsTable');body.innerHTML='';if(!rows.length)body.innerHTML='No matching markets';}",
      "async function refreshMarkets(){return true;}",
      ".empty{color:gray}",
    ].join("\n");
    fs.writeFileSync(path.join(root, "index.html"), html);
    const source = buildProposalSource(root);
    assert.match(source, /id="moversTable"/);
    assert.match(source, /function renderMovers\(\)/);
    assert.match(source, /function renderMarketTable\(\)/);
    assert.match(source, /No matching markets/);
    assert.match(source, /async function refreshMarkets\(\)/);
    assert.ok(source.length < 36_000);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("proposal context loads repository Ponytail guardrails for code generation", () => {
  const root = makeRepo();
  try {
    fs.mkdirSync(path.join(root, ".agents/skills/ponytail"), { recursive: true });
    fs.writeFileSync(path.join(root, "AGENTS.md"), "# NEXUS guardrails\\nPreserve RLS and use the smallest complete change.\\n");
    fs.writeFileSync(path.join(root, ".agents/skills/ponytail/SKILL.md"), "---\\nname: ponytail\\n---\\nLazy senior developer: add a focused test for non-trivial logic.\\n");
    const source = buildProposalSource(root);
    assert.match(source, /===== AGENTS\\.md =====/);
    assert.match(source, /Preserve RLS and use the smallest complete change/);
    assert.match(source, /===== \.agents\\/skills\\/ponytail\\/SKILL\\.md =====/);
    assert.match(source, /add a focused test for non-trivial logic/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("free-model daily quota exhaustion is a safe no-change outcome without paid fallback", () => {
  const result = classifyProviderQuotaResponse(429, "Rate limit exceeded: free-models-per-day");
  assert.equal(result.no_change, true);
  assert.match(result.reason, /no paid fallback/);
  assert.equal(classifyProviderQuotaResponse(503, "upstream unavailable"), null);
  assert.equal(classifyProviderQuotaResponse(401, "invalid API key"), null);
});

test("provider error diagnostics redact bearer and common credential formats", () => {
  const safe = sanitizeProviderErrorMessage(
    "Request failed: Bearer bearer-secret-value api_key=api-secret-value sk-or-v1-openrouter-secret\nextra"
  );
  assert.match(safe, /Bearer \[redacted\]/);
  assert.match(safe, /api_key=\[redacted\]/);
  assert.doesNotMatch(safe, /bearer-secret-value|api-secret-value|sk-or-v1-openrouter-secret/);
  assert.doesNotMatch(safe, /[\r\n\t]/);
});

test("extractProposal accepts no-change and bounded structured proposals", () => {
  assert.deepEqual(extractProposal('{"no_change":true}'), { no_change: true });
  const proposal = extractProposal(JSON.stringify({
    title: "Improve audit coverage",
    summary: "Adds a regression test.",
    patch: "diff --git a/docs/SELF_IMPROVEMENT_PIPELINE.md b/docs/SELF_IMPROVEMENT_PIPELINE.md\n",
  }));
  assert.equal(proposal.title, "Improve audit coverage");
  assert.equal(proposal.summary, "Adds a regression test.");
});


test("extractProposal accepts delimiter-based unified diffs without JSON escaping", () => {
  const proposal = extractProposal([
    "NEXUS_TITLE: Add a regression check",
    "NEXUS_SUMMARY:",
    "Adds a focused regression test.",
    "NEXUS_PATCH:",
    "diff --git a/docs/SELF_IMPROVEMENT_PIPELINE.md b/docs/SELF_IMPROVEMENT_PIPELINE.md",
    "--- a/docs/SELF_IMPROVEMENT_PIPELINE.md",
    "+++ b/docs/SELF_IMPROVEMENT_PIPELINE.md",
    "@@ -1 +1 @@",
    "-old",
    "+new",
    "END_NEXUS_PATCH",
  ].join("\n"));
  assert.equal(proposal.title, "Add a regression check");
  assert.match(proposal.patch, /diff --git/);
  assert.match(proposal.patch, /\+new/);
});


test("extractProposal strips model preamble and fenced diff before strict validation", () => {
  const proposal = extractProposal([
    "NEXUS_TITLE: Normalize provider diff preambles",
    "NEXUS_SUMMARY:",
    "Keeps model commentary outside the patch body.",
    "NEXUS_PATCH:",
    "Here is the requested patch:",
    String.fromCharCode(96).repeat(3) + "diff",
    "diff --git a/docs/SELF_IMPROVEMENT_PIPELINE.md b/docs/SELF_IMPROVEMENT_PIPELINE.md",
    "--- a/docs/SELF_IMPROVEMENT_PIPELINE.md",
    "+++ b/docs/SELF_IMPROVEMENT_PIPELINE.md",
    "@@ -1 +1 @@",
    "-old",
    "+new",
    String.fromCharCode(96).repeat(3),
    "END_NEXUS_PATCH",
  ].join("\n"));
  assert.ok(proposal.patch.startsWith("diff --git a/"));
  assert.doesNotMatch(proposal.patch, /Here is the requested patch|```/);
  assert.ok(proposal.patch.includes("+new"));
});

test("normalizeUnifiedDiff rejects output without a git diff header", () => {
  assert.throws(() => normalizeUnifiedDiff("Here is a suggested edit, but no diff."), /unified diff header/);
});
test("extractProposal accepts an explicit no-change response", () => {
  assert.deepEqual(extractProposal("NEXUS_NO_CHANGE"), { no_change: true });
});

test("extractProposal preserves a bounded evidence-based no-change reason", () => {
  const result = extractProposal("NEXUS_NO_CHANGE: The UI source does not show a safe isolated change.");
  assert.equal(result.no_change, true);
  assert.equal(result.reason, "The UI source does not show a safe isolated change.");
});


test("extractProposal reads the first complete JSON object from wrapped provider text", () => {
  const wrapped = "provider note: " + JSON.stringify({
    title: "Wrapped response",
    summary: "Still safely parsed.",
    patch: "diff --git a/docs/SELF_IMPROVEMENT_PIPELINE.md b/docs/SELF_IMPROVEMENT_PIPELINE.md\n",
  }) + " trailing provider text";
  const proposal = extractProposal(wrapped);
  assert.equal(proposal.title, "Wrapped response");
  assert.match(proposal.patch, /diff --git/);
});

test("proposal patch validator rejects paths outside the allow-list", () => {
  const patch = [
    "diff --git a/README.md b/README.md",
    "index 1111111..2222222 100644",
    "--- a/README.md",
    "+++ b/README.md",
    "@@ -1 +1 @@",
    "-unchanged",
    "+changed",
    "",
  ].join("\n");
  assert.throws(() => validateAndApplyProposal(patch, process.cwd()), /Disallowed proposal file path/);
});

test("proposal patch validator applies a valid allow-listed patch", () => {
  const root = makeRepo();
  try {
    const patch = [
      "diff --git a/scripts/nexus-self-improvement-audit.test.mjs b/scripts/nexus-self-improvement-audit.test.mjs",
      "index 4e2c9a1..c93f26f 100644",
      "--- a/scripts/nexus-self-improvement-audit.test.mjs",
      "+++ b/scripts/nexus-self-improvement-audit.test.mjs",
      "@@ -1 +1 @@",
      "-const value = 1;",
      "+const value = 2;",
      "",
    ].join("\n");
    const result = validateAndApplyProposal(patch, root);
    assert.deepEqual(result.changed_files, ["scripts/nexus-self-improvement-audit.test.mjs"]);
    assert.match(fs.readFileSync(path.join(root, "scripts/nexus-self-improvement-audit.test.mjs"), "utf8"), /value = 2/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});


test("proposal patch validator recalculates inaccurate hunk line counts", () => {
  const root = makeRepo();
  try {
    const patch = [
      "diff --git a/scripts/nexus-self-improvement-audit.test.mjs b/scripts/nexus-self-improvement-audit.test.mjs",
      "index 4e2c9a1..c93f26f 100644",
      "--- a/scripts/nexus-self-improvement-audit.test.mjs",
      "+++ b/scripts/nexus-self-improvement-audit.test.mjs",
      "@@ -1,8 +1,8 @@",
      "-const value = 1;",
      "+const value = 2;",
      "",
    ].join("\n");
    const result = validateAndApplyProposal(patch, root);
    assert.deepEqual(result.changed_files, ["scripts/nexus-self-improvement-audit.test.mjs"]);
    assert.match(fs.readFileSync(path.join(root, "scripts/nexus-self-improvement-audit.test.mjs"), "utf8"), /value = 2/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("proposal patch validator permits a bounded website-only HTML improvement", () => {
  const root = makeRepo();
  try {
    const patch = [
      "diff --git a/index.html b/index.html",
      "index 1111111..2222222 100644",
      "--- a/index.html",
      "+++ b/index.html",
      "@@ -1,2 +1,2 @@",
      " <!doctype html>",
      "-<html><body>safe</body></html>",
      "+<html><body><main><h1>NEXUS</h1></main></body></html>",
      "",
    ].join("\n");
    const result = validateAndApplyProposal(patch, root);
    assert.deepEqual(result.changed_files, ["index.html"]);
    assert.match(fs.readFileSync(path.join(root, "index.html"), "utf8"), /<h1>NEXUS<\/h1>/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("proposal patch validator rejects an excessive patch", () => {
  const manyLines = Array.from({ length: 451 }, (_, i) => `+${i}`).join("\n");
  const patch = `diff --git a/docs/SELF_IMPROVEMENT_PIPELINE.md b/docs/SELF_IMPROVEMENT_PIPELINE.md\n--- a/docs/SELF_IMPROVEMENT_PIPELINE.md\n+++ b/docs/SELF_IMPROVEMENT_PIPELINE.md\n@@ -1,1 +1,452 @@\n-${"old"}\n${manyLines}\n`;
  assert.throws(() => validateAndApplyProposal(patch, process.cwd()), /450-line change limit/);
});


test("normalizeUnifiedDiff accepts a standard a/b unified diff from a free model", () => {
  const normalized = normalizeUnifiedDiff([
    "Model patch:",
    "Here is the change:",
    "--- a/docs/SELF_IMPROVEMENT_PIPELINE.md",
    "+++ b/docs/SELF_IMPROVEMENT_PIPELINE.md",
    "@@ -1 +1 @@",
    "-old",
    "+new",
  ].join("\n"));
  assert.match(normalized, /^diff --git a\/docs\/SELF_IMPROVEMENT_PIPELINE\.md b\/docs\/SELF_IMPROVEMENT_PIPELINE\.md/);
  assert.match(normalized, /\+new/);
});

test("extractProposal treats invalid model patch formatting as a non-deployable format error", () => {
  assert.throws(
    () => extractProposal([
      "NEXUS_TITLE: Unsafe output",
      "NEXUS_SUMMARY:",
      "A summary without a patch header.",
      "NEXUS_PATCH:",
      "Here is some code, but it is not a unified diff.",
      "END_NEXUS_PATCH",
    ].join("\n")),
    error => error instanceof ProposalFormatError,
  );
});

test("a model patch with stale or hallucinated context is safely skipped", () => {
  const root = makeRepo();
  try {
    const patch = [
      "diff --git a/index.html b/index.html",
      "--- a/index.html",
      "+++ b/index.html",
      "@@ -45,1 +45,1 @@",
      "-this exact source line does not exist",
      "+replacement",
      "",
    ].join("\n");
    const result = validateProposalOrSkip(patch, root);
    assert.equal(result.skipped, true);
    assert.match(result.reason, /Git rejected the proposal patch safely/);
    assert.equal(fs.readFileSync(path.join(root, "index.html"), "utf8"), "<!doctype html>\n<html><body>safe</body></html>\n");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("proposal skip wrapper does not swallow disallowed paths", () => {
  const patch = [
    "diff --git a/README.md b/README.md",
    "--- a/README.md",
    "+++ b/README.md",
    "@@ -1 +1 @@",
    "-old",
    "+new",
    "",
  ].join("\n");
  assert.throws(() => validateProposalOrSkip(patch, process.cwd()), /Disallowed proposal file path/);
});
