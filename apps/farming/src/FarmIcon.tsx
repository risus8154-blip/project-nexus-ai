import type { SVGProps } from "react";

type ArtKind = "crop" | "animal" | "tool" | "fish" | "food" | "building" | "utility";
type FarmIconProps = SVGProps<SVGSVGElement> & { name: string };

const CROP_IDS = new Set(["sunflower","potato","rhubarb","pumpkin","zucchini","carrot","yam","cabbage","broccoli","soybean","beetroot","pepper","cauliflower","parsnip","eggplant","corn","onion","radish","wheat","turnip","kale","artichoke","barley","tomato","lemon","blueberry","orange","apple","banana"]);
const ANIMALS = new Set(["chicken","sheep","cow","farmer","baker","elder","keeper","captain","trader","innkeeper"]);
const TOOLS = new Set(["axe","pickaxe","sickle","rod","fishing-rod","water","watering-can"]);
const FISH = new Set(["silver-minnow","sunscale-perch","reed-carp","blueglass-trout","moonfin-koi","fish"]);
const FOOD = new Set(["vegetable_stew","fruit_salad","farmhouse_omelette","egg","milk","wool","animal_feed"]);
const BUILDINGS = new Set(["feed_mill","vet_clinic","poultry_coop","dairy_shed","wool_loft","barn","house","farmhouse","glasshouse","market","orchard-market","seed-stall"]);

function kindFor(name: string): ArtKind {
  if (CROP_IDS.has(name)) return "crop";
  if (ANIMALS.has(name)) return "animal";
  if (TOOLS.has(name)) return "tool";
  if (FISH.has(name)) return "fish";
  if (FOOD.has(name)) return "food";
  if (BUILDINGS.has(name)) return "building";
  return "utility";
}

function CropArt({ name }: { name: string }) {
  const colors: Record<string,string> = {
    sunflower:"#e8b93f", potato:"#b88a58", rhubarb:"#9f536c", pumpkin:"#e58b35", zucchini:"#6f9e58",
    carrot:"#e88c37", yam:"#9c765b", cabbage:"#77a65d", broccoli:"#50864b", soybean:"#9aa86d",
    beetroot:"#a74970", pepper:"#559453", cauliflower:"#e4dfc7", parsnip:"#c5b28a", eggplant:"#75518d",
    corn:"#e4bf45", onion:"#b695b0", radish:"#cf6d71", wheat:"#d6b65d", turnip:"#b4a1c2",
    kale:"#4b8051", artichoke:"#64946a", barley:"#d0b36c", tomato:"#d95a4e", lemon:"#e5c34d",
    blueberry:"#5269a8", orange:"#e18b39", apple:"#c6534b", banana:"#e5c44f"
  };
  const color = colors[name] || "#79a45b";
  const leafy = ["rhubarb","cabbage","broccoli","soybean","pepper","cauliflower","kale","artichoke","zucchini"].includes(name);
  const root = ["potato","carrot","yam","beetroot","parsnip","radish","turnip","onion"].includes(name);
  const round = ["pumpkin","tomato","lemon","blueberry","orange","apple","pepper"].includes(name);
  return <>
    <ellipse cx="44" cy="78" rx="29" ry="6" fill="#304b32" opacity=".25"/>
    <path d="M16 68 44 56 72 68 44 80Z" fill="#79543c"/>
    <path d="M19 67 44 57 69 67 44 76Z" fill="#aa794d"/>
    <path d="M23 65 44 58 65 65 44 71Z" fill="#d0a16b"/>
    <path d="M44 66 44 35" stroke="#477b45" strokeWidth="5" strokeLinecap="square"/>
    <path d="M42 52 25 42 18 47 35 59Z" fill="#4d854b"/>
    <path d="M46 49 62 36 70 42 54 56Z" fill="#659d50"/>
    <path d="M38 38 27 24 31 15 43 29Z" fill="#77a95a"/>
    <path d="M48 36 60 19 69 22 56 41Z" fill="#548c49"/>
    {leafy && <>
      <path d="M44 40 25 29 26 18 42 29Z" fill="#679e54"/>
      <path d="M45 36 54 16 65 17 55 36Z" fill="#8bb56b"/>
      <path d="M40 36 20 35 15 26 37 28Z" fill="#79aa5b"/>
    </>}
    {root ? <>
      <path d="M31 38 58 38 54 65 44 75 34 64Z" fill={color} stroke="#805b43" strokeWidth="2"/>
      <path d="M35 43 52 43 48 62 43 69 39 62Z" fill="#f4d5a1" opacity=".26"/>
      <path d="M37 46 50 46M36 53 49 53M39 60 47 60" stroke="#704d38" strokeWidth="1.5" opacity=".55"/>
    </> : name==="cauliflower" ? <>
      <path d="M25 54 30 39 39 31 50 32 60 42 64 56 56 65 31 65Z" fill="#588b4a" stroke="#456e3e" strokeWidth="2"/>
      <circle cx="36" cy="36" r="8" fill="#eee8d3" stroke="#a7a28c" strokeWidth="2"/><circle cx="47" cy="30" r="9" fill="#f8f1dd" stroke="#aaa48e" strokeWidth="2"/><circle cx="57" cy="39" r="8" fill="#e6dfca" stroke="#a59e89" strokeWidth="2"/><circle cx="43" cy="45" r="11" fill="#f5efdc" stroke="#aaa48d" strokeWidth="2"/><circle cx="58" cy="51" r="7" fill="#eee8d5" stroke="#aaa48d" strokeWidth="2"/>
      <path d="M35 35 39 33M45 39 50 36M55 47 59 45" stroke="#fffdf0" strokeWidth="2"/>
    </> : name==="artichoke" ? <>
      <path d="M44 69 44 48M43 60 24 70 15 65 30 49M45 60 64 70 73 64 58 48" stroke="#477a45" strokeWidth="5" fill="none"/>
      <path d="M44 15 59 27 63 42 54 59 44 68 34 59 25 42 29 27Z" fill="#5b9656" stroke="#3f7041" strokeWidth="2"/>
      <path d="M44 20 50 34 44 50 38 34Z" fill="#90b96a" stroke="#477b45" strokeWidth="2"/>
      <path d="M30 28 43 37 34 46 27 39M58 28 45 37 54 46 61 39M34 48 44 55 54 48 49 62 39 62Z" fill="#7eaa60" stroke="#477b45" strokeWidth="2"/>
      <path d="M44 16 44 4" stroke="#5a8546" strokeWidth="3"/>
    </> : name==="kale" ? <>
      <path d="M44 68 44 37" stroke="#4a7842" strokeWidth="5"/>
      <path d="M44 58 Q14 66 15 43 Q19 28 40 39 Q26 18 41 13 Q57 18 48 39 Q71 22 75 42 Q76 61 48 58Z" fill="#477e4d" stroke="#315f3b" strokeWidth="2"/>
      <path d="M44 55 Q27 44 22 36 Q39 38 44 49 Q47 33 62 30 Q55 45 44 55Z" fill="#8ab96b"/>
      <path d="M44 59 23 50M44 56 68 46M43 45 39 24" stroke="#b5d486" strokeWidth="2"/>
    </> : name==="broccoli" ? <>
      <path d="M42 49 36 71 52 71 47 49Z" fill="#8aaf5d" stroke="#547e45" strokeWidth="2"/>
      <circle cx="32" cy="39" r="13" fill="#377443" stroke="#2c603b" strokeWidth="2"/><circle cx="45" cy="28" r="15" fill="#4a8b4d" stroke="#2c603b" strokeWidth="2"/><circle cx="59" cy="40" r="13" fill="#3a7845" stroke="#2c603b" strokeWidth="2"/>
      <circle cx="40" cy="25" r="3" fill="#a9cf77"/><circle cx="56" cy="34" r="3" fill="#8fbd66"/><circle cx="30" cy="36" r="3" fill="#8fbd66"/>
    </> : name==="cabbage" ? <>
      <path d="M44 72 25 64 18 48 25 31 39 21 53 24 67 39 68 55 56 68Z" fill="#669b5a" stroke="#3f7147" strokeWidth="2"/>
      <path d="M44 65 Q24 54 28 38 Q39 31 44 49 Q45 28 58 32 Q67 48 44 65Z" fill="#8cba6a" stroke="#4d824b" strokeWidth="2"/>
      <path d="M44 62 44 38M44 55 32 43M45 53 57 39" stroke="#d1e2a0" strokeWidth="2"/>
    </> : round ? <>
      <path d="M30 38 34 29 45 25 56 29 61 39 59 53 48 62 35 57 28 48Z" fill={color} stroke="#79543d" strokeWidth="2"/>
      <path d="M34 35 43 29 51 31 55 38 47 42 36 41Z" fill="#fff2c6" opacity=".32"/>
      <path d="M44 29 47 21 53 19" stroke="#5a8248" strokeWidth="3" strokeLinecap="square"/>
      {name==="pumpkin" && <path d="M43 29 36 33 35 49 42 59 46 29 52 33 54 49 48 60 58 52 59 39" fill="none" stroke="#a45d2d" strokeWidth="2" opacity=".7"/>}
      {name==="blueberry" && <>
        <circle cx="35" cy="44" r="5" fill="#6f86c1"/><circle cx="49" cy="47" r="5" fill="#344d8b"/><circle cx="43" cy="57" r="5" fill="#435c9d"/>
      </>}
    </> : name==="sunflower" ? <>
      {Array.from({length:10},(_,i)=><ellipse key={i} cx="44" cy="25" rx="5" ry="12" fill={i%2?"#f6d56e":"#e9ad35"} transform={`rotate(${i*36} 44 38)`}/>)}
      <circle cx="44" cy="38" r="12" fill="#70492e"/>
      <circle cx="41" cy="35" r="3" fill="#a97a42"/><circle cx="48" cy="41" r="2" fill="#c49a55"/>
    </> : name==="wheat"||name==="barley"||name==="corn" ? <>
      <path d="M44 65 44 18" stroke="#638b45" strokeWidth="4"/>
      {Array.from({length:5},(_,i)=><g key={i}><path d={`M44 ${24+i*7} q-13 -12 -15 -3 q5 9 15 8Z`} fill={i%2?"#d8bd68":"#e9cd79"}/><path d={`M45 ${28+i*7} q12 -12 15 -3 q-5 9 -15 8Z`} fill={i%2?"#b9974c":"#d6b45d"}/></g>)}
    </> : <>
      <path d="M29 44 37 30 51 28 61 39 57 53 43 59 31 54Z" fill={color} stroke="#79543d" strokeWidth="2"/>
      <path d="M34 38 43 32 53 35 47 41Z" fill="#fff2c6" opacity=".35"/>
    </>}
  </>;
}

function AnimalArt({ name }: { name: string }) {
  if (name==="farmer"||name==="baker"||name==="elder"||name==="keeper"||name==="captain"||name==="trader"||name==="innkeeper") return <>
    <ellipse cx="44" cy="78" rx="20" ry="5" fill="#304b32" opacity=".22"/>
    <path d="M27 75 30 52 58 52 62 75Z" fill={name==="baker"?"#d8c8ad":"#547c9c"}/>
    <path d="M34 60 44 68 54 60 53 78 35 78Z" fill="#d9a078"/>
    <ellipse cx="44" cy="38" rx="17" ry="19" fill="#dca77d" stroke="#805b43" strokeWidth="2"/>
    <path d="M28 36 Q29 15 45 17 Q61 17 61 36 L57 29 32 29Z" fill={name==="baker"?"#e8e1d0":"#755039"}/>
    <path d="M30 20 36 12 54 12 60 20 57 26 32 26Z" fill={name==="baker"?"#eee8d8":"#9b7048"} stroke="#6d5038" strokeWidth="2"/>
    <circle cx="38" cy="39" r="2" fill="#3d392f"/><circle cx="51" cy="39" r="2" fill="#3d392f"/>
    <path d="M39 48 Q44 52 50 47" fill="none" stroke="#8a4e48" strokeWidth="2"/>
    <path d="M36 42 42 42M48 42 54 42" stroke="#fff1d2" strokeWidth="1.3"/>
  </>;
  const isCow=name==="cow";
  const isSheep=name==="sheep";
  return <>
    <ellipse cx="44" cy="78" rx="32" ry="6" fill="#304b32" opacity=".25"/>
    {isCow && <path d="M16 47 19 35 27 28 34 31 30 41 24 52Z" fill="#f2e9d9" stroke="#6c5947" strokeWidth="2"/>}
    {isSheep && <>
      {[[22,43],[34,31],[47,28],[59,37],[63,51],[50,58],[34,59],[20,54]].map(([x,y],i)=><circle key={i} cx={x} cy={y} r="12" fill={i%2?"#f5efe0":"#fff9eb"} stroke="#b8ae9a" strokeWidth="1.5"/>)}
    </>}
    <path d="M18 45 24 32 39 29 55 33 64 44 60 62 48 69 28 63Z" fill={isSheep?"#f5efe0":isCow?"#f4e9d6":"#f1d7a0"} stroke={isSheep?"#b8ae9a":"#76583f"} strokeWidth="2"/>
    {isCow && <path d="M25 42 36 37 43 42 39 53 27 55Z M50 48 61 44 59 57 49 60Z" fill="#795541"/>}
    {name==="chicken" ? <>
      <path d="M25 49 33 36 49 34 60 44 56 61 42 67 29 61Z" fill="#f4e8d2" stroke="#856544" strokeWidth="2"/>
      <path d="M49 37 53 22 64 28 62 42Z" fill="#f0d0a1" stroke="#856544" strokeWidth="2"/>
      <path d="M53 21 57 13 61 20 66 16 65 25Z" fill="#c95b4d"/>
      <path d="M61 31 74 36 61 41Z" fill="#e5a33c"/>
      <circle cx="58" cy="29" r="2" fill="#392e29"/>
      <path d="M36 65 34 76M48 65 50 76" stroke="#a86c3b" strokeWidth="3"/>
    </> : <>
      <path d="M56 38 62 28 69 30 72 41 65 52 56 52Z" fill={isSheep?"#f3ead9":"#f2e8d7"} stroke="#76583f" strokeWidth="2"/>
      <ellipse cx="69" cy="43" rx="6" ry="4" fill="#cf9b78"/>
      <circle cx="69" cy="38" r="1.8" fill="#362f2b"/>
      {isCow&&<path d="M60 29 59 19 65 25M67 28 75 20 73 30" stroke="#8e7f66" strokeWidth="3" fill="none"/>}
      <path d="M29 61 27 76M43 66 42 77M54 64 55 77" stroke={isSheep?"#6d5c4a":"#70533d"} strokeWidth="4"/>
      <path d="M17 45 11 39 13 50" stroke="#76583f" strokeWidth="3" fill="none"/>
    </>}
    <path d="M22 39 31 34 43 32" stroke="#fff" strokeWidth="2" opacity=".5"/>
  </>;
}

function ToolArt({ name }: { name: string }) {
  if (name==="water"||name==="watering-can") return <>
    <ellipse cx="44" cy="77" rx="25" ry="5" fill="#304b32" opacity=".2"/>
    <path d="M24 36 57 36 61 62 27 62Z" fill="#8abbb4" stroke="#4b796f" strokeWidth="3"/>
    <path d="M29 37 51 37 54 44 31 44Z" fill="#d0ece2"/>
    <path d="M57 43 73 34 77 38 62 54" fill="#78a79f" stroke="#4b796f" strokeWidth="3"/>
    <path d="M35 36 Q34 20 45 20 Q56 20 55 36" stroke="#76523a" strokeWidth="4" fill="none"/>
    <path d="M75 42 82 50 79 57 74 50Z" fill="#7cc5dc"/>
  </>;
  if (name==="rod"||name==="fishing-rod") return <>
    <path d="M22 69 67 14" stroke="#805637" strokeWidth="5" strokeLinecap="round"/>
    <path d="M67 14 Q84 28 77 51 Q73 61 78 66" stroke="#d5c79b" strokeWidth="1.5" fill="none"/>
    <path d="M65 21 76 31" stroke="#d7b77a" strokeWidth="3"/>
    <path d="M18 70 30 78" stroke="#594433" strokeWidth="8" strokeLinecap="round"/>
    <path d="M27 68 34 59" stroke="#d9bd8b" strokeWidth="3"/>
  </>;
  const toolColor=name==="axe"?"#9aa9ad":name==="pickaxe"?"#91a4ae":"#a0a66c";
  return <>
    <ellipse cx="44" cy="77" rx="24" ry="5" fill="#304b32" opacity=".22"/>
    <path d="M24 70 65 25" stroke="#8b5c3a" strokeWidth="8" strokeLinecap="round"/>
    <path d="M22 70 57 32" stroke="#c48a58" strokeWidth="3" strokeLinecap="round"/>
    {name==="axe" ? <><path d="M48 35 55 10 77 14 73 38 59 44Z" fill={toolColor} stroke="#536b71" strokeWidth="3"/><path d="M57 16 73 19 69 30 57 34Z" fill="#e8f1e6"/></>
      : name==="pickaxe" ? <><path d="M28 30 Q48 4 77 23 L72 32 Q51 18 34 39Z" fill={toolColor} stroke="#536b71" strokeWidth="3"/><path d="M51 22 69 24" stroke="#eaf1e9" strokeWidth="2"/></>
      : <><path d="M49 26 Q68 13 76 32 Q68 47 58 42 L56 36 Q65 34 65 29 Q60 27 53 34Z" fill={toolColor} stroke="#536b71" strokeWidth="3"/><path d="M52 28 65 20" stroke="#eef2df" strokeWidth="2"/></>}
  </>;
}

function FishArt({ name }: { name: string }) {
  const main = name==="blueglass-trout"?"#6098b6":name==="sunscale-perch"?"#e6b552":name==="moonfin-koi"?"#d77b63":"#8aaebb";
  return <>
    <ellipse cx="44" cy="77" rx="28" ry="5" fill="#304b32" opacity=".2"/>
    <path d="M15 48 4 31 5 64Z" fill="#6f8fa0" stroke="#4a6878" strokeWidth="2"/>
    <path d="M19 43 39 30 63 36 76 49 62 64 38 68 18 56Z" fill={main} stroke="#4b6878" strokeWidth="2"/>
    <path d="M39 31 48 17 58 37Z" fill="#779cac" stroke="#4b6878" strokeWidth="2"/>
    <path d="M42 65 52 79 62 62Z" fill="#789aa7" stroke="#4b6878" strokeWidth="2"/>
    <path d="M22 45 39 35 58 39 66 48 54 49 37 44Z" fill="#d8edf0" opacity=".35"/>
    {Array.from({length:4},(_,i)=><path key={i} d={`M${34+i*7} 40 l-5 19`} stroke={name==="sunscale-perch"?"#f8e4a2":"#e5f2eb"} strokeWidth="2" opacity=".6"/>)}
    <circle cx="64" cy="46" r="3" fill="#fff4dc"/><circle cx="65" cy="46" r="1.5" fill="#29393c"/>
    <path d="M65 57 Q72 59 76 55" stroke="#4c6878" strokeWidth="1.5" fill="none"/>
  </>;
}

function FoodArt({ name }: { name: string }) {
  if(name==="milk")return <>
    <ellipse cx="44" cy="78" rx="20" ry="5" fill="#304b32" opacity=".2"/>
    <path d="M34 20 54 20 54 27 60 34 59 69 51 77 34 74 27 67 28 34 34 27Z" fill="#91c7d3" stroke="#456d7a" strokeWidth="3"/>
    <path d="M34 20 54 20 54 27 34 27Z" fill="#f0ead7" stroke="#456d7a" strokeWidth="2"/>
    <path d="M33 39 53 39 53 66 34 64Z" fill="#edf5ed"/><path d="M37 45 49 45M37 53 49 53" stroke="#b8d9d7" strokeWidth="2"/>
    <path d="M30 34 57 34 59 42 29 42Z" fill="#e8d6a7"/>
  </>;
  if(name==="egg")return <>
    <ellipse cx="44" cy="77" rx="23" ry="5" fill="#304b32" opacity=".2"/>
    <path d="M44 17 Q62 18 67 47 Q70 68 53 75 Q33 80 23 62 Q18 43 31 25 Q37 17 44 17Z" fill="#f0e3c5" stroke="#8e795d" strokeWidth="3"/>
    <path d="M34 28 Q43 20 51 28 Q59 35 58 47" fill="none" stroke="#fff9e9" strokeWidth="4"/>
    <ellipse cx="43" cy="59" rx="9" ry="5" fill="#d9c7a6" opacity=".25"/>
  </>;
  if(name==="wool")return <>
    <ellipse cx="44" cy="77" rx="24" ry="5" fill="#304b32" opacity=".2"/>
    <g fill="#eee7d9" stroke="#a99d89" strokeWidth="2"><circle cx="30" cy="42" r="13"/><circle cx="44" cy="32" r="15"/><circle cx="58" cy="43" r="13"/><circle cx="56" cy="57" r="13"/><circle cx="39" cy="59" r="15"/><circle cx="27" cy="56" r="10"/></g>
    <path d="M34 27 44 22 52 29" fill="none" stroke="#fffdf2" strokeWidth="3"/>
  </>;
  if(name==="animal_feed")return <>
    <ellipse cx="44" cy="78" rx="24" ry="5" fill="#304b32" opacity=".2"/>
    <path d="M25 30 62 30 68 66 44 78 20 66Z" fill="#b68a51" stroke="#735137" strokeWidth="3"/>
    <path d="M25 30 44 23 62 30 60 39 27 39Z" fill="#d4b276" stroke="#735137" strokeWidth="2"/>
    <path d="M29 46 59 46M31 55 57 55M34 64 53 64" stroke="#e8c98d" strokeWidth="3"/>
    <path d="M39 26 44 18 49 26" fill="none" stroke="#745238" strokeWidth="3"/>
  </>;
  return <>
    <ellipse cx="44" cy="76" rx="30" ry="6" fill="#304b32" opacity=".22"/>
    <path d="M12 53 Q44 76 76 53 L69 69 Q44 86 19 69Z" fill="#9a6b49" stroke="#674a36" strokeWidth="2"/>
    <path d="M12 48 Q44 69 76 48 Q73 67 44 73 Q15 67 12 48Z" fill="#e8d6ae" stroke="#9f7957" strokeWidth="2"/>
    {name==="vegetable_stew" ? <>
      <path d="M20 48 Q44 29 68 48 Q65 64 44 65 Q23 64 20 48Z" fill="#a65f3b"/>
      <circle cx="32" cy="46" r="8" fill="#d98c43"/><circle cx="48" cy="42" r="7" fill="#83a655"/><circle cx="58" cy="52" r="7" fill="#d6b15a"/>
      <path d="M28 42 33 38 37 44M46 39 52 35 55 43" stroke="#f4d28c" strokeWidth="2"/>
    </> : name==="fruit_salad" ? <>
      <circle cx="29" cy="48" r="9" fill="#cf5c4d"/><circle cx="45" cy="43" r="9" fill="#e6bb4d"/><circle cx="59" cy="51" r="9" fill="#6f9b58"/>
      <path d="M27 38 30 33M44 34 46 29M58 42 61 36" stroke="#547b43" strokeWidth="3"/>
    </> : <>
      <path d="M21 52 Q30 27 48 36 Q64 31 68 53 Q54 67 35 62Z" fill="#e9c85e" stroke="#aa7c3a" strokeWidth="2"/>
      <path d="M26 50 Q42 39 62 48" stroke="#fff0be" strokeWidth="4" fill="none"/>
      <circle cx="38" cy="49" r="3" fill="#d96a43"/><circle cx="53" cy="46" r="3" fill="#6c9b52"/>
    </>}
  </>;
}

function BuildingArt({ name }: { name: string }) {
  return <>
    <ellipse cx="44" cy="78" rx="31" ry="6" fill="#304b32" opacity=".23"/>
    <path d="M12 40 44 18 77 40 75 68 44 83 13 68Z" fill="#8b674b" stroke="#614a37" strokeWidth="2"/>
    <path d="M12 40 44 18 77 40 44 58Z" fill="#b88a5e" stroke="#614a37" strokeWidth="2"/>
    <path d="M44 58 77 40 75 68 44 83Z" fill="#79563f"/>
    <path d="M44 58 13 40 13 68 44 83Z" fill="#9d7652"/>
    {name==="feed_mill" ? <>
      <path d="M23 51 23 34 44 19 65 34 65 67 23 67Z" fill="#b98554" stroke="#684a34" strokeWidth="3"/>
      <path d="M17 35 44 15 71 35" fill="none" stroke="#6e4b34" strokeWidth="5"/>
      <path d="M32 48 56 48 56 67 32 67Z" fill="#76513a"/><path d="M35 51 53 51 53 64 35 64Z" fill="#d3bd8f"/>
      <path d="M44 18 44 5M32 12 56 24M32 24 56 12" stroke="#6b5036" strokeWidth="4" strokeLinecap="square"/>
      <circle cx="44" cy="18" r="5" fill="#d9ba81" stroke="#6b5036" strokeWidth="2"/>
    </> : name==="vet_clinic" ? <>
      <path d="M15 41 44 20 73 41 69 69 19 69Z" fill="#b9c7a0" stroke="#637653" strokeWidth="3"/>
      <path d="M15 41 44 20 73 41" fill="none" stroke="#6d5338" strokeWidth="5"/>
      <path d="M36 38 52 38 52 53 36 53Z" fill="#f4e8ca" stroke="#587652" strokeWidth="2"/>
      <path d="M41 40 47 40 47 45 52 45 52 51 47 51 47 56 41 56 41 51 36 51 36 45 41 45Z" fill="#c75f51"/>
      <path d="M25 54 35 54 35 69 25 69Z" fill="#8b6240"/><path d="M57 52 66 52 66 63 57 63Z" fill="#a8d8d0"/>
    </> : name==="poultry_coop" ? <>
      <path d="M13 42 44 20 76 42 73 70 15 70Z" fill="#c79a62" stroke="#6e4c35" strokeWidth="3"/>
      <path d="M10 42 44 16 79 42" fill="#a74e42" stroke="#6f3c31" strokeWidth="3"/>
      <path d="M34 50 54 50 54 70 34 70Z" fill="#77523a"/>
      <path d="M21 46 29 46 29 55 21 55Z" fill="#a8d8d0" stroke="#805b3e" strokeWidth="2"/>
      <path d="M39 55 49 55 49 63 39 63Z" fill="#d7b27b"/>
      <path d="M18 72 70 72" stroke="#e2c08a" strokeWidth="4"/>
    </> : name==="dairy_shed" ? <>
      <path d="M14 42 44 20 74 42 70 70 18 70Z" fill="#d4c7a4" stroke="#6e593e" strokeWidth="3"/>
      <path d="M14 42 44 20 74 42" fill="none" stroke="#81593b" strokeWidth="5"/>
      <path d="M34 46 54 46 54 70 34 70Z" fill="#8c6040"/>
      <path d="M20 48 29 48 29 59 20 59Z" fill="#9ed1d4" stroke="#557c74" strokeWidth="2"/>
      <path d="M58 46 67 46 67 60 58 60Z" fill="#9ed1d4" stroke="#557c74" strokeWidth="2"/>
      <path d="M44 8 Q54 8 54 18 L54 31 34 31 34 18 Q34 8 44 8Z" fill="#edf1e4" stroke="#77806b" strokeWidth="3"/>
      <path d="M37 18 51 18" stroke="#9dc4bf" strokeWidth="3"/>
    </> : name==="wool_loft" ? <>
      <path d="M13 43 44 20 75 43 71 70 17 70Z" fill="#a77e56" stroke="#694d38" strokeWidth="3"/>
      <path d="M9 43 44 15 79 43" fill="#725039" stroke="#583e2d" strokeWidth="3"/>
      <path d="M25 39 63 39 63 54 25 54Z" fill="#d5c39e" stroke="#6e5036" strokeWidth="2"/>
      <path d="M29 44 59 44M29 49 59 49" stroke="#9a805e" strokeWidth="2"/>
      <path d="M35 54 35 70M53 54 53 70" stroke="#6c4d35" strokeWidth="4"/>
      <path d="M19 70 69 70" stroke="#e1c38f" strokeWidth="4"/>
    </> : name==="glasshouse" ? <>
      <path d="M23 39 44 25 66 39 66 58 44 70 23 58Z" fill="#a8d7d0" stroke="#476d61" strokeWidth="2"/>
      <path d="M44 26 44 68M23 39 66 58M66 39 23 58" stroke="#e9f2de" strokeWidth="2"/>
      <path d="M33 61 36 51 41 54 39 65M50 57 54 47 59 50 55 65" fill="#6b9e53" stroke="#426d47" strokeWidth="1.5"/>
    </> : name==="market"||name==="seed-stall" ? <>
      <path d="M13 40 44 19 76 40 73 70 15 70Z" fill="#8f613e" stroke="#614732" strokeWidth="2"/>
      <path d="M13 40 44 19 76 40 44 55Z" fill="#d7b17a" stroke="#79553b" strokeWidth="2"/>
      <path d="M18 38 26 25 44 18 62 25 71 38Z" fill="#b95f4c" stroke="#794436" strokeWidth="2"/>
      <path d="M27 28 36 22 36 40 27 44Z" fill="#f0d59c"/><path d="M36 22 53 22 53 47 36 47Z" fill="#d77b55"/>
      <path d="M53 22 63 28 71 40 53 47Z" fill="#f0d59c"/>
      <path d="M20 53 68 53 65 66 23 66Z" fill="#b7844e"/>
      <circle cx="31" cy="53" r="5" fill="#d65d4d"/><circle cx="45" cy="53" r="5" fill="#e4bd4e"/><circle cx="58" cy="53" r="5" fill="#6e9a55"/>
      <path d="M19 68 68 68" stroke="#f3d6a1" strokeWidth="3"/>
    </> : <>
      <path d="M26 43 44 31 62 43 62 59 44 70 26 59Z" fill="#edd6a7" stroke="#74533b" strokeWidth="2"/>
      <path d="M38 66 38 52 49 46 55 50 55 72 44 78Z" fill="#5c4432"/>
      <path d="M31 44 44 35 57 44" fill="none" stroke="#fff0ca" strokeWidth="2"/>
      <path d="M17 65 44 77 70 65" fill="none" stroke="#d4b17f" strokeWidth="2"/>
    </>}
  </>;
}

function UtilityArt({ name }: { name: string }) {
  if(name==="plank")return <><ellipse cx="44" cy="77" rx="26" ry="5" fill="#304b32" opacity=".2"/><path d="M17 36 63 22 72 38 26 53Z" fill="#a87549" stroke="#68472f" strokeWidth="3"/><path d="M26 53 72 38 72 58 26 73Z" fill="#805335" stroke="#68472f" strokeWidth="3"/><path d="M21 39 63 26M31 60 67 48" stroke="#e3bc7f" strokeWidth="3"/></>;
  if(name==="stone_brick"||name==="stone-brick")return <><ellipse cx="44" cy="78" rx="24" ry="5" fill="#304b32" opacity=".2"/><path d="M17 36 45 23 72 36 44 50Z" fill="#b8c0b7" stroke="#626e65" strokeWidth="3"/><path d="M17 36 44 50 44 72 17 58Z" fill="#8a968d" stroke="#626e65" strokeWidth="3"/><path d="M44 50 72 36 72 58 44 72Z" fill="#707d75" stroke="#626e65" strokeWidth="3"/><path d="M24 38 44 29 63 38 44 46Z" fill="#e1e5d9"/></>;
  if(name==="rope")return <><ellipse cx="44" cy="77" rx="25" ry="5" fill="#304b32" opacity=".2"/><path d="M28 31 Q62 18 61 42 Q60 60 30 57 Q17 53 24 41 Q33 30 50 39 Q62 48 49 56 Q38 62 32 51" fill="none" stroke="#8c6740" strokeWidth="9" strokeLinecap="round"/><path d="M28 31 Q62 18 61 42 Q60 60 30 57 Q17 53 24 41 Q33 30 50 39 Q62 48 49 56 Q38 62 32 51" fill="none" stroke="#dfbd83" strokeWidth="3" strokeDasharray="3 3" strokeLinecap="round"/></>;
  if(name==="sturdy_crate"||name==="sturdy-crate"||name==="crate")return <><ellipse cx="44" cy="78" rx="28" ry="5" fill="#304b32" opacity=".2"/><path d="M18 31 44 19 72 31 45 44Z" fill="#c5955c" stroke="#6e4b33" strokeWidth="3"/><path d="M18 31 45 44 45 74 18 59Z" fill="#95633f" stroke="#6e4b33" strokeWidth="3"/><path d="M45 44 72 31 72 59 45 74Z" fill="#7d5338" stroke="#6e4b33" strokeWidth="3"/><path d="M25 35 25 58 38 65 38 42ZM52 42 65 36 65 55 52 62Z" fill="#d5a66d" opacity=".7"/><path d="M45 44 45 74M18 31 45 44 72 31" stroke="#e1bb84" strokeWidth="3"/></>;
  if(name==="token")return <><ellipse cx="44" cy="78" rx="22" ry="5" fill="#304b32" opacity=".2"/><circle cx="44" cy="43" r="28" fill="#8c642f" stroke="#634729" strokeWidth="4"/><circle cx="44" cy="40" r="24" fill="#e6bd59" stroke="#fff0b1" strokeWidth="2"/><circle cx="44" cy="40" r="18" fill="#f6d979" stroke="#b8873e" strokeWidth="2"/><path d="M44 27 Q55 27 55 36 Q55 43 44 44 Q33 45 34 54 Q35 62 47 59 Q53 58 55 54" fill="none" stroke="#805b30" strokeWidth="4"/><path d="M44 22 44 64" stroke="#805b30" strokeWidth="2"/></>;
  if(name==="heart")return <><path d="M44 75 15 48 Q8 27 27 23 Q39 21 44 36 Q50 20 64 23 Q82 29 73 49Z" fill="#d96e70" stroke="#874b48" strokeWidth="3"/><path d="M25 31 Q35 26 40 38" stroke="#f5b2a9" strokeWidth="4" fill="none"/></>;
  if(name==="lock")return <><ellipse cx="44" cy="78" rx="23" ry="5" fill="#304b32" opacity=".2"/><path d="M29 43 29 32 Q29 15 44 15 Q60 15 60 32 L60 44" fill="none" stroke="#8b6948" strokeWidth="8"/><path d="M23 40 65 40 69 72 44 82 19 72Z" fill="#c49a5e" stroke="#76533a" strokeWidth="3"/><circle cx="44" cy="55" r="5" fill="#684b35"/><path d="M44 58 41 66 47 66Z" fill="#684b35"/></>;
  if(name==="check")return <><ellipse cx="44" cy="78" rx="22" ry="5" fill="#304b32" opacity=".2"/><path d="M44 10 70 24 67 56 44 78 21 56 18 24Z" fill="#77a55b" stroke="#416f43" strokeWidth="3"/><path d="M29 43 40 55 60 31" fill="none" stroke="#f7f3d9" strokeWidth="7" strokeLinecap="square"/></>;
  if(name==="milestone"||name==="star")return <><ellipse cx="44" cy="78" rx="25" ry="5" fill="#304b32" opacity=".2"/><path d="M44 12 52 31 73 32 57 46 62 67 44 55 26 67 31 46 15 32 36 31Z" fill="#e1b74b" stroke="#986d36" strokeWidth="3"/><path d="M44 20 49 34 63 35 52 44 56 57 44 49 32 57 36 44 25 35 39 34Z" fill="#f6d878"/></>;
  if(name==="wood")return <><ellipse cx="44" cy="78" rx="25" ry="5" fill="#304b32" opacity=".2"/><path d="M22 40 64 29 69 43 28 55Z" fill="#805236" stroke="#563b2c" strokeWidth="3"/><path d="M28 55 69 43 69 61 28 73Z" fill="#a36f43" stroke="#563b2c" strokeWidth="3"/><ellipse cx="28" cy="47" rx="7" ry="15" transform="rotate(-15 28 47)" fill="#d19b61" stroke="#704a31" strokeWidth="2"/><ellipse cx="28" cy="47" rx="3" ry="9" fill="#8d5b39"/></>;
  if(name==="stone")return <><ellipse cx="44" cy="78" rx="25" ry="5" fill="#304b32" opacity=".2"/><path d="M17 63 24 36 43 20 63 31 73 61 56 74 31 72Z" fill="#89918a" stroke="#566158" strokeWidth="3"/><path d="M24 39 43 24 58 35 46 45 29 51Z" fill="#c6cdc0"/><path d="M29 55 45 47 65 54 58 68 36 68Z" fill="#707a73"/></>;
  if(name==="fiber")return <><ellipse cx="44" cy="78" rx="22" ry="5" fill="#304b32" opacity=".2"/><path d="M44 73 44 25M42 57 24 34 20 41 38 63M46 53 65 27 70 34 50 62M44 45 31 21 39 19 48 43" fill="none" stroke="#5e914d" strokeWidth="6" strokeLinecap="round"/><path d="M43 68 22 74 64 74Z" fill="#a87c4e"/></>;
  if(name==="toolbox")return <><ellipse cx="44" cy="77" rx="28" ry="5" fill="#304b32" opacity=".2"/><path d="M19 34 69 34 73 69 15 69Z" fill="#a36c43" stroke="#66472f" strokeWidth="3"/><path d="M29 35 29 24 Q29 17 36 17 L52 17 Q59 17 59 24 L59 35" fill="none" stroke="#76513a" strokeWidth="6"/><path d="M17 46 71 46" stroke="#d4a06a" strokeWidth="4"/><path d="M38 48 50 48 50 58 38 58Z" fill="#e4c48c" stroke="#76513a" strokeWidth="2"/></>;
  if (name==="water") return <><path d="M44 15 Q25 40 25 52 Q25 69 44 72 Q63 69 63 52 Q63 40 44 15Z" fill="#75bbd2" stroke="#3f7e95" strokeWidth="3"/><path d="M36 50 Q37 39 47 31" fill="none" stroke="#e2f5f5" strokeWidth="4" strokeLinecap="round"/></>;
  if (name==="harvest"||name==="basket") return <><path d="M18 39 70 39 64 70 25 70Z" fill="#b9804d" stroke="#704d35" strokeWidth="3"/><path d="M24 39 Q44 5 65 39" fill="none" stroke="#80583b" strokeWidth="6"/><path d="M23 49 66 49M25 59 64 59" stroke="#e4bd80" strokeWidth="3"/><path d="M30 37 Q42 25 53 37" stroke="#699652" strokeWidth="5" fill="none"/></>;
  if (name==="pin"||name==="location") return <><path d="M44 79 Q14 48 22 33 Q25 13 44 13 Q65 13 68 33 Q74 50 44 79Z" fill="#c75e4e" stroke="#75483b" strokeWidth="3"/><circle cx="44" cy="35" r="10" fill="#fff0d4" stroke="#75483b" strokeWidth="2"/></>;
  if (name==="sun"||name==="weather") return <><circle cx="44" cy="45" r="17" fill="#efbd4d" stroke="#a9783d" strokeWidth="3"/>{Array.from({length:8},(_,i)=><path key={i} d="M44 9 44 19" stroke="#d99f38" strokeWidth="5" strokeLinecap="round" transform={`rotate(${i*45} 44 45)`}/>)}</>;
  if (name==="journal"||name==="delivery"||name==="crate"||name==="market") return <><path d="M20 24 62 17 69 65 27 73Z" fill="#bb8954" stroke="#6d4b36" strokeWidth="3"/><path d="M27 29 59 24 64 61 32 66Z" fill="#f1dfb9"/><path d="M34 38 56 34M35 47 58 43M36 56 53 53" stroke="#9b704c" strokeWidth="3"/></>;
  if (name==="notice"||name==="message") return <><path d="M15 22 73 22 73 59 48 59 32 73 32 59 15 59Z" fill="#e5d5ae" stroke="#8e6948" strokeWidth="3"/><path d="M26 35 62 35M26 45 53 45" stroke="#97704f" strokeWidth="3"/></>;
  if (name==="seedling"||name==="plant") return <><path d="M44 68 44 36" stroke="#4f8247" strokeWidth="5"/><path d="M44 50 Q19 51 19 31 Q38 25 44 43 Q51 21 70 28 Q70 49 44 50Z" fill="#70a45a" stroke="#477a44" strokeWidth="2"/><path d="M45 42 60 31M42 46 27 37" stroke="#c0d88b" strokeWidth="2"/><path d="M20 71 44 62 68 71 44 81Z" fill="#9d704b"/></>;
  return <><ellipse cx="44" cy="75" rx="25" ry="5" fill="#304b32" opacity=".2"/><path d="M18 63 44 31 70 63 44 77Z" fill="#81a65d" stroke="#547a45" strokeWidth="2"/><path d="M28 60 44 42 60 60 44 69Z" fill="#c5d98a"/></>;
}

export function FarmIcon({ name, className, ...props }: FarmIconProps) {
  const kind = kindFor(name);
  return <svg className={`farm-icon ${className || ""}`.trim()} viewBox="0 0 88 88" width="1em" height="1em" role="img" aria-label={name.replaceAll("_"," ").replaceAll("-"," ")} focusable="false" {...props}>
    {kind==="crop" ? <CropArt name={name}/> : kind==="animal" ? <AnimalArt name={name}/> : kind==="tool" ? <ToolArt name={name}/> : kind==="fish" ? <FishArt name={name}/> : kind==="food" ? <FoodArt name={name}/> : kind==="building" ? <BuildingArt name={name}/> : <UtilityArt name={name}/>}
  </svg>;
}
