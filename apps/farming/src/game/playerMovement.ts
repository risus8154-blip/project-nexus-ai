export type PlayerMovementInput = {
  forward?: boolean;
  backward?: boolean;
  left?: boolean;
  right?: boolean;
};

export type PlayerMovementState = {
  x: number;
  z: number;
  yaw: number;
};

export type PlayerMovementResult = PlayerMovementState & {
  moving: boolean;
};

/**
 * Deterministic local movement step for the 3D exploration prototype.
 * This is presentation/client movement only; online movement must be validated
 * by an authoritative world server before it can affect shared player state.
 */
export function stepPlayerMovement(
  state: PlayerMovementState,
  input: PlayerMovementInput,
  deltaSeconds: number,
  cameraAzimuth: number,
  speed = 3.2,
  worldRadius = 8.5,
): PlayerMovementResult {
  const forward = Number(input.forward === true) - Number(input.backward === true);
  const strafe = Number(input.right === true) - Number(input.left === true);
  const magnitude = Math.hypot(forward, strafe);
  if (!magnitude || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
    return { ...state, moving: false };
  }

  const normalizedForward = forward / Math.max(1, magnitude);
  const normalizedStrafe = strafe / Math.max(1, magnitude);
  const dx = -Math.sin(cameraAzimuth) * normalizedForward + Math.cos(cameraAzimuth) * normalizedStrafe;
  const dz = -Math.cos(cameraAzimuth) * normalizedForward - Math.sin(cameraAzimuth) * normalizedStrafe;
  const step = Math.min(deltaSeconds, 0.05) * Math.max(0, speed);
  const nextX = state.x + dx * step;
  const nextZ = state.z + dz * step;
  const distance = Math.hypot(nextX, nextZ);
  const boundedScale = distance > worldRadius ? worldRadius / distance : 1;

  return {
    x: nextX * boundedScale,
    z: nextZ * boundedScale,
    yaw: Math.atan2(dx, dz),
    moving: true,
  };
}
