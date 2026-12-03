const APPROVED_REPOSITORY = "steem-monsters/splinterlands-js";
const APPROVED_LICENSE = "MIT";
const APPROVED_FILES = new Map([
  ["src/classes/card_details.js", "81b982b4ff4e5cc7f09174103ae28fc9f0dea48c"],
]);
const BLOCKED_PATTERNS = [
  /\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\b/i,
  /\b(?:login|password|private[_ -]?key|wallet|keychain|sign(?:ing|ature)?)\b/i,
  /\b(?:transaction|transfer|claim_rewards|submit[_A-Za-z]*|battle[_A-Za-z]*)\b/i,
  /\b(?:eval|Function)\s*\(/,
  /\b(?:localStorage|sessionStorage|indexedDB)\b/i,
];

export function analyzeLicensedSdkSnapshot(input = {}) {
  const repo = input.repository;
  const license = input.license;
  const files = Array.isArray(input.files) ? input.files : [];
  if (repo !== APPROVED_REPOSITORY) throw new Error("Repository is not on the NEXUS source allowlist.");
  if (license !== APPROVED_LICENSE) throw new Error("A verified MIT license is required.");
  if (files.length !== 1) throw new Error("Exactly one approved static source file is required.");

  const file = files[0];
  const expectedBlob = APPROVED_FILES.get(file?.path);
  if (!expectedBlob || file.blobSha !== expectedBlob) {
    throw new Error("Source path or immutable Git blob snapshot is not approved.");
  }
  if (typeof file.content !== "string" || !file.content.trim() || file.content.length > 64_000) {
    throw new Error("Source content is missing or exceeds the 64 KB review limit.");
  }
  const blocked = BLOCKED_PATTERNS.find(pattern => pattern.test(file.content));
  if (blocked) throw new Error("Source snapshot contains a disallowed runtime, credential, wallet, transaction, or gameplay-action surface.");

  const symbols = [...file.content.matchAll(/(?:get\s+([A-Za-z_$][\w$]*)|([A-Za-z_$][\w$]*)\s*\()/g)]
    .map(match => match[1] || match[2])
    .filter(name => !["if", "for", "while", "switch", "catch"].includes(name));
  const uniqueSymbols = [...new Set(symbols)].slice(0, 80);
  const findings = [];
  if (/max_level\s*\(\)\s*\{[^}]*10\s*-\s*\(this\.rarity\s*-\s*1\)\s*\*\s*2/s.test(file.content)) {
    findings.push({
      id: "card-level-cap",
      kind: "documented_formula",
      summary: "Card maximum level is calculated from rarity using 10 - (rarity - 1) × 2.",
      confidence: "high",
    });
  }
  if (/abilities_by_level\(level\)/.test(file.content) && /slice\(0,\s*level\)/.test(file.content)) {
    findings.push({
      id: "abilities-by-level",
      kind: "progression_rule",
      summary: "The SDK exposes abilities up to the supplied card level; this is a card-data rule, not a battle recommendation.",
      confidence: "high",
    });
  }
  if (/level_limit_by_level_rarity\(level,\s*rarity\)/.test(file.content)) {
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
