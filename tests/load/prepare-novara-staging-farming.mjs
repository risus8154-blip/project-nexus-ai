import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { createSessionToken } from "../../worker/index.js";

const SUPABASE_URL = "https://hzritlnejleigokmrimy.supabase.co";
const SECRET_FILE = process.env.RUNNER_TEMP + "/novara-staging-secrets.json";
const SESSION_FILE = process.env.RUNNER_TEMP + "/novara-staging-farming-load-sessions.json";
const SERVICE_KEY = String(process.env.SUPABASE_PREVIEW_SERVICE_ROLE_KEY || "").trim();
const RUN_ID = Number(process.env.GITHUB_RUN_ID);

if (!Number.isSafeInteger(RUN_ID) || RUN_ID <= 0) throw new Error("GitHub workflow run ID is invalid.");
if (!SERVICE_KEY) throw new Error("Staging Supabase service key is missing.");

const secretBundle = JSON.parse(readFileSync(SECRET_FILE, "utf8"));
const sessionSecret = secretBundle.NOVARA_SESSION_SECRET;
if (typeof sessionSecret !== "string" || sessionSecret.length < 32) {
  throw new Error("Staging session signing secret is missing.");
}

const headers = {
  apikey: SERVICE_KEY,
  "content-type": "application/json",
};
if (!SERVICE_KEY.startsWith("sb_secret_")) headers.Authorization = "Bearer " + SERVICE_KEY;

async function rpc(name, args) {
  const response = await fetch(SUPABASE_URL + "/rest/v1/rpc/" + name, {
    method: "POST",
    headers,
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(20000),
  });
  const bodyText = await response.text();
  if (!response.ok) {
    throw new Error("Staging fixture RPC " + name + " failed with HTTP " + response.status + ".");
  }
  let value;
  try { value = JSON.parse(bodyText); }
  catch { throw new Error("Staging fixture RPC " + name + " returned invalid JSON."); }
  return value;
}

// A serialized Staging E2E workflow removes any tagged residue left by an abruptly
// cancelled earlier run before creating this run's reserved identities.
const staleCleanup = await rpc("novara_staging_loadtest_cleanup", { p_run_id: null });
if (staleCleanup?.ok !== true) throw new Error("Stale Staging fixture cleanup did not confirm success.");

const prepared = await rpc("novara_staging_loadtest_prepare", { p_run_id: RUN_ID });
if (prepared?.ok !== true || prepared.count !== 25 || !Array.isArray(prepared.telegramUserIds) ||
    prepared.telegramUserIds.length !== 25) {
  throw new Error("Staging did not prepare exactly 25 eligible disposable Farming identities.");
}

const expectedBase = 8000000000000000n + (BigInt(RUN_ID) % 1000000n) * 100n;
const expectedIds = Array.from({ length: 25 }, (_, index) => String(expectedBase + BigInt(index + 1)));
const actualIds = prepared.telegramUserIds.map((value) => String(value));
if (actualIds.some((id, index) => id !== expectedIds[index])) {
  throw new Error("Staging fixture RPC returned an unexpected identity range.");
}

// Give each disposable Farming identity a small, run-tagged temporary NOVARA
// balance so real seasonal seed purchases can be exercised through the Worker.
// The Staging cleanup RPC removes these adjustments by the exact disposable IDs.
const fundingRows = actualIds.map((userId, index) => ({
  telegram_user_id: userId,
  adjustment_key: "NOVARA_STAGING_FARM_MUTATION_" + RUN_ID + "_" + String(index + 1).padStart(2, "0"),
  amount: 10.00,
}));
const fundingResponse = await fetch(SUPABASE_URL + "/rest/v1/novara_wallet_balance_adjustments", {
  method: "POST",
  headers: { ...headers, Prefer: "return=representation" },
  body: JSON.stringify(fundingRows),
  signal: AbortSignal.timeout(20000),
});
const fundingText = await fundingResponse.text();
if (!fundingResponse.ok) {
  throw new Error("Could not provision temporary NOVARA balances for disposable Staging Farming identities (HTTP " + fundingResponse.status + ").");
}
let fundedRows;
try { fundedRows = JSON.parse(fundingText); }
catch { throw new Error("Staging Farming test funding returned invalid JSON."); }
if (!Array.isArray(fundedRows) || fundedRows.length !== 25 || fundedRows.some((row, index) =>
    String(row.telegram_user_id) !== actualIds[index] || Number(row.amount) !== 10)) {
  throw new Error("Staging Farming test funding did not confirm exactly 25 tagged 10-NOVARA balances.");
}
console.log("Provisioned 25 disposable Staging Farming identities with 10 temporary NOVARA each; cleanup removes these tagged adjustments.");

const sessions = [];
for (const userId of actualIds) {
  sessions.push({ userId, token: await createSessionToken(userId, sessionSecret) });
}
writeFileSync(SESSION_FILE, JSON.stringify(sessions), { mode: 0o600, flag: "wx" });
chmodSync(SESSION_FILE, 0o600);

console.log("Prepared 25 18+ eligible, server-bound disposable Staging identities.");
console.log("All sessions are short-lived, scoped to the Staging Worker, and stored in a runner-private file.");
