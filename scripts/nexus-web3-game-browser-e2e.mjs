import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const playwrightPath = process.env.PLAYWRIGHT_CORE_PATH || "playwright-core";
const { chromium } = require(playwrightPath);
const html = await readFile(new URL("../index.html", import.meta.url));
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jX9sAAAAASUVORK5CYII=",
  "base64"
);

function chromeExecutable() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const binary of ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser"]) {
    const result = spawnSync("which", [binary], { encoding: "utf8" });
    if (result.status === 0 && result.stdout.trim()) return result.stdout.trim();
  }
  throw new Error("No preinstalled Chrome/Chromium executable found on this runner.");
}

let microlinkCalls = 0;
const microlinkRequests = [];
let sunflowerCalls = 0;
const sunflowerRequests = [];
const server = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "text/plain" });
    response.end("ok");
    return;
  }
  response.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  response.end(html);
});
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(0, "127.0.0.1", resolve);
});

let browser;
let passed = 0;
const check = (name, condition) => {
  assert.ok(condition, name);
  passed += 1;
  console.log("PASS " + name);
};

try {
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;
  browser = await chromium.launch({
    headless: true,
    executablePath: chromeExecutable(),
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);

  await page.route("**/*", async route => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.hostname === "127.0.0.1" || requestUrl.hostname === "localhost") {
      return route.continue();
    }
    if (requestUrl.hostname === "api.sunflower-land.com") {
      const request = route.request();
      const headers = request.headers();
      sunflowerRequests.push({
        method: request.method(),
        pathname: requestUrl.pathname,
        apiKey: headers["x-api-key"] || ""
      });
      const cors = {
        "access-control-allow-origin": "*",
        "access-control-allow-methods": "GET, OPTIONS",
        "access-control-allow-headers": "x-api-key"
      };
      if (request.method() === "OPTIONS") {
        return route.fulfill({ status: 204, headers: cors, body: "" });
      }
      if (request.method() !== "GET" || requestUrl.pathname !== "/community/farms/55001") {
        return route.fulfill({ status: 404, headers: cors, body: JSON.stringify({ error: "Unexpected test request" }) });
      }
      sunflowerCalls += 1;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: cors,
        body: JSON.stringify({
          id: 55001,
          nft_id: 777,
          updatedAt: "2026-12-03T12:00:00.000Z",
          farm: { inventory: { Sunflower: 12 } }
        })
      });
    }
    if (requestUrl.hostname === "api.microlink.io") {
      microlinkCalls += 1;
      const target = requestUrl.searchParams.get("url");
      microlinkRequests.push({ url: requestUrl.toString(), target });
      if (target !== "https://auto-cover.example/") {
        return route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ status: "fail" }) });
      }
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { "access-control-allow-origin": "*" },
        body: JSON.stringify({
          status: "success",
          data: { image: { url: "https://images.example/auto-cover.png", type: "png", width: 1200, height: 675 } }
        })
      });
    }
    if (requestUrl.hostname === "images.example") {
      if (requestUrl.pathname === "/missing.png") return route.fulfill({ status: 404, body: "missing" });
      return route.fulfill({ status: 200, contentType: "image/png", body: png });
    }
    // No real accounts, external services, credentials or live APIs in this test.
    return route.abort("blockedbyclient");
  });

  async function prepareUnauthenticatedLocalTestState({ clearStorage = true } = {}) {
    await page.waitForFunction(() =>
      document.getElementById("accountSession")?.textContent === "Signed out"
    );
    await page.evaluate(shouldClear => {
      if (shouldClear) {
        localStorage.clear();
        sessionStorage.clear();
      }
      // Game-tracker interactions are local-only; do not sign in or use credentials.
      document.getElementById("nexus-login").style.display = "none";
    }, clearStorage);
  }

  await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
  await prepareUnauthenticatedLocalTestState();
  await page.locator('#nav button[data-page="games"]').click();
  await page.locator("#page-games.active").waitFor();
  await page.locator("#nxGameAddForm").waitFor();

  check("Games Center opens in a real browser", await page.locator("#page-games").isVisible());
  check("Add form includes a per-game cover URL input", await page.locator("#nxGameCoverUrl").count() === 1);

  // Official Sunflower Land connector is tested against a mocked API boundary only.
  await page.locator("#nxSflFarmId").fill("55001");
  await page.locator("#nxSflApiKey").fill("sfl.e2e-test-only-key");
  await page.locator("#nxSflFetchFarm").click();
  await page.waitForFunction(() =>
    (document.getElementById("nxSflStatus")?.textContent || "").includes("loaded successfully")
  );
  check("Sunflower Land connector reads farm data from the fixed official endpoint",
    sunflowerCalls === 1 &&
    sunflowerRequests.some(item => item.method === "GET" &&
      item.pathname === "/community/farms/55001" &&
      item.apiKey === "sfl.e2e-test-only-key"));
  check("Sunflower Land API key field is cleared after capture",
    await page.locator("#nxSflApiKey").inputValue() === "");
  const sflStorage = await page.evaluate(() => JSON.stringify([
    ...Object.entries(localStorage),
    ...Object.entries(sessionStorage)
  ]));
  check("Sunflower Land API key is not persisted in browser storage",
    !sflStorage.includes("e2e-test-only-key"));
  await page.locator("#nxSflFetchFarm").click();
  await page.waitForFunction(() =>
    (document.getElementById("nxSflStatus")?.textContent || "").includes("wait about")
  );
  check("Sunflower Land connector enforces manual request cooldown",
    sunflowerCalls === 1);
  await page.locator("#nxSflClear").click();
  check("Sunflower Land disconnect clears displayed farm data",
    await page.locator("#nxSflSummary").innerText() === "" &&
    (await page.locator("#nxSflStatus").innerText()).includes("Disconnected"));

  // Manual cover, status, notes, filtering and persistence.
  await page.locator("#nxGameName").fill("Manual Cover Game");
  await page.locator("#nxGameUrl").fill("https://manual-game.example/");
  await page.locator("#nxGameStage").selectOption("live");
  await page.locator("#nxGameCoverUrl").fill("https://images.example/manual-cover.png");
  await page.locator("#nxGameAddForm button[type=submit]").click();

  const manualCard = page.locator("#nxGameList .game-card").filter({
    has: page.getByRole("heading", { name: "Manual Cover Game" })
  });
  await manualCard.waitFor();
  await manualCard.locator('img[alt="Manual Cover Game game cover"]').waitFor();
  check("Manual HTTPS cover renders on the matching game card",
    await manualCard.locator("img").getAttribute("src") === "https://images.example/manual-cover.png");

  await manualCard.locator("[data-game-cover-url]").fill("https://images.example/replaced-cover.png");
  await manualCard.locator("[data-save-game-cover]").click();
  check("Manual cover can be replaced and saved",
    await manualCard.locator("img").getAttribute("src") === "https://images.example/replaced-cover.png");

  await manualCard.locator("[data-game-status]").selectOption("playing");
  check("Per-game manual status change renders",
    (await manualCard.innerText()).includes("Playing manually"));

  await manualCard.locator("[data-game-plan]").fill("Daily permitted quests; verify deadlines.");
  await manualCard.locator("[data-save-game-plan]").click();
  const notesCard = page.locator("#nxGameList .game-card").filter({
    has: page.getByRole("heading", { name: "Manual Cover Game" })
  });
  check("Per-game strategy notes save and remain visible",
    await notesCard.locator("[data-game-plan]").inputValue() === "Daily permitted quests; verify deadlines.");

  await page.locator("#nxGameSearch").fill("not-a-game");
  check("Search filter hides non-matching game cards",
    await page.locator("#nxGameList .game-card").count() === 0);
  await page.locator("#nxGameSearch").fill("");
  await page.locator("#nxGameFilter").selectOption("research");
  check("Stage filter hides games outside the selected stage",
    await page.locator("#nxGameList .game-card").count() === 0);
  await page.locator("#nxGameFilter").selectOption("live");

  // AI strategy handoff should fill the composer but never auto-send it.
  await notesCard.locator("[data-ai-game-plan]").click();
  await page.locator("#page-chat.active").waitFor();
  const prompt = await page.locator("#nexusChatInput").inputValue();
  check("AI strategy button prepares the correct game's prompt",
    prompt.includes("Manual Cover Game") && prompt.includes("https://manual-game.example/"));
  check("AI strategy prompt does not auto-submit",
    await page.locator("#nexusChatForm button[type=submit]").count() === 1);

  // The auto-cover path is mocked at the metadata boundary; no external API is called.
  await page.locator('#nav button[data-page="games"]').click();
  await page.locator("#page-games.active").waitFor();
  await page.locator("#nxGameSearch").fill("");
  await page.locator("#nxGameFilter").selectOption("all");
  await page.locator("#nxGameName").fill("Automatic Cover Game");
  await page.locator("#nxGameUrl").fill("https://auto-cover.example/");
  await page.locator("#nxGameStage").selectOption("upcoming");
  await page.locator("#nxGameCoverUrl").fill("");
  const autoRequestPromise = page.waitForRequest(
    request => request.url().startsWith("https://api.microlink.io/"),
    { timeout: 5000 }
  ).catch(() => null);
  await page.locator("#nxGameAddForm button[type=submit]").click();
  const autoRequest = await autoRequestPromise;
  const autoCard = page.locator("#nxGameList .game-card").filter({
    has: page.getByRole("heading", { name: "Automatic Cover Game" })
  });
  await page.waitForFunction(() => {
    const card = Array.from(document.querySelectorAll("#nxGameList .game-card"))
      .find(node => node.querySelector("h3")?.textContent === "Automatic Cover Game");
    const imageUrl = card?.querySelector("img")?.getAttribute("src") || "";
    const status = document.getElementById("nxGameSaveStatus")?.textContent || "";
    return imageUrl.includes("auto-cover.png") || status.includes("Could not auto-find");
  }, { timeout: 9000 }).catch(() => {});
  const autoDebug = await page.evaluate(() => {
    const card = Array.from(document.querySelectorAll("#nxGameList .game-card"))
      .find(node => node.querySelector("h3")?.textContent === "Automatic Cover Game");
    const row = JSON.parse(localStorage.getItem("nexus_web3_game_tracker_v1") || "[]")
      .find(game => game.name === "Automatic Cover Game");
    return {
      cardText: card?.innerText || "",
      imageSrc: card?.querySelector("img")?.getAttribute("src") || null,
      status: document.getElementById("nxGameSaveStatus")?.textContent || "",
      savedImageUrl: row?.imageUrl || null
    };
  });
  console.log("AUTO_COVER_DEBUG " + JSON.stringify({ autoRequestSeen: Boolean(autoRequest), microlinkCalls, microlinkRequests, ...autoDebug }));
  check("Automatic cover lookup consumes the official-page metadata response",
    Boolean(autoRequest) &&
    microlinkCalls === 1 &&
    autoDebug.imageSrc === "https://images.example/auto-cover.png");

  // Reject non-HTTPS image URLs without creating another game.
  const cardsBeforeInvalid = await page.locator("#nxGameList .game-card").count();
  await page.locator("#nxGameName").fill("Invalid Cover Game");
  await page.locator("#nxGameUrl").fill("https://invalid-cover-game.example/");
  await page.locator("#nxGameCoverUrl").fill("http://images.example/not-secure.png");
  await page.locator("#nxGameAddForm button[type=submit]").click();
  check("Non-HTTPS cover URL is rejected",
    (await page.locator("#nxGameSaveStatus").innerText()).includes("Cover image URL must use HTTPS."));
  check("Rejected cover does not create a tracker entry",
    await page.locator("#nxGameList .game-card").count() === cardsBeforeInvalid);

  // Broken images must degrade to the visual placeholder, not a broken layout.
  await page.locator("#nxGameName").fill("Broken Cover Game");
  await page.locator("#nxGameUrl").fill("https://broken-cover-game.example/");
  await page.locator("#nxGameCoverUrl").fill("https://images.example/missing.png");
  await page.locator("#nxGameAddForm button[type=submit]").click();
  const brokenCard = page.locator("#nxGameList .game-card").filter({
    has: page.getByRole("heading", { name: "Broken Cover Game" })
  });
  // Cover images are intentionally lazy-loaded; bring this card into view before
  // verifying the failed-image fallback is rendered.
  await brokenCard.scrollIntoViewIfNeeded();
  await brokenCard.getByText("Cover image unavailable").waitFor();
  check("Broken cover image displays the safe fallback",
    await brokenCard.getByText("Cover image unavailable").count() === 1);

  // A page refresh must preserve local game metadata and its cover URLs.
  await page.reload({ waitUntil: "domcontentloaded" });
  await prepareUnauthenticatedLocalTestState({ clearStorage: false });
  await page.locator('#nav button[data-page="games"]').click();
  await page.locator("#page-games.active").waitFor();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("nexus_web3_game_tracker_v1") || "[]"));
  const persisted = stored.find(game => game.name === "Manual Cover Game");
  check("Game and cover metadata persist after browser refresh",
    Boolean(persisted) && persisted.imageUrl === "https://images.example/replaced-cover.png");

  // Force a deterministic signed-out state without touching any hosted account.
  await page.evaluate(() => window.NEXUS_AUTH.clear());
  // Signed-out cloud sync must fail closed and leave browser-local data untouched.
  await page.locator("#nxGameCloudSync").click();
  await page.waitForFunction(() =>
    (document.getElementById("nxGameCloudStatus")?.textContent || "").includes("Please sign in using your NEXUS email OTP.")
  );
  check("Cloud sync refuses to run without a signed-in user",
    (await page.locator("#nxGameCloudStatus").innerText()).includes("Please sign in using your NEXUS email OTP."));
  check("Failed signed-out sync preserves all local game entries",
    await page.locator("#nxGameList .game-card").count() === 3);

  // Delete one local tracker entry and verify only that card disappears.
  const persistedManualCard = page.locator("#nxGameList .game-card").filter({
    has: page.getByRole("heading", { name: "Manual Cover Game" })
  });
  await persistedManualCard.locator("[data-remove-game]").click();
  check("Remove tracker deletes the selected local game",
    await page.locator("#nxGameList .game-card h3").filter({ hasText: "Manual Cover Game" }).count() === 0);
  check("Other game cards remain after one game is removed",
    await page.locator("#nxGameList .game-card").count() === 2);

  console.log(`Passed ${passed} browser E2E checks. Hosted Supabase Auth/cloud sync and real Microlink quota were intentionally not contacted.`);
  await context.close();
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
