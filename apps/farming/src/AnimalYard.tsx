import { FarmIcon } from "./FarmIcon";

export type AnimalType = "chicken"|"cow"|"sheep";
export type AnimalBuildingId = "feed_mill"|"vet_clinic"|"poultry_coop"|"dairy_shed"|"wool_loft";
export type AnimalRecord = {id:string;type:AnimalType;sex:"female"|"male";matureAt:string;mature:boolean;motherId:string|null;fatherId:string|null;breedReadyAt:string|null;fedAt:string|null;readyAt:string|null;productReady:boolean;needsFeed:boolean;product:"egg"|"milk"|"wool";disease:string|null;sick:boolean};
export type AnimalYardState = {animals:AnimalRecord[];maxAnimals:number;barnLevel:number;buildings:Record<string,{level:number;updatedAt:string}>};
type AnimalAction = "buy"|"feed"|"collect"|"breed"|"upgrade_barn"|"treat"|"produce_feed"|"upgrade_building";
type Props = {state:AnimalYardState|null;inventory:Record<string,number>;xpLevel:number;tokens:number;serverNowMs:number;busy:boolean;onAction:(action:AnimalAction,animalType:AnimalType,animalId?:string,mateId?:string,buildingId?:AnimalBuildingId,batches?:number)=>void};
const catalogue:Array<{type:AnimalType;name:string;iconKey:string;price:number;level:number;feed:number;feedLabel:string;product:string}>=[
 {type:"chicken",name:"Happy Hen",iconKey:"chicken",price:25,level:1,feed:1,feedLabel:"1 Sunflower",product:"Egg"},
 {type:"sheep",name:"Cloud Sheep",iconKey:"sheep",price:75,level:7,feed:2,feedLabel:"2 Wheat or Corn",product:"Wool"},
 {type:"cow",name:"Meadow Cow",iconKey:"cow",price:100,level:10,feed:3,feedLabel:"3 Wheat or Corn",product:"Milk"}
];
const barnCosts=[0,500,1500,3500,7000],barnLevels=[0,15,25,40,60];
const buildingInfo:Array<{id:AnimalBuildingId;name:string;iconKey:string;description:string}>=[
 {id:"feed_mill",name:"Feed Mill",iconKey:"feed_mill",description:"Turn 2 Wheat + 1 Corn into 3 animal-feed bags."},
 {id:"vet_clinic",name:"Veterinary Clinic",iconKey:"vet_clinic",description:"Cuts animal treatment fee from 50 to 25 NOVARA."},
 {id:"poultry_coop",name:"Poultry Coop",iconKey:"poultry_coop",description:"Chicken egg cycle: 18h / 12h / 8h."},
 {id:"dairy_shed",name:"Dairy Shed",iconKey:"dairy_shed",description:"Cow milk cycle: 18h / 12h / 8h."},
 {id:"wool_loft",name:"Wool Loft",iconKey:"wool_loft",description:"Sheep wool cycle: 18h / 12h / 8h."}
];
const remaining=(date:string|null,now:number)=>date?Math.max(0,Date.parse(date)-now):0;
const format=(ms:number)=>{const s=Math.ceil(ms/1000),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60),sec=s%60;return d>0?d+"d "+h+"h":h>0?h+"h "+m+"m":m>0?m+"m "+sec+"s":sec+"s";};
const buildingCost=(level:number)=>level===0?400:level===1?1200:3000;
const buildingXp=(level:number)=>level===0?12:level===1?25:40;
export function AnimalYard({state,inventory,xpLevel,tokens,serverNowMs,busy,onAction}:Props){
 const animals=state?.animals||[],barnLevel=state?.barnLevel||1,buildings=state?.buildings||{};
 const sunflower=inventory.sunflower||0,wheat=inventory.wheat||0,corn=inventory.corn||0,feed=inventory.animal_feed||0,fiber=inventory.fiber||0;
 const capacity=state?.maxAnimals||10;
 const canBreed=(animal:AnimalRecord)=>animal.sex==="female"&&animal.mature&&remaining(animal.breedReadyAt,serverNowMs)===0?animals.find(m=>m.type===animal.type&&m.sex==="male"&&m.mature&&remaining(m.breedReadyAt,serverNowMs)===0):undefined;
 const nextCost=barnLevel<5?barnCosts[barnLevel]:0,nextLevel=barnLevel+1,nextXp=barnLevel<5?barnLevels[nextLevel]:0;
 const millLevel=buildings.feed_mill?.level||0,clinicLevel=buildings.vet_clinic?.level||0;
 return <section className="animal-yard" id="animal-yard">
  <div className="animal-yard-heading"><div><span className="eyebrow">LIVESTOCK & CARE</span><h2>Animal Yard & Barn</h2><p>Raise livestock, treat illness, produce feed and build specialist animal facilities.</p></div><span className="animal-yard-icon"><FarmIcon name="chicken" aria-hidden="true"/></span></div>
  <div className="animal-yard-summary"><span><FarmIcon name="chicken" aria-hidden="true"/>{animals.length}/{capacity} animals</span><span><FarmIcon name="sunflower" aria-hidden="true"/> Sunflower: {sunflower} · <FarmIcon name="wheat" aria-hidden="true"/> Wheat/Corn: {wheat+corn}</span><span><FarmIcon name="animal_feed" aria-hidden="true"/> Feed bags: {feed}</span><span><FarmIcon name="vet_clinic" aria-hidden="true"/> Fiber: {fiber}</span><span><FarmIcon name="barn" aria-hidden="true"/> Barn Level {barnLevel}/5</span></div>
  <div className="animal-yard-grid">
   {animals.length===0?<div className="animal-empty">Your animal yard is quiet. Adopt your first chicken to begin.</div>:animals.map(animal=>{
    const spec=catalogue.find(x=>x.type===animal.type)!;
    const wait=remaining(animal.readyAt,serverNowMs),maturityWait=remaining(animal.matureAt,serverNowMs),breedWait=remaining(animal.breedReadyAt,serverNowMs);
    const feedNeeded=spec.feed,canFeed=feed>=feedNeeded||(animal.type==="chicken"?sunflower>=1:wheat+corn>=feedNeeded),mate=canBreed(animal);
    return <article className="animal-card" key={animal.id}>
     <div className="animal-card-top"><span className="animal-art"><FarmIcon name={spec.type} aria-hidden="true"/></span><span className={animal.sick?"animal-status animal-sick":"animal-status"}>{animal.sick?"SICK":!animal.mature?"BABY":animal.needsFeed?"NEEDS FEED":animal.productReady?"READY TO COLLECT":"GROWING"}</span></div>
     <h3>{spec.name} · {animal.sex==="female"?"Female":"Male"}</h3>
     <p>{animal.sick?"Seasonal fever. Veterinary treatment required.":!animal.mature?"Baby grows up in "+format(maturityWait)+".":animal.needsFeed?"Feed "+spec.feedLabel+" or use animal-feed bags.":animal.productReady?spec.product+" is ready!":"Next "+spec.product.toLowerCase()+" in "+format(wait)+"."}</p>
     {animal.sick?<button disabled={busy||fiber<1||tokens<(clinicLevel>0?25:50)} onClick={()=>onAction("treat",animal.type,animal.id)}><FarmIcon name="vet_clinic" aria-hidden="true"/> Treat · {clinicLevel>0?25:50} NOVARA + 1 Fiber</button>:!animal.mature?<button disabled><FarmIcon name="seedling" aria-hidden="true"/> Growing · {format(maturityWait)}</button>:animal.needsFeed?<button disabled={busy||!canFeed} onClick={()=>onAction("feed",animal.type,animal.id)}><FarmIcon name="wheat" aria-hidden="true"/> Feed · {feed>=feedNeeded?feedNeeded+" bags":spec.feedLabel}</button>:<button disabled={busy||!animal.productReady} onClick={()=>onAction("collect",animal.type,animal.id)}><FarmIcon name="harvest" aria-hidden="true"/> Collect {spec.product}</button>}
     {animal.mature&&!animal.sick&&animal.sex==="female"&&<button className="animal-breed-button" disabled={busy||!mate||breedWait>0||animals.length>=capacity} onClick={()=>mate&&onAction("breed",animal.type,animal.id,mate.id)}>{breedWait>0?"Breeding rest · "+format(breedWait):mate?<><FarmIcon name="heart" aria-hidden="true"/> Breed · 50 NOVARA</>:"Need a mature male"}</button>}
     {animal.mature&&breedWait>0&&animal.sex==="male"&&<small className="animal-yard-note">Breeding rest: {format(breedWait)}</small>}
    </article>;
   })}
  </div>
  <div className="animal-shop"><h3>Adopt an Animal</h3><div className="animal-shop-grid">{catalogue.map(item=><article className="animal-shop-card" key={item.type}><span className="animal-shop-art"><FarmIcon name={item.iconKey} aria-hidden="true"/></span><div><b>{item.name}</b><small>Unlock Lv {item.level} · Feed {item.feedLabel} · Produces {item.product}</small></div><button disabled={busy||animals.length>=capacity||xpLevel<item.level||tokens<item.price} onClick={()=>onAction("buy",item.type)}>{xpLevel<item.level?"Level "+item.level:item.price+" NOVARA"}</button></article>)}</div></div>
  <div className="animal-care-panel"><div><span className="eyebrow">ANIMAL FOOD PRODUCTION</span><h3><FarmIcon name="feed_mill" aria-hidden="true"/> Feed Mill</h3><p>One batch consumes 2 Wheat + 1 Corn and creates 3 feed bags. Feed bags can be traded in the player market.</p><small>Feed Mill Level {millLevel}/3 · Inventory: {feed} bags</small></div><button disabled={busy||millLevel<1||wheat<2||corn<1} onClick={()=>onAction("produce_feed","chicken",undefined,undefined,undefined,1)}>{millLevel<1?"Build Feed Mill first":"Produce 3 Feed · 2 Wheat + 1 Corn"}</button></div>
  <div className="animal-buildings"><div className="animal-yard-subhead"><div><span className="eyebrow">SPECIALIST FACILITIES</span><h3>Advanced Barn Buildings</h3><p>Each building has 3 levels. Higher levels improve animal care and production speed.</p></div></div>
   <div className="animal-building-grid">{buildingInfo.map(item=>{const level=buildings[item.id]?.level||0,cost=buildingCost(level),required=buildingXp(level);return <article className="animal-building-card" key={item.id}><span className="animal-shop-art"><FarmIcon name={item.iconKey} aria-hidden="true"/></span><div><b>{item.name} · Lv {level}/3</b><small>{item.description}</small><small>{level===3?"Maximum level reached":"Next: XP Lv "+required+" · "+cost.toLocaleString()+" NOVARA"}</small></div><button disabled={busy||level>=3||xpLevel<required||tokens<cost} onClick={()=>onAction("upgrade_building","chicken",undefined,undefined,item.id)}>{level>=3?"MAX":xpLevel<required?"XP "+required:cost+" NOVARA Upgrade"}</button></article>;})}</div>
  </div>
  <div className="barn-upgrade-panel"><div><span className="eyebrow">FARM EXPANSION</span><h3><FarmIcon name="barn" aria-hidden="true"/> Barn Upgrade · Level {barnLevel}/5</h3><p>Each upgrade adds 5 permanent animal spaces. Babies also count toward capacity.</p></div>{barnLevel<5?<button disabled={busy||xpLevel<nextXp||tokens<nextCost} onClick={()=>onAction("upgrade_barn","chicken")}>{xpLevel<nextXp?"Requires Level "+nextXp:nextCost+" NOVARA · Upgrade"}</button>:<span className="animal-status">MAX BARN REACHED</span>}</div>
  <small className="animal-yard-note">Animal health is checked once per UTC day. A small daily illness chance applies to mature animals. Treat seasonal fever using 1 Fiber and 50 NOVARA (25 with a Veterinary Clinic). Product cycles: 24 hours normally, reduced by poultry/dairy/wool building levels to 18, 12, then 8 hours. Breeding: 50 NOVARA, 7-day baby maturation and 7-day parent cooldown. No action mints NOVARA.</small>
 </section>;
}
