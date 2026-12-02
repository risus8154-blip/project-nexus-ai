import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
assert.equal(config.name, "project-nexus-ai", "Worker name must match the existing Worker");
assert.equal(config.assets?.directory, ".", "Static asset directory must remain repository root");
assert.deepEqual(config.previews, {}, "Wrangler Previews config is required; empty is valid when no preview-specific bindings are needed");
assert.equal(config.preview_urls, true, "Preview URL is required for the temporary owner-authenticated source-recovery check");
assert.equal("main" in config, false, "Static-assets-only candidate must not invent a Worker script entry point");
assert.match(config.compatibility_date || "", /^\d{4}-\d{2}-\d{2}$/, "A valid compatibility date is required");

const ignore = readFileSync(".assetsignore", "utf8").trim().split(/\r?\n/).map(x => x.trim()).filter(Boolean);
assert.deepEqual(ignore, ["*", "!index.html"], "Only index.html may be published as a public asset");

const html = readFileSync("index.html", "utf8");
assert.match(html, /<!doctype html>/i, "Website entry page must be present");
const localRefs = [...html.matchAll(/(?:src|href)\s*=\s*["'](?!https?:|data:|#|javascript:|mailto:|tel:)([^"']+)["']/gi)]
  .map(match => match[1])
  .filter(value => !value.startsWith("//"));
assert.deepEqual(localRefs, [], "Static candidate must not omit local assets referenced by index.html");

console.log("Cloudflare preview preflight PASS: Worker name, static-only config, public asset allow-list, and self-contained HTML verified. Public Preview URL is enabled only for the temporary authenticated source-recovery check.");
