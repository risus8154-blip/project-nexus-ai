import { getEnabledSdkReviewProfile } from "./sdk-review-registry.ts";

const SPLINTERLANDS_PROFILE = getEnabledSdkReviewProfile("splinterlands-readonly");
const APPROVED_REPOSITORY = SPLINTERLANDS_PROFILE.repository;
const APPROVED_LICENSE = SPLINTERLANDS_PROFILE.license;
const APPROVED_FILES = new Map(SPLINTERLANDS_PROFILE.sourceFiles.map(file => [file.path, file.blobSha]));
const BLOCKED_PATTERNS = [
  /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\b/i,
  /\b(?:login|password|private[_ -]?key|wallet|keychain|sign\w*)\b/i,
  /\b(?:transaction|transfer|claim_rewards|submit[_A-Za-z]*|battle[_A-Za-z]*)\b/i,
  /\b(?:eval|Function)\s*\(/,
  /\b(?:localStorage|sessionStorage|indexedDB)\b/i,
];

export function analyzeLicensedSdkSnapshot(input: { repository?: string; license?: string; files?: Array<{ path?: string; blobSha?: string; content?: string }> } = {}) {
  const repo = input.repository;
  const license = input.license;
  const files = Array.isArray(input.files) ? input.files : [];
  if (repo !== APPROVED_REPOSITORY) throw new Error("Repository is not on the NEXUS source allowlist.");
  if (license !== APPROVED_LICENSE) throw new Error("A verified MIT license is required.");
  if (files.length !== 1) throw new Error("Exactly one approved static source file is required.");

  const file = files[0]!;
  const filePath = file.path;
  const expectedBlob = typeof filePath === "string" ? APPROVED_FILES.get(filePath) : undefined;
  if (!expectedBlob || file.blobSha !== expectedBlob) {
    throw new Error("Source path or immutable Git blob snapshot is not approved.");
  }
  const sourceText = file.content;
  if (typeof sourceText !== "string" || !sourceText.trim() || sourceText.length > 64_000) {
    throw new Error("Source content is missing or exceeds the 64 KB review limit.");
  }
  const blocked = BLOCKED_PATTERNS.find(pattern => pattern.test(sourceText));
  if (blocked) throw new Error("Source snapshot contains a disallowed runtime, credential, wallet, transaction, or gameplay-action surface.");

  const symbols = [...sourceText.matchAll(/(?:get\s+([A-Za-z_$][\w$]*)|([A-Za-z_$][\w$]*)\s*\()/g)]
    .map(match => match[1] || match[2])
    .filter(name => !["if", "for", "while", "switch", "catch"].includes(name));
  const uniqueSymbols = [...new Set(symbols)].slice(0, 80);
  const findings = [];
  if (/max_level\s*\(\)\s*\{[^}]*10\s*-\s*\(this\.rarity\s*-\s*1\)\s*\*\s*2/s.test(sourceText)) {
    findings.push({
      id: "card-level-cap",
      kind: "documented_formula",
      summary: "Card maximum level is calculated from rarity using 10 - (rarity - 1) × 2.",
      confidence: "high",
    });
  }
  if (/abilities_by_level\(level\)/.test(sourceText) && /slice\(0,\s*level\)/.test(sourceText)) {
    findings.push({
      id: "abilities-by-level",
      kind: "progression_rule",
      summary: "The SDK exposes abilities up to the supplied card level; this is a card-data rule, not a battle recommendation.",
      confidence: "high",
    });
  }
  if (/level_limit_by_level_rarity\(level,\s*rarity\)/.test(sourceText)) {
    findings.push({
      id: "rarity-level-limit",
      kind: "progression_rule",
      summary: "The SDK maps rarity to level ceilings [10, 8, 6, 4] and scales the requested level against the card maximum.",
      confidence: "high",
    });
  }
  return {
    repository: APPROVED_REPOSITORY,
    license: APPROVED_LICENSE,
    reviewMode: "static_read_only",
    executed: false,
    filesReviewed: [{ path: file.path, blobSha: file.blobSha }],
    symbols: uniqueSymbols,
    findings,
    limitations: [
      "This is a pinned third-party SDK snapshot, not the full Splinterlands game client or server source.",
      "Static SDK findings do not establish current live game mechanics; verify against current official documentation.",
      "No authentication, wallet, transaction, active-battle, or gameplay-action code is loaded or executed.",
    ],
  };
}

export const APPROVED_SDK_SNAPSHOT = Object.freeze({
  repository: APPROVED_REPOSITORY,
  license: APPROVED_LICENSE,
  files: Object.freeze([{ path: "src/classes/card_details.js", blobSha: "81b982b4ff4e5cc7f09174103ae28fc9f0dea48c" }]),
});


const APPROVED_BLOBS = Object.freeze({
  license: SPLINTERLANDS_PROFILE.licenseBlobSha,
  package: SPLINTERLANDS_PROFILE.packageBlobSha,
  source: SPLINTERLANDS_PROFILE.sourceFiles[0]!.blobSha,
});

async function fetchPinnedBlob(blobSha: string): Promise<string> {
  if (!/^[a-f0-9]{40}$/.test(blobSha) || !Object.values(APPROVED_BLOBS).some(approvedSha => approvedSha === blobSha)) {
    throw new Error("Git blob is not on the immutable NEXUS allowlist.");
  }
  const url = "https://api.github.com/repos/steem-monsters/splinterlands-js/git/blobs/" + blobSha;
  const response = await fetch(url, {
    method: "GET",
    headers: { "Accept": "application/vnd.github+json", "User-Agent": "NEXUS-Licensed-SDK-Static-Review/1.0" },
    redirect: "error",
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("Approved public SDK blob returned HTTP " + response.status);
  const declared = Number(response.headers.get("content-length") || 0);
  if (declared > 96_000) throw new Error("Approved SDK blob response exceeds the 96 KB limit.");
  const raw = await response.text();
  if (raw.length > 96_000) throw new Error("Approved SDK blob response exceeds the 96 KB limit.");
  const payload = JSON.parse(raw);
  if (payload.sha !== blobSha || payload.encoding !== "base64" || typeof payload.content !== "string") {
    throw new Error("GitHub blob identity or encoding did not match the pinned snapshot.");
  }
  const decoded = Uint8Array.from(atob(payload.content.replace(/\\s/g, "")), char => char.charCodeAt(0));
  if (decoded.byteLength > 64_000) throw new Error("Approved SDK source exceeds the 64 KB content limit.");
  return new TextDecoder().decode(decoded);
}

export async function researchPinnedSplinterlandsSdk() {
  const [licenseText, packageText, sourceText] = await Promise.all([
    fetchPinnedBlob(APPROVED_BLOBS.license),
    fetchPinnedBlob(APPROVED_BLOBS.package),
    fetchPinnedBlob(APPROVED_BLOBS.source),
  ]);
  const packageInfo = JSON.parse(packageText);
  if (packageInfo.name !== SPLINTERLANDS_PROFILE.packageName || packageInfo.license !== SPLINTERLANDS_PROFILE.license ||
      !licenseText.startsWith("MIT License") || !licenseText.includes("Permission is hereby granted")) {
    throw new Error("The pinned repository license metadata could not be verified as MIT.");
  }
  const result = analyzeLicensedSdkSnapshot({
    repository: APPROVED_REPOSITORY,
    license: "MIT",
    files: [{
      path: "src/classes/card_details.js",
      blobSha: APPROVED_BLOBS.source,
      content: sourceText,
    }],
  });
  return {
    ...result,
    sourceReference: "https://api.github.com/repos/steem-monsters/splinterlands-js/git/blobs/" + APPROVED_BLOBS.source,
    licenseReference: "https://api.github.com/repos/steem-monsters/splinterlands-js/git/blobs/" + APPROVED_BLOBS.license,
    licenseBlobSha: APPROVED_BLOBS.license,
    packageBlobSha: APPROVED_BLOBS.package,
    reviewedAt: new Date().toISOString(),
    notice: "Static analysis of one pinned MIT-licensed third-party SDK file. This is not official game source, does not prove current live rules, and does not execute code.",
  };
}
