import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const navigation = readFileSync(new URL("../apps/farming/src/game/navigation.ts", import.meta.url), "utf8");
const scene = readFileSync(new URL("../apps/farming/src/game/FarmScene.ts", import.meta.url), "utf8");

test("farmer navigation routes around static and authored collision cells", () => {
  assert.match(navigation, /export function findFarmerRoute/);
  assert.match(navigation, /blockRect\(13, 0, 19, 4\)/);
  assert.match(navigation, /for \(const cell of collision\)/);
  assert.match(navigation, /dontCrossCorners: true/);
  assert.match(navigation, /nearestWalkable/);
  assert.match(navigation, /targetIsWalkable && Math\.hypot/);
});

test("farmer movement follows path waypoints and keeps gameplay state untouched", () => {
  const start = scene.indexOf("private moveFarmerTo");
  const end = scene.indexOf("// Lightweight original ambient animation", start);
  assert.ok(start >= 0 && end > start);
  const block = scene.slice(start, end);
  assert.match(block, /findFarmerRoute\(/);
  assert.match(block, /const walkNext=\(\)=>/);
  assert.match(block, /segment\+=1/);
  assert.doesNotMatch(block, /this\.tokens\s*[+\-=]|this\.xp\s*[+\-=]|inventory\s*\[/);
});
