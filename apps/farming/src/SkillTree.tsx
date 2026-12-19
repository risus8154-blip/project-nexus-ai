import { FarmIcon } from "./FarmIcon";

type SkillNode = {
  id: string;
  name: string;
  level: number;
  detail: string;
  status: "live" | "roadmap";
};

type SkillBranch = {
  id: string;
  title: string;
  iconKey: string;
  description: string;
  nodes: SkillNode[];
};

const branches: SkillBranch[] = [
  {
    id: "cultivation", title: "Cultivation", iconKey: "seedling",
    description: "Field crops, seasonal planting and orchard care.",
    nodes: [
      { id: "seedling", name: "Seedling", level: 1, detail: "Sunflower, potato and rhubarb", status: "live" },
      { id: "seasonal", name: "Season Keeper", level: 3, detail: "Season-aware crop selection", status: "live" },
      { id: "orchard", name: "Orchard Keeper", level: 13, detail: "Unlock the Fruit Patch", status: "live" },
      { id: "greenhouse", name: "Greenhouse Expert", level: 25, detail: "Greenhouse crops and boosts", status: "roadmap" }
    ]
  },
  {
    id: "husbandry", title: "Animal Husbandry", iconKey: "cow",
    description: "Raise livestock, breed animals and improve farm buildings.",
    nodes: [
      { id: "poultry", name: "Poultry Keeper", level: 1, detail: "Raise chickens and collect eggs", status: "live" },
      { id: "flock", name: "Flock Tender", level: 7, detail: "Unlock sheep and wool", status: "live" },
      { id: "dairy", name: "Dairy Farmer", level: 10, detail: "Unlock cows and milk", status: "live" },
      { id: "breeder", name: "Animal Breeder", level: 12, detail: "Breed mature livestock", status: "live" }
    ]
  },
  {
    id: "crafting", title: "Foraging & Crafting", iconKey: "axe",
    description: "Gather materials, maintain tools and craft useful goods.",
    nodes: [
      { id: "woodcraft", name: "Woodcutter", level: 1, detail: "Axe and wood gathering", status: "live" },
      { id: "stonework", name: "Stoneworker", level: 2, detail: "Pickaxe and stone gathering", status: "live" },
      { id: "fiberwork", name: "Fiber Gatherer", level: 3, detail: "Sickle and fiber gathering", status: "live" },
      { id: "crate", name: "Master Crafter", level: 10, detail: "Craft sturdy crates", status: "live" }
    ]
  },
  {
    id: "exploration", title: "Exploration", iconKey: "pin",
    description: "Discover new places and learn specialist activities.",
    nodes: [
      { id: "pier", name: "Pier Visitor", level: 1, detail: "Fishing timing practice", status: "live" },
      { id: "angler", name: "Angler", level: 8, detail: "Fish, bait and rod progression", status: "roadmap" },
      { id: "highlands", name: "Highland Scout", level: 15, detail: "A second explorable region", status: "roadmap" },
      { id: "world", name: "World Explorer", level: 25, detail: "Additional regions and expeditions", status: "roadmap" }
    ]
  }
];

export function getSkillNodeState(xpLevel: number, node: SkillNode): "locked" | "unlocked" | "roadmap" {
  if (node.status === "roadmap") return "roadmap";
  return xpLevel >= node.level ? "unlocked" : "locked";
}

export function SkillTree({ xpLevel }: { xpLevel: number }) {
  const safeLevel = Number.isFinite(xpLevel) ? Math.max(1, Math.floor(xpLevel)) : 1;
  return <section className="skill-tree-panel" id="skill-tree" aria-labelledby="skill-tree-title">
    <div className="skill-tree-heading">
      <div><span className="eyebrow">XP-BASED PROGRESSION</span><h2 id="skill-tree-title">Farmer Skill Tree</h2><p>Your server-earned XP level reveals the milestones already available in NOVARA.</p></div>
      <span className="skill-tree-emblem" aria-hidden="true"><FarmIcon name="milestone" aria-hidden="true"/></span>
    </div>
    <div className="skill-tree-level"><span>Current farmer level</span><b>Level {safeLevel}</b></div>
    <div className="skill-tree-grid">
      {branches.map(branch => <section className="skill-branch" key={branch.id} aria-labelledby={`skill-${branch.id}`}>
        <div className="skill-branch-title"><span aria-hidden="true"><FarmIcon name={branch.iconKey} aria-hidden="true"/></span><div><h3 id={`skill-${branch.id}`}>{branch.title}</h3><p>{branch.description}</p></div></div>
        <ol className="skill-node-list">
          {branch.nodes.map(node => {
            const state = getSkillNodeState(safeLevel, node);
            return <li className={`skill-node skill-node--${state}`} key={node.id}>
              <span className="skill-node-marker" aria-hidden="true"><FarmIcon name={state==="unlocked"?"check":state==="roadmap"?"milestone":"lock"} aria-hidden="true"/></span>
              <div><b>{node.name}</b><small>XP Level {node.level} · {node.detail}</small></div>
              <span className="skill-node-state">{state === "unlocked" ? "AVAILABLE" : state === "roadmap" ? "ROADMAP" : "LOCKED"}</span>
            </li>;
          })}
        </ol>
      </section>)}
    </div>
    <p className="skill-tree-note">This is an XP milestone map, not a spendable skill-point system. Locked live milestones follow the server's existing XP gates; roadmap nodes do not unlock features or grant rewards.</p>
  </section>;
}
