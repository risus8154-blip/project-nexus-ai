import { useEffect, useMemo, useState } from "react";
import Phaser from "phaser";
import { FarmScene } from "./game/FarmScene";
import { EventBus } from "./game/EventBus";
import { CROPS, canHarvest, cropStage, type CropId, type PlotState } from "./game/crops";

type Snapshot = { plots: PlotState[]; selected: number; seeds: Record<string, number>; inventory: Record<string, number>; coins: number; xp: number; selectedSeed: CropId };
const initial: Snapshot = { plots: Array.from({length:16},()=>({cropId:null,plantedAt:null,watered:false})), selected:0, seeds:{sunflower:4,wheat:4,potato:3,carrot:2,tomato:1}, inventory:{}, coins:30, xp:0, selectedSeed:"sunflower" };

export default function App() {
  const [snapshot,setSnapshot] = useState<Snapshot>(initial);
  const [message,setMessage] = useState("A sunny new day! Choose a plot and plant your first seed.");
  const [game,setGame] = useState<Phaser.Game | null>(null);
  const selectedPlot = snapshot.plots[snapshot.selected];
  const crop = useMemo(()=>CROPS.find((item)=>item.id===selectedPlot?.cropId),[selectedPlot]);
  const totalHarvest = Object.values(snapshot.inventory).reduce((sum,value)=>sum+value,0);\n  const growthStage = selectedPlot?.cropId ? cropStage(selectedPlot) : 0;\n  const readyToHarvest = canHarvest(selectedPlot);
  useEffect(()=>{
    const instance = new Phaser.Game({ type: Phaser.AUTO, parent:"farm-game", width:560, height:520, backgroundColor:"#9bd8e8", pixelArt:true, antialias:false, roundPixels:true, scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH,width:560,height:520}, scene:[FarmScene] });
    setGame(instance);
    const sync = (state:Snapshot)=>setSnapshot(state);
    const selected = (_index:number,_plot:PlotState,state:Snapshot)=>setSnapshot(state);
    EventBus.on("farm-ready",sync); EventBus.on("farm-state",sync); EventBus.on("plot-selected",selected);
    return ()=>{ EventBus.off("farm-ready",sync); EventBus.off("farm-state",sync); EventBus.off("plot-selected",selected); instance.destroy(true); };
  },[]);
  const scene = () => game?.scene.getScene("FarmScene") as FarmScene | undefined;
  const act = (name:"plant"|"water"|"harvest") => { const result=scene()?.[name](); if(result) setMessage(result.message); };
  const buy = (id:CropId) => { const result=scene()?.buySeed(id); if(result) setMessage(result.message); };
  const select = (id:CropId) => { scene()?.selectSeed(id); setSnapshot((s)=>({...s,selectedSeed:id})); };
  return <main className="farm-shell">
    <header className="game-topbar">
      <a className="brand-mark" href="#home" aria-label="NOVARA Farm home"><span className="brand-sun">✿</span><span>NOVARA<small>HAPPY HARVEST</small></span></a>
      <nav className="top-nav" aria-label="Farm sections"><a className="nav-active" href="#farm">Farm</a><a href="#shop">Market</a><a href="#bag">Storage</a></nav>
      <div className="player-chip"><span className="avatar">🌻</span><span><b>Little Farmer</b><small>Level 1 · Meadowbrook</small></span></div>
    </header>
    <section className="welcome-strip" id="home"><div><span className="season-tag">☀️ SPRING · DAY 01</span><h1>Good morning, Farmer!</h1><p>Your little corner of the world is ready to bloom.</p></div><div className="weather-card"><span>🌤️</span><div><b>Sunny day</b><small>Perfect for planting</small></div></div></section>
    <section className="resource-row" aria-label="Farm resources">
      <div className="resource-card coin"><span className="resource-icon">🪙</span><div><small>FARM COINS</small><b>{snapshot.coins}</b></div><span className="resource-plus">+</span></div>
      <div className="resource-card"><span className="resource-icon">⭐</span><div><small>EXPERIENCE</small><b>{snapshot.xp} <i>/ 100 XP</i></b></div><div className="xp-track"><span style={{width:Math.min(100,snapshot.xp)+"%"}}/></div></div>
      <div className="resource-card"><span className="resource-icon">🧺</span><div><small>HARVESTED</small><b>{totalHarvest} <i>items</i></b></div></div>
    </section>
    <div className="main-layout">
      <section className="farm-column" id="farm">
        <div className="section-title"><div><span className="eyebrow">YOUR LITTLE PARADISE</span><h2>Meadowbrook Farm</h2></div><span className="plot-count">🌱 16 plots</span></div>
        <div className="world-frame"><div id="farm-game" aria-label="Interactive pixel-art farm with sixteen plots"/><div className="world-caption"><span>📍 Meadowbrook Valley</span><span>Tap a garden bed to select it</span></div></div>
        <div className="notice-bar" role="status"><span>💬</span>{message}</div>
        <section className="tool-card">
          <div className="tool-heading"><div><span className="eyebrow">GARDENING</span><h3>Plot {snapshot.selected+1} <span className="plot-status">{crop ? (selectedPlot.watered?"WATERED":"NEEDS WATER") : "EMPTY"}</span></h3></div><span className="tool-emoji">🧑‍🌾</span></div>
          <div className="selected-crop">{crop ? <><span className="crop-preview">{crop.id==="sunflower"?"🌻":crop.id==="wheat"?"🌾":crop.id==="potato"?"🥔":crop.id==="carrot"?"🥕":"🍅"}</span><div><b>{crop.name}</b><small>{!selectedPlot.watered?"Give your little plant a drink of water.":readyToHarvest?"Fully grown! Your harvest is ready.":`Growing happily · Stage ${growthStage+1} of 3`}</small></div></> : <><span className="crop-preview">🪴</span><div><b>Ready for a new seed</b><small>Pick a seed below, then plant it in this garden bed.</small></div></>}</div>
          <div className="action-row"><button className="action-primary" onClick={()=>act("plant")} disabled={!!selectedPlot.cropId}>🌱 Plant seed</button><button onClick={()=>act("water")} disabled={!selectedPlot.cropId||selectedPlot.watered}>💧 Water</button><button className="action-harvest" onClick={()=>act("harvest")} disabled={!selectedPlot.cropId||!selectedPlot.watered||!readyToHarvest}>🧺 Harvest</button></div>
          <div className="seed-picker"><div className="mini-heading">YOUR SEED POUCH <span>Choose a seed</span></div><div className="seed-grid">{CROPS.map(item=><button key={item.id} className={snapshot.selectedSeed===item.id?"seed-tile selected":"seed-tile"} onClick={()=>select(item.id)} aria-pressed={snapshot.selectedSeed===item.id}><span>{item.id==="sunflower"?"🌻":item.id==="wheat"?"🌾":item.id==="potato"?"🥔":item.id==="carrot"?"🥕":"🍅"}</span><b>{item.name}</b><small>×{snapshot.seeds[item.id]||0}</small></button>)}</div></div>
        </section>
      </section>
      <aside className="side-column">
        <section className="side-card" id="shop"><div className="side-heading"><div><span className="eyebrow">A LITTLE SHOP</span><h3>Seed Market</h3></div><span>🏡</span></div><p className="side-intro">Good things grow from tiny seeds.</p>{CROPS.map(item=><div className="market-row" key={item.id}><span className="market-crop">{item.id==="sunflower"?"🌻":item.id==="wheat"?"🌾":item.id==="potato"?"🥔":item.id==="carrot"?"🥕":"🍅"}</span><span className="market-name"><b>{item.name}</b><small>Seed packet</small></span><button onClick={()=>buy(item.id)}>{item.seedCost} 🪙</button></div>)}</section>
        <section className="side-card storage-card" id="bag"><div className="side-heading"><div><span className="eyebrow">FRESH FROM THE FIELD</span><h3>Harvest Basket</h3></div><span>🧺</span></div>{CROPS.map(item=><div className="storage-row" key={item.id}><span>{item.id==="sunflower"?"🌻":item.id==="wheat"?"🌾":item.id==="potato"?"🥔":item.id==="carrot"?"🥕":"🍅"} {item.name}</span><b>×{snapshot.inventory[item.id]||0}</b></div>)}<div className="basket-note">Every little harvest is a new beginning.</div></section>
        <section className="daily-card"><span>📒</span><div><b>Farmer's journal</b><small>Plant, water and harvest to grow your farm.</small></div><span className="journal-arrow">↗</span></section>
      </aside>
    </div>
    <footer className="farm-footer">Made with 🌻 for the NOVARA community · Prototype progress is saved only in this preview session.</footer>
  </main>;
}
