export type FieldCropId =
 | "sunflower"|"potato"|"rhubarb"|"pumpkin"|"zucchini"|"carrot"|"yam"
 | "cabbage"|"broccoli"|"soybean"|"beetroot"|"pepper"|"cauliflower"|"parsnip"
 | "eggplant"|"corn"|"onion"|"radish"|"wheat"|"turnip"|"kale"|"artichoke"|"barley";
export type CropId=FieldCropId|"tomato"|"lemon"|"blueberry"|"orange"|"apple"|"banana";
export interface CropDefinition {
 id:FieldCropId;name:string;iconKey:string;seedCost:number;sellPrice:number;growSeconds:number;
 harvest:number;xp:number;unlockLevel:number;color:number;
}
export interface FruitDefinition {
 id:"tomato"|"lemon"|"blueberry"|"orange"|"apple"|"banana";name:string;seedCost:number;sellPrice:number;firstHarvestSeconds:number;
 replenishSeconds:number;unlockLevel:number;harvestsPerPlant:[3,5];color:number;iconKey:string;
}
// Base crop catalogue values. NOVARA uses one currency: NOVARA Tokens.
export const CROPS:CropDefinition[]=[
 {id:"sunflower",name:"Sunflower",iconKey:"sunflower",seedCost:.01,sellPrice:.02,growSeconds:78,harvest:1,xp:1,unlockLevel:1,color:0xf5c84b},
 {id:"potato",name:"Potato",iconKey:"potato",seedCost:.1,sellPrice:.14,growSeconds:390,harvest:1,xp:1,unlockLevel:1,color:0xc99a61},
 {id:"rhubarb",name:"Rhubarb",iconKey:"rhubarb",seedCost:.15,sellPrice:.24,growSeconds:780,harvest:1,xp:1,unlockLevel:1,color:0x9c526b},
 {id:"pumpkin",name:"Pumpkin",iconKey:"pumpkin",seedCost:.2,sellPrice:.4,growSeconds:2340,harvest:1,xp:1,unlockLevel:2,color:0xef923e},
 {id:"zucchini",name:"Zucchini",iconKey:"zucchini",seedCost:.2,sellPrice:.4,growSeconds:2340,harvest:1,xp:1,unlockLevel:2,color:0x72a65c},
 {id:"carrot",name:"Carrot",iconKey:"carrot",seedCost:.5,sellPrice:.8,growSeconds:4680,harvest:1,xp:2,unlockLevel:2,color:0xf28b3c},
 {id:"yam",name:"Yam",iconKey:"yam",seedCost:.5,sellPrice:.8,growSeconds:4680,harvest:1,xp:1,unlockLevel:2,color:0x9b7658},
 {id:"cabbage",name:"Cabbage",iconKey:"cabbage",seedCost:1,sellPrice:1.5,growSeconds:9360,harvest:1,xp:1,unlockLevel:3,color:0x70a65a},
 {id:"broccoli",name:"Broccoli",iconKey:"broccoli",seedCost:1,sellPrice:1.5,growSeconds:9360,harvest:1,xp:1,unlockLevel:3,color:0x568c48},
 {id:"soybean",name:"Soybean",iconKey:"soybean",seedCost:1.5,sellPrice:2.3,growSeconds:14040,harvest:1,xp:1,unlockLevel:3,color:0x91a36a},
 {id:"beetroot",name:"Beetroot",iconKey:"beetroot",seedCost:2,sellPrice:2.8,growSeconds:18720,harvest:1,xp:1,unlockLevel:3,color:0x9b4b75},
 {id:"pepper",name:"Pepper",iconKey:"pepper",seedCost:2,sellPrice:3,growSeconds:18720,harvest:1,xp:1,unlockLevel:3,color:0x5c9b57},
 {id:"cauliflower",name:"Cauliflower",iconKey:"cauliflower",seedCost:3,sellPrice:4.25,growSeconds:37440,harvest:1,xp:1,unlockLevel:4,color:0xe4dfc8},
 {id:"parsnip",name:"Parsnip",iconKey:"parsnip",seedCost:5,sellPrice:6.5,growSeconds:56160,harvest:1,xp:1,unlockLevel:4,color:0xc7b58a},
 {id:"eggplant",name:"Eggplant",iconKey:"eggplant",seedCost:6,sellPrice:8,growSeconds:74880,harvest:1,xp:1,unlockLevel:5,color:0x77528e},
 {id:"corn",name:"Corn",iconKey:"corn",seedCost:7,sellPrice:9,growSeconds:93600,harvest:1,xp:1,unlockLevel:5,color:0xe6c34d},
 {id:"onion",name:"Onion",iconKey:"onion",seedCost:7,sellPrice:10,growSeconds:93600,harvest:1,xp:1,unlockLevel:5,color:0xb18ba9},
 {id:"radish",name:"Radish",iconKey:"radish",seedCost:7,sellPrice:9.5,growSeconds:112320,harvest:1,xp:1,unlockLevel:5,color:0xd76c72},
 {id:"wheat",name:"Wheat",iconKey:"wheat",seedCost:5,sellPrice:7,growSeconds:112320,harvest:1,xp:1,unlockLevel:5,color:0xe8c66a},
 {id:"turnip",name:"Turnip",iconKey:"turnip",seedCost:5,sellPrice:8,growSeconds:112320,harvest:1,xp:1,unlockLevel:6,color:0xb5a1c7},
 {id:"kale",name:"Kale",iconKey:"kale",seedCost:7,sellPrice:10,growSeconds:168480,harvest:1,xp:1,unlockLevel:7,color:0x467c50},
 {id:"artichoke",name:"Artichoke",iconKey:"artichoke",seedCost:7,sellPrice:12,growSeconds:168480,harvest:1,xp:1,unlockLevel:8,color:0x65966c},
 {id:"barley",name:"Barley",iconKey:"barley",seedCost:10,sellPrice:12,growSeconds:224640,harvest:1,xp:1,unlockLevel:14,color:0xd2b76b}
];
export const FRUITS:FruitDefinition[]=[
 {id:"tomato",name:"Tomato",iconKey:"tomato",seedCost:5,sellPrice:2,firstHarvestSeconds:4680,replenishSeconds:4680,unlockLevel:13,harvestsPerPlant:[3,5],color:0xe65b4f},
 {id:"lemon",name:"Lemon",iconKey:"lemon",seedCost:8,sellPrice:3.2,firstHarvestSeconds:4680,replenishSeconds:4680,unlockLevel:20,harvestsPerPlant:[3,5],color:0xe7c84c},
 {id:"blueberry",name:"Blueberry",iconKey:"blueberry",seedCost:10,sellPrice:4,firstHarvestSeconds:4680,replenishSeconds:4680,unlockLevel:25,harvestsPerPlant:[3,5],color:0x5369a8},
 {id:"orange",name:"Orange",iconKey:"orange",seedCost:12,sellPrice:4.8,firstHarvestSeconds:4680,replenishSeconds:4680,unlockLevel:30,harvestsPerPlant:[3,5],color:0xe88a35},
 {id:"apple",name:"Apple",iconKey:"apple",seedCost:15,sellPrice:6,firstHarvestSeconds:4680,replenishSeconds:4680,unlockLevel:35,harvestsPerPlant:[3,5],color:0xc9574e},
 {id:"banana",name:"Banana",iconKey:"banana",seedCost:18,sellPrice:7.2,firstHarvestSeconds:4680,replenishSeconds:4680,unlockLevel:40,harvestsPerPlant:[3,5],color:0xe4c34f}
];
export type FruitId=FruitDefinition["id"];
export interface PlotState{cropId:FieldCropId|null;plantedAt:number|null;watered:boolean;}
export const emptyPlots=():PlotState[]=>Array.from({length:16},()=>({cropId:null,plantedAt:null,watered:false}));
export function cropStage(plot:PlotState,now=Date.now()):0|1|2|3{
 if(!plot.cropId||!plot.plantedAt)return 0;
 const crop=CROPS.find(item=>item.id===plot.cropId)!;
 const progress=Math.min(1,Math.max(0,(now-plot.plantedAt)/(crop.growSeconds*1000)));
 return progress>=1?3:progress>=.66?2:progress>=.28?1:0;
}
export function canHarvest(plot:PlotState,now=Date.now()):boolean{return Boolean(plot.cropId&&plot.watered&&cropStage(plot,now)===3);}
export type CropVisualStage=0|1|2|3|4|5|6|7|8;
/** Nine purely visual growth beats; harvest eligibility still uses the four-stage server-compatible cropStage clock. */
export function cropVisualStage(plot:PlotState,now=Date.now()):CropVisualStage{
 if(!plot.cropId||!plot.plantedAt)return 0;
 const crop=CROPS.find(item=>item.id===plot.cropId);
 if(!crop)return 0;
 const progress=Math.min(1,Math.max(0,(now-plot.plantedAt)/(crop.growSeconds*1000)));
 if(progress>=1)return 8;
 return Math.min(7,Math.floor(progress*8)) as CropVisualStage;
}
