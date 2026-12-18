export type FarmCameraBounds = { x: number; y: number; width: number; height: number };

export const FARM_WORLD_BOUNDS: FarmCameraBounds = { x: 0, y: 0, width: 560, height: 528 };
export const FARM_CAMERA_BOUNDS: FarmCameraBounds = { x: -420, y: -350, width: 1540, height: 1400 };

export const MIN_FARM_ZOOM = 0.55;
export const MAX_FARM_ZOOM = 2.2;

export function clampFarmZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_FARM_ZOOM, Math.max(MIN_FARM_ZOOM, value));
}

export function clampFarmCameraScroll(
  scrollX: number,
  scrollY: number,
  viewportWidth: number,
  viewportHeight: number,
  zoom: number,
  bounds: FarmCameraBounds = FARM_CAMERA_BOUNDS
): { scrollX: number; scrollY: number } {
  const safeZoom = clampFarmZoom(zoom);
  const visibleWidth = Math.max(1, viewportWidth) / safeZoom;
  const visibleHeight = Math.max(1, viewportHeight) / safeZoom;
  const maxX = bounds.x + bounds.width - visibleWidth;
  const maxY = bounds.y + bounds.height - visibleHeight;

  const nextX = maxX < bounds.x
    ? bounds.x + (bounds.width - visibleWidth) / 2
    : Math.min(maxX, Math.max(bounds.x, scrollX));
  const nextY = maxY < bounds.y
    ? bounds.y + (bounds.height - visibleHeight) / 2
    : Math.min(maxY, Math.max(bounds.y, scrollY));

  return { scrollX: nextX, scrollY: nextY };
}

export function farmCameraScrollAfterZoom(
  scrollX: number,
  scrollY: number,
  anchorX: number,
  anchorY: number,
  currentZoom: number,
  nextZoom: number,
  viewportWidth: number,
  viewportHeight: number,
  bounds: FarmCameraBounds = FARM_CAMERA_BOUNDS
): { scrollX: number; scrollY: number } {
  const fromZoom = clampFarmZoom(currentZoom);
  const toZoom = clampFarmZoom(nextZoom);
  const worldAnchorX = scrollX + anchorX / fromZoom;
  const worldAnchorY = scrollY + anchorY / fromZoom;

  return clampFarmCameraScroll(
    worldAnchorX - anchorX / toZoom,
    worldAnchorY - anchorY / toZoom,
    viewportWidth,
    viewportHeight,
    toZoom,
    bounds
  );
}
