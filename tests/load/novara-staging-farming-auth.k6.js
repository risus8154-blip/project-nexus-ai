import http from "k6/http";
import { check, sleep } from "k6";

// Fixture is mounted read-only in /work and k6 runs with the runner UID.
// Keep the fixture private; do not print signed session values.
// Fixed to the dedicated NOVARA Staging Worker. This intentionally exercises
// authenticated route verification + database eligibility rejection only.
// Eligible accounts are not used because the first farm-state read initializes
// persistent farm/plot/seed rows; no real or synthetic player data is written.
const BASE_URL = "https://novara-staging-mini-game.risus8154.workers.dev";
const sessions = JSON.parse(open("/work/sessions.json"));
if (!Array.isArray(sessions) || sessions.length !== 25 ||
    sessions.some((item) => typeof item?.userId !== "string" || typeof item?.token !== "string")) {
  throw new Error("Expected exactly 25 signed Staging test sessions.");
}

export const options = {
  scenarios: {
    authenticated_farming_access_gate: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { target: 5, duration: "20s" },
        { target: 5, duration: "20s" },
        { target: 10, duration: "20s" },
        { target: 10, duration: "20s" },
        { target: 25, duration: "20s" },
        { target: 25, duration: "20s" },
        { target: 0, duration: "20s" },
      ],
      gracefulRampDown: "10s",
    },
  },
  discardResponseBodies: false,
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: {
    http_req_failed: [{ threshold: "rate<0.02", abortOnFail: true, delay: "20s" }],
    http_req_duration: [{ threshold: "p(95)<4000", abortOnFail: true, delay: "20s" }],
    checks: ["rate>0.98"],
  },
  tags: { test_type: "novara_staging_authenticated_farming_access_gate" },
};

export default function () {
  const session = sessions[(__VU - 1) % sessions.length];
  const response = http.post(BASE_URL + "/api/farming/state", "{}", {
    headers: {
      authorization: "Bearer " + session.token,
      "content-type": "application/json",
    },
    tags: { endpoint: "/api/farming/state", identity: "synthetic-unbound" },
    timeout: "10s",
    redirects: 0,
    // HTTP 403 is the expected eligibility-denial response, not a transport failure.
    responseCallback: http.expectedStatuses(403),
  });

  let body = null;
  try { body = response.json(); } catch { /* Recorded by the JSON contract check. */ }
  check(response, {
    "valid signed session reaches the authenticated route": (r) => r.status === 403,
    "database rejects the unbound synthetic player": () =>
      body?.ok === false && body?.code === "player_not_eligible",
  });

  // Each VU has its own synthetic identity; stay well below 60 requests/min/user.
  sleep(2);
}
