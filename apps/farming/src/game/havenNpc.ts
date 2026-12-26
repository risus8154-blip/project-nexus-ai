export type HavenNpcId = "mira" | "tovan";
export type HavenNpcProfile = {
  id: HavenNpcId;
  name: string;
  role: string;
  position: { x: number; z: number };
  greeting: string;
  topics: { label: string; response: string }[];
  storyArc: { title: string; summary: string };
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
    storyArc: { title: "Pages Without a Past", summary: "Recover the missing field-journal pages and discover why Mira remembers a place she has never visited." },
  },
  {
    id: "tovan",
    name: "Tovan",
    role: "Havenstead blacksmith",
    position: { x: 4.7, z: -3.7 },
    greeting: "Mind the sparks, traveller. I'm Tovan. The forge has gone cold more often than it should, and the old harbour bell has a crack that no ordinary hammer can mend.",
    topics: [
      { label: "Ask about the forge", response: "This forge belonged to my mother. She taught me to listen to metal before striking it. Lately, the iron rings with a strange hollow note. Something beneath the island is disturbing the old ward-stones." },
      { label: "Ask for a commission", response: "I need a piece of sound ironwood charcoal and a clean shard from the broken harbour bell. Bring them when the commission board is active. This is a story lead only in the current prototype; no items or rewards have been granted." },
      { label: "Ask about his past", response: "My mother forged the first ward nails for Havenstead. She vanished while repairing the eastern seal. I kept her hammer, but I have never found the courage to finish her last commission." },
    ],
    storyArc: { title: "The Last Commission", summary: "Learn why Tovan's mother disappeared, investigate the damaged harbour bell and uncover the forge's connection to the eastern ward." },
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
