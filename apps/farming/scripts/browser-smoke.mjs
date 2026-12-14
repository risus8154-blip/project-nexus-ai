import { chromium, devices } from "playwright";
import { mkdir } from "node:fs/promises";

const output = "/tmp/novara-farming-browser";
await mkdir(output, { recursive: true });

async function capture(name, options = {}) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const pageErrors = [];
  const consoleErrors = [];
  const failedRequests = [];
  const badResponses = [];
  page.on("pageerror", error => pageErrors.push(error.stack || error.message));
  page.on("response", response => {
    if (response.status() >= 400 && response.url().startsWith("http://127.0.0.1:5174/")) {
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
    if (request.url().startsWith("http://127.0.0.1:5174/")) {
      const failure = `${request.url()} — ${request.failure()?.errorText}`;
      console.error(`[${name}] request failed: ${failure}`);
      failedRequests.push(failure);
    }
  });

  try {
    const response = await page.goto("http://127.0.0.1:5174/farming/", { waitUntil: "domcontentloaded", timeout: 30000 });
    if (!response?.ok()) throw new Error(`[${name}] app returned HTTP ${response?.status()}`);
    await page.getByRole("heading", { name: "Meadowbrook Farm" }).waitFor({ state: "visible", timeout: 20000 });
    await page.locator("#farm-game canvas").waitFor({ state: "visible", timeout: 20000 });
    await page.waitForTimeout(1800);
    const metrics = await page.evaluate(() => ({
      title: document.title,
      text: document.body.innerText.slice(0, 280),
      bodyHeight: document.body.scrollHeight,
      bodyWidth: document.body.scrollWidth,
      viewportWidth: document.documentElement.clientWidth,
      rootHeight: document.querySelector("#root")?.getBoundingClientRect().height,
      farmRect: document.querySelector(".farm-shell")?.getBoundingClientRect().toJSON(),
      canvasRect: document.querySelector("#farm-game canvas")?.getBoundingClientRect().toJSON(),
      bodyColor: getComputedStyle(document.body).backgroundColor
    }));
    console.log(`[${name}] render metrics: ${JSON.stringify(metrics)}`);
    if (metrics.bodyWidth > metrics.viewportWidth + 1) {
      throw new Error(`[${name}] horizontal overflow: page ${metrics.bodyWidth}px, viewport ${metrics.viewportWidth}px`);
    }
    if (!metrics.canvasRect || metrics.canvasRect.width < 280 || metrics.canvasRect.height < 260) {
      throw new Error(`[${name}] farm canvas is missing or unexpectedly small`);
    }
    await page.screenshot({ path: `${output}/${name}.png`, fullPage: true });
    if (pageErrors.length) throw new Error(`[${name}] JavaScript errors:\n${pageErrors.join("\n")}`);
    if (consoleErrors.length) throw new Error(`[${name}] Browser console errors:\n${consoleErrors.join("\n")}`);
    if (failedRequests.length) throw new Error(`[${name}] Failed local requests:\n${failedRequests.join("\n")}`);
    if (badResponses.length) throw new Error(`[${name}] Bad local HTTP responses:\n${badResponses.join("\n")}`);
    console.log(`[${name}] Farm UI and Phaser canvas rendered without browser errors or failed local requests.`);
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
