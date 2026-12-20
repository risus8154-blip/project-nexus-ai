import { useEffect,useState } from "react";
import { FarmIcon } from "./FarmIcon";
import { FRUITS,type FruitId } from "./game/crops";
import { isCropInSeason,type SeasonName } from "./game/season";

export type FruitPlotState={plotIndex:number;cropId:FruitId|null;plantedAt:string|null;watered:boolean;nextHarvestAt:string|null;harvestsRemaining:number};
type Props={season:SeasonName|null;xpLevel:number;seeds:Record<string,number>;inventory:Record<string,number>;plots:FruitPlotState[];busy:boolean;onAction:(action:"buy_seed"|"plant"|"water"|"harvest",plotIndex?:number,cropId?:FruitId)=>void};
const remaining=(at:string|null,now:number)=>at?Math.max(0,Math.ceil((Date.parse(at)-now)/1000)):0;
const formatFruitTime=(seconds:number)=>{const h=Math.floor(seconds/3600);const m=Math.floor(seconds%3600/60);return [h?`${h} hr`:"",m?`${m} min`:""].filter(Boolean).join(" ");};
export function FruitPatch({season,xpLevel,seeds,inventory,plots,busy,onAction}:Props){
 const safePlots=Array.isArray(plots)?plots:[];const safeSeeds=seeds||{};const safeInventory=inventory||{};
 const [selected,setSelected]=useState<FruitId>("tomato");const [now,setNow]=useState(Date.now());
 useEffect(()=>{const t=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(t);},[]);
 return <section className="side-card fruit-patch" id="fruit-patch">
  <div className="side-heading"><div><span className="eyebrow">ORCHARD · REPEATED HARVEST</span><h3>Fruit Patch</h3></div><span><FarmIcon name="apple" aria-hidden="true"/></span></div>
  <p className="side-intro">Four dedicated fruit beds. Plant once, water once, then collect 3–5 harvests. Each growth cycle uses the server-configured orchard timer. The server controls the real harvest time.</p>
  <div className="fruit-seed-picker">{FRUITS.map(f=><button key={f.id} type="button" className={selected===f.id?"fruit-seed selected":"fruit-seed"} onClick={()=>setSelected(f.id)}><span><FarmIcon name={f.iconKey} aria-hidden="true"/></span><b>{f.name}</b><small>Lv {f.unlockLevel} · {f.seedCost} NOVARA · First {formatFruitTime(f.firstHarvestSeconds)} · Repeat {formatFruitTime(f.replenishSeconds)} · ×{safeSeeds[f.id]||0}</small></button>)}</div>
  <div className="fruit-plot-grid">{Array.from({length:4},(_,i)=>safePlots.find(p=>p.plotIndex===i)||{plotIndex:i,cropId:null,plantedAt:null,watered:false,nextHarvestAt:null,harvestsRemaining:0}).map(p=>{
   const fruit=FRUITS.find(f=>f.id===p.cropId);const ready=!!fruit&&p.watered&&remaining(p.nextHarvestAt,now)===0;
   const selectedFruit=FRUITS.find(f=>f.id===selected)!;const canBuy=!!season&&isCropInSeason(selected,season)&&xpLevel>=selectedFruit.unlockLevel;
   return <article className="fruit-bed" key={p.plotIndex}><div className="fruit-bed-title"><b>Orchard Bed {p.plotIndex+1}</b><span>{fruit?<FarmIcon name={fruit.iconKey} aria-hidden="true"/>:<FarmIcon name="seedling" aria-hidden="true"/>}</span></div>
    {fruit?<><div className={`fruit-tree fruit-tree--${fruit.id}`} role="img" aria-label={`${fruit.name} orchard tree`}><span className="fruit-tree-trunk"/><span className="fruit-tree-canopy"/><span className="fruit-tree-fruit fruit-tree-fruit--one"/><span className="fruit-tree-fruit fruit-tree-fruit--two"/><span className="fruit-tree-fruit fruit-tree-fruit--three"/></div><p>{fruit.name} tree · {p.harvestsRemaining} harvests remaining</p><small>{!p.watered?"Needs water":ready?"Fruit is ready to pick":"Next harvest in "+remaining(p.nextHarvestAt,now)+" sec"}</small><div className="fruit-bed-actions"><button type="button" onClick={()=>onAction("water",p.plotIndex)} disabled={busy||p.watered}><FarmIcon name="water" aria-hidden="true"/> Water</button><button type="button" onClick={()=>onAction("harvest",p.plotIndex)} disabled={busy||!ready}><FarmIcon name="harvest" aria-hidden="true"/> Harvest</button></div></>:<><p>Empty fruit bed</p><small>Selected: {selectedFruit.name}</small><button type="button" onClick={()=>onAction("plant",p.plotIndex,selected)} disabled={busy||(safeSeeds[selected]||0)<1||!canBuy}><FarmIcon name={selected} aria-hidden="true"/> Plant selected fruit</button></>}</article>;
  })}</div>
  <div className="fruit-seed-purchase">{FRUITS.map(f=><div className="market-row" key={f.id}><span className="market-crop"><FarmIcon name={f.iconKey} aria-hidden="true"/></span><span className="market-name"><b>{f.name} Seeds</b><small>Sell {f.sellPrice} NOVARA · Harvested {safeInventory[f.id]||0} · {season&&isCropInSeason(f.id,season)?"In season":"Out of season"}</small></span><button type="button" onClick={()=>onAction("buy_seed",undefined,f.id)} disabled={busy||xpLevel<f.unlockLevel||!season||!isCropInSeason(f.id,season)}>{xpLevel<f.unlockLevel?"Level "+f.unlockLevel:!season||!isCropInSeason(f.id,season)?"Out of season":f.seedCost+" NOVARA"}</button></div>)}</div>
 </section>;
}