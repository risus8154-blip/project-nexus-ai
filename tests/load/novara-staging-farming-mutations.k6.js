import http from "k6/http";
import { check, sleep } from "k6";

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
      maxDuration: "8m",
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
  // k6's runtime does not expose the browser WebCrypto global. Generate a
  // UUID-shaped id with Math.random; uniqueness is scoped to disposable VUs.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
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

  const initial = post("/api/farming/state", session, {}, "eligible Farming state preflight");

  // Select a fast crop that the authoritative server seed shop confirms is in season.
  const seedShop = Array.isArray(initial.seedShop) ? initial.seedShop : [];
  const preferredCrop = ["sunflower", "potato"].find((cropId) =>
    seedShop.some((item) => item?.itemId === cropId && Number(item.stockRemaining) > 0)
  );
  if (!preferredCrop) {
    throw new Error("Staging fixture precondition failed: no stocked fast seasonal crop; no mutations sent for this VU.");
  }
  const plots = Array.isArray(initial.plots) ? initial.plots : [];
  const emptyPlotIndex = plots.findIndex((plot) => plot?.cropId == null);
  if (emptyPlotIndex < 0) throw new Error("Staging fixture precondition failed: no empty plot.");
  const explicitPlotIndex = plots[emptyPlotIndex]?.plotIndex;
  const plotIndex = Number.isSafeInteger(explicitPlotIndex) ? explicitPlotIndex : emptyPlotIndex;
  if (!Number.isSafeInteger(plotIndex) || plotIndex < 0 || plotIndex > 15) {
    throw new Error("Staging fixture precondition failed: invalid plot index.");
  }
  // Buy the seasonal seed through the real endpoint; never bypass server rules.
  post("/api/farming/action", session, {
    action: "buy_seed", actionId: uuid(), cropId: preferredCrop,
  }, preferredCrop + " seasonal seed purchase");

  const plantId = uuid();
  const planted = post("/api/farming/action", session, {
    action: "plant", actionId: plantId, plotIndex, cropId: preferredCrop,
  }, preferredCrop + " planting");
  check(planted, {
    "plant action returns updated farm state": (value) => Array.isArray(value.plots) &&
      value.plots.some((plot) => plot.plotIndex === plotIndex && plot.cropId === preferredCrop),
  });

  // Capture the post-plant balance. Replaying the same action ID must preserve
  // this exact balance; hard-coding a seed count would confuse stock with spend.
  const seedsAfterPlant = Number(planted.seeds?.[preferredCrop]);
  const plantBalanceKnown = Number.isFinite(seedsAfterPlant);
  check(planted, {
    "plant response exposes a numeric remaining seed balance": () => plantBalanceKnown,
  });

  const replay = post("/api/farming/action", session, {
    action: "plant", actionId: plantId, plotIndex, cropId: preferredCrop,
  }, preferredCrop + " planting idempotency replay");
  check(replay, {
    "replayed plant is marked duplicate": (value) => value.actionResult?.duplicate === true,
    "replayed plant did not consume a second seed": (value) => {
      // The Worker may return a fresh top-level state or, when its optional
      // post-mutation refresh is unavailable, the committed idempotent RPC
      // snapshot under actionResult. Both are valid successful responses.
      const replayState = value?.seeds ? value : value?.actionResult;
      return plantBalanceKnown && Number(replayState?.seeds?.[preferredCrop]) === seedsAfterPlant;
    },
  });

  sleep(0.35); // The server enforces a 250 ms per-player mutation interval.
  post("/api/farming/action", session, {
    action: "water", actionId: uuid(), plotIndex,
  }, preferredCrop + " watering");

  // Wait for the selected crop's configured minimum growth interval.
  sleep(preferredCrop === "sunflower" ? 82 : 400);
  const harvested = post("/api/farming/action", session, {
    action: "harvest", actionId: uuid(), plotIndex,
  }, preferredCrop + " harvesting");
  check(harvested, {
    "harvest clears the field plot": (value) => Array.isArray(value.plots) &&
      value.plots.some((plot) => plot.plotIndex === plotIndex && plot.cropId === null),
    "harvest adds produce to inventory": (value) => Number(value.inventory?.[preferredCrop]) >= 1,
  });

  const listed = post("/api/farming/market", session, {
    action: "list", actionId: uuid(), itemId: preferredCrop, quantity: 1, priceEach: 0.01,
  }, preferredCrop + " market listing");
  const listing = Array.isArray(listed.market)
    ? listed.market.find((item) => item.isMine === true && item.itemId === preferredCrop && Number(item.quantity) === 1)
    : null;
  check(listed, { "market listing appears in the player's market state": () => !!listing });
  if (!listing?.id) throw new Error("Market listing ID was not returned; refusing to send a guessed cancel request.");

  const cancelled = post("/api/farming/market", session, {
    action: "cancel", actionId: uuid(), listingId: listing.id,
  }, preferredCrop + " market listing cancellation");
  check(cancelled, {
    "cancelled listing is absent from active market state": (value) =>
      Array.isArray(value.market) && !value.market.some((item) => item.id === listing.id),
    "cancelled produce is returned to inventory": (value) => Number(value.inventory?.[preferredCrop]) >= 1,
  });
}
