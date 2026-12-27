import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
const scene = readFileSync(new URL("./game/FarmScene.ts", import.meta.url), "utf8");

describe("NOVARA Farming mobile startup and rendering safeguards", () => {
  it("keeps the legacy Phaser fallback lazy while making the 3D world the default renderer", () => {
    expect(app).toContain('import("phaser")');
    expect(app).toContain('import("phaser3-rex-plugins/templates/ui/ui-plugin.js")');
    expect(app).toContain('import("./game/FarmScene")');
    expect(app).toContain("Promise.all([");
    expect(app).toContain("useState(true)");
    expect(app).toContain("if (infinityPreviewOpen) { setGame(null); setFarmSceneReady(false); return; }");
    expect(app).toContain("<InfinityWorldPreview sessionToken={sessionToken} plots={snapshot.plots}");
  });

  it("uses data-saver mode as a low-power signal and never upscales the WebGL buffer", () => {
    const world = readFileSync(new URL("./InfinityWorldPreview.tsx", import.meta.url), "utf8");
    expect(world).toContain("connection?.saveData === true");
    expect(world).toContain("Math.min(devicePixelRatio, lowPower ? 1.25 : 2)");
  });

  it("renders the 3D farm as the full-screen primary world", () => {
    expect(app).toContain("farm-shell farm-shell--3d");
    expect(css).toContain(".farm-shell--3d .world-frame{position:fixed");
    expect(css).toContain(".farm-shell--3d .infinity-preview__canvas canvas");
    expect(scene).toContain("fitCameraToViewport");
    expect(scene).toContain("zoomCamera");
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

  it("keeps mobile breakpoints and touch-safe full-screen 3D controls", () => {
    expect(css).toContain("@media(max-width:760px)");
    expect(css).toContain("@media(max-width:440px)");
    expect(css).toContain("@media(max-width:360px)");
    expect(css).toContain("touch-action:manipulation");
    expect(css).toContain("image-rendering:auto");
    expect(css).toContain("touch-action:none");
    expect(css).toContain("min-height:44px");
  });

  it("has local pixel-texture fallbacks when a static texture fails to load", () => {
    expect(scene).toContain("ensureTerrainTextures");
    expect(scene).toContain("this.textures.createCanvas");
    expect(scene).toContain("novara-terrain-atlas");
  });
});
