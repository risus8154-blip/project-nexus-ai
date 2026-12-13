import { chromium, devices } from "playwright";
import { mkdir } from "node:fs/promises";

const output = "/tmp/novara-farming-browser";
await mkdir(output, { recursive: true });

async function capture(name, options = {}) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext(options);
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", error => pageErrors.push(error.stack || error.message));
  page.on("console", message => {
    if (message.type() === "error") console.error(`[${name}] browser console: ${message.text()}`);
  });
  page.on("requestfailed", request => {
    if (request.url().startsWith("http://127.0.0.1:5174/")) {
      console.error(`[${name}] request failed: ${request.url()} — ${request.failure()?.errorText}`);
    }
  });

  try {
    const response = await page.goto("http://127.0.0.1:5174/farming/", { waitUntil: "networkidle", timeout: 30000 });
    if (!response?.ok()) throw new Error(`[${name}] app returned HTTP ${response?.status()}`);
    await page.getByRole("heading", { name: "Meadowbrook Farm" }).waitFor({ state: "visible", timeout: 20000 });
    await page.locator("#farm-game canvas").waitFor({ state: "visible", timeout: 20000 });
    await page.waitForTimeout(1800);
    await page.screenshot({ path: `${output}/${name}.png`, fullPage: true, animations: "disabled" });
    if (pageErrors.length) throw new Error(`[${name}] JavaScript errors:\n${pageErrors.join("\n")}`);
    console.log(`[${name}] Farm UI and Phaser canvas rendered successfully.`);
  } finally {
    await context.close();
    await browser.close();
  }
}

await capture("desktop", { viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });
await capture("mobile-pixel7", { ...devices["Pixel 7"] });
