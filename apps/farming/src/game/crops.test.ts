import {describe,expect,it} from "vitest";
import {canHarvest,cropStage,CROPS,FRUITS,emptyPlots} from "./crops";
describe("NOVARA crop catalogue and growth clock",()=>{
 it("contains twelve field crops and keeps Fruit Patch crops separate",()=>{expect(CROPS).toHaveLength(12);expect(FRUITS).toHaveLength(1);expect(new Set(CROPS.map(c=>c.id)).size).toBe(12);});
 it("creates sixteen empty plots",()=>{const plots=emptyPlots();expect(plots).toHaveLength(16);expect(plots.every(p=>p.cropId===null&&p.plantedAt===null&&!p.watered)).toBe(true);});
 it("matches the reference early crop costs, sale prices, durations and unlock levels",()=>{
  const expected={
   sunflower:[0.01,0.02,60,1],potato:[0.1,0.14,300,1],rhubarb:[0.15,0.24,600,1],
   pumpkin:[0.2,0.4,1800,2],zucchini:[0.2,0.4,1800,2],carrot:[0.5,0.8,3600,2],
   cabbage:[1,1.5,7200,3],beetroot:[2,2.8,14400,4],cauliflower:[3,4.25,28800,4],
   parsnip:[5,6.5,43200,5],radish:[7,9.5,86400,5],wheat:[5,7,86400,5]
  } as const;
  for(const [id,[seed,sell,seconds,level]] of Object.entries(expected)){const crop=CROPS.find(item=>item.id===id)!;expect([crop.seedCost,crop.sellPrice,crop.growSeconds,crop.unlockLevel]).toEqual([seed,sell,seconds,level]);}
 });
 it("keeps Tomato as a separate level-13 Fruit Patch plant",()=>{expect(FRUITS[0]).toMatchObject({id:"tomato",seedCost:5,sellPrice:2,firstHarvestSeconds:7200,replenishSeconds:7200,unlockLevel:13,harvestsPerPlant:[3,5]});});
 it("moves every field crop through growth stages using its own timer",()=>{const plantedAt=1_000_000;for(const crop of CROPS){const plot={cropId:crop.id,plantedAt,watered:true};expect(cropStage(plot,plantedAt+Math.floor(crop.growSeconds*0.27*1000))).toBe(0);expect(cropStage(plot,plantedAt+Math.floor(crop.growSeconds*0.7*1000))).toBe(2);expect(cropStage(plot,plantedAt+crop.growSeconds*1000-1)).toBe(2);expect(cropStage(plot,plantedAt+crop.growSeconds*1000)).toBe(3);expect(canHarvest(plot,plantedAt+crop.growSeconds*1000)).toBe(true);}});
 it("requires watering and maturity before harvest",()=>{const plantedAt=2_000_000;const dry={cropId:"sunflower" as const,plantedAt,watered:false};const wet={...dry,watered:true};expect(canHarvest(dry,plantedAt+60_000)).toBe(false);expect(canHarvest(wet,plantedAt+59_999)).toBe(false);expect(canHarvest(wet,plantedAt+60_000)).toBe(true);expect(canHarvest({cropId:null,plantedAt:null,watered:true},plantedAt+60_000)).toBe(false);});
 it("keeps all crop prices, durations and yields valid",()=>{for(const crop of CROPS){expect(crop.seedCost).toBeGreaterThan(0);expect(crop.sellPrice).toBeGreaterThan(0);expect(crop.growSeconds).toBeGreaterThan(0);expect(crop.harvest).toBe(1);}});
});
