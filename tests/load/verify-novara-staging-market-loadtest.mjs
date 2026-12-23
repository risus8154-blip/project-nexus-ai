const SUPABASE_URL = "https://hzritlnejleigokmrimy.supabase.co";
const SERVICE_KEY = String(process.env.SUPABASE_PREVIEW_SERVICE_ROLE_KEY || "").trim();
const RUN_ID = Number(process.env.GITHUB_RUN_ID);
if (!Number.isSafeInteger(RUN_ID) || RUN_ID <= 0) throw new Error("GitHub workflow run ID is invalid.");
if (!SERVICE_KEY) throw new Error("Staging Supabase service key is missing.");
const headers = { apikey: SERVICE_KEY, "content-type": "application/json" };
if (!SERVICE_KEY.startsWith("sb_secret_")) headers.Authorization = "Bearer " + SERVICE_KEY;
const response = await fetch(SUPABASE_URL + "/rest/v1/rpc/novara_staging_market_loadtest_verify", {
  method: "POST", headers, body: JSON.stringify({ p_run_id: RUN_ID }), signal: AbortSignal.timeout(20000),
});
const responseText = await response.text();
if (!response.ok) {
  let detail = responseText;
  try {
    const body = JSON.parse(responseText);
    detail = String(body.message || body.details || body.hint || body.code || JSON.stringify(body));
  } catch { /* Preserve a bounded raw PostgREST error if it is not JSON. */ }
  throw new Error("Staging market settlement verification RPC failed with HTTP " + response.status + ": " + detail.slice(0, 600));
}
let result;
try { result = JSON.parse(responseText); }
catch { throw new Error("Staging market settlement verification RPC returned invalid JSON."); }
const expected = { ok: true, marketTrades: 12, buyerDebits: 12, sellerCredits: 12, temporaryFundingRows: 12, coreTokenLedgerRows: 0 };
for (const [key, value] of Object.entries(expected)) {
  if (result?.[key] !== value) throw new Error("Staging market settlement verification mismatch for " + key + ".");
}
console.log("Staging market settlement PASS: 12 trades, 12 buyer debits and 12 seller credits.");
console.log("Isolation PASS: 12 temporary funding rows and 0 core NOVARA token-ledger entries.");
