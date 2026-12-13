import { describe, expect, it } from "vitest";
import { canHarvest, cropStage, CROPS, CROP_GROW_SECONDS, emptyPlots } from "./crops";

describe("NOVARA crop catalogue and growth clock",()=>{
  it("starts with five unique prototype crops",()=>{expect(CROPS).toHaveLength(5);expect(new Set(CROPS.map(c=>c.id)).size).toBe(5);});
  it("creates sixteen empty farm plots",()=>{const plots=emptyPlots();expect(plots).toHaveLength(16);expect(plots.every(p=>p.cropId===null&&p.plantedAt===null&&!p.watered)).toBe(true);});
  it("moves a planted crop through growth stages using its planting timestamp",()=>{const plantedAt=1_000_000;const plot={cropId:"sunflower" as const,plantedAt,watered:false};expect(cropStage(plot,plantedAt)).toBe(0);expect(cropStage(plot,plantedAt+7_000)).toBe(1);expect(cropStage(plot,plantedAt+17_000)).toBe(2);expect(cropStage(plot,plantedAt+24_000)).toBe(3);});
  it("gives every crop the same sunflower-length harvest timer",()=>{expect(CROP_GROW_SECONDS).toBe(24);for(const crop of CROPS){expect(crop.growSeconds).toBe(CROP_GROW_SECONDS);const plantedAt=1_000_000;const plot={cropId:crop.id,plantedAt,watered:true};expect(cropStage(plot,plantedAt+23_999)).toBe(2);expect(cropStage(plot,plantedAt+24_000)).toBe(3);expect(canHarvest(plot,plantedAt+24_000)).toBe(true);}});
  it("only allows harvest after a crop is mature and watered",()=>{const plantedAt=2_000_000;const dry={cropId:"sunflower" as const,plantedAt,watered:false};const wet={...dry,watered:true};expect(canHarvest(dry,plantedAt+24_000)).toBe(false);expect(canHarvest(wet,plantedAt+23_999)).toBe(false);expect(canHarvest(wet,plantedAt+24_000)).toBe(true);expect(canHarvest({cropId:null,plantedAt:null,watered:true},plantedAt+24_000)).toBe(false);});
  it("has valid economy values for every crop",()=>{for(const crop of CROPS){expect(crop.seedCost).toBeGreaterThan(0);expect(crop.growSeconds).toBeGreaterThan(0);expect(crop.harvest).toBeGreaterThan(0);expect(crop.xp).toBeGreaterThan(0);}});
});
