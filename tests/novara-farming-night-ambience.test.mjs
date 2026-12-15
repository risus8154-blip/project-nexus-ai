import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const scene = readFileSync(new URL("../apps/farming/src/game/FarmScene.ts", import.meta.url), "utf8");

test("night ambience includes subtle meadow fireflies inside the night sky layer", () => {
  const start = scene.indexOf("private createNightCycle");
  const end = scene.indexOf("private addNightLandmarkLights", start);
  assert.ok(start >= 0 && end > start);
  const block = scene.slice(start, end);
  assert.match(block, /Fireflies drift above the meadow/);
  assert.match(block, /const fireflySpots:/);
  assert.match(block, /sky\.add\(\[glow,light\]\)/);
  assert.match(block, /this\.setWorldTime\(this\.worldHour\)/);
});

test("night fireflies inherit the reduced-motion tween speed preference", () => {
  assert.match(scene, /this\.tweens\.timeScale=reduced\?0\.35:1/);
  assert.match(scene, /this\.anims\.globalTimeScale=reduced\?0\.35:1/);
});
