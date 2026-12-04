import fs from "node:fs";
import assert from "node:assert/strict";

const html = fs.readFileSync("index.html", "utf8");
const ui = fs.readFileSync("scripts/nexus-agent-control.mjs", "utf8");
const edge = fs.readFileSync("supabase/functions/nexus-paperclip-bridge/index.ts", "utf8");
const migration = fs.readFileSync("supabase/changes/20261204143000_nexus_paperclip_company_map.sql", "utf8");

for (const id of ["nxPaperclipCard", "nxPaperclipRefresh", "nxPaperclipStatus", "nxPaperclipAgents", "nxPaperclipIssues"]) {
  assert.match(html, new RegExp('id="' + id + '"'), "Paperclip UI missing " + id);
}
assert.match(ui, /\/functions\/v1\/nexus-paperclip-bridge/);
assert.match(ui, /JSON\.stringify\(\{ action: "status" \}\)/);
assert.doesNotMatch(ui, /PAPERCLIP_BOARD_API_KEY|pcp_board_/i, "Paperclip credentials must never appear in browser code");
assert.match(edge, /withSupabase\(\{ auth: \["user"\] \}/);
assert.match(edge, /\.eq\("user_id", userId\)/);
assert.match(edge, /connection_enabled/);
assert.match(edge, /GET/);
assert.match(edge, /identity_mismatch/);
assert.match(edge, /sanitizePaperclipAgent/);
assert.match(edge, /sanitizePaperclipIssue/);
assert.doesNotMatch(edge, /method:\s*"POST"\s*,\s*headers:\s*\{\s*Authorization/, "Bridge must not send mutating Paperclip requests");
assert.match(migration, /enable row level security/i);
assert.match(migration, /force row level security/i);
assert.match(migration, /grant select on table public\.nexus_paperclip_company_map to authenticated/i);
assert.match(migration, /revoke all on table public\.nexus_paperclip_company_map from public, anon, authenticated/i);
console.log("Paperclip UI, server-only credential boundary, read-only API surface and mapping RLS checks passed.");
