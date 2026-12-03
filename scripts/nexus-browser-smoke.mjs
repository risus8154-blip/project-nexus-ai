#!/usr/bin/env node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const sourcePath = path.resolve("index.html");
if (!fs.existsSync(sourcePath)) throw new Error("index.html is missing");

const lookup = spawnSync("bash", ["-lc", "command -v google-chrome || command -v chromium || command -v chromium-browser"], {
  encoding: "utf8",
  timeout: 5000,
});
const browser = lookup.stdout.trim().split("\n").filter(Boolean).at(-1);
if (lookup.status !== 0 || !browser) {
  throw new Error("A Chromium/Chrome browser is required for the headless website smoke test.");
}

const source = fs.readFileSync(sourcePath, "utf8");
const required = [
  "<title>NEXUS AI — Market Intelligence</title>",
  'id="page-cloudflare"',
  'id="cfRefreshBtn"',
  'id="cfConnectionStatus"',
  'id="cfWorkerCount"',
  'id="cfLastChecked"',
  'id="cfWorkerList"',
  'id="cfDiagnostic"',
  'id="serverPaperTradingStatus"',
];
for (const marker of required) {
  if (!source.includes(marker)) throw new Error("Static website smoke check failed; missing " + marker);
}

// Keep this test deterministic and offline: render the real HTML/CSS, but remove
// external script downloads and disable JavaScript. Runtime navigation is tested
// separately against the Cloudflare preview using a real browser session.
const offlineHtml = source.replace(/<script\b[^>]*\bsrc\s*=[^>]*>\s*<\/script\s*>/gi, "");
const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-browser-smoke-"));
const tempFile = path.join(tempDir, "index.html");
fs.writeFileSync(tempFile, offlineHtml, "utf8");

try {
  const result = spawnSync(browser, [
    "--headless=new",
    "--disable-javascript",
    "--disable-background-networking",
    "--disable-extensions",
    "--disable-sync",
    "--no-sandbox",
    "--no-zygote",
    "--single-process",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    "--timeout=5000",
    "--dump-dom",
    pathToFileURL(tempFile).href,
  ], { encoding: "utf8", timeout: 12000, maxBuffer: 8 * 1024 * 1024 });

  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error("Headless browser exited with status " + result.status + ": " + (result.stderr || "").slice(0, 1800));
  }

  const rendered = result.stdout || "";
  for (const marker of required) {
    if (!rendered.includes(marker)) throw new Error("Browser-rendered DOM is missing " + marker);
  }
  if (!/<body[\s>]/i.test(rendered) || !/<html[\s>]/i.test(rendered)) {
    throw new Error("Browser did not render a complete HTML document.");
  }

  console.log("PASS: Headless Chromium rendered the NEXUS website HTML/CSS offline.");
  console.log("PASS: Cloudflare monitoring controls are present in the browser-rendered DOM.");
  console.log("PASS: Paper-trading status remains visibly represented in the rendered page.");
} finally {
  fs.rmSync(tempDir, { recursive: true, force: true });
}
