import http from "k6/http";
import { check, sleep } from "k6";

// Deliberately fixed to the dedicated Staging Worker. Never accept a target URL
// from workflow inputs: this prevents accidentally load-testing Production.
const BASE_URL = "https://novara-staging-mini-game.risus8154.workers.dev";
const requestedMax = Number(__ENV.MAX_VUS || "100");
const allowedMaxima = [25, 50, 100, 200, 300];
const maxVus = allowedMaxima.includes(requestedMax) ? requestedMax : 100;

const ladder = [10, 25, 50, 100, 150, 200, 250, 300].filter((n) => n <= maxVus);
const stages = [];
for (const target of ladder) {
  stages.push({ target, duration: "30s" }); // controlled ramp
  stages.push({ target, duration: "30s" }); // steady observation window
}
stages.push({ target: 0, duration: "30s" }); // graceful ramp-down

export const options = {
  scenarios: {
    staged_public_read_load: {
      executor: "ramping-vus",
      startVUs: 0,
      stages,
      gracefulRampDown: "15s",
    },
  },
  discardResponseBodies: false,
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: {
    // Abort early if the Staging service shows sustained distress.
    http_req_failed: [{ threshold: "rate<0.02", abortOnFail: true, delay: "30s" }],
    http_req_duration: [{ threshold: "p(95)<4000", abortOnFail: true, delay: "30s" }],
    checks: ["rate>0.98"],
  },
  tags: { test_type: "novara_staging_public_read_only" },
};

export default function () {
  // Alternate between two read-only public endpoints; no auth, writes, mining,
  // wallet, referrals, game actions, database mutations, or production traffic.
  const useHealth = __ITER % 2 === 0;
  const path = useHealth ? "/api/health" : "/api/public-stats";
  const response = http.get(BASE_URL + path, {
    tags: { endpoint: path },
    timeout: "10s",
    redirects: 0,
  });

  let body = null;
  try { body = response.json(); } catch { /* check below records invalid JSON */ }

  check(response, {
    "HTTP 200": (r) => r.status === 200,
    "JSON response": () => body !== null && typeof body === "object",
    "NOVARA response is healthy": () => body?.ok === true,
    "health identity correct": () => !useHealth || body?.product === "NOVARA Telegram Mini Game",
    "public supply fields valid": () => useHealth ||
      (body?.totalSupply === 10_000_000_000 &&
       body?.gamePool === 3_000_000_000 &&
       body?.remainingPool >= 0),
  });

  // Caps request rate while allowing concurrency to rise progressively.
  sleep(1);
}
