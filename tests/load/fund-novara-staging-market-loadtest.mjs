const SUPABASE_URL = "https://hzritlnejleigokmrimy.supabase.co";
const SERVICE_KEY = String(process.env.SUPABASE_PREVIEW_SERVICE_ROLE_KEY || "").trim();
const RUN_ID = Number(process.env.GITHUB_RUN_ID);
if (!Number.isSafeInteger(RUN_ID) || RUN_ID <= 0) throw new Error("GitHub workflow run ID is invalid.");
if (!SERVICE_KEY) throw new Error("Staging Supabase service key is missing.");
const headers = { apikey: SERVICE_KEY, "content-type": "application/json" };
if (!SERVICE_KEY.startsWith("sb_secret_")) headers.Authorization = "Bearer " + SERVICE_KEY;
const response = await fetch(SUPABASE_URL + "/rest/v1/rpc/novara_staging_market_loadtest_fund", {
  method: "POST", headers, body: JSON.stringify({ p_run_id: RUN_ID }), signal: AbortSignal.timeout(20000),
});
if (!response.ok) throw new Error("Staging market test funding RPC failed with HTTP " + response.status + ".");
const result = await response.json();
if (result?.ok !== true || result.fundedBuyers !== 12 || Number(result.totalTestBalance) !== 120) {
  throw new Error("Staging market test funding did not confirm exactly 12 tagged buyers and 120 temporary test tokens.");
}
console.log("Staging market test funding PASS: exactly 12 disposable buyers received 10 temporary test tokens each.");
console.log("Funding uses run-tagged wallet-balance adjustment rows; the existing fixture cleanup removes them by disposable player ID.");
