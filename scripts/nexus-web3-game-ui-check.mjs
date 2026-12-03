import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const start = html.indexOf("/* Web3 Game Operations Center");
assert.notEqual(start, -1, "Web3 Games Center module exists");
const source = html.slice(start);

const checks = [
  ["browser-local storage key", /nexus_web3_game_tracker_v1/.test(source)],
  ["reviewed-leads storage is separate", /nexus_web3_game_reviewed_leads_v1/.test(source)],
  ["HTTPS-only URL validation", /u\.protocol==='https:'/.test(source)],
  ["tracker input is capped at 200 games", /games=games\.slice\(0,200\)/.test(source)],
  ["add form prevents accidental navigation", /nxGameAddForm'\)\.addEventListener\('submit',event=>\{\s*event\.preventDefault\(\)/.test(source)],
  ["duplicate official URLs are rejected", /games\.some\(g=>g\.url===url\)/.test(source)],
  ["search and stage filters are wired", /nxGameSearch'\)\.addEventListener\('input',render\)/.test(source) && /nxGameFilter'\)\.addEventListener\('change',render\)/.test(source)],
  ["remove action is wired", /data-remove-game/.test(source) && /games=games\.filter\(g=>g\.id!==remove\.dataset\.removeGame\)/.test(source)],
  ["strategy notes save locally", /data-save-game-plan/.test(source) && /item\.plan=input\.value;save\(\)/.test(source)],
  ["strategy prompt is prepared for user review", /Prepare AI strategy prompt/.test(source) && /Review it and press Send/.test(source)],
  ["strategy prompt does not auto-submit chat", !/chatForm\.requestSubmit\(|chatForm\.submit\(/.test(source)],
  ["cloud sync requires an authenticated user session", /NEXUS_AUTH\.getValidSession\(\)/.test(source) && /session\?\.user\?\.id/.test(source)],
  ["cloud deletion is explicitly scoped to the authenticated user", /new URLSearchParams\(\{user_id:\x27eq\.\x27\+session\.user\.id,official_url:\x27eq\.\x27\+url\}\)/.test(source)],
  ["discovery uses authenticated NEXUS fetch", /NEXUS_AUTH\.fetch\(DISCOVERY_ENDPOINT/.test(source)],
  ["game automation counter remains explicitly zero", /nxGameAgentCount'\)\.textContent='0'/.test(source)],
  ["wallet connect is only a user-click handoff", /nxGameWalletConnect'\)\.addEventListener\('click',connectWallet\)/.test(source)],
];

for (const [name, passed] of checks) {
  console.log((passed ? "PASS " : "FAIL ") + name);
  assert.ok(passed, name);
}
console.log(`Passed ${checks.length} static Web3 Games Center UI safety checks. This is source-level verification, not browser E2E or hosted Supabase verification.`);
