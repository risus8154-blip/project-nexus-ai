import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const app = readFileSync(join(process.cwd(), "apps/farming/src/App.tsx"), "utf8");
const css = readFileSync(join(process.cwd(), "apps/farming/src/styles.css"), "utf8");
const scene = readFileSync(join(process.cwd(), "apps/farming/src/game/FarmScene.ts"), "utf8");

describe("NOVARA Farming mobile startup and rendering safeguards", () => {
  it("lazy-loads Phaser, the scene and Rex UI instead of importing the game engine in the initial entry", () => {
    expect(app).toContain('import("phaser")');
    expect(app).toContain('import("phaser3-rex-plugins/templates/ui/ui-plugin.js")');
    expect(app).toContain('import("./game/FarmScene")');
    expect(app).toContain("Promise.all([");
  });

  it("fits the fixed pixel-art world to the available viewport without antialiasing", () => {
    expect(app).toContain("pixelArt:true");
    expect(app).toContain("antialias:false");
    expect(app).toContain("roundPixels:true");
    expect(app).toContain("mode:PhaserRuntime.Scale.FIT");
    expect(app).toContain("autoCenter:PhaserRuntime.Scale.CENTER_BOTH");
  });

  it("sleeps the Phaser loop while the Telegram WebView is backgrounded", () => {
    expect(app).toContain('document.addEventListener("visibilitychange",syncVisibility)');
    expect(app).toContain("game.loop.sleep()");
    expect(app).toContain("game.loop.wake()");
    expect(app).toContain('document.removeEventListener("visibilitychange",syncVisibility)');
  });

  it("respects reduced-motion preference in the Phaser scene", () => {
    expect(app).toContain('window.matchMedia("(prefers-reduced-motion: reduce)")');
    expect(app).toContain("scene()?.setReducedMotion(preference.matches)");
    expect(scene).toContain("setReducedMotion");
    expect(css).toContain("@media(prefers-reduced-motion:reduce)");
  });

  it("keeps mobile breakpoints, touch-safe controls and crisp pixel canvas rendering", () => {
    expect(css).toContain("@media(max-width:760px)");
    expect(css).toContain("@media(max-width:440px)");
    expect(css).toContain("@media(max-width:360px)");
    expect(css).toContain("touch-action:manipulation");
    expect(css).toContain("image-rendering:pixelated");
    expect(css).toContain("min-height:44px");
  });

  it("has local pixel-texture fallbacks when a static texture fails to load", () => {
    expect(scene).toContain("ensureTerrainTextures");
    expect(scene).toContain("this.textures.createCanvas");
    expect(scene).toContain("novara-terrain-atlas");
  });
});
