import type {
  NpcActionIntent,
  NpcDialogueContext,
  NpcKnowledgeFact,
  NpcMemory,
  NpcRelationship,
} from "./npcPopulationContracts";

export interface NpcConversationTurn {
  id: string;
  speaker: "player" | "npc";
  text: string;
  worldTick: number;
  sourceFactIds: string[];
  proposedIntentIds: string[];
}

export interface NpcConversationPolicy {
  maxPlayerTextLength: number;
  maxNpcReplyLength: number;
  maxFacts: number;
  maxMemories: number;
  maxTurns: number;
}

export const DEFAULT_NPC_CONVERSATION_POLICY: NpcConversationPolicy = {
  maxPlayerTextLength: 600,
  maxNpcReplyLength: 800,
  maxFacts: 12,
  maxMemories: 8,
  maxTurns: 40,
};

export interface NpcConversationInput {
  context: NpcDialogueContext;
  playerText: string;
  facts: readonly NpcKnowledgeFact[];
  memories: readonly NpcMemory[];
  relationships: readonly NpcRelationship[];
  allowedIntents: readonly NpcActionIntent[];
  history: readonly NpcConversationTurn[];
  policy?: NpcConversationPolicy;
}

export interface NpcConversationOutput {
  npcText: string;
  selectedFactIds: string[];
  selectedMemoryIds: string[];
  permittedIntentIds: string[];
  relationshipTone: "warm" | "neutral" | "guarded" | "afraid";
  nextHistory: NpcConversationTurn[];
  requiresAuthoredOrModelResponse: boolean;
}

function normalize(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/**
 * Builds a privacy-filtered dialogue packet. This deliberately does not invent
 * lore or execute actions; a dialogue renderer/model may phrase the reply from
 * these bounded facts, while the server validates every proposed action later.
 */
export function prepareNpcConversation(input: NpcConversationInput): NpcConversationOutput {
  const policy = input.policy ?? DEFAULT_NPC_CONVERSATION_POLICY;
  const playerText = normalize(input.playerText);
  if (!playerText || playerText.length > policy.maxPlayerTextLength) {
    throw new Error("NPC conversation text is empty or exceeds the allowed length");
  }
  if (!input.context.npcId || !input.context.playerId ||
      !Number.isSafeInteger(input.context.worldTick) || input.context.worldTick < 0) {
    throw new Error("NPC dialogue context is invalid");
  }

  const permitted = new Set(input.context.permittedIntentIds);
  const allowedIntents = input.allowedIntents.filter((intent) => permitted.has(intentKey(intent)));
  const facts = input.facts
    .filter((fact) => fact.subjectId === input.context.npcId || fact.subjectId === input.context.currentLocationId)
    .filter((fact) => fact.learnedAtWorldTick <= input.context.worldTick)
    .filter((fact) => fact.expiresAtWorldTick === undefined || fact.expiresAtWorldTick >= input.context.worldTick)
    .sort((a, b) => b.learnedAtWorldTick - a.learnedAtWorldTick || a.factId.localeCompare(b.factId))
    .slice(0, policy.maxFacts);
  const memories = input.memories
    .filter((memory) => memory.ownerNpcId === input.context.npcId)
    .filter((memory) => memory.visibility !== "private" || memory.ownerNpcId === input.context.npcId)
    .sort((a, b) => b.emotionalWeight - a.emotionalWeight || b.occurredAtWorldTick - a.occurredAtWorldTick)
    .slice(0, policy.maxMemories);

  const relationship = input.relationships.find((item) =>
    item.fromNpcId === input.context.npcId && item.toNpcId === input.context.playerId,
  );
  const relationshipTone = !relationship ? "neutral"
    : relationship.fear > 0.8 ? "afraid"
      : relationship.trust < 0.25 ? "guarded"
        : relationship.affection > 0.7 && relationship.trust > 0.6 ? "warm" : "neutral";

  const npcText = facts.length
    ? "I can speak about what I know, but I won't pretend to know things I haven't learned."
    : "I don't know enough about that yet. Tell me a little more, or ask me about my work and this place.";
  const nextHistory = [
    ...input.history,
    {
      id: `player:${input.context.npcId}:${input.context.worldTick}:${input.history.length}`,
      speaker: "player" as const,
      text: playerText,
      worldTick: input.context.worldTick,
      sourceFactIds: [],
      proposedIntentIds: [],
    },
    {
      id: `npc:${input.context.npcId}:${input.context.worldTick}:${input.history.length}`,
      speaker: "npc" as const,
      text: npcText.slice(0, policy.maxNpcReplyLength),
      worldTick: input.context.worldTick,
      sourceFactIds: facts.map((fact) => fact.factId),
      proposedIntentIds: allowedIntents.map(intentKey),
    },
  ].slice(-policy.maxTurns);

  return {
    npcText,
    selectedFactIds: facts.map((fact) => fact.factId),
    selectedMemoryIds: memories.map((memory) => memory.id),
    permittedIntentIds: allowedIntents.map(intentKey),
    relationshipTone,
    nextHistory,
    requiresAuthoredOrModelResponse: true,
  };
}

export function intentKey(intent: NpcActionIntent): string {
  switch (intent.kind) {
    case "trade_quote": return `trade_quote:${intent.side}:${intent.itemId}`;
    case "accept_work_order": return `accept_work_order:${intent.workOrderId}`;
    case "submit_work_order": return `submit_work_order:${intent.workOrderId}`;
    case "start_quest": return `start_quest:${intent.questId}`;
    case "request_service": return `request_service:${intent.serviceId}`;
  }
}
