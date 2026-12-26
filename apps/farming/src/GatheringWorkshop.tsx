import { FarmIcon } from "./FarmIcon";

export type WorkshopState = {
  tools: Array<{ toolId: "axe" | "pickaxe" | "sickle"; durability: number; maxDurability: number }>;
  daily: { wood: number; stone: number; fiber: number; limit: number; resetsAt: string };
  progress: { wood: number; stone: number; fiber: number };
};
type Action = "buy_tool" | "repair" | "gather" | "craft";
type Props = {
  state: WorkshopState | null;
  inventory: Record<string, number>;
  xpLevel: number;
  tokens: number;
  busy: boolean;
  onAction: (action: Action, itemId: string, quantity?: number) => void;
};
const tools = [
  { id: "axe" as const, name: "Woodcutter Axe", iconKey: "axe", cost: 10, level: 1, resource: "wood" as const },
  { id: "pickaxe" as const, name: "Stone Pickaxe", iconKey: "pickaxe", cost: 12, level: 2, resource: "stone" as const },
  { id: "sickle" as const, name: "Fiber Sickle", iconKey: "sickle", cost: 8, level: 3, resource: "fiber" as const }
];
const recipes: Array<{ id:string; name:string; iconKey:string; ingredients:Record<string,number>; level:number }> = [
  { id: "plank", name: "Wooden Plank", iconKey: "plank", ingredients: { wood: 3 }, level: 1 },
  { id: "stone_brick", name: "Stone Brick", iconKey: "stone_brick", ingredients: { stone: 3 }, level: 1 },
  { id: "rope", name: "Strong Rope", iconKey: "rope", ingredients: { fiber: 2 }, level: 1 },
  { id: "sturdy_crate", name: "Sturdy Crate", iconKey: "sturdy_crate", ingredients: { plank: 4, rope: 2 }, level: 10 }
];
const names: Record<string,string> = { wood:"Wood", stone:"Stone", fiber:"Fiber", plank:"Planks", stone_brick:"Stone Bricks", rope:"Rope", sturdy_crate:"Sturdy Crates" };
export function GatheringWorkshop({ state, inventory, xpLevel, tokens, busy, onAction }: Props) {
  const owned = new Map((state?.tools || []).map(tool => [tool.toolId, tool]));
  const daily = state?.daily || { wood:0, stone:0, fiber:0, limit:50, resetsAt:"" };
  const progress = state?.progress || { wood:0, stone:0, fiber:0 };
  const canCraft = (ingredients: Record<string,number>) => Object.entries(ingredients).every(([id,count]) => (inventory[id] || 0) >= count);
  return <section className="workshop-panel" id="gathering-workshop">
    <div className="workshop-heading"><div><span className="eyebrow">COLLECT · REPAIR · CREATE</span><h2>Gathering & Workshop</h2><p>Resources reset daily at 00:00 UTC. Tools wear down with use.</p></div><span className="workshop-icon"><FarmIcon name="toolbox" aria-hidden="true"/></span></div>
    <div className="workshop-grid">
      <div className="workshop-card">
        <h3>Tool Shed</h3>
        {tools.map(tool => {
          const ownedTool = owned.get(tool.id);
          return <div className="workshop-row" key={tool.id}>
            <span className="workshop-art"><FarmIcon name={tool.iconKey} aria-hidden="true"/></span>
            <div className="workshop-copy"><b>{tool.name}</b><small>{ownedTool ? `Durability ${ownedTool.durability}/${ownedTool.maxDurability}` : `Unlock XP Level ${tool.level} · ${tool.cost} NOVARA`}</small></div>
            {!ownedTool ? <button disabled={busy || xpLevel < tool.level || tokens < tool.cost} onClick={() => onAction("buy_tool",tool.id)}>Buy</button>
              : <button disabled={busy || ownedTool.durability >= ownedTool.maxDurability || tokens < 2} onClick={() => onAction("repair",tool.id)}>Repair · 2</button>}
          </div>;
        })}
      </div>
      <div className="workshop-card">
        <h3>Gathering Spots</h3>
        {tools.map(tool => {
          const ownedTool = owned.get(tool.id);
          const count = daily[tool.resource];
          return <div className="workshop-row" key={tool.resource}>
            <span className="workshop-art"><FarmIcon name={tool.resource} aria-hidden="true"/></span>
            <div className="workshop-copy"><b>{names[tool.resource]}</b><small>{count}/{daily.limit} actions today · {progress[tool.resource]}/10 toward next resource bundle · yield 1–{tool.resource === "fiber" ? 3 : 2} per 10 actions</small></div>
            <button disabled={busy || !ownedTool || ownedTool.durability < 1 || count >= daily.limit || xpLevel < tool.level} onClick={() => onAction("gather",tool.resource)}>Gather</button>
          </div>;
        })}
        <small className="workshop-footnote">Each 10 successful gathering actions award one former resource bundle. The 50-action daily cap preserves the previous daily resource ceiling; XP remains within the shared 25 XP daily cap.</small>
      </div>
      <div className="workshop-card workshop-recipes">
        <h3>Crafting Recipes</h3>
        {recipes.map(recipe => <div className="workshop-row" key={recipe.id}>
          <span className="workshop-art"><FarmIcon name={recipe.iconKey} aria-hidden="true"/></span>
          <div className="workshop-copy"><b>{recipe.name}</b><small>{Object.entries(recipe.ingredients).map(([id,count]) => `${count} ${names[id]}`).join(" + ")} · {recipe.level > 1 ? `XP Level ${recipe.level}` : "Available"}</small></div>
          <button disabled={busy || xpLevel < recipe.level || !canCraft(recipe.ingredients)} onClick={() => onAction("craft",recipe.id,1)}>Craft ×1</button>
        </div>)}
      </div>
    </div>
    <div className="workshop-storage"><b>Materials & crafted goods</b><div className="workshop-items">{Object.keys(names).map(id => <span key={id}>{names[id]} <strong>{inventory[id] || 0}</strong></span>)}</div></div>
  </section>;
}
