import fs from "node:fs";
import assert from "node:assert/strict";

const html = fs.readFileSync("index.html", "utf8");
const moduleSource = fs.readFileSync("scripts/nexus-agent-control.mjs", "utf8");

for (const id of ["nxAgentTaskFilter", "nxAgentTaskSearch", "nxAgentTaskSummary"]) {
  assert.match(html, new RegExp('id="' + id + '"'), "Missing task history control: " + id);
  assert.match(moduleSource, new RegExp(id), "Task history control is not wired: " + id);
}
for (const status of ["pending", "in_progress", "completed", "failed"]) {
  assert.match(html, new RegExp('value="' + status + '"'), "Missing status filter option: " + status);
}
assert.match(moduleSource, /function renderTasks\(\)[\s\S]*matchesStatus[\s\S]*matchesSearch/, "Task history must filter status and search text");
assert.match(moduleSource, /summary\.textContent\s*=\s*visible\.length/, "Task summary must reflect the filtered row count");
assert.match(moduleSource, /nxAgentTaskFilter["']\)\?\.addEventListener\(["']change["'],\s*renderTasks\)/, "Status filter must re-render when changed");
assert.match(moduleSource, /nxAgentTaskSearch["']\)\?\.addEventListener\(["']input["'],\s*renderTasks\)/, "Search input must re-render as the user types");
assert.match(moduleSource, /textContent/, "Task output must be rendered as text, not injected HTML");
assert.match(moduleSource, /nexus-paperclip-bridge/, "Paperclip bridge status integration must remain present");
assert.doesNotMatch(moduleSource, /PAPERCLIP_BOARD_API_KEY|service_role/i, "Browser module must not contain privileged credentials");

assert.match(moduleSource, /function safeSourceHref\(raw\)[\s\S]*https:[\s\S]*http:/, "Task source links must be restricted to HTTP(S)");
assert.match(moduleSource, /link\.target\s*=\s*["']_blank["']/, "External task sources must open in a separate tab");
assert.match(moduleSource, /link\.rel\s*=\s*["']noopener noreferrer["']/, "External task source links must be isolated from the opener");
assert.match(moduleSource, /function renderTaskDetails\(task\)[\s\S]*result\.answer[\s\S]*result\.sources/, "Task history must expose full saved research results and sources");
assert.match(moduleSource, /task\.error_message[\s\S]*Execution error/, "Task history must expose saved failure diagnostics");
assert.match(moduleSource, /detailCell\.colSpan\s*=\s*6/, "Task details must render in an accessible full-width row");
console.log("Agent Control Center filters, result inspector, safe source links, diagnostics and credential boundaries verified.");
