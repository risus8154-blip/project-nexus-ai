export type CropId = "sunflower" | "wheat" | "potato" | "carrot" | "tomato";
export type FieldCropId = Exclude<CropId, "tomato">;
export interface CropDefinition {
  id: FieldCropId; name: string; seedCost: number; sellPrice: number; growSeconds: number;
  harvest: number; xp: number; unlockLevel: number; color: number;
}
export interface FruitDefinition {
  id: "tomato"; name: "Tomato"; seedCost: number; sellPrice: number;
  firstHarvestSeconds: number; unlockLevel: number; harvestsPerPlant: [3, 5]; color: number;
}
// Base values from the public reference data. NOVARA uses NOVARA Tokens only.
export const CROPS: CropDefinition[] = [
  { id: "sunflower", name: "Sunflower", seedCost: 0.01, sellPrice: 0.02, growSeconds: 60, harvest: 1, xp: 1, unlockLevel: 1, color: 0xf5c84b },
  { id: "potato", name: "Potato", seedCost: 0.10, sellPrice: 0.14, growSeconds: 5 * 60, harvest: 1, xp: 1, unlockLevel: 1, color: 0xc99a61 },
  { id: "carrot", name: "Carrot", seedCost: 0.50, sellPrice: 0.80, growSeconds: 60 * 60, harvest: 1, xp: 1, unlockLevel: 2, color: 0xf28b3c },
  { id: "wheat", name: "Wheat", seedCost: 5.00, sellPrice: 7.00, growSeconds: 24 * 60 * 60, harvest: 1, xp: 1, unlockLevel: 5, color: 0xe8c66a }
];
// Fruit Patch catalogue is separate: these are not ordinary field plots.
// Repeat harvest timing/counts are activated with the Fruit Patch backend/UI phase.
export const FRUITS: FruitDefinition[] = [
  { id: "tomato", name: "Tomato", seedCost: 5, sellPrice: 2, firstHarvestSeconds: 2 * 60 * 60, unlockLevel: 13, harvestsPerPlant: [3, 5], color: 0xe65b4f }
];
export interface PlotState { cropId: FieldCropId | null; plantedAt: number | null; watered: boolean; }
export const emptyPlots = (): PlotState[] => Array.from({ length: 16 }, () => ({ cropId: null, plantedAt: null, watered: false }));
export function cropStage(plot: PlotState, now = Date.now()): 0 | 1 | 2 | 3 {
  if (!plot.cropId || !plot.plantedAt) return 0;
  const crop = CROPS.find((item) => item.id === plot.cropId)!;
  const progress = Math.min(1, Math.max(0, (now - plot.plantedAt) / (crop.growSeconds * 1000)));
  return progress >= 1 ? 3 : progress >= 0.66 ? 2 : progress >= 0.28 ? 1 : 0;
}
export function canHarvest(plot: PlotState, now = Date.now()): boolean {
  return Boolean(plot.cropId && plot.watered && cropStage(plot, now) === 3);
}
