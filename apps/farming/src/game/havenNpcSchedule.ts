import type { HavenNpcId } from "./havenNpc";

export type NpcActivity = "checking_journal" | "helping_residents" | "studying_notes" | "resting" | "tending_forge" | "checking_bell" | "cooling_down";
export type NpcWaypoint = { x: number; z: number; activity: NpcActivity };

const SCHEDULES: Record<HavenNpcId, { until: number; waypoint: NpcWaypoint }[]> = {
  mira: [
    { until: 45, waypoint: { x: -4, z: -1.1, activity: "checking_journal" } },
    { until: 120, waypoint: { x: -1.2, z: 2.8, activity: "helping_residents" } },
    { until: 150, waypoint: { x: -2.4, z: -2.1, activity: "studying_notes" } },
    { until: 180, waypoint: { x: -4, z: -1.1, activity: "resting" } },
  ],
  tovan: [
    { until: 55, waypoint: { x: 4.7, z: -3.7, activity: "tending_forge" } },
    { until: 105, waypoint: { x: 2.6, z: -4.8, activity: "checking_bell" } },
    { until: 155, waypoint: { x: 4.7, z: -3.7, activity: "tending_forge" } },
    { until: 180, waypoint: { x: 3.6, z: -2.7, activity: "cooling_down" } },
  ],
};

/** Deterministic local prototype schedules; production schedules must be server-owned and persisted. */
export function getNpcSchedule(id: HavenNpcId, elapsedSeconds: number): NpcWaypoint {
  const safeTime = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const dayTime = safeTime % 180;
  const schedule = SCHEDULES[id];
  return schedule.find(entry => dayTime < entry.until)?.waypoint ?? schedule[0].waypoint;
}

/** Backward-compatible name used by the first Mira prototype. */
export function getMiraSchedule(elapsedSeconds: number): NpcWaypoint {
  return getNpcSchedule("mira", elapsedSeconds);
}

export function stepNpcTowards(
  position: { x: number; z: number },
  target: { x: number; z: number },
  deltaSeconds: number,
  speed = 0.72,
): { x: number; z: number; moving: boolean } {
  if (![position.x, position.z, target.x, target.z, deltaSeconds, speed].every(Number.isFinite) || deltaSeconds <= 0 || speed <= 0) {
    return { ...position, moving: false };
  }
  const dx = target.x - position.x;
  const dz = target.z - position.z;
  const distance = Math.hypot(dx, dz);
  const step = Math.min(distance, Math.min(deltaSeconds, 0.05) * speed);
  if (distance < 0.0001) return { ...position, moving: false };
  return { x: position.x + (dx / distance) * step, z: position.z + (dz / distance) * step, moving: true };
}
