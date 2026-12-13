import { useEffect, useMemo, useState } from "react";
import Phaser from "phaser";
import { FarmScene } from "./game/FarmScene";
import { EventBus } from "./game/EventBus";
import { CROPS, type CropId, type PlotState } from "./game/crops";

type Snapshot = { plots: PlotState[]; selected: number; seeds: Record<string, number>; inventory: Record<string, number>; coins: number; xp: number; selectedSeed: CropId };
const initial: Snapshot = { plots: Array.from({length:16},()=>({cropId:null,plantedAt:null,watered:false})), selected:0, seeds:{sunflower:4,wheat:4,potato:3,carrot:2,tomato:1}, inventory:{}, coins:30, xp:0, selectedSeed:"sunflower" };
export default function App() {
  const [snapshot,setSnapshot] = useState<Snapshot>(initial);
  const [message,setMessage] = useState("Welcome to your little corner of NOVARA.");
  const [game,setGame] = useState<Phaser.Game | null>(null);
  const selectedPlot = snapshot.plots[snapshot.selected];
  const crop = useMemo(()=>CROPS.find((item)=>item.id===selectedPlot?.cropId),[selectedPlot]);
  useEffect(()=>{
    const instance = new Phaser.Game({ type: Phaser.AUTO, parent:"farm-game", width:560, height:520, backgroundColor:"#8dd5e8", pixelArt:true, antialias:false, roundPixels:true, scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH,width:560,height:520}, scene:[FarmScene] });
    setGame(instance);
    const sync = (state:Snapshot)=>setSnapshot(state);
    EventBus.on("farm-ready",sync); EventBus.on("farm-state",sync);
    EventBus.on("plot-selected",(_index:number,_plot:PlotState,state:Snapshot)=>setSnapshot(state));
    return ()=>{ EventBus.off("farm-ready",sync); EventBus.off("farm-state",sync); EventBus.removeAllListeners("plot-selected"); instance.destroy(true); };
  },[]);
  const scene = () => game?.scene.getScene("FarmScene") as FarmScene | undefined;
  const act = (name:"plant"|"water"|"harvest") => { const result=scene()?.[name](); if(result) setMessage(result.message); };
  const buy = (id:CropId) => { const result=scene()?.buySeed(id); if(result) setMessage(result.message); };
  const select = (id:CropId) => { scene()?.selectSeed(id); setSnapshot((s)=>({...s,selectedSeed:id})); };
  return <main className="shell">
    <header className="topbar"><div><div className="brand">NOVARA <span>FARMING</span></div><p>Your cozy little world</p></div><div className="wallet"><b>✦ {snapshot.coins}</b><small>Farm coins · prototype</small></div></header>
    <section className="world-card"><div className="world-heading"><div><span className="eyebrow">YOUR HOMESTEAD</span><h1>Meadowbrook Farm</h1></div><span className="level">LEVEL 1</span></div><div id="farm-game" aria-label="Interactive 4 by 4 farming world" /></section>
    <div className="status-line" role="status">{message}</div>
    <section className="workbench">
      <div className="section-head"><div><span className="eyebrow">FARMING TOOLS</span><h2>Plot {snapshot.selected+1}</h2></div><span className="xp">✧ {snapshot.xp} XP</span></div>
      <div className="selected-info">{crop ? <><b>{crop.name}</b><span>{selectedPlot.watered?"Watered":"Needs water"} · {selectedPlot.plantedAt ? "Growing from server-time prototype clock" : ""}</span></> : <><b>Empty soil</b><span>Choose a seed, then plant it in this plot.</span></>}</div>
      <div className="actions"><button onClick={()=>act("plant")} disabled={!!selectedPlot.cropId}>Plant seed</button><button onClick={()=>act("water")} disabled={!selectedPlot.cropId||selectedPlot.watered}>Water</button><button className="harvest" onClick={()=>act("harvest")} disabled={!selectedPlot.cropId||!selectedPlot.watered}>Harvest</button></div>
      <div className="seed-picker"><div className="subhead">SEED POUCH</div><div className="seed-list">{CROPS.map(item=><button key={item.id} className={snapshot.selectedSeed===item.id?"seed active":"seed"} onClick={()=>select(item.id)}><span className="seed-dot" style={{background:"#"+item.color.toString(16)}}/><b>{item.name}</b><small>×{snapshot.seeds[item.id]||0}</small></button>)}</div></div>
    </section>
    <section className="lower-grid"><div className="panel"><div className="subhead">SEED SHOP <span>DEMO ONLY</span></div>{CROPS.map(item=><div className="shop-row" key={item.id}><span>{item.name} seed</span><button onClick={()=>buy(item.id)}>Buy · {item.seedCost} ✦</button></div>)}</div><div className="panel"><div className="subhead">HARVEST BAG</div>{CROPS.map(item=><div className="shop-row" key={item.id}><span>{item.name}</span><b>×{snapshot.inventory[item.id]||0}</b></div>)}</div></section>
    <footer>Playable prototype · progress is local to this preview and is not connected to NOVARA rewards or production data.</footer>
  </main>;
}