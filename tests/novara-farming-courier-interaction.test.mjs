import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const scene = readFileSync(new URL("../apps/farming/src/game/FarmScene.ts", import.meta.url), "utf8");

test("courier can be tapped to show temporary Seed Market guidance", () => {
  assert.match(scene, /private guideCourier\?:Phaser\.GameObjects\.Container/);
  assert.match(scene, /this\.guideCourier=courier/);
  assert.match(scene, /Distance\.Between\(px,py,this\.guideCourier\.x,this\.guideCourier\.y\)<24/);
  assert.match(scene, /private showCourierDialogue\(\)/);
  assert.match(scene, /Need seeds\? Visit the Seed Market!/);
  assert.match(scene, /delayedCall\(2600/);
});

test("courier dialogue is presentation-only and does not grant game resources", () => {
  const start = scene.indexOf("private showCourierDialogue()");
  const end = scene.indexOf("private closeBuildingInterior()", start);
  assert.ok(start >= 0 && end > start);
  const block = scene.slice(start, end);
  assert.doesNotMatch(block, /this\.tokens\s*[+\-=]|this\.xp\s*[+\-=]|this\.inventory\s*\[|this\.seeds\s*\[/);
});
