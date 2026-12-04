import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawnSync } from "node:child_process";

const root = process.cwd();
const errors = [];
const warnings = [];

function fail(message) {
  errors.push(message);
}

function exists(relativePath) {
  return fs.existsSync(path.join(root, relativePath));
}

function walk(directory, output = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if ([".git", "node_modules", ".next", "dist", "build"].includes(entry.name)) {
      continue;
    }

    const absolute = path.join(directory, entry.name);
    const relative = path.relative(root, absolute);

    if (entry.isDirectory()) {
      walk(absolute, output);
    } else if (entry.isFile()) {
      output.push(relative);
    }
  }

  return output;
}

const requiredFiles = ["README.md", "index.html"];

for (const file of requiredFiles) {
  if (!exists(file)) fail(`Required repository file is missing: ${file}`);
}

if (exists("index.html")) {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const retiredPages = ["page-markets", "page-orderflow", "page-patterns", "page-trading", "page-history"];
  for (const id of retiredPages) {
    if (new RegExp('<section[^>]*id=["\\']' + id + '["\\']', "i").test(html)) {
      fail("Retired trading page is still rendered: " + id + ".");
    }
  }
  if (/class=["'][^"']*chartcard/i.test(html)) {
    fail("Retired live chart interface is still present.");
  }
  if (/class=["'][^"']*botbody/i.test(html)) {
    fail("Retired browser paper-bot controls are still present.");
  }
  if (!/id=["']nexus-retired-compat["'][^>]*hidden/.test(html)) {
    fail("Legacy compatibility placeholders must remain hidden.");
  }
  if (/data-page=["'](?:markets|orderflow|patterns|trading|history)["']/.test(html)) {
    fail("Retired trading navigation is still present.");
  }
}

console.log("NEXUS baseline repository check");
console.log(`Files inspected: ${files.length}`);

for (const warning of warnings) {
  console.warn(`WARNING: ${warning}`);
}

if (errors.length) {
  for (const error of errors) console.error(`FAIL: ${error}`);
  console.error(`NEXUS checks failed: ${errors.length} error(s).`);
  process.exit(1);
}

console.log("NEXUS baseline repository checks passed.");
