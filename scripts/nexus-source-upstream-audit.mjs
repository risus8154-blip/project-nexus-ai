import { readFileSync, appendFileSync } from "node:fs";

const catalog = JSON.parse(readFileSync("config/ai-source-catalog.json", "utf8"));
const token = process.env.GITHUB_TOKEN || "";
const concurrency = 4;
const timeoutMs = 12000;

function repositoryPath(url) {
  const parsed = new URL(url);
  if (parsed.hostname !== "github.com") throw new Error("Only github.com repositories are permitted");
  const parts = parsed.pathname.split("/").filter(Boolean);
  if (parts.length < 2) throw new Error("Invalid repository URL");
  return parts.slice(0, 2).join("/");
}

async function inspect(source) {
  const path = repositoryPath(source.repository);
  const headers = {
    "Accept": "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "NEXUS-AI-Source-Auditor"
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const response = await fetch(`https://api.github.com/repos/${path}`, {
      headers,
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!response.ok) {
      return { id: source.id, repository: path, status: "unverified", http_status: response.status, reason: response.status === 404 ? "not_found_or_private" : response.status === 403 ? "rate_limited_or_forbidden" : "upstream_error" };
    }
    const repo = await response.json();
    const spdx = repo.license?.spdx_id || "NOASSERTION";
    const pushedAt = repo.pushed_at || null;
    const ageDays = pushedAt ? Math.floor((Date.now() - Date.parse(pushedAt)) / 86400000) : null;
    return {
      id: source.id,
      repository: repo.full_name,
      status: repo.archived ? "archived" : "reachable",
      stars: repo.stargazers_count,
      forks: repo.forks_count,
      archived: repo.archived,
      disabled: repo.disabled,
      default_branch: repo.default_branch,
      upstream_license_spdx: spdx,
      license_matches_catalogue: source.declared_license === "UNVERIFIED" || source.declared_license === spdx || (source.declared_license === "PostgreSQL" && spdx === "PostgreSQL"),
      pushed_at: pushedAt,
      last_push_age_days: ageDays,
      html_url: repo.html_url
    };
  } catch (error) {
    return { id: source.id, repository: path, status: "unverified", reason: error instanceof Error ? error.message : String(error) };
  }
}

const results = [];
for (let i = 0; i < catalog.sources.length; i += concurrency) {
  const batch = catalog.sources.slice(i, i + concurrency);
  results.push(...await Promise.all(batch.map(inspect)));
}
const summary = {
  audited_at: new Date().toISOString(),
  candidates: results.length,
  reachable: results.filter(x => x.status === "reachable").length,
  archived: results.filter(x => x.status === "archived").length,
  unverified: results.filter(x => x.status === "unverified").length,
  licence_mismatches: results.filter(x => x.license_matches_catalogue === false).length,
  results
};
const reachable = summary.reachable;
const archived = summary.archived;
const unverified = summary.unverified;
const mismatches = summary.licence_mismatches;
const lines = [
  "## NEXUS AI source upstream audit",
  "",
  `- Audited: ${summary.audited_at}`,
  `- Candidates: ${summary.candidates}`,
  `- Reachable: ${reachable}`,
  `- Archived: ${archived}`,
  `- Unverified: ${unverified}`,
  `- Catalogue/upstream license mismatches: ${mismatches}`,
  "",
  "| Source | Status | Stars | Upstream SPDX | Last push age (days) |",
  "|---|---:|---:|---|---:|",
  ...results.map(x => `|${x.id}|${x.status}|${x.stars ?? "—"}|${x.upstream_license_spdx ?? "—"}|${x.last_push_age_days ?? "—"}|`),
  "",
  "This is metadata-only auditing. No repositories were cloned or executed, no models were downloaded, and no providers were activated.",
  "A reachable repository or SPDX identifier is not a security approval or proof that model weights/data have the same license."
];
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
console.log(JSON.stringify({ ...summary, results: results.map(x => ({ id:x.id,status:x.status,declared_license:catalog.sources.find(source => source.id === x.id)?.declared_license ?? null,upstream_license:x.upstream_license_spdx ?? null,license_matches_catalogue:x.license_matches_catalogue ?? null,stars:x.stars ?? null })) }, null, 2));
if (unverified === results.length) process.exitCode = 1;
