export type FieldCropId =
  | "sunflower" | "potato" | "rhubarb" | "pumpkin" | "zucchini" | "carrot"
  | "cabbage" | "beetroot" | "cauliflower" | "parsnip" | "radish" | "wheat";
export type CropId = FieldCropId | "tomato";
export interface CropDefinition {
  id: FieldCropId; name: string; emoji: string; seedCost: number; sellPrice: number;
  growSeconds: number; harvest: number; xp: number; unlockLevel: number; color: number;
}
export interface FruitDefinition {
  id: "tomato"; name: "Tomato"; seedCost: number; sellPrice: number;
  firstHarvestSeconds: number; replenishSeconds: number; unlockLevel: number;
  harvestsPerPlant: [3, 5]; color: number;
}
// Reference-style early crop progression. All prices are NOVARA Tokens.
export const CROPS: CropDefinition[] = [
  { id:"sunflower",name:"Sunflower",emoji:"🌻",seedCost:0.01,sellPrice:0.02,growSeconds:60,harvest:1,xp:1,unlockLevel:1,color:0xf5c84b },
  { id:"potato",name:"Potato",emoji:"🥔",seedCost:0.10,sellPrice:0.14,growSeconds:5*60,harvest:1,xp:1,unlockLevel:1,color:0xc99a61 },
  { id:"rhubarb",name:"Rhubarb",emoji:"🌱",seedCost:0.15,sellPrice:0.24,growSeconds:10*60,harvest:1,xp:1,unlockLevel:1,color:0x9c526b },
  { id:"pumpkin",name:"Pumpkin",emoji:"🎃",seedCost:0.20,sellPrice:0.40,growSeconds:30*60,harvest:1,xp:1,unlockLevel:2,color:0xef923e },
  { id:"zucchini",name:"Zucchini",emoji:"🥒",seedCost:0.20,sellPrice:0.40,growSeconds:30*60,harvest:1,xp:1,unlockLevel:2,color:0x72a65c },
  { id:"carrot",name:"Carrot",emoji:"🥕",seedCost:0.50,sellPrice:0.80,growSeconds:60*60,harvest:1,xp:2,unlockLevel:2,color:0xf28b3c },
  { id:"cabbage",name:"Cabbage",emoji:"🥬",seedCost:1.00,sellPrice:1.50,growSeconds:2*60*60,harvest:1,xp:1,unlockLevel:3,color:0x70a65a },
  { id:"beetroot",name:"Beetroot",emoji:"🫜",seedCost:2.00,sellPrice:2.80,growSeconds:4*60*60,harvest:1,xp:1,unlockLevel:4,color:0x9b4b75 },
  { id:"cauliflower",name:"Cauliflower",emoji:"🥦",seedCost:3.00,sellPrice:4.25,growSeconds:8*60*60,harvest:1,xp:1,unlockLevel:4,color:0xe4dfc8 },
  { id:"parsnip",name:"Parsnip",emoji:"🌿",seedCost:5.00,sellPrice:6.50,growSeconds:12*60*60,harvest:1,xp:1,unlockLevel:5,color:0xc7b58a },
  { id:"radish",name:"Radish",emoji:"🌶️",seedCost:7.00,sellPrice:9.50,growSeconds:24*60*60,harvest:1,xp:1,unlockLevel:5,color:0xd76c72 },
  { id:"wheat",name:"Wheat",emoji:"🌾",seedCost:5.00,sellPrice:7.00,growSeconds:24*60*60,harvest:1,xp:1,unlockLevel:5,color:0xe8c66a }
];
// Tomato is a Fruit Patch crop, not a standard field-plot crop.
export const FRUITS: FruitDefinition[] = [
  { id:"tomato",name:"Tomato",seedCost:5,sellPrice:2,firstHarvestSeconds:2*60*60,replenishSeconds:2*60*60,unlockLevel:13,harvestsPerPlant:[3,5],color:0xe65b4f }
];
export interface PlotState { cropId: FieldCropId | null; plantedAt: number | null; watered: boolean; }
export const emptyPlots = (): PlotState[] => Array.from({length:16},()=>({cropId:null,plantedAt:null,watered:false}));
export function cropStage(plot:PlotState,now=Date.now()):0|1|2|3 {
  if(!plot.cropId||!plot.plantedAt)return 0;
  const crop=CROPS.find(item=>item.id===plot.cropId)!;
  const progress=Math.min(1,Math.max(0,(now-plot.plantedAt)/(crop.growSeconds*1000)));
  return progress>=1?3:progress>=0.66?2:progress>=0.28?1:0;
}
export function canHarvest(plot:PlotState,now=Date.now()):boolean {
  return Boolean(plot.cropId&&plot.watered&&cropStage(plot,now)===3);
}
