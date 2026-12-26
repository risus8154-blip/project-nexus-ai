export type HavenNpcId = "mira";
export type HavenNpcProfile = {
  id: HavenNpcId;
  name: string;
  role: string;
  position: { x: number; z: number };
  greeting: string;
  topics: { label: string; response: string }[];
};

export const HAVEN_NPCS: HavenNpcProfile[] = [
  {
    id: "mira",
    name: "Mira",
    role: "Field guide",
    position: { x: -4, z: -1.1 },
    greeting: "You made it back to Havenstead. The island feels familiar… but some of my memories do not. I keep finding pages from a field journal I cannot remember writing.",
    topics: [
      { label: "Ask about the journal", response: "The pages mention the old shrine and a warden's seal. I cannot tell you what happened yet. We should look for the missing pages before drawing conclusions." },
      { label: "Ask about the island", response: "Haven Island is small compared with the realms beyond the sea. The coast, the old shrine and the forest paths each hold clues. Take your time and learn the paths safely." },
    ],
  },
];

export function isNpcInInteractionRange(
  player: { x: number; z: number },
  npc: { x: number; z: number },
  range = 3.2,
): boolean {
  if (![player.x, player.z, npc.x, npc.z, range].every(Number.isFinite) || range < 0) return false;
  return Math.hypot(player.x - npc.x, player.z - npc.z) <= range;
}

export function getNpcTopic(profile: HavenNpcProfile, topicIndex: number): string {
  return profile.topics[topicIndex]?.response ?? "I am not sure. I would rather admit that than tell you a story that may not be true.";
}
