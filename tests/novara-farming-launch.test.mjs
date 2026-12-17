import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("authenticated NOVARA dashboard exposes the Farming World route", () => {
  const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
  assert.match(html, /href=["']\/farming\/["']/);
  assert.match(html, /Open NOVARA Farming World/);
  assert.match(html, /data-tab=["']mining["']/);
  assert.match(html, /data-tab=["']referral["']/);
  assert.match(html, /data-tab=["']supply["']/);
});

test("Cloudflare static assets include the Vite-built Farming app", () => {
  const ignore = readFileSync(new URL("../.assetsignore", import.meta.url), "utf8");
  const vite = readFileSync(new URL("../apps/farming/vite.config.ts", import.meta.url), "utf8");
  assert.match(ignore, /^!\/farming\/$/m);
  assert.match(vite, /base:\s*["']\/farming\/["']/);
  assert.match(vite, /outDir:\s*["']\.\.\/\.\.\/farming["']/);
});

test("Staging and gated Production deploy workflows build Farming before Wrangler deploy", () => {
  for (const path of [
    "../.github/workflows/novara-preview-e2e.yml",
    "../.github/workflows/novara-production-deploy.yml"
  ]) {
    const workflow = readFileSync(new URL(path, import.meta.url), "utf8");
    const build = workflow.indexOf("Build NOVARA Farming static app");
    const deploy = workflow.indexOf("wrangler@4.170.0 deploy");
    assert.notEqual(build, -1, path + " must build Farming");
    assert.ok(deploy > build, path + " must build Farming before deployment");
  }
});
