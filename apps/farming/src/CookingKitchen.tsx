import { FarmIcon } from "./FarmIcon";

type Recipe = {
 id: "vegetable_stew" | "fruit_salad" | "farmhouse_omelette";
 name: string; iconKey: string; level: number; ingredients: Record<string,number>;
 description: string;
};
const recipes: Recipe[] = [
 {id:"vegetable_stew",name:"Vegetable Stew",iconKey:"vegetable_stew",level:3,ingredients:{potato:2,carrot:1,tomato:1},description:"A hearty field-to-table meal."},
 {id:"fruit_salad",name:"Orchard Fruit Salad",iconKey:"fruit_salad",level:5,ingredients:{apple:1,banana:1,orange:1},description:"A bright mix of orchard fruit."},
 {id:"farmhouse_omelette",name:"Farmhouse Omelette",iconKey:"farmhouse_omelette",level:7,ingredients:{egg:2,tomato:1,onion:1},description:"A warm meal from the animal yard."}
];
export function CookingKitchen({xpLevel,inventory,busy,onCook}:{xpLevel:number;inventory:Record<string,number>;busy:boolean;onCook:(recipeId:Recipe["id"],quantity:number)=>void}){
 return <section className="side-card cooking-kitchen" id="kitchen" aria-labelledby="kitchen-title">
  <div className="side-heading"><div><span className="eyebrow">FIELD-TO-TABLE WORKSHOP</span><h3 id="kitchen-title">Farm Kitchen</h3></div><span><FarmIcon name="farmhouse_omelette" aria-hidden="true"/></span></div>
  <p className="side-intro">Turn harvested ingredients into meals. Ingredients are consumed only after the server confirms cooking.</p>
  {recipes.map(recipe=>{
   const missing=Object.entries(recipe.ingredients).filter(([id,amount])=>(inventory[id]||0)<amount);
   const unlocked=xpLevel>=recipe.level;
   return <div className="recipe-card" key={recipe.id}>
    <div className="recipe-title"><span><FarmIcon name={recipe.iconKey} aria-hidden="true"/></span><div><b>{recipe.name}</b><small>Level {recipe.level} · {recipe.description}</small></div></div>
    <div className="recipe-ingredients">{Object.entries(recipe.ingredients).map(([id,amount])=><span key={id} className={(inventory[id]||0)>=amount?"ingredient-ready":"ingredient-missing"}>{id} ×{amount} <small>({inventory[id]||0})</small></span>)}</div>
    <button onClick={()=>onCook(recipe.id,1)} disabled={busy||!unlocked||missing.length>0}>{!unlocked?"Unlock at Level "+recipe.level:missing.length?"Gather ingredients":"Cook 1 meal"}</button>
   </div>;
  })}
  <p className="kitchen-note">Meals are inventory items only. This prototype does not grant XP or NOVARA Tokens for cooking.</p>
 </section>;
}
