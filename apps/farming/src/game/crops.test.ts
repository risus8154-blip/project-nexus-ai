import {describe,expect,it} from "vitest";
import {canHarvest,cropStage,cropVisualStage,CROPS,FRUITS,emptyPlots} from "./crops";
describe("NOVARA crop catalogue and growth clock",()=>{
 it("contains all 23 base field crops and keeps Fruit Patch separate",()=>{expect(CROPS).toHaveLength(23);expect(FRUITS).toHaveLength(6);expect(new Set(CROPS.map(c=>c.id)).size).toBe(23);});
 it("creates sixteen empty plots",()=>{const p=emptyPlots();expect(p).toHaveLength(16);expect(p.every(x=>x.cropId===null&&x.plantedAt===null&&!x.watered)).toBe(true);});
 it("matches reference base seed costs, fixed shop values, grow times and unlock levels",()=>{const expected={"sunflower":[0.01,0.02,78,1],"potato":[0.1,0.14,390,1],"rhubarb":[0.15,0.24,780,1],"pumpkin":[0.2,0.4,2340,2],"zucchini":[0.2,0.4,2340,2],"carrot":[0.5,0.8,4680,2],"yam":[0.5,0.8,4680,2],"cabbage":[1,1.5,9360,3],"broccoli":[1,1.5,9360,3],"soybean":[1.5,2.3,14040,3],"beetroot":[2,2.8,18720,3],"pepper":[2,3,18720,3],"cauliflower":[3,4.25,37440,4],"parsnip":[5,6.5,56160,4],"eggplant":[6,8,74880,5],"corn":[7,9,93600,5],"onion":[7,10,93600,5],"radish":[7,9.5,112320,5],"wheat":[5,7,112320,5],"turnip":[5,8,112320,6],"kale":[7,10,168480,7],"artichoke":[7,12,168480,8],"barley":[10,12,224640,14]};for(const [id,v] of Object.entries(expected)){const c=CROPS.find(x=>x.id===id)!;expect([c.seedCost,c.sellPrice,c.growSeconds,c.unlockLevel]).toEqual(v);}});
 it("matches server harvest XP: carrot gives 2 XP and other field crops give 1 XP",()=>{for(const crop of CROPS)expect(crop.xp,crop.id).toBe(crop.id==="carrot"?2:1);});
 it("keeps six repeat-harvest fruits in the dedicated Fruit Patch catalogue",()=>{expect(FRUITS.map(f=>f.id)).toEqual(["tomato","lemon","blueberry","orange","apple","banana"]);for(const fruit of FRUITS){expect(fruit.firstHarvestSeconds).toBe(4680);expect(fruit.replenishSeconds).toBe(4680);expect(fruit.harvestsPerPlant).toEqual([3,5]);expect(fruit.seedCost).toBeGreaterThan(0);expect(fruit.sellPrice).toBeGreaterThan(0);}});
 it("enforces each of the 23 independent growth timers",()=>{const plantedAt=1_000_000;for(const c of CROPS){const p={cropId:c.id,plantedAt,watered:true};expect(cropStage(p,plantedAt+c.growSeconds*1000-1)).toBe(2);expect(cropStage(p,plantedAt+c.growSeconds*1000)).toBe(3);expect(canHarvest(p,plantedAt+c.growSeconds*1000)).toBe(true);}});
 it("renders nine visual growth stages without changing server harvest eligibility",()=>{for(const crop of CROPS){const plantedAt=5_000_000;const plot={cropId:crop.id,plantedAt,watered:true};for(let stage=0;stage<8;stage++){const at=plantedAt+Math.floor(crop.growSeconds*1000*stage/8);expect(cropVisualStage(plot,at),crop.id+" stage "+stage).toBe(stage);}const readyAt=plantedAt+crop.growSeconds*1000;expect(cropVisualStage(plot,readyAt)).toBe(8);expect(cropStage(plot,readyAt)).toBe(3);expect(canHarvest(plot,readyAt)).toBe(true);}});
 it("clamps visual growth before planting and after maturity",()=>{
  const plantedAt=7_000_000;
  const plot={cropId:"sunflower" as const,plantedAt,watered:false};
  expect(cropVisualStage(plot,plantedAt-60_000)).toBe(0);
  expect(cropVisualStage(plot,plantedAt+78_000_000)).toBe(8);
  expect(cropVisualStage({cropId:null,plantedAt:null,watered:false},plantedAt)).toBe(0);
 });
 it("requires watering and maturity",()=>{const t=2_000_000;const dry={cropId:"sunflower" as const,plantedAt:t,watered:false};expect(canHarvest(dry,t+78000)).toBe(false);expect(canHarvest({...dry,watered:true},t+77999)).toBe(false);expect(canHarvest({...dry,watered:true},t+78000)).toBe(true);});
});
