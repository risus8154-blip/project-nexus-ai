import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";

const target = process.env.NEXUS_LIVE_URL || "https://project-nexus-ai.risus8154.workers.dev/";
const playwrightModule = process.env.PLAYWRIGHT_MODULE || "playwright";
const { chromium } = await import(playwrightModule);
const browser = await chromium.launch({ headless: true });
const failures = [];
const checks = [];
const expectCryptoAiAutoplayScope = process.env.NEXUS_EXPECT_CRYPTO_AI_AUTOPLAY_SCOPE === "true";
const expectAuthOriginGuard = process.env.NEXUS_EXPECT_AUTH_ORIGIN_GUARD === "true";
const expectIntegrationsHub = process.env.NEXUS_EXPECT_INTEGRATIONS_HUB === "true";
const expectGameResearchOAuth = process.env.NEXUS_EXPECT_GAME_RESEARCH_OAUTH === "true";

try {
  for (const viewport of [
    { name: "desktop", width: 1440, height: 1000 },
    { name: "mobile", width: 390, height: 844 }
  ]) {
    const context = await browser.newContext({ locale: "en-US", timezoneId: "UTC", viewport: { width: viewport.width, height: viewport.height } });
    const page = await context.newPage();
    page.on("pageerror", error => failures.push(viewport.name + " uncaught page error: " + (error.stack || error.message)));

    const response = await page.goto(target, { waitUntil: "domcontentloaded", timeout: 45000 });
    assert.ok(response, viewport.name + ": navigation returned an HTTP response");
    assert.ok(response.status() >= 200 && response.status() < 400, viewport.name + ": HTTP status " + response.status());
    checks.push(viewport.name + ": HTTP " + response.status());

    await page.locator("body").waitFor({ state: "visible", timeout: 15000 });
    await page.waitForFunction(() => document.readyState !== "loading", { timeout: 15000 });
    const title = await page.title();
    assert.match(title, /NEXUS/i, viewport.name + ": page title identifies NEXUS");
    const app = page.locator(".app");
    await app.waitFor({ state: "attached", timeout: 15000 });
    assert.ok(await page.locator(".brandname").count() > 0, viewport.name + ": brand header exists");
    assert.ok(await page.locator(".nav button").count() >= 3, viewport.name + ": primary navigation is rendered");
    const bodyText = await page.locator("body").innerText();
    assert.match(bodyText, /NEXUS/i, viewport.name + ": page body contains NEXUS");
    checks.push(viewport.name + ": title, app shell, brand and navigation rendered");

    // Verify the newly deployed premium dashboard itself, not only the app shell.
    await page.locator("#nxHeroTitle").waitFor({ state: "visible", timeout: 15000 });
    assert.match(await page.locator("#nxHeroTitle").innerText(), /Think clearly\.[\s\S]*Research faster\./, viewport.name + ": dashboard hero is visible");
    assert.equal(await page.locator(".nx-metric-card").count(), 4, viewport.name + ": four dashboard summary metrics are rendered");
    assert.equal(await page.locator(".nx-launch-card").count(), 4, viewport.name + ": four quick-launch cards are rendered");
    const launchText = (await page.locator(".nx-launch-card").allTextContents()).join(" ");
    for (const label of ["AI Assistant", "News Intelligence", "Web3 Games Center", "Integrations Hub"]) {
      assert.ok(launchText.includes(label), viewport.name + ": quick launch includes " + label);
    }
    const launchColumns = await page.locator(".nx-launch-grid").evaluate(element => getComputedStyle(element).gridTemplateColumns.split(" ").length);
    assert.equal(launchColumns, viewport.name === "mobile" ? 2 : 4, viewport.name + ": quick-launch grid adapts to viewport");
    assert.equal(await page.locator("#overviewNews").count(), 1, viewport.name + ": latest news panel exists");
    assert.equal(await page.locator("#activityFeed").count(), 1, viewport.name + ": recent activity panel exists");
    // A clean browser context has no account session. Hide only the sign-in
    // overlay in this test context so public UI routes can be exercised. This
    // does not change the production authentication behavior.
    await page.waitForFunction(() => document.getElementById("accountSession")?.textContent === "Signed out", { timeout: 15000 });
    await page.evaluate(() => {
      const overlay = document.getElementById("nexus-login");
      if (overlay && !window.NEXUS_AUTH?.getSession?.()) overlay.style.display = "none";
    });
    await page.locator('.nx-launch-card[data-goto="chat"]').click();
    await page.locator("#page-chat.active").waitFor({ timeout: 10000 });
    await page.locator('#nav button[data-page="overview"]').click();
    await page.locator("#page-overview.active").waitFor({ timeout: 10000 });
    checks.push(viewport.name + ": dashboard hero, metrics, four quick links, responsive layout and AI Chat navigation verified");
    await page.waitForFunction(() => /Database connected/i.test(document.querySelector("#supabaseText")?.textContent || ""), { timeout: 20000 });
    checks.push(viewport.name + ": Supabase client same-origin read succeeded");
    if (expectIntegrationsHub) {
      // The Integrations Hub is a public/static catalogue. This fresh Chromium
      // context has no account session, so hide the sign-in overlay only in this
      // test context before clicking its public navigation item.
      await page.waitForFunction(() =>
        document.getElementById("accountSession")?.textContent === "Signed out"
      );
      await page.evaluate(() => {
        const overlay = document.getElementById("nexus-login");
        if (overlay && !window.NEXUS_AUTH?.getSession?.()) overlay.style.display = "none";
      });
      await page.locator('#nav button[data-page="integrations"]').click();
      await page.locator("#page-integrations.active").waitFor();
      await page.waitForFunction(() => document.querySelectorAll("#nxIntegrationResults .integration-card").length === 40, { timeout: 15000 });
      assert.equal(await page.locator("#nxIntegrationConnected").innerText(), "5", viewport.name + ": connected integration count");
      assert.equal(await page.locator("#nxIntegrationCi").innerText(), "1", viewport.name + ": CI-only integration count");
      assert.equal(await page.locator("#nxIntegrationPending").innerText(), "34", viewport.name + ": not-connected count");
      await page.locator("#nxIntegrationCategory").selectOption({ label: "Blockchain and Web3" });
      assert.equal(await page.locator("#nxIntegrationResults .integration-card").count(), 5, viewport.name + ": Web3 filter count");
      await page.locator("#nxIntegrationCategory").selectOption("all");
      await page.locator("#nxIntegrationState").selectOption("connected");
      const liveIntegrations = await page.locator("#nxIntegrationResults h3").allTextContents();
      assert.deepEqual(liveIntegrations.sort(), ["Model Context Protocol (MCP)", "PostgreSQL", "Supabase", "ethers.js", "viem"], viewport.name + ": only verified connected integrations are marked live");
      await page.locator("#nxIntegrationState").selectOption("all");
      assert.equal(await page.locator("#nxIntegrationGuidance > div").count(), 10, viewport.name + ": architecture guidance layers");
      checks.push(viewport.name + ": Integrations Hub renders 40 repositories, working filters and 10 architecture layers");
      await page.locator('#nav button[data-page="overview"]').click();
      await page.locator("#page-overview.active").waitFor();
    } else {
      checks.push(viewport.name + ": Integrations Hub production assertion deferred until Cloudflare deployment");
    }
    if (expectAuthOriginGuard) {
      const externalOriginBlocked = await page.evaluate(async () => {
        try {
          await window.NEXUS_AUTH.fetch("https://example.com/", {}, false);
          return false;
        } catch (error) {
          return /restricted to the NEXUS Supabase origin/i.test(String(error?.message || error));
        }
      });
      assert.equal(externalOriginBlocked, true, viewport.name + ": authenticated fetch rejects external origins before sending a request");
      checks.push(viewport.name + ": external-origin token forwarding blocked");
    } else {
      checks.push(viewport.name + ": auth-origin guard live assertion deferred until Cloudflare deployment");
    }
    if (process.env.NEXUS_EXPECT_UI_ECOSYSTEM === "true") {
      await page.locator('#nav button[data-page="design"]').click();
      await page.locator("#page-design.active").waitFor({ timeout: 10000 });
      assert.equal(await page.locator("#nxUiSourceGrid .nx-ui-source").count(), 15, viewport.name + ": all 15 UI source projects are listed");
      await page.locator('[data-ui-filter="accessibility"]').click();
      assert.equal(await page.locator("#nxUiSourceGrid .nx-ui-source:visible").count(), 3, viewport.name + ": accessibility filter returns three projects");
      await page.locator('[data-ui-filter="all"]').click();
      await page.locator("#nxUiSearch").fill("recharts");
      assert.equal(await page.locator("#nxUiSourceGrid .nx-ui-source:visible").count(), 1, viewport.name + ": UI source search filters results");
      await page.locator("#nxUiSearch").fill("");
      await page.locator('[data-ui-tab="Details"]').click();
      assert.match(await page.locator("#nxUiTabPanel").innerText(), /native cards/i, viewport.name + ": accessible tabs update panel content");
      await page.locator("#nxUiAccordionButton").click();
      assert.equal(await page.locator("#nxUiAccordionButton").getAttribute("aria-expanded"), "true", viewport.name + ": accessible accordion expands");
      checks.push(viewport.name + ": all 15 UI source projects, filters, tabs and accordion verified");
      await page.locator('#nav button[data-page="overview"]').click();
      await page.locator("#page-overview.active").waitFor({ timeout: 10000 });
    } else {
      checks.push(viewport.name + ": UI ecosystem assertion deferred until production deployment");
    }
    await page.locator("#nxGameStrategyCard").waitFor({ state: "attached", timeout: 15000 });
    assert.ok(await page.locator("#nxStrategyAnalyze").count() === 1, viewport.name + ": game strategy analyze control exists");
    if (expectGameResearchOAuth) {
      assert.equal(await page.locator("#nxStrategyResearchAll").count(), 1, viewport.name + ": all-eligible official research control is deployed");
      assert.equal(await page.locator("#nxGameAccountOAuthCard").count(), 1, viewport.name + ": verified game OAuth connection panel is deployed");
      assert.equal(await page.locator("#nxGameAccountOAuthRefresh").count(), 1, viewport.name + ": OAuth provider refresh control is rendered");
      checks.push(viewport.name + ": all-eligible official research and verified OAuth account panel rendered");
    } else {
      checks.push(viewport.name + ": research/OAuth production assertions deferred until deployment");
    }
    const strategyPanelText = await page.locator("#nxGameStrategyCard").textContent();
    assert.match(strategyPanelText || "", /Crypto\/Web3 AI-autoplay Game Research & Strategy/i, viewport.name + ": crypto AI-autoplay research panel is rendered");
    checks.push(viewport.name + ": Game Strategy Intelligence panel and analyze control rendered");
    await page.locator("#nxStrategyResearch").waitFor({ state: "attached", timeout: 15000 });
    assert.match(await page.locator("#nxStrategyResearch").innerText(), /Research selected candidate's official sources/i, viewport.name + ": eligible crypto game's official source research control is rendered");
    checks.push(viewport.name + ": official source research control rendered");
    if (expectCryptoAiAutoplayScope) {
      assert.equal(await page.locator("#nxStrategyGameName").inputValue(), "Fractal Arena", viewport.name + ": strategy research defaults to the registered AI-autoplay game");
      assert.equal(await page.locator("#nxStrategyGameSlug").inputValue(), "fractal-arena-agent", viewport.name + ": strategy research defaults to the permitted Fractal Arena adapter");
      assert.equal(await page.locator("#nxStrategyCodeReview").count(), 0, viewport.name + ": read-only Splinterlands SDK review is not exposed");
      assert.match(strategyPanelText || "", /OFFICIAL PERMISSION GATED/i, viewport.name + ": strategy research is permission gated");
      await page.getByText("Crypto/Web3 AI-autoplay game discovery", { exact: true }).waitFor({ state: "attached", timeout: 15000 });
      checks.push(viewport.name + ": crypto/Web3 AI-autoplay discovery and Fractal Arena research gate verified");
    } else {
      checks.push(viewport.name + ": crypto AI-autoplay scope assertion deferred until production deployment");
    }

    await page.waitForTimeout(1500);
    const screenshotDir = resolve("artifacts");
    await mkdir(screenshotDir, { recursive: true });
    await page.screenshot({ path: resolve(screenshotDir, "nexus-live-" + viewport.name + ".png"), fullPage: true });
    await context.close();
  }

  assert.deepEqual(failures, [], "No uncaught JavaScript page errors");
  checks.push("No uncaught JavaScript page errors");
  console.log("NEXUS LIVE BROWSER SMOKE TEST PASSED");
  for (const check of checks) console.log("PASS " + check);
  console.log("Target: " + new URL(target).origin);
  console.log("Screenshots saved under artifacts/.");
} catch (error) {
  console.error("NEXUS LIVE BROWSER SMOKE TEST FAILED");
  for (const failure of failures) console.error("PAGE ERROR " + failure);
  throw error;
} finally {
  await browser.close();
}
