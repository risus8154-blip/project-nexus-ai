export type FarmCameraBounds = { x: number; y: number; width: number; height: number };

// Fit the complete island silhouette (including its surrounding water) rather than only the original crop-grid footprint.
export const FARM_WORLD_BOUNDS: FarmCameraBounds = { x: -500, y: -400, width: 1840, height: 1450 };
// Keep the bounds centre aligned with the island centre (420, 338). On portrait
// screens the viewport is taller than the world at fit-width zoom; centring the
// oversized camera against an arbitrary bounds midpoint pushes the island off-centre.
export const FARM_CAMERA_BOUNDS: FarmCameraBounds = { x: -550, y: -612, width: 2200, height: 1900 };

export const MIN_FARM_ZOOM = 0.18;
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
