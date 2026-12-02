import { readFileSync } from "node:fs";

const path = "config/ai-source-catalog.json";
const data = JSON.parse(readFileSync(path, "utf8"));
const errors = [];
const ids = new Set();

if (data.schema_version !== 1) errors.push("schema_version must equal 1");
if (!Array.isArray(data.sources) || data.sources.length < 20) errors.push("expected at least 20 source candidates");
if (!Array.isArray(data.provider_adapters) || data.provider_adapters.length < 5) errors.push("expected at least 5 provider adapters");

for (const source of data.sources ?? []) {
  for (const key of ["id", "name", "category", "repository", "declared_license", "purpose", "status", "runtime_integration"]) {
    if (typeof source[key] !== "string" || !source[key].trim()) errors.push(`${source.id ?? "unknown"}: missing ${key}`);
  }
  if (ids.has(source.id)) errors.push(`duplicate source id: ${source.id}`);
  ids.add(source.id);
  if (!/^https:\/\/github\.com\//.test(source.repository)) errors.push(`${source.id}: repository must be HTTPS GitHub URL`);
  if (source.status !== "candidate_not_installed") errors.push(`${source.id}: candidates must remain disabled`);
  if (source.runtime_integration !== "not_verified") errors.push(`${source.id}: runtime integration cannot be assumed verified`);
}
const providerIds = new Set();
for (const provider of data.provider_adapters ?? []) {
  if (!provider.id || !provider.name || !provider.endpoint || !provider.status) errors.push("provider adapter missing required fields");
  if (providerIds.has(provider.id)) errors.push(`duplicate provider id: ${provider.id}`);
  providerIds.add(provider.id);
}
if (data.policy?.free_first !== true || data.policy?.never_assume_free_hosted_inference !== true) {
  errors.push("free-first and no-free-inference-assumption policies are required");
}
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`NEXUS source catalogue valid: ${data.sources.length} source candidates, ${data.provider_adapters.length} provider adapters. All remain disabled pending review.`);
