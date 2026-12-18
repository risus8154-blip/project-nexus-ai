import http from "k6/http";
import { check, sleep } from "k6";

// This test makes successful authenticated state reads only against NOVARA-STAGING.
const BASE_URL = "https://novara-staging-mini-game.risus8154.workers.dev";
const sessions = JSON.parse(open("/work/sessions.json"));

if (!Array.isArray(sessions) || sessions.length !== 25 ||
    sessions.some((item) => typeof item?.userId !== "string" || typeof item?.token !== "string")) {
  throw new Error("Expected exactly 25 short-lived eligible Staging sessions.");
}

export const options = {
  scenarios: {
    eligible_farming_state_reads: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { target: 5, duration: "20s" },
        { target: 5, duration: "20s" },
        { target: 10, duration: "20s" },
        { target: 10, duration: "20s" },
        { target: 25, duration: "30s" },
        { target: 25, duration: "30s" },
        { target: 0, duration: "20s" },
      ],
      gracefulRampDown: "10s",
    },
  },
  discardResponseBodies: false,
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: {
    http_req_failed: [{ threshold: "rate<0.02", abortOnFail: true, delay: "20s" }],
    http_req_duration: [{ threshold: "p(95)<5000", abortOnFail: true, delay: "20s" }],
    checks: ["rate>0.98"],
  },
  tags: { test_type: "novara_staging_eligible_farming_state_reads" },
};

export default function () {
  const session = sessions[(__VU - 1) % sessions.length];
  const response = http.post(BASE_URL + "/api/farming/state", "{}", {
    headers: {
      authorization: "Bearer " + session.token,
      "content-type": "application/json",
    },
    tags: { endpoint: "/api/farming/state", identity: "eligible-disposable-staging" },
    timeout: "15s",
    redirects: 0,
    responseCallback: http.expectedStatuses(200),
  });

  let body = null;
  try { body = response.json(); } catch { /* JSON response check below will fail. */ }

  check(response, {
    "eligible session receives HTTP 200": (r) => r.status === 200,
    "Farming state RPC returns ok": () => body?.ok === true,
    "initial field plots are present": () => Array.isArray(body?.plots) && body.plots.length === 16,
    "fruit plots are present": () => Array.isArray(body?.fruitPlots) && body.fruitPlots.length === 4,
    "level-one daily delivery board is present": () => Array.isArray(body?.deliveries) && body.deliveries.length === 2,
    "XP and land progression is returned": () => body?.xpLevel === 1 && body?.landLevel === 1,
    "animal and workshop state is returned": () => Array.isArray(body?.animals) && body?.barnLevel === 1 && !!body?.gathering,
  });

  // One identity per VU; this is 30 or fewer requests/minute/user, below the 60/min limiter.
  sleep(2);
}
