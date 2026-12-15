import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const scene = readFileSync(new URL("../apps/farming/src/game/FarmScene.ts", import.meta.url), "utf8");

test("established crops receive a subtle visual wind-sway accent", () => {
  assert.match(scene, /if\(p\.cropId&&stage>=3\)/);
  assert.match(scene, /const cropSway=this\.add\.container\(x\+32,y\+22\)/);
  assert.match(scene, /targets:cropSway,angle:2\.8/);
});

test("crop sway is cosmetic and respects reduced-motion preference", () => {
  const start = scene.indexOf("// A restrained leaf sway makes established crops feel alive");
  const end = scene.indexOf("// Harvest-ready crops receive a tiny animated gold marker", start);
  assert.ok(start >= 0 && end > start);
  const block = scene.slice(start, end);
  assert.match(block, /if\(!this\.reducedMotion\)/);
  assert.doesNotMatch(block, /tokens\s*[+\-=]|this\.xp\s*[+\-=]|plantedAt\s*=/);
});
