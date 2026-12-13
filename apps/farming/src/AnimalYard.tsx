export type AnimalType = "chicken"|"cow"|"sheep";
export type AnimalRecord = {id:string;type:AnimalType;fedAt:string|null;readyAt:string|null;productReady:boolean;needsFeed:boolean;product:"egg"|"milk"|"wool"};
export type AnimalYardState = {animals:AnimalRecord[];maxAnimals:number};
type Props = {state:AnimalYardState|null;inventory:Record<string,number>;xpLevel:number;tokens:number;serverNowMs:number;busy:boolean;onAction:(action:"buy"|"feed"|"collect",animalType:AnimalType,animalId?:string)=>void};
const catalogue:Array<{type:AnimalType;name:string;emoji:string;price:number;level:number;feed:number;feedLabel:string;product:string}>=[
 {type:"chicken",name:"Happy Hen",emoji:"🐔",price:25,level:1,feed:1,feedLabel:"1 Sunflower",product:"Egg"},
 {type:"sheep",name:"Cloud Sheep",emoji:"🐑",price:75,level:7,feed:2,feedLabel:"2 Wheat or Corn",product:"Wool"},
 {type:"cow",name:"Meadow Cow",emoji:"🐄",price:100,level:10,feed:3,feedLabel:"3 Wheat or Corn",product:"Milk"}
];
const remaining=(date:string|null,now:number)=>date?Math.max(0,Date.parse(date)-now):0;
const format=(ms:number)=>{const s=Math.ceil(ms/1000),h=Math.floor(s/3600),m=Math.floor(s%3600/60),sec=s%60;return h>0?h+"h "+m+"m":m>0?m+"m "+sec+"s":sec+"s";};
export function AnimalYard({state,inventory,xpLevel,tokens,serverNowMs,busy,onAction}:Props){
 const animals=state?.animals||[];
 const sunflower=inventory.sunflower||0,wheat=inventory.wheat||0,corn=inventory.corn||0;
 return <section className="animal-yard" id="animal-yard">
  <div className="animal-yard-heading"><div><span className="eyebrow">LIVESTOCK & CARE</span><h2>Animal Yard</h2><p>Raise animals slowly. Feed them with farm-grown crops and collect products after 24 hours.</p></div><span className="animal-yard-icon">🐓</span></div>
  <div className="animal-yard-summary"><span>🐾 {animals.length}/{state?.maxAnimals||10} animals</span><span>🌻 Sunflower: {sunflower} · 🌾 Wheat/Corn: {wheat+corn}</span><span>⏱️ 24-hour production cycle</span></div>
  <div className="animal-yard-grid">
   {animals.length===0?<div className="animal-empty">Your animal yard is quiet. Adopt your first chicken to begin.</div>:animals.map(animal=>{
    const spec=catalogue.find(x=>x.type===animal.type)!;
    const wait=remaining(animal.readyAt,serverNowMs);
    const feedNeeded=spec.feed;
    const canFeed=animal.type==="chicken"?sunflower>=1:wheat+corn>=feedNeeded;
    return <article className="animal-card" key={animal.id}>
     <div className="animal-card-top"><span className="animal-art">{spec.emoji}</span><span className="animal-status">{animal.needsFeed?"NEEDS FEED":animal.productReady?"READY TO COLLECT":"GROWING"}</span></div>
     <h3>{spec.name}</h3><p>{animal.needsFeed?"Feed "+spec.feedLabel+" to start production.":animal.productReady?spec.product+" is ready!":"Next "+spec.product.toLowerCase()+" in "+format(wait)+"."}</p>
     {animal.needsFeed?<button disabled={busy||!canFeed} onClick={()=>onAction("feed",animal.type,animal.id)}>🌾 Feed · {feedNeeded} crops</button>:<button disabled={busy||!animal.productReady} onClick={()=>onAction("collect",animal.type,animal.id)}>🧺 Collect {spec.product}</button>}
    </article>;
   })}
  </div>
  <div className="animal-shop"><h3>Adopt an Animal</h3><div className="animal-shop-grid">{catalogue.map(item=><article className="animal-shop-card" key={item.type}><span>{item.emoji}</span><div><b>{item.name}</b><small>Unlock Lv {item.level} · Feed {item.feed} crop{item.feed>1?"s":""} · Produces {item.product}</small></div><button disabled={busy||animals.length>=(state?.maxAnimals||10)||xpLevel<item.level||tokens<item.price} onClick={()=>onAction("buy",item.type)}>{xpLevel<item.level?"Level "+item.level:item.price+" ✿"}</button></article>)}</div><small className="animal-yard-note">Animal limit: 10. Chicken feed uses 1 Sunflower; sheep and cows use Wheat/Corn (Wheat first). Production is server-timed and cannot be accelerated by changing your device clock. Animal products enter storage and can be traded on NOVARA Market; they do not mint NOVARA Tokens.</small></div>
 </section>;
}
