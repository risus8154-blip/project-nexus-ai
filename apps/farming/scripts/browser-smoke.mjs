import { chromium, devices } from "playwright";
import { mkdir } from "node:fs/promises";

const output = "/tmp/novara-farming-browser";
const baseUrl = process.env.NOVARA_FARMING_SMOKE_URL || "http://127.0.0.1:5174/farming/";
const baseOrigin = new URL(baseUrl).origin;
const workerHostedSmoke = Boolean(process.env.NOVARA_FARMING_SMOKE_URL);
await mkdir(output, { recursive: true });

async function closeFarmToolsIfOpen(page) {
  const toolsButton = page.locator(".world-dock-tools");
  if (await toolsButton.getAttribute("aria-expanded") === "true") {
    await toolsButton.click();
    await page.locator(".world-place-controls").waitFor({ state: "visible", timeout: 5000 });
  }
}

async function capture(name, options = {}, authenticatedTelegram = false) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const useTelegramSession = authenticatedTelegram || workerHostedSmoke;
  if (useTelegramSession) {
    // Exercise the same ready-profile/server-snapshot path used by real Telegram
    // users, while keeping this test fully isolated from Production services.
    await page.route("https://telegram.org/js/telegram-web-app.js", route =>
      route.fulfill({ status: 200, contentType: "application/javascript", body: "window.Telegram = window.Telegram || {};" })
    );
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
      plots: Array.from({ length: 16 }, (_, plotIndex) => ({
        plotIndex, cropId: null, plantedAt: null, watered: false
      })),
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
        "/api/farming/fishing": { ok: true, fishing: { rodOwned: false, rodDurability: 0, rodMaxDurability: 30, bait: 0, activeCast: null, habitats: ["pond", "river", "woodland-water"] } }
      };
      // The local browser harness deliberately mocks the authenticated Worker API.
      // A missing mock must fail the test, but the newly added layout-sync route
      // is expected and returns an empty account layout for first-time players.
      if (path === "/api/farming/world-layout" && route.request().method() === "POST") {
        const requestBody = route.request().postDataJSON();
        const payload = requestBody?.action === "get"
          ? { ok: true, layout: {} }
          : requestBody?.action === "save" && requestBody.layout && typeof requestBody.layout === "object"
            ? { ok: true, saved: true }
            : { ok: false, code: "invalid_world_layout_request" };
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
    if (response.status() >= 400 && new URL(response.url()).origin === baseOrigin) {
      const failure = `HTTP ${response.status()} ${response.url()}`;
      console.error(`[${name}] bad local response: ${failure}`);
      badResponses.push(failure);
    }
  });
  page.on("console", message => {
    if (message.type() === "error") {
      console.error(`[${name}] browser console: ${message.text()}`);
      consoleErrors.push(message.text());
    }
  });
  page.on("requestfailed", request => {
    if (new URL(request.url()).origin === baseOrigin) {
      const failure = `${request.url()} — ${request.failure()?.errorText}`;
      console.error(`[${name}] request failed: ${failure}`);
      failedRequests.push(failure);
    }
  });

  try {
    const response = await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 30000 });
    if (!response?.ok()) throw new Error(`[${name}] app returned HTTP ${response?.status()}`);
    const headers = response.headers();
    if (workerHostedSmoke) {
      const csp = headers["content-security-policy"] || "";
      if (!csp.includes("script-src 'self'") || !csp.includes("frame-ancestors")) {
        throw new Error(`[${name}] Cloudflare Worker security headers are missing or incomplete: ${csp || "no CSP"}`);
      }
    }
    await page.locator(".world-hud").waitFor({ state: "visible", timeout: 20000 });
    await page.locator("#farm-game canvas").waitFor({ state: "visible", timeout: 20000 });
    await page.waitForTimeout(1800);
    // Verify the opt-in Three.js lab opens without replacing or hiding the
    // existing Phaser farm. Headless runners may lack WebGL, so the explicit
    // fallback message is an accepted capability result.
    const threeDButton = page.getByRole("button", { name: "3D World" });
    if (!(await threeDButton.isVisible())) throw new Error(`[${name}] opt-in 3D World control is missing`);
    await threeDButton.click();
    const threeDRegion = page.getByRole("region", { name: "NOVARA Infinity 3D world preview" });
    await threeDRegion.waitFor({ state: "visible", timeout: 10000 });
    const threeDCanvas = threeDRegion.locator("canvas");
    const threeDError = threeDRegion.getByRole("alert");
    await page.waitForTimeout(500);
    if (!(await threeDCanvas.count()) && !(await threeDError.isVisible())) {
      throw new Error(`[${name}] 3D preview neither created a WebGL canvas nor showed its fallback`);
    }
    await threeDRegion.getByRole("button", { name: "Return to farm" }).click();
    await threeDRegion.waitFor({ state: "detached", timeout: 5000 });
    await page.locator("#farm-game canvas").waitFor({ state: "visible", timeout: 5000 });
    const initialViewport = await page.evaluate(() => {
      const canvas = document.querySelector("#farm-game canvas");
      const rect = canvas?.getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        canvasWidth: rect?.width ?? 0,
        canvasHeight: rect?.height ?? 0,
        canvasInternalWidth: canvas?.width ?? 0,
        canvasInternalHeight: canvas?.height ?? 0,
        bodyWidth: document.body.scrollWidth,
        bodyHeight: document.body.scrollHeight
      };
    });
    if (Math.abs(initialViewport.canvasWidth - initialViewport.viewportWidth) > 3 ||
        Math.abs(initialViewport.canvasHeight - initialViewport.viewportHeight) > 3 ||
        Math.abs(initialViewport.canvasInternalWidth - initialViewport.canvasWidth) > 3 ||
        Math.abs(initialViewport.canvasInternalHeight - initialViewport.canvasHeight) > 3 ||
        initialViewport.bodyWidth > initialViewport.viewportWidth + 3 ||
        initialViewport.bodyHeight > initialViewport.viewportHeight + 3) {
      throw new Error(`[${name}] full-screen world canvas does not match the device viewport: ${JSON.stringify(initialViewport)}`);
    }
    const hudBox = await page.locator(".world-hud").boundingBox();
    const placeBox = await page.locator(".world-place-controls").boundingBox();
    const cameraBox = await page.locator(".world-controls").boundingBox();
    const overlaps = (a, b) => Boolean(a && b && a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y);
    if (!hudBox || !placeBox || !cameraBox || overlaps(hudBox, placeBox) || overlaps(hudBox, cameraBox)) {
      throw new Error(`[${name}] status HUD overlaps farm navigation/camera controls: ${JSON.stringify({hudBox, placeBox, cameraBox})}`);
    }
    await page.screenshot({path:`${output}/${name}.png`});
    const glasshouseJump=page.getByRole("button",{name:/Glasshouse/});
    const orchardJump=page.getByRole("button",{name:/Orchard/});
    const marketJump=page.locator(".world-place-controls").getByRole("button",{name:/Market/});
    const fitFarm=page.getByRole("button",{name:"Fit farm"});
    if(!(await glasshouseJump.isVisible())||!(await orchardJump.isVisible())||!(await marketJump.isVisible())) {
      throw new Error(`[${name}] expanded world location controls are missing or hidden`);
    }
    const arrangeTrees=page.getByRole("button",{name:/Arrange/});
    const placementToolbar=page.locator(".world-placement-controls");
    const canvas=page.locator("#farm-game canvas");
    const canvasBox=await canvas.boundingBox();
    if(!canvasBox)throw new Error(`[${name}] farm canvas has no visible bounds before placement test`);
    const worldToPage=async(worldX,worldY)=>{
      const raw=await canvas.getAttribute("data-farm-camera");
      if(!raw)throw new Error(`[${name}] camera diagnostics missing during placement test`);
      const camera=JSON.parse(raw);
      const box=await canvas.boundingBox();
      if(!box)throw new Error(`[${name}] farm canvas lost its bounds during placement test`);
      return {x:box.x+(worldX-camera.worldView.x)*camera.zoom,y:box.y+(worldY-camera.worldView.y)*camera.zoom};
    };
    await arrangeTrees.click();
    if(!(await placementToolbar.isVisible()) ||
        !(await placementToolbar.getByRole("button",{name:"Rotate"}).isVisible()) ||
        !(await page.getByRole("button",{name:"Done"}).isVisible())) {
      throw new Error(`[${name}] in-world tree placement controls did not open correctly`);
    }
    // Move a board-owned decoration too: it is recreated during plot redraws,
    // so this covers registry reattachment as well as pointer placement.
    const mushroomStart=await worldToPage(482,370);
    const mushroomDestination=await worldToPage(560,350);
    await page.mouse.move(mushroomStart.x,mushroomStart.y);
    await page.mouse.down();
    await page.mouse.move(mushroomDestination.x,mushroomDestination.y,{steps:8});
    await page.mouse.up();
    const savedDecorLayout=await page.evaluate(()=>JSON.parse(localStorage.getItem("novara-farm-edge-tree-layout-v1")||"[]"));
    const movedMushroom=savedDecorLayout.find(item=>item.id==="garden-mushroom");
    if(!movedMushroom||movedMushroom.x!==560||movedMushroom.y!==352) {
      throw new Error(`[${name}] garden mushroom decoration did not save a snapped placement: ${JSON.stringify(movedMushroom)}`);
    }
    // Drag a real orchard tree out of its authored row. Keep the destination
    // inside the mobile viewport: the 412px Pixel 7 layout cannot reach x=1120
    // at its fitted camera zoom without browser pointer coordinates being clamped.
    const treeStart=await worldToPage(710,625);
    const treeDestination=await worldToPage(600,650);
    await page.mouse.move(treeStart.x,treeStart.y);
    await page.mouse.down();
    await page.mouse.move(treeDestination.x,treeDestination.y,{steps:8});
    await page.mouse.up();
    const savedTreeLayout=await page.evaluate(()=>JSON.parse(localStorage.getItem("novara-farm-edge-tree-layout-v1")||"[]"));
    const movedOrchardTree=savedTreeLayout.find(item=>item.id==="orchard-tree-0");
    if(!movedOrchardTree||Math.abs(movedOrchardTree.x-592)>1||![640,656].includes(movedOrchardTree.y)) {
      throw new Error(`[${name}] orchard tree did not commit a valid snapped device-local placement: ${JSON.stringify({movedOrchardTree,pointer:await canvas.getAttribute("data-placement-pointer"),camera:await canvas.getAttribute("data-farm-camera")})}`);
    }
    await page.getByRole("button",{name:"Done"}).click();
    await page.reload({waitUntil:"domcontentloaded"});
    await page.locator(".world-hud").waitFor({state:"visible",timeout:20000});
    await page.locator("#farm-game canvas").waitFor({state:"visible",timeout:20000});
    await page.waitForTimeout(500);
    await page.getByRole("button",{name:/Arrange/}).click();
    const restoredTreePoint=await worldToPage(592,615);
    await page.mouse.click(restoredTreePoint.x,restoredTreePoint.y);
    await page.locator(".world-placement-controls").getByRole("button",{name:"Rotate"}).click();
    const rotatedLayout=await page.evaluate(()=>JSON.parse(localStorage.getItem("novara-farm-edge-tree-layout-v1")||"[]"));
    const rotatedTree=rotatedLayout.find(item=>item.id==="orchard-tree-0");
    if(!rotatedTree||rotatedTree.rotation!==90) {
      throw new Error(`[${name}] saved orchard tree position was not restored and selectable after reload: ${JSON.stringify(rotatedTree)}`);
    }
    await page.getByRole("button",{name:"Done"}).click();
    if(!(await page.getByRole("button",{name:/Arrange/}).isVisible())) {
      throw new Error(`[${name}] tree placement controls did not close cleanly`);
    }
    const currentCanvasBox=await canvas.boundingBox();
    if(!currentCanvasBox)throw new Error(`[${name}] farm canvas has no visible bounds`);
    const canvasCenter={x:Math.round(currentCanvasBox.width/2),y:Math.round(currentCanvasBox.height/2)};
    await glasshouseJump.click();
    await page.waitForTimeout(180);
    await page.screenshot({path:`${output}/${name}-glasshouse.png`});
    await page.screenshot({path:`${output}/${name}-glasshouse-interior.png`});
    await canvas.click({position:canvasCenter});
    await page.waitForTimeout(180);
    if(!(await page.locator("#shop").isVisible()))throw new Error(`[${name}] glasshouse interior did not open the real seed stall`);
    await closeFarmToolsIfOpen(page);
    await page.evaluate(()=>window.scrollTo(0,0));
    await marketJump.click();
    await page.waitForTimeout(180);
    await page.screenshot({path:`${output}/${name}-market.png`});
    await page.screenshot({path:`${output}/${name}-market-interior.png`});
    await canvas.click({position:canvasCenter});
    await page.waitForTimeout(180);
    if(!(await page.locator("#player-market").isVisible()))throw new Error(`[${name}] orchard market interior did not open the real player marketplace`);
    await closeFarmToolsIfOpen(page);
    await page.evaluate(()=>window.scrollTo(0,0));
    await orchardJump.click();
    await page.waitForTimeout(180);
    await page.screenshot({path:`${output}/${name}-orchard.png`});
    await fitFarm.click();
    await page.waitForTimeout(500);
    await page.screenshot({path:`${output}/${name}-fit.png`});
    const fitViewport = await page.evaluate(() => {
      const canvas = document.querySelector("#farm-game canvas");
      const rect = canvas?.getBoundingClientRect();
      return {
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
        canvasWidth: rect?.width ?? 0,
        canvasHeight: rect?.height ?? 0,
        canvasInternalWidth: canvas?.width ?? 0,
        canvasInternalHeight: canvas?.height ?? 0
      };
    });
    if (Math.abs(fitViewport.canvasWidth - fitViewport.viewportWidth) > 3 ||
        Math.abs(fitViewport.canvasHeight - fitViewport.viewportHeight) > 3 ||
        Math.abs(fitViewport.canvasInternalWidth - fitViewport.canvasWidth) > 3 ||
        Math.abs(fitViewport.canvasInternalHeight - fitViewport.canvasHeight) > 3) {
      throw new Error(`[${name}] Fit farm changed the world canvas viewport unexpectedly: ${JSON.stringify(fitViewport)}`);
    }
    const cameraDiagnostics = await page.locator("#farm-game canvas").getAttribute("data-farm-camera");
    const cameraState = cameraDiagnostics ? JSON.parse(cameraDiagnostics) : null;
    if (!cameraState || !cameraState.worldView ||
        Math.abs(cameraState.worldView.width - cameraState.viewportWidth / cameraState.zoom) > 3 ||
        Math.abs(cameraState.worldView.height - cameraState.viewportHeight / cameraState.zoom) > 3 ||
        Math.abs(cameraState.worldView.x + cameraState.worldView.width / 2 - (cameraState.viewportWidth <= 760 ? 420 : 500)) > 35 ||
        Math.abs(cameraState.worldView.y + cameraState.worldView.height / 2 - (cameraState.viewportWidth <= 760 ? 338 : 450)) > 35 ||
        (cameraState.viewportWidth <= 760 && cameraState.zoom < 0.52)) {
      throw new Error(`[${name}] Fit farm camera transform is stale or not centred on the island: ${cameraDiagnostics || "missing camera diagnostics"}`);
    }
    console.log(`[${name}] Fit farm screenshot captured with verified camera transform: ${JSON.stringify({ ...fitViewport, camera: cameraState })}`);
    const metrics = await page.evaluate(() => ({
      title: document.title,
      text: document.body.innerText.slice(0, 280),
      playerName: document.querySelector(".world-hud-brand small")?.innerText || "",
      playerLevel: document.querySelector(".world-hud-stat:nth-child(3) b")?.innerText || "",
      seasonLabel: document.querySelector(".world-hud-season small")?.innerText || "",
      seasonClock: document.querySelector(".world-hud-season b")?.innerText || "",
      xpProgress: "",
      tokenCount: document.querySelector(".world-hud-stat:nth-child(2) b")?.innerText || "",
      telegramInitDataPresent: Boolean(window.Telegram?.WebApp?.initData),
      bodyHeight: document.body.scrollHeight,
      bodyWidth: document.body.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
      rootHeight: document.querySelector("#root")?.getBoundingClientRect().height,
      farmRect: document.querySelector(".farm-shell")?.getBoundingClientRect().toJSON(),
      canvasRect: document.querySelector("#farm-game canvas")?.getBoundingClientRect().toJSON(),
      bodyColor: getComputedStyle(document.body).backgroundColor
    }));
    console.log(`[${name}] render metrics: ${JSON.stringify(metrics)}`);
    if (useTelegramSession && (!metrics.telegramInitDataPresent || !metrics.playerName.includes("Browser Farmer") || metrics.tokenCount !== "42" || !metrics.seasonLabel.includes("SPRING") || !metrics.seasonClock.includes("DAY 01") || !metrics.playerLevel.includes("1") || !metrics.playerLevel.includes("LAND 1"))) {
      throw new Error(`[${name}] server-owned token, XP level, land level or season metadata was lost during Phaser startup: ${JSON.stringify(metrics)}`);
    }
    if (useTelegramSession) {
      await page.getByRole("button", { name: /Farm tools/ }).click();
      const stall = page.locator("#shop[aria-label='Seed stall inventory']");
      const sunflower = stall.locator(".market-row").filter({ hasText: "Sunflower" });
      const rhubarb = stall.locator(".market-row").filter({ hasText: "Rhubarb" });
      if (!(await (await sunflower.innerText()).includes("Stock 250/250"))) {
        throw new Error(`[${name}] Seed Stall did not render the available shared stock count.`);
      }
      if (!(await (await rhubarb.innerText()).includes("Stock 0/250"))) {
        throw new Error(`[${name}] Seed Stall did not render the sold-out shared stock count.`);
      }
      const soldOutButton = rhubarb.getByRole("button", { name: "Sold out" });
      if (!(await soldOutButton.isDisabled())) {
        throw new Error(`[${name}] Sold-out seed purchase button was not disabled.`);
      }
      console.log(`[${name}] Seed Stall stock counts and sold-out disabled state PASS.`);
    }
    if (metrics.bodyWidth > metrics.viewportWidth + 1) {
      throw new Error(`[${name}] horizontal overflow: page ${metrics.bodyWidth}px, viewport ${metrics.viewportWidth}px`);
    }
    if (!metrics.canvasRect || metrics.canvasRect.width < 280 || metrics.canvasRect.height < 260) {
      throw new Error(`[${name}] farm canvas is missing or unexpectedly small`);
    }
    await page.screenshot({ path: `${output}/${name}.png`, fullPage: true });
    if (pageErrors.length) throw new Error(`[${name}] JavaScript errors:\n${pageErrors.join("\n")}`);
    if (consoleErrors.length) throw new Error(`[${name}] Browser console errors:\n${consoleErrors.join("\n")}`);
    if (failedRequests.length) throw new Error(`[${name}] Failed same-origin requests:\n${failedRequests.join("\n")}`);
    if (badResponses.length) throw new Error(`[${name}] Bad same-origin HTTP responses:\n${badResponses.join("\n")}`);
    console.log(`[${name}] Farm UI and Phaser canvas rendered without browser errors or failed same-origin requests.`);
  } catch (error) {
    await page.screenshot({ path: `${output}/${name}-failure.png`, fullPage: true }).catch(() => {});
    const failureMetrics = await page.evaluate(() => ({ rootHeight: document.querySelector("#root")?.getBoundingClientRect().height, bodyText: document.body.innerText.slice(0, 500), farmShell: !!document.querySelector(".farm-shell"), canvas: !!document.querySelector("#farm-game canvas") })).catch(() => null);
    console.error(`[${name}] failure diagnostics: ${JSON.stringify(failureMetrics)}`);
    throw error;
  } finally {
    await context.close();
    await browser.close();
  }
}

await capture("desktop", { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
await capture("mobile-pixel7", { ...devices["Pixel 7"] });
await capture("telegram-authenticated-startup", { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 }, true);
