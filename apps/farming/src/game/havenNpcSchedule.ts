export type NpcActivity = "checking_journal" | "helping_residents" | "studying_notes" | "resting";
export type NpcWaypoint = { x: number; z: number; activity: NpcActivity };

const MIRA_SCHEDULE: { until: number; waypoint: NpcWaypoint }[] = [
  { until: 45, waypoint: { x: -4, z: -1.1, activity: "checking_journal" } },
  { until: 120, waypoint: { x: -1.2, z: 2.8, activity: "helping_residents" } },
  { until: 150, waypoint: { x: -2.4, z: -2.1, activity: "studying_notes" } },
  { until: 180, waypoint: { x: -4, z: -1.1, activity: "resting" } },
];

/** Deterministic local prototype schedule; production schedules must be server-owned and persisted. */
export function getMiraSchedule(elapsedSeconds: number): NpcWaypoint {
  const safeTime = Number.isFinite(elapsedSeconds) ? Math.max(0, elapsedSeconds) : 0;
  const dayTime = safeTime % 180;
  return (MIRA_SCHEDULE.find(entry => dayTime < entry.until) ?? MIRA_SCHEDULE[0]).waypoint;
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
