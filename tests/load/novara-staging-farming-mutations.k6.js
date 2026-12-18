import http from "k6/http";
import { check, sleep } from "k6";
import { randomBytes } from "k6/crypto";

// All requests target the isolated NOVARA-STAGING Worker. One disposable
// identity is assigned to each VU; each VU executes the full mutation journey once.
const BASE_URL = "https://novara-staging-mini-game.risus8154.workers.dev";
const sessions = JSON.parse(open("/work/sessions.json"));

if (!Array.isArray(sessions) || sessions.length !== 25 ||
    sessions.some((item) => typeof item?.userId !== "string" || typeof item?.token !== "string")) {
  throw new Error("Expected exactly 25 short-lived eligible Staging sessions.");
}

export const options = {
  scenarios: {
    eligible_farming_mutations: {
      executor: "per-vu-iterations",
      vus: 25,
      iterations: 1,
      maxDuration: "3m",
      gracefulStop: "10s",
    },
  },
  discardResponseBodies: false,
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<5000"],
    checks: ["rate>0.98"],
  },
  tags: { test_type: "novara_staging_farming_mutations" },
};

function uuid() {
  const bytes = randomBytes(16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" +
    hex.slice(16, 20) + "-" + hex.slice(20);
}

function post(path, session, body, label) {
  const response = http.post(BASE_URL + path, JSON.stringify(body), {
    headers: {
      authorization: "Bearer " + session.token,
      "content-type": "application/json",
    },
    tags: { endpoint: path, identity: "eligible-disposable-staging" },
    timeout: "20s",
    redirects: 0,
    responseCallback: http.expectedStatuses(200),
  });
  let payload = null;
  try { payload = response.json(); } catch { /* checked below */ }
  const ok = check(response, {
    [label + " returns HTTP 200"]: (r) => r.status === 200,
    [label + " returns ok=true"]: () => payload?.ok === true,
  });
  if (!ok || payload?.ok !== true) {
    throw new Error(label + " failed; HTTP " + response.status + "; response=" + (payload ? JSON.stringify(payload) : String(response.body || "<empty>")) + "; no further mutations sent for this VU.");
  }
  return payload;
}

export default function () {
  const session = sessions[(__VU - 1) % sessions.length];

  // State initialization grants two starter sunflower seeds without spending NOVARA.
  const initial = post("/api/farming/state", session, {}, "eligible Farming state preflight");
  const plots = Array.isArray(initial.plots) ? initial.plots : [];
  const emptyPlotIndex = plots.findIndex((plot) => plot?.cropId == null);
  if (emptyPlotIndex < 0 || Number(initial.seeds?.sunflower) < 1) {
    throw new Error("Staging fixture precondition failed: no empty plot or starter sunflower seed; no mutations sent for this VU.");
  }
  // Some state serializers omit plotIndex and preserve the canonical 0-based
  // position in the plots array. Prefer the explicit field when present.
  const explicitPlotIndex = plots[emptyPlotIndex]?.plotIndex;
  const plotIndex = Number.isSafeInteger(explicitPlotIndex) ? explicitPlotIndex : emptyPlotIndex;
  if (!Number.isSafeInteger(plotIndex) || plotIndex < 0 || plotIndex > 15) {
    throw new Error("Staging fixture precondition failed: empty plot has no valid 0-based plot index; no mutations sent for this VU.");
  }

  const plantId = uuid();
  const planted = post("/api/farming/action", session, {
    action: "plant", actionId: plantId, plotIndex, cropId: "sunflower",
  }, "sunflower planting");
  check(planted, {
    "plant action returns updated farm state": (value) => Array.isArray(value.plots) &&
      value.plots.some((plot) => plot.plotIndex === plotIndex && plot.cropId === "sunflower"),
  });

  // Replay the exact same action ID. The server must return the original result
  // and must not consume another seed or award another mutation.
  const replay = post("/api/farming/action", session, {
    action: "plant", actionId: plantId, plotIndex, cropId: "sunflower",
  }, "plant idempotency replay");
  check(replay, {
    "replayed plant is marked duplicate": (value) => value.actionResult?.duplicate === true,
    "replayed plant did not consume a second seed": (value) => Number(value.seeds?.sunflower) === 1,
  });

  sleep(0.35); // The server enforces a 250 ms per-player mutation interval.
  post("/api/farming/action", session, {
    action: "water", actionId: uuid(), plotIndex,
  }, "sunflower watering");

  // Sunflower's configured minimum growth interval is 78 seconds.
  sleep(80);
  const harvested = post("/api/farming/action", session, {
    action: "harvest", actionId: uuid(), plotIndex,
  }, "sunflower harvesting");
  check(harvested, {
    "harvest clears the field plot": (value) => Array.isArray(value.plots) &&
      value.plots.some((plot) => plot.plotIndex === plotIndex && plot.cropId === null),
    "harvest adds produce to inventory": (value) => Number(value.inventory?.sunflower) >= 1,
  });

  const listed = post("/api/farming/market", session, {
    action: "list", actionId: uuid(), itemId: "sunflower", quantity: 1, priceEach: 0.01,
  }, "market listing");
  const listing = Array.isArray(listed.market)
    ? listed.market.find((item) => item.isMine === true && item.itemId === "sunflower" && Number(item.quantity) === 1)
    : null;
  check(listed, { "market listing appears in the player's market state": () => !!listing });
  if (!listing?.id) throw new Error("Market listing ID was not returned; refusing to send a guessed cancel request.");

  const cancelled = post("/api/farming/market", session, {
    action: "cancel", actionId: uuid(), listingId: listing.id,
  }, "market listing cancellation");
  check(cancelled, {
    "cancelled listing is absent from active market state": (value) =>
      Array.isArray(value.market) && !value.market.some((item) => item.id === listing.id),
    "cancelled produce is returned to inventory": (value) => Number(value.inventory?.sunflower) >= 1,
  });
}
