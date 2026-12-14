import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const scene = readFileSync(new URL("../apps/farming/src/game/FarmScene.ts", import.meta.url), "utf8");

describe("NOVARA farmer movement sprite reference", () => {
  it("stores the farmer sprite independently of decorative container children", () => {
    expect(scene).toMatch(/private farmerSprite\?:Phaser\.GameObjects\.Sprite/);
    expect(scene).toMatch(/this\.farmerSprite=farmer/);
  });

  it("moves and flips the actual farmer sprite, not container child zero", () => {
    const movement = scene.slice(scene.indexOf("private moveFarmerTo("), scene.indexOf("// Lightweight original ambient animation"));
    expect(movement).toContain("!this.farmerSprite");
    expect(movement).toContain("const farmer=this.farmerSprite");
    expect(movement).toContain("farmer.setFlipX(targetX<this.farmerActor.x)");
    expect(movement).not.toContain("this.farmerActor.getAt(0)");
  });
});
