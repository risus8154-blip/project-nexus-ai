export type AnimalType = "chicken"|"cow"|"sheep";
export type AnimalRecord = {id:string;type:AnimalType;sex:"female"|"male";matureAt:string;mature:boolean;motherId:string|null;fatherId:string|null;breedReadyAt:string|null;fedAt:string|null;readyAt:string|null;productReady:boolean;needsFeed:boolean;product:"egg"|"milk"|"wool"};
export type AnimalYardState = {animals:AnimalRecord[];maxAnimals:number;barnLevel:number};
type AnimalAction = "buy"|"feed"|"collect"|"breed"|"upgrade_barn";
type Props = {state:AnimalYardState|null;inventory:Record<string,number>;xpLevel:number;tokens:number;serverNowMs:number;busy:boolean;onAction:(action:AnimalAction,animalType:AnimalType,animalId?:string,mateId?:string)=>void};
const catalogue:Array<{type:AnimalType;name:string;emoji:string;price:number;level:number;feed:number;feedLabel:string;product:string}>=[
 {type:"chicken",name:"Happy Hen",emoji:"🐔",price:25,level:1,feed:1,feedLabel:"1 Sunflower",product:"Egg"},
 {type:"sheep",name:"Cloud Sheep",emoji:"🐑",price:75,level:7,feed:2,feedLabel:"2 Wheat or Corn",product:"Wool"},
 {type:"cow",name:"Meadow Cow",emoji:"🐄",price:100,level:10,feed:3,feedLabel:"3 Wheat or Corn",product:"Milk"}
];
const barnCosts=[0,500,1500,3500,7000],barnLevels=[0,15,25,40,60];
const remaining=(date:string|null,now:number)=>date?Math.max(0,Date.parse(date)-now):0;
const format=(ms:number)=>{const s=Math.ceil(ms/1000),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60),sec=s%60;return d>0?d+"d "+h+"h":h>0?h+"h "+m+"m":m>0?m+"m "+sec+"s":sec+"s";};
export function AnimalYard({state,inventory,xpLevel,tokens,serverNowMs,busy,onAction}:Props){
 const animals=state?.animals||[],barnLevel=state?.barnLevel||1;
 const sunflower=inventory.sunflower||0,wheat=inventory.wheat||0,corn=inventory.corn||0;
 const capacity=state?.maxAnimals||10;
 const canBreed=(animal:AnimalRecord)=>animal.sex==="female"&&animal.mature&&remaining(animal.breedReadyAt,serverNowMs)===0
  ?animals.find(m=>m.type===animal.type&&m.sex==="male"&&m.mature&&remaining(m.breedReadyAt,serverNowMs)===0):undefined;
 const nextCost=barnLevel<5?barnCosts[barnLevel]:0,nextLevel=barnLevel+1,nextXp=barnLevel<5?barnLevels[nextLevel]:0;
 return <section className="animal-yard" id="animal-yard">
  <div className="animal-yard-heading"><div><span className="eyebrow">LIVESTOCK & CARE</span><h2>Animal Yard & Barn</h2><p>Raise livestock, breed new generations and expand your barn using NOVARA Tokens.</p></div><span className="animal-yard-icon">🐓</span></div>
  <div className="animal-yard-summary"><span>🐾 {animals.length}/{capacity} animals</span><span>🌻 Sunflower: {sunflower} · 🌾 Wheat/Corn: {wheat+corn}</span><span>🏠 Barn Level {barnLevel}/5</span></div>
  <div className="animal-yard-grid">
   {animals.length===0?<div className="animal-empty">Your animal yard is quiet. Adopt your first chicken to begin.</div>:animals.map(animal=>{
    const spec=catalogue.find(x=>x.type===animal.type)!;
    const wait=remaining(animal.readyAt,serverNowMs),maturityWait=remaining(animal.matureAt,serverNowMs),breedWait=remaining(animal.breedReadyAt,serverNowMs);
    const feedNeeded=spec.feed,canFeed=animal.type==="chicken"?sunflower>=1:wheat+corn>=feedNeeded;
    const mate=canBreed(animal);
    return <article className="animal-card" key={animal.id}>
     <div className="animal-card-top"><span className="animal-art">{spec.emoji}</span><span className="animal-status">{!animal.mature?"BABY":animal.needsFeed?"NEEDS FEED":animal.productReady?"READY TO COLLECT":"GROWING"}</span></div>
     <h3>{spec.name} · {animal.sex==="female"?"♀":"♂"}</h3>
     <p>{!animal.mature?"Baby grows up in "+format(maturityWait)+".":animal.needsFeed?"Feed "+spec.feedLabel+" to start production.":animal.productReady?spec.product+" is ready!":"Next "+spec.product.toLowerCase()+" in "+format(wait)+"."}</p>
     {!animal.mature?<button disabled>🍼 Growing · {format(maturityWait)}</button>:animal.needsFeed?<button disabled={busy||!canFeed} onClick={()=>onAction("feed",animal.type,animal.id)}>🌾 Feed · {feedNeeded} crops</button>:<button disabled={busy||!animal.productReady} onClick={()=>onAction("collect",animal.type,animal.id)}>🧺 Collect {spec.product}</button>}
     {animal.mature&&animal.sex==="female"&&<button className="animal-breed-button" disabled={busy||!mate||breedWait>0||animals.length>=capacity} onClick={()=>mate&&onAction("breed",animal.type,animal.id,mate.id)}>{breedWait>0?"Breeding rest · "+format(breedWait):mate?"💕 Breed · 50 NOVARA":"Need a mature male"}</button>}
     {animal.mature&&breedWait>0&&animal.sex==="male"&&<small className="animal-yard-note">Breeding rest: {format(breedWait)}</small>}
    </article>;
   })}
  </div>
  <div className="animal-shop"><h3>Adopt an Animal</h3><div className="animal-shop-grid">{catalogue.map(item=><article className="animal-shop-card" key={item.type}><span>{item.emoji}</span><div><b>{item.name}</b><small>Unlock Lv {item.level} · Feed {item.feedLabel} · Produces {item.product}</small></div><button disabled={busy||animals.length>=capacity||xpLevel<item.level||tokens<item.price} onClick={()=>onAction("buy",item.type)}>{xpLevel<item.level?"Level "+item.level:item.price+" ✿"}</button></article>)}</div></div>
  <div className="barn-upgrade-panel"><div><span className="eyebrow">FARM EXPANSION</span><h3>🏠 Barn Upgrade · Level {barnLevel}/5</h3><p>Each upgrade adds 5 permanent animal spaces. Babies also count toward capacity.</p></div>{barnLevel<5?<button disabled={busy||xpLevel<nextXp||tokens<nextCost} onClick={()=>onAction("upgrade_barn","chicken")}>{xpLevel<nextXp?"Requires Level "+nextXp:nextCost+" NOVARA · Upgrade"}</button>:<span className="animal-status">MAX BARN REACHED</span>}</div>
  <small className="animal-yard-note">Breeding needs one mature female and one mature male of the same species. Each baby takes 7 real days to mature; both parents then rest for 7 days. Breeding costs 50 NOVARA. Barn upgrades: Level 2 — 500 (XP 15), Level 3 — 1,500 (XP 25), Level 4 — 3,500 (XP 40), Level 5 — 7,000 (XP 60). Animal actions and timers are server-controlled; no action mints NOVARA.</small>
 </section>;
}
