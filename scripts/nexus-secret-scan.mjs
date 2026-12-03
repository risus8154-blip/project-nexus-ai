import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const rules = [
  ["GitHub token", /\bgh[pousr]_[A-Za-z0-9_]{30,}\b/g],
  ["GitHub fine-grained token", /\bgithub_pat_[A-Za-z0-9_]{35,}\b/g],
  ["OpenAI-style API key", /\bsk-(?:proj-)?[A-Za-z0-9_-]{20,}\b/g],
  ["Google API key", /\bAIza[0-9A-Za-z_-]{35}\b/g],
  ["AWS access key", /\bAKIA[0-9A-Z]{16}\b/g],
  ["Slack token", /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g],
  ["Resend API token", /\bre_[A-Za-z0-9_]{20,}\b/g],
  ["Private key material", /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
  ["Literal secret assignment", /\b(?:[A-Z0-9_]*(?:API_KEY|ACCESS_TOKEN|CLIENT_SECRET|PASSWORD|PRIVATE_KEY|SERVICE_ROLE)[A-Z0-9_]*)\s*[:=]\s*["'](?!YOUR_|REPLACE_|CHANGE_ME|EXAMPLE|<)([^"'\r\n]{16,})["']/gim]
];

function scanText(text) {
  const findings = [];
  for (const [name, regex] of rules) {
    regex.lastIndex = 0;
    let match;
    while ((match = regex.exec(text)) !== null) {
      const before = text.slice(Math.max(0, match.index - 80), match.index);
      if (/example|placeholder|dummy|test-fixture/i.test(before)) continue;
      const captured = match[1] || "";
      if (/^(?:must-not-be-read|test-key|secret-test|dummy|fake|example|placeholder)$/i.test(captured)) continue;
      findings.push(name);
      if (findings.length >= 20) return findings;
    }
  }
  return findings;
}

if (process.argv.includes("--self-test")) {
  const fixture = "gh" + "p_" + "A".repeat(40);
  const positive = scanText('const key = "' + fixture + '";');
  const negative = scanText('const API_KEY = "YOUR_API_KEY_HERE";');
  if (!positive.includes("GitHub token") || negative.length) {
    console.error("Secret scanner self-test failed.");
    process.exit(1);
  }
  console.log("Secret scanner self-test passed.");
  process.exit(0);
}

const paths = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  .split("\0").filter(Boolean);
const findings = [];
for (const path of paths) {
  let content;
  try { content = readFileSync(path); } catch { continue; }
  if (content.includes(0)) continue;
  const matches = scanText(content.toString("utf8"));
  for (const rule of matches) findings.push({ path, rule });
}
if (findings.length) {
  console.error("Potential secrets detected. Values are deliberately not printed:");
  for (const item of findings.slice(0, 50)) console.error("- " + item.path + ": " + item.rule);
  process.exit(1);
}
console.log("Secret scan passed across " + paths.length + " tracked files; no supported credential patterns detected.");
