import { describe, expect, it } from "vitest";
import { canHarvest, cropStage, CROPS, FRUITS, emptyPlots } from "./crops";

describe("NOVARA crop catalogue and growth clock",()=>{
  it("has four field crops and keeps fruit patch plants separate",()=>{expect(CROPS).toHaveLength(4);expect(FRUITS).toHaveLength(1);expect(new Set(CROPS.map(c=>c.id)).size).toBe(4);});
  it("creates sixteen empty farm plots",()=>{const plots=emptyPlots();expect(plots).toHaveLength(16);expect(plots.every(p=>p.cropId===null&&p.plantedAt===null&&!p.watered)).toBe(true);});
  it("uses reference base field crop costs, sale prices, unlocks and grow durations",()=>{
    const expected={sunflower:{seedCost:0.01,sellPrice:0.02,seconds:60,level:1},potato:{seedCost:0.1,sellPrice:0.14,seconds:300,level:1},carrot:{seedCost:0.5,sellPrice:0.8,seconds:3600,level:2},wheat:{seedCost:5,sellPrice:7,seconds:86400,level:5}};
    for(const [id,values] of Object.entries(expected)){const crop=CROPS.find(item=>item.id===id)!;expect(crop.seedCost).toBe(values.seedCost);expect(crop.sellPrice).toBe(values.sellPrice);expect(crop.growSeconds).toBe(values.seconds);expect(crop.unlockLevel).toBe(values.level);}
  });
  it("keeps tomato as a level-13 Fruit Patch plant with repeat harvests",()=>{expect(FRUITS[0]).toMatchObject({id:"tomato",seedCost:5,sellPrice:2,firstHarvestSeconds:7200,unlockLevel:13,harvestsPerPlant:[3,5]});});
  it("moves each field crop through growth stages at its own duration",()=>{
    const plantedAt=1_000_000;
    for(const crop of CROPS){const plot={cropId:crop.id,plantedAt,watered:true};expect(cropStage(plot,plantedAt+Math.floor(crop.growSeconds*0.27*1000))).toBe(0);expect(cropStage(plot,plantedAt+Math.floor(crop.growSeconds*0.7*1000))).toBe(2);expect(cropStage(plot,plantedAt+crop.growSeconds*1000-1)).toBe(2);expect(cropStage(plot,plantedAt+crop.growSeconds*1000)).toBe(3);expect(canHarvest(plot,plantedAt+crop.growSeconds*1000)).toBe(true);}
  });
  it("only allows harvest after a crop is mature and watered",()=>{const plantedAt=2_000_000;const dry={cropId:"sunflower" as const,plantedAt,watered:false};const wet={...dry,watered:true};expect(canHarvest(dry,plantedAt+60_000)).toBe(false);expect(canHarvest(wet,plantedAt+59_999)).toBe(false);expect(canHarvest(wet,plantedAt+60_000)).toBe(true);expect(canHarvest({cropId:null,plantedAt:null,watered:true},plantedAt+60_000)).toBe(false);});
  it("has valid economy values for every active field crop",()=>{for(const crop of CROPS){expect(crop.seedCost).toBeGreaterThan(0);expect(crop.sellPrice).toBeGreaterThan(0);expect(crop.growSeconds).toBeGreaterThan(0);expect(crop.harvest).toBe(1);expect(crop.xp).toBeGreaterThan(0);}});
});
