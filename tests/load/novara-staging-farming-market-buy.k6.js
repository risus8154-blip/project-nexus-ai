import http from "k6/http";
import { check } from "k6";

// Each VU operates on one seller/buyer pair from the isolated Staging fixture.
// The preceding mutation test harvests one fast seasonal crop per seller. Discover
// that crop from authoritative state so the market test follows the real season.
const BASE_URL = "https://novara-staging-mini-game.risus8154.workers.dev";
const sessions = JSON.parse(open("/work/sessions.json"));
if (!Array.isArray(sessions) || sessions.length !== 25 ||
    sessions.some((item) => typeof item?.userId !== "string" || typeof item?.token !== "string")) {
  throw new Error("Expected exactly 25 short-lived eligible Staging sessions.");
}
export const options = {
  scenarios: {
    eligible_market_buy_settlement: {
      executor: "per-vu-iterations", vus: 12, iterations: 1,
      maxDuration: "90s", gracefulStop: "10s",
    },
  },
  discardResponseBodies: false,
  summaryTrendStats: ["avg", "min", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: {
    http_req_failed: ["rate<0.02"],
    http_req_duration: ["p(95)<5000"],
    checks: ["rate>0.98"],
  },
  tags: { test_type: "novara_staging_market_buy_settlement" },
};
function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}
function post(path, session, body, label) {
  const response = http.post(BASE_URL + path, JSON.stringify(body), {
    headers: { authorization: "Bearer " + session.token, "content-type": "application/json" },
    tags: { endpoint: path, identity: "eligible-disposable-staging" },
    timeout: "20s", redirects: 0, responseCallback: http.expectedStatuses(200),
  });
  let payload = null;
  try { payload = response.json(); } catch { /* checked below */ }
  const ok = check(response, {
    [label + " returns HTTP 200"]: (r) => r.status === 200,
    [label + " returns ok=true"]: () => payload?.ok === true,
  });
  if (!ok || payload?.ok !== true) {
    throw new Error(label + " failed; HTTP " + response.status + "; response=" +
      (payload ? JSON.stringify(payload) : String(response.body || "<empty>")) +
      "; no further requests sent for this pair.");
  }
  return payload;
}
export default function () {
  const pairIndex = __VU - 1;
  const seller = sessions[pairIndex * 2];
  const buyer = sessions[pairIndex * 2 + 1];
  const sellerState = post("/api/farming/state", seller, {}, "seller state preflight");
  const buyerState = post("/api/farming/state", buyer, {}, "buyer state preflight");

  const itemId = ["sunflower", "potato"].find((candidate) =>
    Number(sellerState.inventory?.[candidate]) >= 1
  );
  if (!itemId) {
    throw new Error("Seller has no harvested seasonal test crop in inventory; refusing to guess a listing item.");
  }
  const sellerCountBefore = Number(sellerState.inventory[itemId]);
  const buyerCountBefore = Number(buyerState.inventory?.[itemId] ?? 0);
  check(sellerState, {
    "seller has the harvested seasonal crop from the preceding test": (value) =>
      Number(value.inventory?.[itemId]) === sellerCountBefore && sellerCountBefore >= 1,
  });
  check(buyerState, { "buyer preflight state is available": (value) => value.ok === true });

  const listed = post("/api/farming/market", seller, {
    action: "list", actionId: uuid(), itemId, quantity: 1, priceEach: 0.01,
  }, "seller market listing");
  const listing = Array.isArray(listed.market)
    ? listed.market.find((item) => item.isMine === true && item.itemId === itemId &&
      Number(item.quantity) === 1)
    : null;
  check(listed, { "seller listing appears in market state": () => !!listing?.id });
  if (!listing?.id) throw new Error("Market listing ID was not returned; refusing to guess a listing ID.");

  const buyActionId = uuid();
  const bought = post("/api/farming/market", buyer, {
    action: "buy", actionId: buyActionId, listingId: listing.id,
  }, "buyer market purchase");
  check(bought, {
    "buyer receives exactly one purchased seasonal crop": (value) =>
      Number(value.inventory?.[itemId]) === buyerCountBefore + 1,
    "purchase action is reported as buy": (value) => value.actionResult?.action === "buy",
  });

  // Replay the same action ID. It must not debit again or deliver a second copy.
  const replay = post("/api/farming/market", buyer, {
    action: "buy", actionId: buyActionId, listingId: listing.id,
  }, "market buy idempotency replay");
  check(replay, { "duplicate buy replay is marked duplicate": (value) => value.actionResult?.duplicate === true });

  const finalBuyer = post("/api/farming/state", buyer, {}, "buyer final state");
  const finalSeller = post("/api/farming/state", seller, {}, "seller final state");
  check(finalBuyer, {
    "duplicate replay did not duplicate purchased crop inventory": (value) =>
      Number(value.inventory?.[itemId]) === buyerCountBefore + 1,
  });
  check(finalSeller, {
    "seller inventory was debited exactly once": (value) =>
      Number(value.inventory?.[itemId]) === sellerCountBefore - 1,
    "sold listing is no longer active": (value) =>
      Array.isArray(value.market) && !value.market.some((item) => item.id === listing.id),
  });
}
