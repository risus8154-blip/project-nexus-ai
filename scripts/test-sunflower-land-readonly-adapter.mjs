import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const block = html.match(/<script id="nexusSunflowerReadOnlyAdapter">([\s\S]*?)<\/script>/);
assert.ok(block, "Sunflower Land adapter script exists");
const source = block[1];

class FakeElement {
  constructor(value = "") {
    this.value = value;
    this.textContent = "";
    this.disabled = false;
    this.listeners = Object.create(null);
  }
  set innerHTML(_) {
    throw new Error("Unsafe HTML rendering is forbidden in the Sunflower Land adapter");
  }
  get innerHTML() {
    return "";
  }
  addEventListener(type, callback) {
    this.listeners[type] = callback;
  }
  async click() {
    if (this.listeners.click) await this.listeners.click();
  }
}

function response(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    async text() {
      return typeof body === "string" ? body : JSON.stringify(body);
    }
  };
}

function harness({ responses = [], startTime = 100000 } = {}) {
  let now = startTime;
  const ids = [
    "nxSflFarmId", "nxSflApiKey", "nxSflFetchFarm",
    "nxSflClear", "nxSflStatus", "nxSflSummary", "nxSflResponse"
  ];
  const elements = Object.fromEntries(ids.map(id => [id, new FakeElement()]));
  const windowListeners = Object.create(null);
  const calls = [];
  const storage = {
    getItem() { throw new Error("The API key must never be read from localStorage"); },
    setItem() { throw new Error("The API key must never be written to localStorage"); }
  };
  const fakeDate = class extends Date {
    static now() { return now; }
  };
  const fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    if (!responses.length) throw new Error("Unexpected fetch call");
    return responses.shift();
  };
  runInNewContext(source, {
    document: { getElementById: id => elements[id] || null },
    window: { addEventListener: (type, cb) => { windowListeners[type] = cb; } },
    fetch,
    Date: fakeDate,
    URL,
    encodeURIComponent,
    localStorage: storage,
    sessionStorage: storage,
    console
  });
  return {
    elements, calls, windowListeners,
    advance(ms) { now += ms; }
  };
}

test("sends a single read-only request directly to the official host", async () => {
  const h = harness({
    responses: [response(200, {
      id: 12345,
      nft_id: 67890,
      updatedAt: "2026-12-03T12:00:00.000Z",
      farm: { level: 51, harmless_note: "<img src=x onerror=alert(1)>" }
    })]
  });
  h.elements.nxSflFarmId.value = "12345";
  h.elements.nxSflApiKey.value = "sfl.test-secret-key";
  await h.elements.nxSflFetchFarm.click();

  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0].url, "https://api.sunflower-land.com/community/farms/12345");
  assert.equal(h.calls[0].options.method, "GET");
  assert.equal(h.calls[0].options.headers["x-api-key"], "sfl.test-secret-key");
  assert.equal(h.calls[0].options.credentials, "omit");
  assert.equal(h.calls[0].options.redirect, "error");
  assert.equal(h.calls[0].options.cache, "no-store");
  assert.equal(h.calls[0].options.referrerPolicy, "no-referrer");
  assert.equal(h.elements.nxSflApiKey.value, "");
  assert.match(h.elements.nxSflSummary.textContent, /Farm ID: 12345/);
  assert.match(h.elements.nxSflSummary.textContent, /NFT ID: 67890/);
  assert.match(h.elements.nxSflResponse.textContent, /<img src=x onerror=alert\(1\)>/);
  assert.doesNotMatch(h.elements.nxSflStatus.textContent, /test-secret-key/);
  assert.doesNotMatch(h.elements.nxSflResponse.textContent, /test-secret-key/);
});

test("rejects malformed farm IDs and API keys before making requests", async () => {
  const h = harness();
  h.elements.nxSflFarmId.value = "../other-host";
  h.elements.nxSflApiKey.value = "sfl.test-secret-key";
  await h.elements.nxSflFetchFarm.click();
  assert.equal(h.calls.length, 0);
  assert.match(h.elements.nxSflStatus.textContent, /valid Farm ID/);

  h.elements.nxSflFarmId.value = "12345";
  h.elements.nxSflApiKey.value = "not-a-community-key";
  await h.elements.nxSflFetchFarm.click();
  assert.equal(h.calls.length, 0);
  assert.match(h.elements.nxSflStatus.textContent, /official sfl/);
});

test("enforces the manual-request cooldown without automatic polling", async () => {
  const h = harness({
    responses: [
      response(200, { id: 100, farm: {} }),
      response(200, { id: 100, farm: {} })
    ]
  });
  h.elements.nxSflFarmId.value = "100";
  h.elements.nxSflApiKey.value = "sfl.test-secret-key";
  await h.elements.nxSflFetchFarm.click();
  await h.elements.nxSflFetchFarm.click();
  assert.equal(h.calls.length, 1);
  assert.match(h.elements.nxSflStatus.textContent, /wait about/);

  h.advance(5500);
  await h.elements.nxSflFetchFarm.click();
  assert.equal(h.calls.length, 2);
});

test("handles HTTP 429 with a ten-second manual backoff and no retry", async () => {
  const h = harness({
    responses: [
      response(429, ""),
      response(200, { id: 101, farm: {} })
    ]
  });
  h.elements.nxSflFarmId.value = "101";
  h.elements.nxSflApiKey.value = "sfl.test-secret-key";
  await h.elements.nxSflFetchFarm.click();
  assert.equal(h.calls.length, 1);
  assert.match(h.elements.nxSflStatus.textContent, /wait at least 10 seconds/i);
  await h.elements.nxSflFetchFarm.click();
  assert.equal(h.calls.length, 1);
  h.advance(10000);
  await h.elements.nxSflFetchFarm.click();
  assert.equal(h.calls.length, 2);
});

test("clears rejected keys, clears output on disconnect and clears memory on pagehide", async () => {
  const h = harness({
    responses: [
      response(401, { error: "unauthorized" }),
      response(200, { id: 102, farm: {} })
    ]
  });
  h.elements.nxSflFarmId.value = "102";
  h.elements.nxSflApiKey.value = "sfl.invalid-key";
  await h.elements.nxSflFetchFarm.click();
  assert.equal(h.calls.length, 1);
  assert.match(h.elements.nxSflStatus.textContent, /key was cleared/);
  await h.elements.nxSflFetchFarm.click();
  assert.equal(h.calls.length, 1);
  assert.match(h.elements.nxSflStatus.textContent, /Enter a valid-looking/);

  h.elements.nxSflApiKey.value = "sfl.valid-key";
  h.advance(5500);
  await h.elements.nxSflFetchFarm.click();
  assert.equal(h.calls.length, 2);
  assert.notEqual(h.elements.nxSflSummary.textContent, "");

  await h.elements.nxSflClear.click();
  assert.equal(h.elements.nxSflApiKey.value, "");
  assert.equal(h.elements.nxSflSummary.textContent, "");
  assert.equal(h.elements.nxSflResponse.textContent, "");

  h.elements.nxSflApiKey.value = "sfl.pagehide-key";
  await h.elements.nxSflClear.click();
  h.elements.nxSflApiKey.value = "sfl.pagehide-key";
  await h.elements.nxSflFetchFarm.click();
  h.windowListeners.pagehide();
  h.elements.nxSflApiKey.value = "";
  h.advance(6000);
  await h.elements.nxSflFetchFarm.click();
  assert.match(h.elements.nxSflStatus.textContent, /Enter a valid-looking/);
});

test("keeps the adapter out of NEXUS storage, auth, cloud sync and AI services", () => {
  assert.doesNotMatch(source, /localStorage|sessionStorage|indexedDB|NEXUS_AUTH|NEXUS_DB|nexus-ai-engine/i);
  assert.match(source, /https:\/\/api\.sunflower-land\.com/);
  assert.match(source, /redirect:\s*'error'/);
  assert.match(source, /credentials:\s*'omit'/);
  assert.match(html, /id="nxSflApiKey" type="password"/);
  assert.match(html, /Read-only connection/);
});

console.log("Sunflower Land read-only connector tests loaded.");
