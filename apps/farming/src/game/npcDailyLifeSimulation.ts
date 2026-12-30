import type {
  NpcLifeGoal,
  NpcNeeds,
  NpcRuntimeState,
  NpcSchedule,
  NpcScheduleBlock,
} from "./npcPopulationContracts";

export interface NpcDailyLifeRates {
  energyPerMinuteResting: number;
  energyPerMinuteActive: number;
  hungerPerMinute: number;
  socialPerMinuteAlone: number;
  socialPerMinuteSocial: number;
  safetyRecoveryPerMinute: number;
}

export const DEFAULT_NPC_DAILY_LIFE_RATES: NpcDailyLifeRates = {
  energyPerMinuteResting: 0.0018,
  energyPerMinuteActive: 0.0009,
  hungerPerMinute: 0.0012,
  socialPerMinuteAlone: 0.0007,
  socialPerMinuteSocial: 0.0015,
  safetyRecoveryPerMinute: 0.001,
};

export interface NpcDailyLifeStep {
  runtime: NpcRuntimeState;
  activeScheduleBlock?: NpcScheduleBlock;
  completedGoalIds: string[];
  warnings: string[];
}

function clamp(value: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, value));
}

function validateNeeds(needs: NpcNeeds): void {
  for (const key of ["energy", "hunger", "social", "safety", "health"] as const) {
    if (!Number.isFinite(needs[key]) || needs[key] < 0 || needs[key] > 1) {
      throw new Error(`NPC need ${key} must be normalized between 0 and 1`);
    }
  }
  if (!Number.isSafeInteger(needs.lastUpdatedWorldTick) || needs.lastUpdatedWorldTick < 0) {
    throw new Error("Invalid NPC needs timestamp");
  }
}

function activeBlockAt(schedule: NpcSchedule, minuteOfDay: number): NpcScheduleBlock | undefined {
  return schedule.blocks
    .filter((block) => block.startMinute <= minuteOfDay && minuteOfDay < block.endMinute)
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))[0];
}

function chooseGoal(goals: readonly NpcLifeGoal[]): NpcLifeGoal | undefined {
  return goals
    .filter((goal) => goal.status === "active")
    .sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id))[0];
}

/**
 * Advances one NPC's needs and coarse schedule state by elapsed world minutes.
 * The caller supplies a trusted clock and persists the returned checkpoint.
 */
export function advanceNpcDailyLife(
  runtime: NpcRuntimeState,
  schedule: NpcSchedule,
  goals: readonly NpcLifeGoal[],
  input: {
    fromWorldTick: number;
    toWorldTick: number;
    ticksPerMinute: number;
    minuteOfDayAtToTick: number;
    isInSocialCompany?: boolean;
    isInDanger?: boolean;
    rates?: NpcDailyLifeRates;
  },
): NpcDailyLifeStep {
  if (![input.fromWorldTick, input.toWorldTick, input.ticksPerMinute, input.minuteOfDayAtToTick]
    .every(Number.isSafeInteger) || input.fromWorldTick < 0 || input.toWorldTick < input.fromWorldTick ||
      input.ticksPerMinute < 1 || input.minuteOfDayAtToTick < 0 || input.minuteOfDayAtToTick >= 1440) {
    throw new Error("Invalid NPC daily-life clock input");
  }
  validateNeeds(runtime.needs);
  if (runtime.npcId !== schedule.npcId) throw new Error("NPC runtime and schedule identity mismatch");
  if (input.fromWorldTick < runtime.lastSimulatedWorldTick) {
    throw new Error("NPC simulation cannot move backwards");
  }

  const elapsedMinutes = Math.floor((input.toWorldTick - input.fromWorldTick) / input.ticksPerMinute);
  const block = activeBlockAt(schedule, input.minuteOfDayAtToTick);
  const rates = input.rates ?? DEFAULT_NPC_DAILY_LIFE_RATES;
  const resting = block?.activityId === "rest" || block?.activityId === "home";
  const social = block?.activityId === "community" || input.isInSocialCompany === true;
  const inDanger = input.isInDanger === true;

  const needs: NpcNeeds = {
    energy: clamp(runtime.needs.energy + elapsedMinutes * (resting ? rates.energyPerMinuteResting : -rates.energyPerMinuteActive)),
    hunger: clamp(runtime.needs.hunger - elapsedMinutes * rates.hungerPerMinute),
    social: clamp(runtime.needs.social + elapsedMinutes * (social ? rates.socialPerMinuteSocial : -rates.socialPerMinuteAlone)),
    safety: clamp(runtime.needs.safety + elapsedMinutes * (inDanger ? -0.01 : rates.safetyRecoveryPerMinute)),
    health: clamp(runtime.needs.health - (runtime.needs.hunger < 0.1 || runtime.needs.energy < 0.08 ? elapsedMinutes * 0.0005 : 0)),
    lastUpdatedWorldTick: input.toWorldTick,
  };

  const goal = chooseGoal(goals);
  const warnings: string[] = [];
  if (needs.hunger < 0.2) warnings.push("needs_food");
  if (needs.energy < 0.2) warnings.push("needs_rest");
  if (needs.social < 0.15) warnings.push("needs_social_contact");
  if (needs.safety < 0.2) warnings.push("feels_unsafe");

  const nextRuntime: NpcRuntimeState = {
    ...runtime,
    location: block ? {
      ...runtime.location,
      activityId: block.activityId,
      locationId: block.locationId,
    } : runtime.location,
    needs,
    currentGoalId: goal?.id ?? runtime.currentGoalId,
    lastSimulatedWorldTick: input.toWorldTick,
    checkpointVersion: runtime.checkpointVersion + 1,
  };

  return {
    runtime: nextRuntime,
    activeScheduleBlock: block,
    completedGoalIds: goals.filter((item) => item.status === "completed").map((item) => item.id),
    warnings,
  };
}

/** Deterministic coarse catch-up for distant NPCs; never simulates visual actors. */
export function calculateNpcCatchUpWindows(
  fromWorldTick: number,
  toWorldTick: number,
  maxWindowTicks: number,
): Array<{ fromWorldTick: number; toWorldTick: number }> {
  if (![fromWorldTick, toWorldTick, maxWindowTicks].every(Number.isSafeInteger) ||
      fromWorldTick < 0 || toWorldTick < fromWorldTick || maxWindowTicks < 1) {
    throw new Error("Invalid NPC catch-up window inputs");
  }
  const windows: Array<{ fromWorldTick: number; toWorldTick: number }> = [];
  let cursor = fromWorldTick;
  while (cursor < toWorldTick) {
    const next = Math.min(toWorldTick, cursor + maxWindowTicks);
    windows.push({ fromWorldTick: cursor, toWorldTick: next });
    cursor = next;
  }
  return windows;
}
