import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

const failures = new Rate("novara_request_failures");
const latency = new Trend("novara_request_latency", true);

const target = (__ENV.NOVARA_LOAD_TARGET || "http://127.0.0.1:8787").replace(/\/$/, "");
const path = __ENV.NOVARA_LOAD_PATH || "/api/health";
const method = (__ENV.NOVARA_LOAD_METHOD || "GET").toUpperCase();
const allowStaging = __ENV.NOVARA_LOAD_ALLOW_STAGING === "true";
const allowMutations = __ENV.NOVARA_LOAD_ALLOW_MUTATIONS === "true";
const token = __ENV.NOVARA_LOAD_BEARER_TOKEN || "";
const body = __ENV.NOVARA_LOAD_BODY || "";

function assertSafeTarget() {
  // k6 does not provide the browser/Node URL constructor in every runtime build.
  // Parse only the authority needed for the allowlist and reject relative/malformed URLs.
  const match = target.match(/^https?:\/\/(\[[^\]]+\]|[^/:?#]+)(?::\d+)?(?:[/?#]|$)/i);
  if (!match) throw new Error("NOVARA_LOAD_TARGET must be an absolute HTTP(S) URL");
  const host = match[1].replace(/^\[|\]$/g, "").toLowerCase();
  const local = ["localhost", "127.0.0.1", "::1"].includes(host);
  const staging = host.includes("staging") || host.includes("preview");
  const production = host === "novara-telegram-mini-game.risus8154.workers.dev" || host.startsWith("novara-telegram-mini-game.");
  if (production) throw new Error("Production targets are blocked by this harness.");
  if (!local && !(staging && allowStaging)) {
    throw new Error("Only localhost is allowed by default. Staging requires NOVARA_LOAD_ALLOW_STAGING=true.");
  }
  if (!["GET", "POST"].includes(method)) throw new Error("Only GET and POST are supported.");
  if (method === "POST" && !allowMutations) {
    throw new Error("POST is blocked unless NOVARA_LOAD_ALLOW_MUTATIONS=true is explicitly set.");
  }
  if (method === "POST" && (!token || !body)) {
    throw new Error("POST requires NOVARA_LOAD_BEARER_TOKEN and NOVARA_LOAD_BODY.");
  }
}
assertSafeTarget();

const vus = Number(__ENV.NOVARA_LOAD_VUS || 100);
const duration = __ENV.NOVARA_LOAD_DURATION || "2m";
if (!Number.isInteger(vus) || vus < 1 || vus > 100000) throw new Error("NOVARA_LOAD_VUS must be 1..100000.");
export const options = {
  scenarios: { novara_ramp: { executor: "ramping-vus", startVUs: 1,
    stages: [{ duration: "30s", target: Math.min(10, vus) },
      { duration: "60s", target: Math.min(25, vus) },
      { duration, target: vus }, { duration: "30s", target: 0 }] } },
  thresholds: { http_req_failed: ["rate<0.01"], http_req_duration: ["p(95)<1000"],
    novara_request_failures: ["rate<0.01"] },
};

export default function () {
  const headers = { "Accept": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (method === "POST") headers["Content-Type"] = "application/json";
  const response = method === "GET"
    ? http.get(`${target}${path}`, { headers, timeout: "15s" })
    : http.post(`${target}${path}`, body, { headers, timeout: "15s" });
  latency.add(response.timings.duration);
  const ok = check(response, { "HTTP status is 2xx": r => r.status >= 200 && r.status < 300 });
  failures.add(!ok);
  sleep(1);
}
