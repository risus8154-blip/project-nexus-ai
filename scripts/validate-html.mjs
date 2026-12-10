#!/usr/bin/env node
import fs from "node:fs";
import vm from "node:vm";

const file = process.argv[2] || "index.html";
if (!fs.existsSync(file)) {
  console.error("FAIL: missing " + file);
  process.exit(1);
}
const html = fs.readFileSync(file, "utf8");
const failures = [];
const checks = [
  [/<\!doctype html>/i, "HTML5 doctype"],
  [/<html\b/i, "html root"],
  [/<head\b/i, "head"],
  [/<body\b/i, "body"],
  [/<title\b[^>]*>NOVARA/i, "NOVARA title"],
  [/telegram-web-app\.js/i, "Telegram WebApp SDK"],
  [/novara-miniapp\.js/i, "NOVARA Mini App module"]
];
for (const [pattern, label] of checks) {
  if (!pattern.test(html)) failures.push("Missing " + label);
}
const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]);
const seen = new Set();
for (const id of ids) {
  if (seen.has(id)) failures.push("Duplicate ID: " + id);
  seen.add(id);
}
const inlineScripts = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)];
for (const [i, match] of inlineScripts.entries()) {
  try { new vm.Script(match[1], { filename: file + ":inline-" + (i + 1) }); }
  catch (error) { failures.push("Inline script syntax: " + error.message); }
}
if (failures.length) {
  failures.forEach((x) => console.error("FAIL: " + x));
  process.exit(1);
}
console.log("NOVARA HTML validation passed.");
