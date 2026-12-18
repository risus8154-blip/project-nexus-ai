import { existsSync, readFileSync, rmSync } from "node:fs";

const SUPABASE_URL = "https://hzritlnejleigokmrimy.supabase.co";
const SESSION_FILE = process.env.RUNNER_TEMP + "/novara-staging-farming-load-sessions.json";
const SERVICE_KEY = String(process.env.SUPABASE_PREVIEW_SERVICE_ROLE_KEY || "").trim();
const RUN_ID = Number(process.env.GITHUB_RUN_ID);

if (!Number.isSafeInteger(RUN_ID) || RUN_ID <= 0) throw new Error("GitHub workflow run ID is invalid.");
if (!SERVICE_KEY) throw new Error("Staging Supabase service key is missing.");

const headers = {
  apikey: SERVICE_KEY,
  "content-type": "application/json",
};
if (!SERVICE_KEY.startsWith("sb_secret_")) headers.Authorization = "Bearer " + SERVICE_KEY;

try {
  const response = await fetch(SUPABASE_URL + "/rest/v1/rpc/novara_staging_loadtest_cleanup", {
    method: "POST",
    headers,
    body: JSON.stringify({ p_run_id: RUN_ID }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    throw new Error("Staging disposable-player cleanup failed with HTTP " + response.status + ".");
  }
  const result = await response.json();
  if (result?.ok !== true || !Number.isSafeInteger(result.removedPlayers) || result.removedPlayers < 0) {
    throw new Error("Staging cleanup did not return a verified result.");
  }

  if (existsSync(SESSION_FILE)) {
    const sessions = JSON.parse(readFileSync(SESSION_FILE, "utf8"));
    if (!Array.isArray(sessions) || sessions.length !== 25) {
      throw new Error("The private Staging session fixture file is malformed.");
    }
    if (result.removedPlayers !== 25) {
      throw new Error("Expected 25 disposable player records to be removed; removed " + result.removedPlayers + ".");
    }
  }
  console.log("Staging disposable-player cleanup PASS: " + result.removedPlayers + " test player records removed.");
} finally {
  rmSync(SESSION_FILE, { force: true });
}
