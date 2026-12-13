import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const publicRoot = resolve(process.cwd(), "public");
const sceneSource = readFileSync(resolve(process.cwd(), "src/game/FarmScene.ts"), "utf8");

describe("NOVARA Farming visual assets", () => {
  it("ships every image referenced by the Phaser preload list", () => {
    const urls = [...sceneSource.matchAll(/this\.load\.image\([^,]+,\s*["']([^"']+)["']\)/g)]
      .map((match) => match[1]);

    expect(urls.length).toBeGreaterThan(0);
    for (const url of urls) {
      expect(url.startsWith("/farming/"), `Unexpected asset URL: ${url}`).toBe(true);
      const relativePath = url.replace(/^\/farming\//, "");
      expect(existsSync(resolve(publicRoot, relativePath)), `Missing public asset: ${relativePath}`).toBe(true);
    }
  });

  it("keeps the third-party pixel pack attribution and CC0 notice beside the assets", () => {
    const notice = readFileSync(resolve(publicRoot, "assets/novara-pixel/LICENSE.md"), "utf8");
    expect(notice).toContain("CC0 1.0 Universal");
    expect(notice).toContain("https://github.com/JaiGod/rpg-pixel-pack");
  });
});
