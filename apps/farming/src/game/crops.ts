export type CropId = "sunflower" | "wheat" | "potato" | "carrot" | "tomato";
export interface CropDefinition {
  id: CropId; name: string; seedCost: number; growSeconds: number; harvest: number; xp: number; color: number;
}
export const CROP_GROW_SECONDS = 24; // Every crop and future harvestable uses the same sunflower-length growth cycle.
export const CROPS: CropDefinition[] = [
  { id: "sunflower", name: "Sunflower", seedCost: 3, growSeconds: CROP_GROW_SECONDS, harvest: 2, xp: 8, color: 0xf5c84b },
  { id: "wheat", name: "Wheat", seedCost: 2, growSeconds: CROP_GROW_SECONDS, harvest: 3, xp: 5, color: 0xe8c66a },
  { id: "potato", name: "Potato", seedCost: 2, growSeconds: CROP_GROW_SECONDS, harvest: 2, xp: 7, color: 0xc99a61 },
  { id: "carrot", name: "Carrot", seedCost: 4, growSeconds: CROP_GROW_SECONDS, harvest: 2, xp: 9, color: 0xf28b3c },
  { id: "tomato", name: "Tomato", seedCost: 5, growSeconds: CROP_GROW_SECONDS, harvest: 3, xp: 11, color: 0xe65b4f }
];
export interface PlotState { cropId: CropId | null; plantedAt: number | null; watered: boolean; }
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
