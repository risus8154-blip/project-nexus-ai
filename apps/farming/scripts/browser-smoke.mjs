import { chromium, devices } from "playwright";
import { mkdir } from "node:fs/promises";

const output = "/tmp/novara-farming-browser";
const baseUrl = process.env.NOVARA_FARMING_SMOKE_URL || "http://127.0.0.1:5174/farming/";
const baseOrigin = new URL(baseUrl).origin;
await mkdir(output, { recursive: true });

async function capture(name, options = {}, authenticatedTelegram = false) {
  const browser = await chromium.launch({ headless: true, args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  const context = await browser.newContext(options);
  const page = await context.newPage();
  if (name === "telegram-authenticated-startup") await context.grantPermissions(["camera"], { origin: baseOrigin });
  const useTelegramSession = authenticatedTelegram || Boolean(process.env.NOVARA_FARMING_SMOKE_URL);
  const externalRequests = [];
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.hostname === "telegram.org" && url.pathname === "/js/telegram-web-app.js") {
      await route.fulfill({ status: 200, contentType: "application/javascript", body: "window.Telegram = window.Telegram || {};" });
      return;
    }
    if (url.origin !== baseOrigin) {
      externalRequests.push(url.href);
      await route.abort();
      return;
    }
    await route.continue();
  });
  if (useTelegramSession) {
    await page.addInitScript(() => {
      Object.defineProperty(window, "Telegram", {
        configurable: true,
        value: { WebApp: { initData: "browser-smoke-signed-init-data", ready() {}, expand() {} } }
      });
    });
    const seasonStart = new Date().toISOString();
    const nextSeason = new Date(Date.now() + 7 * 86400 * 1000).toISOString();
    const farmState = {
      ok: true, tokens: 42, xp: 0, xpLevel: 1, xpIntoLevel: 0, xpToNextLevel: 1206,
      xpDailyCap: 25, xpEarnedToday: 0, xpRemainingToday: 25,
      landLevel: 1, nextLandLevel: 2, landUpgradeEligible: false,
      landUpgradeConfigured: false, landUpgradeCost: null, dailyTokenRewardConfigured: false,
      plots: Array.from({ length: 16 }, (_, plotIndex) => ({ plotIndex, cropId: null, plantedAt: null, watered: false })),
      fruitPlots: [], seeds: { sunflower: 4, potato: 3, rhubarb: 1 }, inventory: {}, market: [],
      seedShop: [
        { itemId: "sunflower", season: "Spring", stockRemaining: 250, maxStock: 250, restockAt: nextSeason },
        { itemId: "rhubarb", season: "Spring", stockRemaining: 0, maxStock: 250, restockAt: nextSeason }
      ],
      taskDay: "browser-smoke", deliveryOrderCount: 2, deliveries: [], chores: [],
      gathering: { tools: [], daily: { wood: 0, stone: 0, fiber: 0, limit: 0, resetsAt: nextSeason } },
      animals: [], maxAnimals: 10, barnLevel: 1, animalBuildings: {},
      season: { name: "Spring", day: 1, week: 1, timezone: "UTC", serverTime: seasonStart,
        startsAt: seasonStart, nextSeason: "Summer", nextSeasonAt: nextSeason }
    };
    await page.route("**/api/**", async route => {
      const path = new URL(route.request().url()).pathname;
      const payloads = {
        "/api/session": { ok: true, sessionToken: "browser-smoke-session" },
        "/api/me": { ok: true, profileComplete: true, playerName: "Browser Farmer" },
        "/api/championship/eligibility": { ok: true, eligible: false, code: "player_not_eligible" },
        "/api/farming/state": farmState,
        "/api/farming/world-layout": { ok: true, layout: {} },
        "/api/farming/fishing": { ok: true, fishing: { rodOwned: false, rodDurability: 0, rodMaxDurability: 30, bait: 0, activeCast: null, habitats: ["pond", "river", "woodland-water"] } },
        "/api/player/avatar": { ok: true, appearance: {"schemaVersion":2,"faceWidth":50,"jaw":48,"eyeScale":50,"eyeSpacing":50,"eyeShape":50,"browShape":50,"nose":50,"noseWidth":50,"mouthWidth":50,"lipFullness":50,"earSize":50,"bodyHeight":50,"bodyBuild":50,"shoulderWidth":50,"torsoLength":50,"legLength":50,"skin":"#b97855","hair":"#493027","hairStyle":"short","browStyle":"soft","facialHair":"none","outfitStyle":"traveler","outfitColor":"#355c78","accessory":"none"}, version: 0 }
      };
      if (path === "/api/farming/world-layout" && route.request().method() === "POST") {
        const requestBody = route.request().postDataJSON();
        const payload = requestBody?.action === "get" ? { ok: true, layout: {} }
          : requestBody?.action === "save" && requestBody.layout && typeof requestBody.layout === "object" ? { ok: true, saved: true }
          : { ok: false, code: "invalid_world_layout_request" };
        await route.fulfill({ status: payload.ok ? 200 : 400, contentType: "application/json", body: JSON.stringify(payload) });
        return;
      }
      if (path === "/api/player/avatar") {
        const body = route.request().postDataJSON();
        const payload = body?.action === "get" ? { ok: true, appearance: {"schemaVersion":2,"faceWidth":50,"jaw":48,"eyeScale":50,"eyeSpacing":50,"eyeShape":50,"browShape":50,"nose":50,"noseWidth":50,"mouthWidth":50,"lipFullness":50,"earSize":50,"bodyHeight":50,"bodyBuild":50,"shoulderWidth":50,"torsoLength":50,"legLength":50,"skin":"#b97855","hair":"#493027","hairStyle":"short","browStyle":"soft","facialHair":"none","outfitStyle":"traveler","outfitColor":"#355c78","accessory":"none"}, version: 0 }
          : body?.action === "save" ? { ok: true, appearance: body.appearance, version: Number(body.expectedVersion || 0) + 1 }
          : body?.action === "reset" ? { ok: true, appearance: {"schemaVersion":2,"faceWidth":50,"jaw":48,"eyeScale":50,"eyeSpacing":50,"eyeShape":50,"browShape":50,"nose":50,"noseWidth":50,"mouthWidth":50,"lipFullness":50,"earSize":50,"bodyHeight":50,"bodyBuild":50,"shoulderWidth":50,"torsoLength":50,"legLength":50,"skin":"#b97855","hair":"#493027","hairStyle":"short","browStyle":"soft","facialHair":"none","outfitStyle":"traveler","outfitColor":"#355c78","accessory":"none"}, version: Number(body.expectedVersion || 0) + 1 }
          : { ok: false, code: "invalid_avatar_request" };
        await route.fulfill({ status: payload.ok ? 200 : 400, contentType: "application/json", body: JSON.stringify(payload) });
        return;
      }
      const payload = payloads[path];
      if (!payload) {
        await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ ok: false, code: "unexpected_browser_smoke_api_request" }) });
        return;
      }
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(payload) });
    });
  }

  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  const badResponses = [];
  page.on("pageerror", error => pageErrors.push(error.stack || error.message));
  page.on("response", response => {
    if (response.status() >= 400 && new URL(response.url()).origin === baseOrigin) badResponses.push(`HTTP ${response.status()} ${response.url()}`);
  });
  page.on("console", message => { if (message.type() === "error") consoleErrors.push(message.text()); });
  page.on("requestfailed", request => {
    if (new URL(request.url()).origin === baseOrigin) failedRequests.push(`${request.url()} — ${request.failure()?.errorText}`);
  });

  try {
    const response = await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    if (!response?.ok()) throw new Error(`[${name}] app returned HTTP ${response?.status()}`);
    if (process.env.NOVARA_FARMING_SMOKE_URL) {
      const csp = response.headers()["content-security-policy"] || "";
      if (!csp.includes("script-src 'self'") || !csp.includes("frame-ancestors")) throw new Error(`[${name}] Worker CSP headers are missing: ${csp}`);
    }
    await page.locator(".world-hud").waitFor({ state: "visible", timeout: 20000 });
    const world = page.getByRole("region", { name: "NOVARA interactive 3D farm world" });
    await world.waitFor({ state: "visible", timeout: 15000 });
    await page.waitForTimeout(900);
    const canvas = world.locator("canvas");
    const graphicsError = world.getByRole("alert");
    if (!(await canvas.count()) && !(await graphicsError.isVisible())) throw new Error(`[${name}] 3D renderer neither created a canvas nor reported a WebGL fallback`);
    const viewport = await page.evaluate(() => {
      const canvas = document.querySelector(".infinity-preview canvas");
      const rect = canvas?.getBoundingClientRect();
      return {
        width: window.innerWidth, height: window.innerHeight,
        canvasWidth: rect?.width ?? 0, canvasHeight: rect?.height ?? 0,
        canvasBufferWidth: canvas?.width ?? 0, canvasBufferHeight: canvas?.height ?? 0,
        bodyWidth: document.body.scrollWidth, bodyHeight: document.body.scrollHeight
      };
    });
    if (await canvas.count()) {
      if (Math.abs(viewport.canvasWidth - viewport.width) > 3 || Math.abs(viewport.canvasHeight - viewport.height) > 3 ||
          viewport.canvasBufferWidth < viewport.canvasWidth || viewport.canvasBufferHeight < viewport.canvasHeight) {
        throw new Error(`[${name}] 3D canvas does not fill the viewport at device resolution: ${JSON.stringify(viewport)}`);
      }
      await page.waitForFunction(
        () => document.querySelector(".infinity-preview canvas")?.dataset.novaraFarmhouseAsset === "glb",
        undefined,
        { timeout: 15000 }
      );
    }
    if (viewport.bodyWidth > viewport.width + 2 || viewport.bodyHeight > viewport.height + 2) throw new Error(`[${name}] 3D world layout overflows viewport: ${JSON.stringify(viewport)}`);
    if (!(await page.locator(".infinity-preview__controls").isVisible())) throw new Error(`[${name}] native 3D camera controls are missing`);
    for (const label of ["Zoom in", "Zoom out", "Reset camera", "Garden", "Animals", "Home"]) {
      if (!(await page.getByRole("button", { name: label }).isVisible())) throw new Error(`[${name}] 3D camera control is missing: ${label}`);
    }
    if (!(await page.getByRole("button", { name: /Plant/ }).isVisible())) throw new Error(`[${name}] quick plant action is missing`);
    await page.screenshot({ path: `${output}/${name}-world.png` });
    const metrics = await page.evaluate(() => ({
      title: document.title,
      playerName: document.querySelector(".world-hud-brand small")?.textContent || "",
      tokenCount: document.querySelector(".world-hud-stat:nth-child(2) b")?.textContent || "",
      playerLevel: document.querySelector(".world-hud-stat:nth-child(3) b")?.textContent || "",
      season: document.querySelector(".world-hud-season small")?.textContent || "",
      telegramInitDataPresent: Boolean(window.Telegram?.WebApp?.initData),
      viewport: { width: window.innerWidth, height: window.innerHeight },
      canvas: document.querySelector(".infinity-preview canvas")?.getBoundingClientRect().toJSON() || null
    }));
    if (useTelegramSession && (!metrics.telegramInitDataPresent || !metrics.playerName.includes("Browser Farmer") ||
        metrics.tokenCount !== "42" || !metrics.season.includes("SPRING") ||
        !metrics.playerLevel.includes("1") || !metrics.playerLevel.includes("LAND 1"))) {
      throw new Error(`[${name}] server-owned player/token/season data missing from 3D HUD: ${JSON.stringify(metrics)}`);
    }
    await page.getByRole("button", { name: /Farm tools/ }).click();
    await page.locator(".farm-tools-overlay").waitFor({ state: "visible", timeout: 5000 });
    if (useTelegramSession) {
      const stall = page.locator("#shop[aria-label='Seed stall inventory']");
      const sunflower = stall.locator(".market-row").filter({ hasText: "Sunflower" });
      const rhubarb = stall.locator(".market-row").filter({ hasText: "Rhubarb" });
      if (!(await (await sunflower.innerText()).includes("Stock 250/250"))) throw new Error(`[${name}] available seed stock count missing`);
      if (!(await (await rhubarb.innerText()).includes("Stock 0/250"))) throw new Error(`[${name}] sold-out seed stock count missing`);
      if (!(await rhubarb.getByRole("button", { name: "Sold out" }).isDisabled())) throw new Error(`[${name}] sold-out seed purchase must remain disabled`);
    }
    await page.screenshot({ path: `${output}/${name}-tools.png` });
    await page.getByRole("button", { name: /Close tools/ }).click();
    if (useTelegramSession) {
      await page.getByRole("button", { name: "Create Character" }).click();
      const creator = page.getByRole("dialog", { name: "NOVARA character creator" });
      await creator.waitFor({ state: "visible", timeout: 5000 });
      for (const label of ["Face width","Brow thickness","Eye spacing","Lip fullness","Shoulder width","Facial hair","Outfit","Outfit colour","Accessory"]) {
        if (!(await creator.getByLabel(label).isVisible())) throw new Error("[" + name + "] character editor control is missing: " + label);
      }
      await creator.getByRole("button", { name: "Open front camera" }).click();
      await page.waitForFunction(() => {
        const video = document.querySelector('[aria-label="Front camera live preview"]');
        return video && video.videoWidth > 0 && video.videoHeight > 0;
      }, undefined, { timeout: 12000 });
      await creator.getByRole("button", { name: "Scan & fit avatar" }).click();
      await page.waitForFunction(() => {
        const status = document.querySelector('[role="status"]')?.textContent || "";
        const alert = document.querySelector('[role="alert"]')?.textContent || "";
        return (!status.includes("Loading the on-device face model") && !status.includes("Fitting face")) && (!!alert || status.includes("Local face landmarks fitted"));
      }, undefined, { timeout: 45000 });
      const scanResult = await creator.locator('[role="alert"], [role="status"]').allTextContents();
      if (!scanResult.some(text => text.includes("Local face landmarks fitted") || text.includes("No clear face was found"))) {
        throw new Error("[" + name + "] local face model did not complete inference: " + scanResult.join(" | "));
      }
      const localAssets = await page.evaluate(async () => {
        const root = new URL("models/novara-face/", document.baseURI);
        const results = await Promise.all([
          fetch(new URL("face_landmarker.task", root), { method: "HEAD" }),
          fetch(new URL("wasm/vision_wasm_internal.js", root), { method: "HEAD" })
        ]);
        return { model: results[0].status, wasm: results[1].status };
      });
      if (localAssets.model !== 200 || localAssets.wasm !== 200) throw new Error("[" + name + "] local face model assets unavailable: " + JSON.stringify(localAssets));
      await page.screenshot({ path: output + "/" + name + "-avatar-creator.png" });
      await page.getByRole("button", { name: "Close character creator" }).click();
    }
    if (externalRequests.length) throw new Error("[" + name + "] unexpected third-party network request: " + externalRequests.join(", "));
    if (pageErrors.length) throw new Error(`[${name}] JavaScript errors:\n${pageErrors.join("\n")}`);
    if (consoleErrors.length) throw new Error(`[${name}] browser console errors:\n${consoleErrors.join("\n")}`);
    if (failedRequests.length) throw new Error(`[${name}] failed same-origin requests:\n${failedRequests.join("\n")}`);
    if (badResponses.length) throw new Error(`[${name}] bad same-origin responses:\n${badResponses.join("\n")}`);
    console.log(`[${name}] Full-screen 3D world, HUD, quick actions, farm tools and server data PASS: ${JSON.stringify(metrics)}`);
  } catch (error) {
    await page.screenshot({ path: `${output}/${name}-failure.png`, fullPage: true }).catch(() => {});
    const diagnostics = await page.evaluate(() => ({
      readyState: document.readyState,
      bodyText: document.body.innerText.slice(0, 500),
      html: document.documentElement.outerHTML.slice(0, 1800),
      world: !!document.querySelector(".infinity-preview"),
      canvas: !!document.querySelector(".infinity-preview canvas"),
      root: document.querySelector("#root")?.getBoundingClientRect().toJSON(),
      scripts: [...document.scripts].map(script => ({ src: script.src, type: script.type }))
    })).catch(() => null);
    console.error(`[${name}] failure diagnostics: ${JSON.stringify({ page: diagnostics, pageErrors, consoleErrors, failedRequests, badResponses })}`);
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

await capture("desktop", { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
await capture("mobile-pixel7", { ...devices["Pixel 7"] });
await capture("telegram-authenticated-startup", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }, true);
