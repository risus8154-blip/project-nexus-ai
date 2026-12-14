import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");

describe("NOVARA player market fish integration", () => {
  it("offers all five server fish IDs in the market listing selector", () => {
    expect(app).toContain('import { NOVARA_FISH_CATALOGUE } from "./fishCatalog"');
    expect(app).toContain('type MarketFishId = "silver_minnow"|"sunscale_perch"|"reed_carp"|"blueglass_trout"|"moonfin_koi"');
    expect(app).toContain('fish.id.replaceAll("-","_")');
    for (const id of ["silver_minnow", "sunscale_perch", "reed_carp", "blueglass_trout", "moonfin_koi"]) {
      expect(app).toContain(id);
    }
  });

  it("shows fish names in listings and fish quantities in the harvest basket", () => {
    expect(app).toContain('NOVARA_FISH_CATALOGUE.find(f=>f.id.replaceAll("-","_")===listing.itemId)?.name');
    expect(app).toContain('snapshot.inventory[fish.id.replaceAll("-","_")]||0');
    expect(app).toContain("Player market only");
  });
});
