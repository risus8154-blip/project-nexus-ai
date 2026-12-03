import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const schema = JSON.parse(await readFile(resolve(root, "config/game-adapter-manifest.schema.json"), "utf8"));
const allowedSources = new Set(["official_terms", "official_api_docs", "official_developer_docs"]);
const allowedAuth = new Set(["official_oauth_pkce", "documented_account_linking", "none"]);
const allowedRead = new Set(["read_public_profile", "read_account_status"]);

function fail(message) { throw new Error("Invalid game adapter manifest: " + message); }
function isObject(value) { return value !== null && typeof value === "object" && !Array.isArray(value); }
function validateGameAdapterManifest(manifest, { now = Date.now(), maxEvidenceAgeDays = 30 } = {}) {
  if (!isObject(manifest)) fail("root must be an object");
  const required = ["manifestVersion","gameId","displayName","publisher","officialDomains","evidence","authentication","capabilities","adapter"];
  for (const key of required) if (!(key in manifest)) fail("missing " + key);
  if (Object.keys(manifest).some(key => !required.includes(key))) fail("unknown top-level property");
  if (manifest.manifestVersion !== 1) fail("unsupported manifest version");
  if (typeof manifest.gameId !== "string" || !/^[a-z0-9][a-z0-9._:-]{2,100}$/.test(manifest.gameId)) fail("invalid gameId");
  for (const key of ["displayName","publisher"]) if (typeof manifest[key] !== "string" || !manifest[key].trim() || manifest[key].length > 120) fail("invalid " + key);
  if (!Array.isArray(manifest.officialDomains) || !manifest.officialDomains.length) fail("officialDomains required");
  const domains = new Set();
  for (const domain of manifest.officialDomains) {
    if (typeof domain !== "string" || domain !== domain.toLowerCase() || domain.includes("*") || domain.includes("/") || domain.startsWith(".") || domain.endsWith(".")) fail("invalid or wildcard official domain");
    if (!/^(?=.{1,253}$)[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/.test(domain) || domain.includes("..")) fail("invalid official domain syntax");
    if (domains.has(domain)) fail("duplicate official domain");
    domains.add(domain);
  }
  if (!Array.isArray(manifest.evidence) || !manifest.evidence.length) fail("official evidence required");
  const hashes = new Set();
  for (const item of manifest.evidence) {
    if (!isObject(item) || !allowedSources.has(item.source)) fail("evidence must come from official terms/API/developer docs");
    const url = new URL(item.url);
    if (url.protocol !== "https:" || ![...domains].some(domain => url.hostname === domain || url.hostname.endsWith("." + domain))) fail("evidence URL must use a declared official HTTPS domain");
    const observed = Date.parse(item.observedAt);
    if (!Number.isFinite(observed) || observed > now || now - observed > maxEvidenceAgeDays * 86400000) fail("evidence is missing, future-dated, or stale");
    if (item.expiresAt && (!Number.isFinite(Date.parse(item.expiresAt)) || Date.parse(item.expiresAt) <= now)) fail("evidence has expired");
    if (typeof item.sha256 !== "string" || !/^[a-f0-9]{64}$/.test(item.sha256)) fail("evidence content hash must be SHA-256");
    if (hashes.has(item.sha256)) fail("duplicate evidence hash");
    hashes.add(item.sha256);
  }
  const auth = manifest.authentication;
  if (!isObject(auth) || !Array.isArray(auth.methods) || !auth.methods.length || auth.methods.some(method => !allowedAuth.has(method))) fail("unsupported authentication method");
  if (typeof auth.officialRegistrationApi !== "boolean") fail("officialRegistrationApi must be explicit boolean");
  if (auth.officialRegistrationApi && !auth.methods.includes("official_oauth_pkce") && !auth.methods.includes("documented_account_linking")) fail("registration requires official OAuth or documented account linking");
  if (auth.issuer) {
    const issuer = new URL(auth.issuer);
    if (issuer.protocol !== "https:" || ![...domains].some(domain => issuer.hostname === domain || issuer.hostname.endsWith("." + domain))) fail("OAuth issuer must be on a declared official domain");
  }
  const caps = manifest.capabilities;
  if (!isObject(caps) || !Array.isArray(caps.readOnly) || !Array.isArray(caps.gameplayModes)) fail("capabilities must explicitly define readOnly and gameplayModes");
  if (caps.readOnly.some(action => !allowedRead.has(action))) fail("unknown read-only capability");
  for (const mode of caps.gameplayModes) {
    if (!isObject(mode) || typeof mode.mode !== "string" || !mode.mode.trim() || !Array.isArray(mode.permittedActions) || !mode.permittedActions.length || !hashes.has(mode.evidenceSha256)) fail("gameplay mode must cite matching current official evidence");
    if (mode.permittedActions.some(action => typeof action !== "string" || !/^[a-z][a-z0-9_]{1,60}$/.test(action))) fail("invalid gameplay action");
  }
  const adapter = manifest.adapter;
  if (!isObject(adapter) || typeof adapter.id !== "string" || !adapter.id.trim() || typeof adapter.version !== "string" || !adapter.version.trim() || typeof adapter.entrypoint !== "string" || !adapter.entrypoint.trim() || typeof adapter.certified !== "boolean") fail("adapter certification metadata incomplete");
  if (caps.gameplayModes.length && adapter.certified !== true) fail("gameplay adapter must be certified");
  return { valid: true, gameId: manifest.gameId, evidenceCount: manifest.evidence.length, gameplayModes: caps.gameplayModes.length };
}

export { validateGameAdapterManifest };
