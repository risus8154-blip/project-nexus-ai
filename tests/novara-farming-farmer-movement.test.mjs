import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const scene = readFileSync(new URL("../apps/farming/src/game/FarmScene.ts", import.meta.url), "utf8");

test("farmer sprite is stored independently of decorative container children", () => {
  assert.match(scene, /private farmerSprite\?:Phaser\.GameObjects\.Sprite/);
  assert.match(scene, /this\.farmerSprite=farmer/);
});

test("farmer movement flips and moves the actual sprite, not container child zero", () => {
  const movement = scene.slice(scene.indexOf("private moveFarmerTo("), scene.indexOf("// Lightweight original ambient animation"));
  assert.ok(movement.includes("!this.farmerSprite"));
  assert.ok(movement.includes("const farmer=this.farmerSprite"));
  assert.ok(movement.includes("farmer.setFlipX(targetX<this.farmerActor.x)"));
  assert.ok(!movement.includes("this.farmerActor.getAt(0)"));
});
