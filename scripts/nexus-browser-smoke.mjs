#!/usr/bin/env node
import fs from "node:fs";
import { createServer } from "node:http";
import { spawnSync } from "node:child_process";
import { once } from "node:events";

const htmlPath = new URL("../index.html", import.meta.url);
if (!fs.existsSync(htmlPath)) throw new Error("index.html is missing");

const lookup = spawnSync("bash", ["-lc", "command -v google-chrome || command -v chromium || command -v chromium-browser"], {
  encoding: "utf8",
  timeout: 5000,
});
const browser = lookup.stdout.trim().split("\n").filter(Boolean).at(-1);
if (lookup.status !== 0 || !browser) {
  throw new Error("A Chromium/Chrome browser is required for the headless website smoke test.");
}

const html = fs.readFileSync(htmlPath, "utf8");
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
  if (!html.includes(marker)) throw new Error("Static website smoke check failed; missing " + marker);
}

const server = createServer((request, response) => {
  if (request.url !== "/" && request.url !== "/index.html") {
    response.writeHead(404);
    response.end("Not found");
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  response.end(html);
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const address = server.address();
const url = `http://127.0.0.1:${address.port}/`;

try {
  const result = spawnSync(browser, [
    "--headless=new",
    "--disable-javascript",
    "--timeout=8000",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-dev-shm-usage",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-timer-throttling",
    "--virtual-time-budget=2500",
    "--dump-dom",
    url,
  ], { encoding: "utf8", timeout: 15000, maxBuffer: 8 * 1024 * 1024 });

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

  console.log("PASS: Headless Chromium loaded the NEXUS website.");
  console.log("PASS: Main HTML document and Cloudflare monitoring controls are present in the rendered DOM.");
  console.log("PASS: Paper-trading status remains visibly represented in the rendered page.");
} finally {
  server.close();
}
