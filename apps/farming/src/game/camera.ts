export type FarmCameraBounds = { x: number; y: number; width: number; height: number };

// Fit the complete island silhouette (including its surrounding water) rather than only the original crop-grid footprint.
export const FARM_WORLD_BOUNDS: FarmCameraBounds = { x: -500, y: -400, width: 1840, height: 1450 };
// Keep the bounds centre aligned with the island centre (420, 338). The taller
// portrait-safe bounds retain the full southern exploration range as well.
export const FARM_CAMERA_BOUNDS: FarmCameraBounds = { x: -550, y: -774, width: 2200, height: 2224 };

export const MIN_FARM_ZOOM = 0.18;
export const MAX_FARM_ZOOM = 2.2;

export function clampFarmZoom(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.min(MAX_FARM_ZOOM, Math.max(MIN_FARM_ZOOM, value));
}

// Phaser Camera.setScroll() is expressed relative to the viewport's unscaled
// pixel origin. With the default 0.5 camera origin, worldView starts at
// scroll - viewport * (1 / zoom - 1) / 2. Clamp that rendered worldView,
// not the raw scroll values, or portrait screens drift away from the island.
function cameraWorldOffset(viewportSize: number, zoom: number): number {
  return Math.max(1, viewportSize) * (1 / zoom - 1) / 2;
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
  const width = Math.max(1, viewportWidth);
  const height = Math.max(1, viewportHeight);
  const visibleWidth = width / safeZoom;
  const visibleHeight = height / safeZoom;
  const offsetX = cameraWorldOffset(width, safeZoom);
  const offsetY = cameraWorldOffset(height, safeZoom);
  const minX = bounds.x + offsetX;
  const minY = bounds.y + offsetY;
  const maxX = bounds.x + bounds.width - visibleWidth + offsetX;
  const maxY = bounds.y + bounds.height - visibleHeight + offsetY;

  const nextX = maxX < minX
    ? bounds.x + bounds.width / 2 - width / 2
    : Math.min(maxX, Math.max(minX, scrollX));
  const nextY = maxY < minY
    ? bounds.y + bounds.height / 2 - height / 2
    : Math.min(maxY, Math.max(minY, scrollY));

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
  const originX = Math.max(1, viewportWidth) / 2;
  const originY = Math.max(1, viewportHeight) / 2;
  const worldAnchorX = scrollX + (anchorX - originX) / fromZoom + originX;
  const worldAnchorY = scrollY + (anchorY - originY) / fromZoom + originY;

  return clampFarmCameraScroll(
    worldAnchorX - (anchorX - originX) / toZoom - originX,
    worldAnchorY - (anchorY - originY) / toZoom - originY,
    viewportWidth,
    viewportHeight,
    toZoom,
    bounds
  );
}

export function farmCameraScrollForCenter(
  centerX: number,
  centerY: number,
  viewportWidth: number,
  viewportHeight: number,
  zoom: number,
  bounds: FarmCameraBounds = FARM_CAMERA_BOUNDS
): { scrollX: number; scrollY: number } {
  const width = Math.max(1, viewportWidth);
  const height = Math.max(1, viewportHeight);
  const safeZoom = clampFarmZoom(zoom);
  return clampFarmCameraScroll(
    centerX - width / 2,
    centerY - height / 2,
    width,
    height,
    safeZoom,
    bounds
  );
}
