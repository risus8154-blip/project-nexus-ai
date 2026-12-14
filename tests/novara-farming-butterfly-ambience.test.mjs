import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const scene = readFileSync(new URL("../apps/farming/src/game/FarmScene.ts", import.meta.url), "utf8");

test("garden ambience includes a small decorative butterfly away from crop hit targets", () => {
  const start = scene.indexOf("private addGardenAtmosphere");
  const end = scene.indexOf("\n  private ", start + 12);
  assert.ok(start >= 0 && end > start);
  const block = scene.slice(start, end);
  assert.match(block, /pair of tiny meadow butterflies/);
  assert.match(block, /this\.add\.container\(514,330\)/);
  assert.match(block, /targets:butterflyWings,scaleY:0\.42/);
  assert.match(block, /targets:butterfly,x:522,y:324/);
  assert.match(block, /this\.staticLayer\.add\(butterfly\)/);
});
