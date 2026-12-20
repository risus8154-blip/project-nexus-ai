import { lazy, Suspense, useEffect, useMemo, useState, type FormEvent } from "react";
import type Phaser from "phaser";
import { playFarmSfx, unlockFarmAudio } from "./game/audio";
import type { FarmScene } from "./game/FarmScene";
import { EventBus } from "./game/EventBus";
const InfinityWorldPreview = lazy(() => import("./InfinityWorldPreview").then(module => ({ default: module.InfinityWorldPreview })));
import { CROPS, FRUITS, canHarvest, cropStage, type CropId, type FieldCropId, type FruitId, type PlotState } from "./game/crops";
import { FruitPatch, type FruitPlotState } from "./FruitPatch";
import { FishingPractice } from "./FishingPractice";
import { NOVARA_FISH_CATALOGUE } from "./fishCatalog";
import { SkillTree } from "./SkillTree";
import { CookingKitchen } from "./CookingKitchen";
import { NpcDeliveryBoard } from "./NpcDeliveryBoard";
import { GatheringWorkshop, type WorkshopState } from "./GatheringWorkshop";
import { AnimalYard, type AnimalYardState, type AnimalType } from "./AnimalYard";
import { FarmIcon } from "./FarmIcon";
import { isCropInSeason, normalizeSeasonInfo, type SeasonName } from "./game/season";
import { NovaraApiError, establishTelegramSession, saveTelegramPlayerProfile, getFarmingState, submitFarmingAction, submitFarmingMarketAction, submitFarmingLandUpgrade, submitFarmingDeliveryClaim, submitFarmingChoreClaim, submitFarmingDailyTokenRewardClaim, submitFarmingShopSale, submitFarmingFruitAction, submitFarmingWorkshopAction, submitFarmingAnimalAction, submitFarmingBreedAnimals, submitFarmingBarnUpgrade, submitFarmingAnimalCareAction, submitFarmingAnimalFeedProduction, submitFarmingAnimalBuildingUpgrade, submitFarmingCook, type FarmApiState, type FarmingActionResponse } from "./game/auth";

type Snapshot = { plots: PlotState[]; fruitPlots:FruitPlotState[]; selected: number; seeds: Record<string, number>; inventory: Record<string, number>; tokens: number; xp: number; xpLevel:number; xpIntoLevel:number; xpToNextLevel:number; xpDailyCap:number; xpEarnedToday:number; xpRemainingToday:number; landLevel:number; nextLandLevel:number|null; landUpgradeEligible:boolean; landUpgradeConfigured:boolean; landUpgradeCost:string|null;  dailyTokenRewardConfigured:boolean; seedShop:Array<{itemId:FieldCropId;season:SeasonName;stockRemaining:number;maxStock:number;restockAt:string}>; selectedSeed: FieldCropId; market: Array<{id:string;itemId:string;quantity:number;priceEach:number;sellerName?:string;isMine?:boolean}>; taskDay:string; deliveryOrderCount:number; season:{name:SeasonName;day:number;week:number;timezone:"UTC";serverTime:string;startsAt:string;nextSeason:SeasonName;nextSeasonAt:string;receivedAtMs:number}|null; deliveries:Array<{orderNo:number;itemId:CropId;quantity:number;xpReward:number;completed:boolean}>; chores:Array<{choreId:"plant"|"water"|"harvest";title:string;target:number;progress:number;xpReward:number;claimed:boolean}>; gathering:WorkshopState|null; animals:AnimalYardState|null };
type MarketFishId = "silver_minnow"|"sunscale_perch"|"reed_carp"|"blueglass_trout"|"moonfin_koi";
type MarketItemId = CropId|"wood"|"stone"|"fiber"|"plank"|"stone_brick"|"rope"|"sturdy_crate"|"egg"|"milk"|"wool"|"animal_feed"|MarketFishId;
type AuthState = "checking" | "preview" | "profile-required" | "ready" | "error";
const formatGrowTime=(seconds:number)=>{
  const total=Math.max(0,Math.ceil(seconds));
  const days=Math.floor(total/86400);
  const hours=Math.floor(total%86400/3600);
  const minutes=Math.floor(total%3600/60);
  const secs=total%60;
  const parts:string[]=[];
  if(days)parts.push(days+" day"+(days===1?"":"s"));
  if(hours)parts.push(hours+" hr");
  if(minutes)parts.push(minutes+" min");
  if(secs||parts.length===0)parts.push(secs+" sec");
  return parts.join(" ");
};
const initial: Snapshot = { plots: Array.from({length:16},()=>({cropId:null,plantedAt:null,watered:false})), fruitPlots:[], selected:0, seeds:{sunflower:4,potato:3,rhubarb:1}, inventory:{}, tokens:30, xp:0, xpLevel:1, xpIntoLevel:0, xpToNextLevel:1206, xpDailyCap:25, xpEarnedToday:0, xpRemainingToday:25, landLevel:1, nextLandLevel:2, landUpgradeEligible:false, landUpgradeConfigured:false, landUpgradeCost:null,  dailyTokenRewardConfigured:false, seedShop:[], selectedSeed:"sunflower", market:[], taskDay:"", deliveryOrderCount:2, season:null, deliveries:[], chores:[], gathering:null, animals:null };

export default function App() {
  const [snapshot,setSnapshot] = useState<Snapshot>(initial);
  const [clockNow,setClockNow] = useState(Date.now());
  const [authState,setAuthState] = useState<AuthState>("checking");
  const [sessionToken,setSessionToken] = useState("");
  const [farmLoaded,setFarmLoaded] = useState(false);
  const [landUpgradePending,setLandUpgradePending] = useState(false);
  const [boardPending,setBoardPending] = useState("");
  const [sellItem,setSellItem] = useState<MarketItemId>("sunflower");
  const [sellQuantity,setSellQuantity] = useState("1");
  const [sellPrice,setSellPrice] = useState("2");
  const [serverSnapshot,setServerSnapshot] = useState<Snapshot|null>(null);
  const [authError,setAuthError] = useState("");
  const [profileName,setProfileName] = useState("");
  const [profileAge,setProfileAge] = useState("18");
  const [adultConfirmed,setAdultConfirmed] = useState(false);
  const [profileSaving,setProfileSaving] = useState(false);
  const [displayName,setDisplayName] = useState("Little Farmer");
  const [message,setMessage] = useState("A sunny new day! Choose a plot and plant your first seed.");
  const [game,setGame] = useState<Phaser.Game | null>(null);
  const [farmSceneReady,setFarmSceneReady] = useState(false);
  const [farmToolsOpen,setFarmToolsOpen] = useState(false);
  const [treePlacementMode,setTreePlacementMode] = useState(false);
  const [infinityPreviewOpen,setInfinityPreviewOpen] = useState(false);
  const fromApiState = (data:FarmApiState,current:Snapshot=snapshot):Snapshot => ({
    plots:Array.from({length:16},(_,i)=>{const p=(data.plots||[]).find(x=>x.plotIndex===i);return {cropId:p?.cropId??null,plantedAt:p?.plantedAt?Date.parse(p.plantedAt):null,watered:p?.watered===true};}),
    selected:current.selected,fruitPlots:(data.fruitPlots||[]).map(p=>({...p})),seeds:data.seeds||{},inventory:data.inventory||{},tokens:Number(data.tokens||0),xp:Number(data.xp||0),
    xpLevel:Number(data.xpLevel||1),xpIntoLevel:Number(data.xpIntoLevel||0),xpToNextLevel:Number(data.xpToNextLevel??1206),xpDailyCap:Number(data.xpDailyCap||25),xpEarnedToday:Number(data.xpEarnedToday||0),xpRemainingToday:Number(data.xpRemainingToday??25),
    landLevel:Number(data.landLevel||1),nextLandLevel:data.nextLandLevel??null,landUpgradeEligible:data.landUpgradeEligible===true,
    landUpgradeConfigured:data.landUpgradeConfigured===true,landUpgradeCost:data.landUpgradeCost===null||data.landUpgradeCost===undefined?null:String(data.landUpgradeCost),dailyTokenRewardConfigured:data.dailyTokenRewardConfigured===true,seedShop:data.seedShop||[],
    selectedSeed:snapshot.selectedSeed,market:data.market||[],taskDay:data.taskDay||"",deliveryOrderCount:Number(data.deliveryOrderCount||2),season:normalizeSeasonInfo(data.season)?{...normalizeSeasonInfo(data.season)!,receivedAtMs:Date.now()}:null,deliveries:data.deliveries||[],chores:data.chores||[],gathering:data.gathering||null,animals:{animals:data.animals||[],maxAnimals:data.maxAnimals||10,barnLevel:data.barnLevel||1,buildings:data.animalBuildings||{}}
  });
  const applyFarmingActionResponse = async (data:FarmingActionResponse):Promise<boolean> => {
    let state:FarmApiState|null = null;
    if(data.stateRefreshPending){
      try{state=await getFarmingState(sessionToken);}
      catch{
        setMessage("Action saved successfully. Farm sync is temporarily unavailable; reopen the farm to refresh your balance and inventory.");
        return false;
      }
    }else{
      state=data as FarmApiState;
    }
    const next=fromApiState(state);
    setServerSnapshot(next);setSnapshot(next);
    return true;
  };
  useEffect(()=>{const timer=window.setInterval(()=>setClockNow(Date.now()),1000);return()=>window.clearInterval(timer);},[]);
  const serverNowMs=snapshot.season?Date.parse(snapshot.season.serverTime)+(clockNow-snapshot.season.receivedAtMs):clockNow;
  const seasonRemainingMs=snapshot.season?Math.max(0,Date.parse(snapshot.season.nextSeasonAt)-serverNowMs):0;
  const formatCountdown=(ms:number)=>{const total=Math.floor(ms/1000);const days=Math.floor(total/86400);const hours=Math.floor(total%86400/3600);const minutes=Math.floor(total%3600/60);const seconds=total%60;return days>0?`${days}d ${hours}h ${minutes}m`:hours>0?`${hours}h ${minutes}m ${seconds}s`:`${minutes}m ${seconds}s`;};
  const selectedPlot = snapshot.plots[snapshot.selected];
  const crop = useMemo(()=>CROPS.find((item)=>item.id===selectedPlot?.cropId),[selectedPlot]);
  const totalHarvest = Object.values(snapshot.inventory).reduce((sum,value)=>sum+value,0);
  const growthStage = selectedPlot?.cropId ? cropStage(selectedPlot) : 0;
  const readyToHarvest = canHarvest(selectedPlot);
  useEffect(()=>{
    let active = true;
    const webApp = window.Telegram?.WebApp;
    if (!webApp?.initData) {
      if (import.meta.env.DEV || import.meta.env.MODE === "browser-test") setAuthState("preview");
      else { setAuthError("Open NOVARA Farming from the official Telegram bot menu."); setAuthState("error"); }
      return () => { active = false; };
    }
    establishTelegramSession(webApp).then(({sessionToken: token, stats})=>{
      if (!active) return;
      setSessionToken(token);
      if (typeof stats.playerName === "string" && stats.playerName) setDisplayName(stats.playerName);
      setAuthState(stats.profileComplete === true ? "ready" : "profile-required");
    }).catch((error: unknown)=>{
      if (!active) return;
      setAuthError(error instanceof Error ? error.message : "Secure Telegram sign-in failed.");
      setAuthState("error");
    });
    return () => { active = false; };
  },[]);
  const submitProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!adultConfirmed) { setAuthError("Please confirm that you are 18 or older."); return; }
    setProfileSaving(true); setAuthError("");
    try {
      const stats = await saveTelegramPlayerProfile(sessionToken, profileName, Number(profileAge));
      if (typeof stats.playerName === "string" && stats.playerName) setDisplayName(stats.playerName);
      else setDisplayName(profileName.trim());
      setAuthState("ready");
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Profile could not be saved.");
    } finally { setProfileSaving(false); }
  };
  useEffect(()=>{
    if(authState!=="ready")return;
    let active=true;
    getFarmingState(sessionToken).then(data=>{if(!active)return;const next=fromApiState(data);setServerSnapshot(next);setSnapshot(next);setFarmLoaded(true);})
      .catch((error:unknown)=>{if(!active)return;setAuthError(error instanceof Error?error.message:"Farm data could not be loaded.");setAuthState("error");});
    return()=>{active=false;};
  },[authState,sessionToken]);
  useEffect(()=>{
    if(authState!=="ready"||!farmLoaded)return;
    const timer=window.setInterval(()=>{
      getFarmingState(sessionToken).then(data=>{setSnapshot(current=>fromApiState(data,current));setServerSnapshot(current=>fromApiState(data,current||snapshot));}).catch((error:unknown)=>{if(error instanceof NovaraApiError&&(error.status===401||error.status===403)){setAuthError(error.message);setAuthState("error");}});
    },60000);
    return()=>window.clearInterval(timer);
  },[authState,farmLoaded,sessionToken]);
  useEffect(()=>{
    if ((authState !== "ready" && authState !== "preview") || (authState==="ready"&&!farmLoaded)) return;
    let disposed=false;
    let instance:Phaser.Game|null=null;
    let sceneReadyTimer:number|undefined;
    const clearSceneReadyTimer=()=>{
      if(sceneReadyTimer!==undefined){window.clearTimeout(sceneReadyTimer);sceneReadyTimer=undefined;}
    };
    const onWindowError=(event:ErrorEvent)=>{
      if(disposed)return;
      const target=event.target;
      const failedResource=target instanceof HTMLScriptElement||target instanceof HTMLLinkElement||target instanceof HTMLImageElement;
      const detail=(event.message||"A browser resource failed to load.").slice(0,240);
      if(!failedResource&&detail==="Script error.")return;
      setAuthError(`Farm runtime error: ${detail}. Code: FARM_WEBVIEW_RUNTIME`);
      setAuthState("error");
    };
    const onUnhandledRejection=(event:PromiseRejectionEvent)=>{
      if(disposed)return;
      const detail=(event.reason instanceof Error?event.reason.message:String(event.reason??"Unknown rejection")).slice(0,240);
      setAuthError(`Farm startup rejected: ${detail}. Code: FARM_WEBVIEW_REJECTION`);
      setAuthState("error");
    };
    const sync = (state:Partial<Snapshot>)=>setSnapshot(current=>({...current,...state}));
    const selected = (_index:number,_plot:PlotState,state:Partial<Snapshot>)=>setSnapshot(current=>({...current,...state}));
    const openFarmTools = (destination:"seeds"|"market")=>{
      setFarmToolsOpen(true);
      window.setTimeout(()=>{
        document.getElementById(destination==="seeds"?"shop":"player-market")?.scrollIntoView({behavior:"smooth",block:"start"});
      },100);
    };
    // Phaser's constructor boots asynchronously. Do not touch the scene until
    // its create() method has built the world and emitted farm-ready.
    const onReady = (state:Partial<Snapshot>)=>{
      if(disposed)return;
      clearSceneReadyTimer();
      sync(state);
      setFarmSceneReady(true);
    };
    setFarmSceneReady(false);
    window.addEventListener("error",onWindowError,true);
    window.addEventListener("unhandledrejection",onUnhandledRejection);
    sceneReadyTimer=window.setTimeout(()=>{
      if(disposed)return;
      setAuthError("Farm graphics did not finish starting on this device. Code: FARM_SCENE_START_TIMEOUT");
      setAuthState("error");
    },20000);
    EventBus.on("farm-ready",onReady);
    EventBus.on("farm-state",sync);
    EventBus.on("plot-selected",selected);
    EventBus.on("open-farm-tools",openFarmTools);
    Promise.all([
      import("phaser"),
      import("phaser3-rex-plugins/templates/ui/ui-plugin.js"),
      import("./game/FarmScene")
    ]).then(([phaserModule,rexModule,sceneModule])=>{
      if(disposed)return;
      try {
        const PhaserRuntime=phaserModule.default;
        instance = new PhaserRuntime.Game({ type: PhaserRuntime.AUTO, parent:"farm-game", width:560, height:520, resolution:Math.min(Math.max(window.devicePixelRatio||1,1.5),2), backgroundColor:"#8fbd69", pixelArt:true, antialias:false, roundPixels:true, scale:{mode:PhaserRuntime.Scale.RESIZE,width:560,height:520}, scene:[sceneModule.FarmScene], plugins:{scene:[{key:"rexUI",plugin:rexModule.default,mapping:"rexUI"}]} });
        setGame(instance);
      } catch(error) {
        clearSceneReadyTimer();
        setAuthError(error instanceof Error?error.message:"Farm graphics could not be started.");
        setAuthState("error");
      }
    }).catch((error:unknown)=>{
      if(disposed)return;
      clearSceneReadyTimer();
      setAuthError(error instanceof Error?error.message:"Farm graphics could not be loaded.");
      setAuthState("error");
    });
    return ()=>{
      disposed=true;
      clearSceneReadyTimer();
      window.removeEventListener("error",onWindowError,true);
      window.removeEventListener("unhandledrejection",onUnhandledRejection);
      EventBus.off("farm-ready",onReady);
      EventBus.off("farm-state",sync);
      EventBus.off("plot-selected",selected);
      EventBus.off("open-farm-tools",openFarmTools);
      instance?.destroy(true);
      setGame(null);
      setFarmSceneReady(false);
    };
  },[authState,farmLoaded]);
  const scene = () => game?.scene.getScene("FarmScene") as FarmScene | undefined;
  useEffect(()=>{
    const syncPlacementMode=(enabled:boolean)=>setTreePlacementMode(enabled);
    EventBus.on("tree-placement-mode",syncPlacementMode);
    return()=>{EventBus.off("tree-placement-mode",syncPlacementMode);};
  },[]);
  const toggleTreePlacement = () => {
    if(treePlacementMode){scene()?.cancelTreePlacement();setTreePlacementMode(false);setMessage("Tree layout saved on this device.");return;}
    const enabled=scene()?.setTreePlacementMode(true)??false;
    setTreePlacementMode(enabled);
    if(enabled)setMessage("Drag an orchard tree or garden decoration to move it. Select an object, then rotate it if needed.");
  };
  const rotateTreePlacement = () => {
    if(scene()?.rotateSelectedEdgeTree())setMessage("Tree rotated and saved on this device.");
    else setMessage("Select a garden object first, then use Rotate.");
  };
  useEffect(()=>{if(game&&farmSceneReady)scene()?.setSeason(snapshot.season?.name??"Spring");},[game,farmSceneReady,snapshot.season?.name]);
  useEffect(()=>{
    if(!game||!farmSceneReady)return;
    const preference=window.matchMedia("(prefers-reduced-motion: reduce)");
    const syncMotionPreference=()=>scene()?.setReducedMotion(preference.matches);
    const syncVisibility=()=>{if(document.hidden)game.loop.sleep();else game.loop.wake();};
    syncMotionPreference();
    syncVisibility();
    preference.addEventListener("change",syncMotionPreference);
    document.addEventListener("visibilitychange",syncVisibility);
    return()=>{
      preference.removeEventListener("change",syncMotionPreference);
      document.removeEventListener("visibilitychange",syncVisibility);
    };
  },[game,farmSceneReady]);
  useEffect(()=>{if(!game||!farmSceneReady)return;const serverTime=snapshot.season?Date.parse(snapshot.season.serverTime)+(clockNow-snapshot.season.receivedAtMs):clockNow;scene()?.setWorldTime(new Date(serverTime).getUTCHours()+new Date(serverTime).getUTCMinutes()/60);},[game,farmSceneReady,clockNow,snapshot.season?.serverTime,snapshot.season?.receivedAtMs]);
  useEffect(()=>{if(game&&farmSceneReady&&serverSnapshot)scene()?.applyServerSnapshot(serverSnapshot);},[game,farmSceneReady,serverSnapshot]);
  const refreshFarm=async(action:"buy_seed"|"plant"|"water"|"harvest",plotIndex?:number,cropId?:string)=>{
    const data=await submitFarmingAction(sessionToken,action,plotIndex,cropId);
    if(!await applyFarmingActionResponse(data))return;
    playFarmSfx(action==="plant"||action==="water"||action==="harvest"?action:"seed");
    setMessage(action==="harvest"?"Harvest saved securely! NOVARA Tokens updated.":action==="buy_seed"?"Seed purchased with NOVARA Tokens.":"Farm action saved securely.");
  };
  const act = (name:"plant"|"water"|"harvest") => {
    unlockFarmAudio();
    if(authState==="preview"){const result=scene()?.[name]();if(result){setMessage(result.message);if(result.ok)playFarmSfx(name);}return;}
    const cropId=name==="plant"?snapshot.selectedSeed:undefined;
    refreshFarm(name,snapshot.selected,cropId).catch((error:unknown)=>setMessage(error instanceof Error?error.message:"Farm action failed."));
  };
  const buy = (id:FieldCropId) => {
    unlockFarmAudio();
    const crop=CROPS.find(item=>item.id===id);
    if(crop&&snapshot.xpLevel<crop.unlockLevel){setMessage(`Reach XP Level ${crop.unlockLevel} to unlock ${crop.name}.`);return;}
    if(authState==="preview"){const result=scene()?.buySeed(id);if(result){setMessage(result.message);if(result.ok)playFarmSfx("seed");}return;}
    refreshFarm("buy_seed",undefined,id).catch((error:unknown)=>setMessage(error instanceof Error?error.message:"Seed purchase failed."));
  };
  const upgradeLand=async()=>{
    if(authState!=="ready"||!snapshot.landUpgradeEligible||!snapshot.landUpgradeConfigured||landUpgradePending)return;
    setLandUpgradePending(true);
    try{
      const data=await submitFarmingLandUpgrade(sessionToken);
      if(!await applyFarmingActionResponse(data))return;
      setMessage("Land upgraded successfully using NOVARA Tokens!");
    }catch(error){setMessage(error instanceof Error?error.message:"Land upgrade failed.");}
    finally{setLandUpgradePending(false);}
  };
  const marketAction=async(action:"list"|"buy"|"cancel",details:Record<string,unknown>)=>{
    if(authState==="preview"){setMessage("Player marketplace is available after secure Telegram sign-in.");return;}
    try{const data=await submitFarmingMarketAction(sessionToken,action,details);if(!await applyFarmingActionResponse(data))return;setMessage(action==="list"?"Your item is now listed in the NOVARA Market.":action==="cancel"?"Listing cancelled; your items have been returned to storage.":"Trade complete! Items and NOVARA Tokens have been transferred securely.");}
    catch(error){setMessage(error instanceof Error?error.message:"Marketplace action failed.");}
  };
  const sellToShop=async(itemId:CropId,quantity:number)=>{
    if(authState!=="ready"||quantity<1)return;
    try{const data=await submitFarmingShopSale(sessionToken,itemId,quantity);if(!await applyFarmingActionResponse(data))return;setMessage(`Sold ${quantity} ${itemId} for fixed NOVARA Token shop price.`);}
    catch(error){setMessage(error instanceof Error?error.message:"Shop sale failed.");}
  };
  const claimDelivery=async(orderNo:number)=>{
    if(authState!=="ready"||boardPending)return;
    setBoardPending("delivery:"+orderNo);
    try{const data=await submitFarmingDeliveryClaim(sessionToken,orderNo);if(!await applyFarmingActionResponse(data))return;setMessage("Delivery completed! Items submitted and XP awarded within today's limit.");}
    catch(error){setMessage(error instanceof Error?error.message:"Delivery could not be completed.");}
    finally{setBoardPending("");}
  };
  const claimChore=async(choreId:"plant"|"water"|"harvest")=>{
    if(authState!=="ready"||boardPending)return;
    setBoardPending("chore:"+choreId);
    try{const data=await submitFarmingChoreClaim(sessionToken,choreId);if(!await applyFarmingActionResponse(data))return;setMessage("Daily chore claimed! XP added within today's limit.");}
    catch(error){setMessage(error instanceof Error?error.message:"Chore could not be claimed.");}
    finally{setBoardPending("");}
  };
  const claimDailyTokenReward=async()=>{
    if(authState!=="ready"||boardPending||!snapshot.dailyTokenRewardConfigured)return;
    setBoardPending("daily-reward");
    try{
      const data=await submitFarmingDailyTokenRewardClaim(sessionToken);
      if(!await applyFarmingActionResponse(data))return;
      setMessage("Daily NOVARA reward claimed from the shared capped game pool.");
    }catch(error){setMessage(error instanceof Error?error.message:"Daily NOVARA reward could not be claimed.");}
    finally{setBoardPending("");}
  };
  const select = (id:FieldCropId) => { scene()?.selectSeed(id); setSnapshot((s)=>({...s,selectedSeed:id})); };
  const workshopAction=async(action:"buy_tool"|"repair"|"gather"|"craft",itemId:string,quantity=1)=>{
    if(authState!=="ready"||boardPending)return;
    setBoardPending("workshop");
    try{
      const data=await submitFarmingWorkshopAction(sessionToken,action,itemId,quantity);
      if(!await applyFarmingActionResponse(data))return;
      setMessage(action==="gather"?`Collected ${itemId} for your farm.`:action==="craft"?`Crafted ${quantity} ${itemId}.`:action==="repair"?`${itemId} repaired with NOVARA Tokens.`:`${itemId} purchased with NOVARA Tokens.`);
    }catch(error){setMessage(error instanceof Error?error.message:"Workshop action failed.");}
    finally{setBoardPending("");}
  };
  const cookRecipe=async(recipeId:"vegetable_stew"|"fruit_salad"|"farmhouse_omelette",quantity:number)=>{
    if(authState!=="ready"||boardPending)return;
    setBoardPending("cooking");
    try{
      const data=await submitFarmingCook(sessionToken,recipeId,quantity);
      if(data.stateRefreshPending){
        try{
          const refreshed=await getFarmingState(sessionToken);
          const next=fromApiState(refreshed);setServerSnapshot(next);setSnapshot(next);
          setMessage("Meal cooked and saved. Farm inventory has been refreshed.");
        }catch{
          setMessage("Meal cooked successfully. Inventory refresh is temporarily unavailable; reopen the farm to sync.");
        }
      }else{
        const next=fromApiState(data as FarmApiState);setServerSnapshot(next);setSnapshot(next);
        setMessage("Meal cooked and saved to your farm inventory.");
      }
    }catch(error){setMessage(error instanceof Error?error.message:"Cooking failed.");}
    finally{setBoardPending("");}
  };
  const animalAction=async(action:"buy"|"feed"|"collect"|"breed"|"upgrade_barn"|"treat"|"produce_feed"|"upgrade_building",animalType:AnimalType,animalId?:string,mateId?:string,buildingId?:string,batches?:number)=>{
    if(authState!=="ready"||boardPending)return;
    setBoardPending("animals");
    try{
      const data=action==="breed"
        ?await submitFarmingBreedAnimals(sessionToken,animalId||"",mateId||"")
        :action==="treat"
          ?await submitFarmingAnimalCareAction(sessionToken,animalId||"")
          :action==="produce_feed"
            ?await submitFarmingAnimalFeedProduction(sessionToken,batches||1)
            :action==="upgrade_building"
              ?await submitFarmingAnimalBuildingUpgrade(sessionToken,buildingId||"")
              :action==="upgrade_barn"
          ?await submitFarmingBarnUpgrade(sessionToken)
          :await submitFarmingAnimalAction(sessionToken,action,animalType,animalId);
      if(!await applyFarmingActionResponse(data))return;
      setMessage(action==="buy"?"Animal adopted with NOVARA Tokens.":action==="feed"?"Animal fed. Product timer started.":action==="collect"?"Animal product collected into storage.":action==="breed"?"A baby animal is on the way. It matures in 7 days.":action==="upgrade_barn"?"Barn upgraded. Five more animal spaces unlocked.":action==="treat"?"Animal treated and returned to good health.":action==="produce_feed"?"Feed bags produced and added to storage.":"Specialist barn building upgraded.");
    }catch(error){setMessage(error instanceof Error?error.message:"Animal action failed.");}
    finally{setBoardPending("");}
  };
  const fruitAction=async(action:"buy_seed"|"plant"|"water"|"harvest",plotIndex?:number,cropId?:FruitId)=>{
    if(authState!=="ready"||boardPending)return;
    setBoardPending("fruit");
    try{const data=await submitFarmingFruitAction(sessionToken,action,plotIndex,cropId);if(!await applyFarmingActionResponse(data))return;setMessage(action==="harvest"?"Fruit collected and saved to storage.":action==="buy_seed"?"Fruit seed purchased with NOVARA Tokens.":"Fruit Patch action saved securely.");}
    catch(error){setMessage(error instanceof Error?error.message:"Fruit Patch action failed.");}
    finally{setBoardPending("");}
  };
  if (authState === "checking") return <main className="auth-shell"><section className="auth-card"><span className="brand-sun"><FarmIcon name="sunflower" aria-hidden="true"/></span><h1>Opening your farm…</h1><p>Verifying your secure Telegram session.</p></section></main>;
  if (authState === "error") return <main className="auth-shell"><section className="auth-card"><span className="brand-sun"><FarmIcon name="sunflower" aria-hidden="true"/></span><h1>Farm could not be opened</h1><p>{authError}</p><button className="action-primary" onClick={()=>window.location.reload()}>Try again</button></section></main>;
  if (authState === "profile-required") return <main className="auth-shell"><section className="auth-card"><span className="brand-sun"><FarmIcon name="sunflower" aria-hidden="true"/></span><h1>Welcome, future farmer!</h1><p>Complete your NOVARA player profile to enter the farm.</p><form onSubmit={submitProfile} className="profile-form"><label htmlFor="novara-player-name">Player name<input id="novara-player-name" name="playerName" autoComplete="name" value={profileName} onChange={event=>setProfileName(event.target.value)} maxLength={100} required /></label><label htmlFor="novara-player-age">Age<input id="novara-player-age" name="ageYears" type="number" inputMode="numeric" min={18} max={120} aria-describedby="novara-age-help" value={profileAge} onChange={event=>setProfileAge(event.target.value)} required /></label><p id="novara-age-help" className="field-help">You must be 18 or older to play.</p><label className="adult-check" htmlFor="novara-adult-confirm"><input id="novara-adult-confirm" name="adultAttested" type="checkbox" checked={adultConfirmed} onChange={event=>setAdultConfirmed(event.target.checked)} /> I confirm that I am 18 years old or older.</label>{authError && <p role="alert" className="auth-error">{authError}</p>}<button className="action-primary" type="submit" disabled={profileSaving}>{profileSaving?"Saving profile…":"Save profile & enter farm"}</button></form></section></main>;
  return <main className="farm-shell">
    <header className="game-topbar">
      <a className="brand-mark" href="/" aria-label="Back to NOVARA Mine" title="Back to NOVARA Mine"><span className="brand-sun"><FarmIcon name="sunflower" aria-hidden="true"/></span><span>NOVARA<small>BACK TO MINE</small></span></a>
      <nav className="top-nav" aria-label="Farm sections"><a className="nav-active" href="#farm">Farm</a><button type="button" onClick={()=>setFarmToolsOpen(true)}>Market</button><button type="button" onClick={()=>setFarmToolsOpen(true)}>Storage</button></nav>
      <div className="player-chip"><span className="avatar"><FarmIcon name="sunflower" aria-hidden="true"/></span><span><b>{displayName}</b><small>XP Level {snapshot.xpLevel} · Land {snapshot.landLevel}</small></span></div>
    </header>
    <section className="welcome-strip" id="home"><div><span className="season-tag">{snapshot.season?<><FarmIcon name="seedling" aria-hidden="true"/> {snapshot.season.name.toUpperCase()} · DAY {String(snapshot.season.day).padStart(2,"0")}</>:<><FarmIcon name="journal" aria-hidden="true"/> SYNCING SEASON CLOCK…</>}</span><h1>Good morning, Farmer!</h1><p>Your little corner of the world is ready to bloom.</p><div className="season-clock"><b>{snapshot.season?`Next season: ${snapshot.season.nextSeason} in ${formatCountdown(seasonRemainingMs)}`:"Waiting for secure server time"}</b><small>{snapshot.season?`Server-synced date & time: ${new Date(serverNowMs).toLocaleString()} · Global season clock: UTC`:"Season and planting rules load from the server."}</small></div></div><div className="weather-card"><span><FarmIcon name="sun" aria-hidden="true"/></span><div><b>Seasonal calendar</b><small>Changes automatically every 7 days</small></div></div></section>
    <section className="resource-row" aria-label="Farm resources">
      <div className="resource-card coin"><span className="resource-icon token-icon"><FarmIcon name="token" aria-hidden="true"/></span><div><small>NOVARA TOKEN</small><b>{snapshot.tokens}</b></div><span className="resource-plus">+</span></div>
      <div className="resource-card"><span className="resource-icon"><FarmIcon name="milestone" aria-hidden="true"/></span><div><small>EXPERIENCE · LEVEL {snapshot.xpLevel}</small><b>{snapshot.xpIntoLevel} <i>/ {snapshot.xpToNextLevel||"MAX"} XP</i></b><small>Daily XP {snapshot.xpEarnedToday}/{snapshot.xpDailyCap} · {snapshot.xpRemainingToday} left today</small></div><div className="xp-track"><span style={{width:(snapshot.xpToNextLevel?Math.min(100,snapshot.xpIntoLevel/snapshot.xpToNextLevel*100):100)+"%"}}/></div></div>
      <div className="resource-card"><span className="resource-icon"><FarmIcon name="harvest" aria-hidden="true"/></span><div><small>HARVESTED</small><b>{totalHarvest} <i>items</i></b></div></div>
    </section>
    <div className={`main-layout ${farmToolsOpen?"main-layout--tools-open":"main-layout--world"}`}>
      <section className="farm-column" id="farm">
        <div className="section-title"><div><span className="eyebrow">NOVARA LIVING WORLD</span><h2>Meadowbrook Farm</h2></div><span className="plot-count"><FarmIcon name="seedling" aria-hidden="true"/> 16 plots</span></div>
        <div className="world-frame">
          <div id="farm-game" role="group" tabIndex={0} aria-label="Interactive pixel-art farm with sixteen plots" aria-describedby="farm-keyboard-help" aria-keyshortcuts="ArrowLeft ArrowRight ArrowUp ArrowDown Enter Space Home + -" onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();document.querySelector<HTMLButtonElement>("#farm-actions button:not(:disabled)")?.focus();}else if(event.key==="+"||event.key==="="){event.preventDefault();scene()?.zoomCamera(0.15);}else if(event.key==="-"){event.preventDefault();scene()?.zoomCamera(-0.15);}else if(event.key==="Home"){event.preventDefault();scene()?.resetCamera();}}}/>

          {infinityPreviewOpen && <Suspense fallback={<div className="infinity-preview-loading">Preparing the 3D island…</div>}><InfinityWorldPreview sessionToken={sessionToken} onClose={()=>setInfinityPreviewOpen(false)} /></Suspense>}
          <div className="world-hud" aria-label="Farmer status">
            <div className="world-hud-brand"><b>NOVARA</b><small>{displayName}</small></div>
            <div className="world-hud-stat"><small>NOVARA</small><b>{snapshot.tokens}</b></div>
            <div className="world-hud-stat"><small>LEVEL</small><b>{snapshot.xpLevel} <i>· LAND {snapshot.landLevel}</i></b></div>
            <div className="world-hud-stat world-hud-season"><small>{snapshot.season?.name?.toUpperCase()||"SEASON"}</small><b>DAY {String(snapshot.season?.day||1).padStart(2,"0")}</b></div>
          </div>
          <div className={treePlacementMode?"world-place-controls world-placement-controls":"world-place-controls"} aria-label={treePlacementMode?"Tree arrangement controls":"Explore farm locations"}>
            {treePlacementMode ? <>
              <span className="world-placement-hint">Drag trees · R rotates · Saved on this device</span>
              <button type="button" onClick={rotateTreePlacement} title="Rotate selected tree">Rotate</button>

            </> : <>
              <button type="button" onClick={()=>{scene()?.focusWorldLocation(790,290,1.0);scene()?.openWorldInterior("glasshouse");}} title="Explore the glasshouse"><FarmIcon name="glasshouse" aria-hidden="true"/> <span>Glasshouse</span></button>
              <button type="button" onClick={()=>scene()?.focusWorldLocation(860,680,0.9)} title="Explore the orchard"><FarmIcon name="apple" aria-hidden="true"/> <span>Orchard</span></button>
              <button type="button" onClick={()=>{scene()?.focusWorldLocation(1000,400,0.9);scene()?.openWorldInterior("market");}} title="Explore the orchard market"><FarmIcon name="market" aria-hidden="true"/> <span>Market</span></button>
              <button type="button" onClick={()=>setInfinityPreviewOpen(true)} title="Open experimental 3D living world preview">3D World</button>
            </>}
          </div>
          <div className="world-controls" aria-label="Farm camera controls">
            <button type="button" aria-label="Zoom out" title="Zoom out" onClick={()=>scene()?.zoomCamera(-0.15)}>−</button>
            <button type="button" className="world-fit" onClick={()=>scene()?.resetCamera()}>Fit farm</button>
            <button type="button" aria-label="Zoom in" title="Zoom in" onClick={()=>scene()?.zoomCamera(0.15)}>+</button>
          </div>
          <div className="world-caption" id="farm-keyboard-help"><span><FarmIcon name="pin" aria-hidden="true"/> Meadowbrook Valley</span><span>Tap or use arrow keys · Enter/Space moves to actions · Tab to choose</span><span>Drag to explore · Wheel/pinch to zoom · Fit farm to reset</span></div>
        </div>
        <div className="world-dock" role="group" aria-label="Quick farming actions">
          <div className="world-dock-selection"><b>Plot {snapshot.selected+1}</b><small>{crop?.name||"Empty plot"} · {selectedPlot?.watered?"Watered":"Needs care"}</small></div>
          <button className="world-dock-primary" type="button" onClick={()=>void act("plant")} disabled={!!selectedPlot?.cropId}><FarmIcon name="seedling" aria-hidden="true"/> Plant</button>
          <button type="button" onClick={()=>void act("water")} disabled={!selectedPlot?.cropId||selectedPlot.watered}><FarmIcon name="water" aria-hidden="true"/> Water</button>
          <button type="button" onClick={()=>void act("harvest")} disabled={!selectedPlot?.cropId||!selectedPlot.watered||!readyToHarvest}><FarmIcon name="harvest" aria-hidden="true"/> Harvest</button>
          <button type="button" className="world-dock-tools" onClick={()=>setFarmToolsOpen(open=>!open)} aria-expanded={farmToolsOpen}><FarmIcon name="toolbox" aria-hidden="true"/> {farmToolsOpen?"Close tools":"Farm tools"}</button>
          <button type="button" className="world-dock-arrange" onClick={toggleTreePlacement} aria-pressed={treePlacementMode} title={treePlacementMode?"Finish arranging objects":"Arrange farm objects"}>{treePlacementMode?"Done":"Arrange"}</button>
        </div>
        {farmToolsOpen && <><div className="farm-tools-overlay">
        <div className="notice-bar" role="status"><span><FarmIcon name="notice" aria-hidden="true"/></span>{message}</div>
        <section className="tool-card">
          <div className="tool-heading"><div><span className="eyebrow">GARDENING</span><h3>Plot {snapshot.selected+1} <span className="plot-status">{crop ? (selectedPlot.watered?"WATERED":"NEEDS WATER") : "EMPTY"}</span></h3><span className="sr-only" role="status" aria-live="polite" aria-atomic="true">Selected plot {snapshot.selected+1}: {crop ? (selectedPlot.watered ? "watered" : "needs water") : "empty"}{crop ? `, ${crop.name}` : ""}</span></div><span className="tool-art"><FarmIcon name="farmer" aria-hidden="true"/></span></div>
          <div className="selected-crop">{crop ? <><span className="crop-preview"><FarmIcon name={crop.id} aria-hidden="true"/></span><div><b>{crop.name}</b><small>{!selectedPlot.watered?"Give your little plant a drink of water.":readyToHarvest?"Fully grown! Your harvest is ready.":`Growing happily · Stage ${growthStage+1} of 3`}</small></div></> : <><span className="crop-preview"><FarmIcon name="seedling" aria-hidden="true"/></span><div><b>Ready for a new seed</b><small>Pick a seed below, then plant it in this garden bed.</small></div></>}</div>
          <div className="action-row" id="farm-actions" role="group" aria-label={`Actions for plot ${snapshot.selected+1}`}><button className="action-primary" onClick={()=>act("plant")} disabled={!!selectedPlot.cropId} aria-label={`Plant ${CROPS.find(item=>item.id===snapshot.selectedSeed)?.name||"selected"} seed in plot ${snapshot.selected+1}${selectedPlot.cropId?", unavailable: plot is occupied":""}`}><FarmIcon name="seedling" aria-hidden="true"/> Plant seed</button><button onClick={()=>act("water")} disabled={!selectedPlot.cropId||selectedPlot.watered} aria-label={`Water plot ${snapshot.selected+1}${!selectedPlot.cropId?", unavailable: no crop planted":selectedPlot.watered?", unavailable: already watered":""}`}><FarmIcon name="water" aria-hidden="true"/> Water</button><button className="action-harvest" onClick={()=>act("harvest")} disabled={!selectedPlot.cropId||!selectedPlot.watered||!readyToHarvest} aria-label={`Harvest plot ${snapshot.selected+1}${!selectedPlot.cropId?", unavailable: no crop planted":!selectedPlot.watered?", unavailable: water the crop first":!readyToHarvest?", unavailable: crop is still growing":""}`}><FarmIcon name="harvest" aria-hidden="true"/> Harvest</button></div>
          <div className="seed-picker"><div className="mini-heading" id="seed-pouch-heading">YOUR SEED POUCH <span>Choose a seed</span></div><span className="sr-only" id="seed-picker-help">Choose a seed for the currently selected plot. Each seed button announces how many are available.</span><div className="seed-grid" role="group" aria-labelledby="seed-pouch-heading" aria-describedby="seed-picker-help">{CROPS.map(item=><button key={item.id} className={snapshot.selectedSeed===item.id?"seed-tile selected":"seed-tile"} onClick={()=>select(item.id)} aria-pressed={snapshot.selectedSeed===item.id} aria-label={`Select ${item.name} seed, ${snapshot.seeds[item.id]||0} available`}><span><FarmIcon name={item.iconKey} aria-hidden="true"/></span><b>{item.name}</b><small>×{snapshot.seeds[item.id]||0}</small></button>)}</div></div>
        </section>
        <AnimalYard state={snapshot.animals} inventory={snapshot.inventory} xpLevel={snapshot.xpLevel} tokens={snapshot.tokens} serverNowMs={serverNowMs} busy={authState!=="ready"||boardPending!==""} onAction={(action,animalType,animalId,mateId,buildingId,batches)=>void animalAction(action,animalType,animalId,mateId,buildingId,batches)} />
        <GatheringWorkshop state={snapshot.gathering} inventory={snapshot.inventory} xpLevel={snapshot.xpLevel} tokens={snapshot.tokens} busy={authState!=="ready"||boardPending!==""} onAction={(action,itemId,quantity)=>void workshopAction(action,itemId,quantity)} />
        <FruitPatch season={snapshot.season?.name||null} xpLevel={snapshot.xpLevel} seeds={snapshot.seeds} inventory={snapshot.inventory} plots={snapshot.fruitPlots} busy={authState!=="ready"||boardPending==="fruit"} onAction={(action,plotIndex,cropId)=>void fruitAction(action,plotIndex,cropId)} />
        <FishingPractice sessionToken={authState==="ready"?sessionToken:""} />
        <SkillTree xpLevel={snapshot.xpLevel} />
        <CookingKitchen xpLevel={snapshot.xpLevel} inventory={snapshot.inventory} busy={authState!=="ready"||boardPending!==""} onCook={(recipeId,quantity)=>void cookRecipe(recipeId,quantity)} />
        </div>
      </>}
      </section>
      {farmToolsOpen && <aside className="side-column">
        <section className="side-card" id="shop" role="region" aria-label="Seed stall inventory" tabIndex={0}><div className="side-heading"><div><span className="eyebrow">A LITTLE SHOP</span><h3>Seed Stall</h3></div><span><FarmIcon name="farmhouse" aria-hidden="true"/></span></div><p className="side-intro">Good things grow from tiny seeds. Shared stock restocks daily at 00:00 UTC.</p>{CROPS.map(item=><div className="market-row" key={item.id}><span className="market-crop"><FarmIcon name={item.iconKey} aria-hidden="true"/></span><span className="market-name"><b>{item.name}</b><small>Unlock Lv {item.unlockLevel} · {formatGrowTime(item.growSeconds)} · Sell {item.sellPrice} NOVARA · Stock {snapshot.seedShop.find(stock=>stock.itemId===item.id)?.stockRemaining??"—"}/{snapshot.seedShop.find(stock=>stock.itemId===item.id)?.maxStock??250} · {snapshot.season&&isCropInSeason(item.id,snapshot.season.name)?"In season":"Out of season"}</small></span><button onClick={()=>buy(item.id)} disabled={snapshot.xpLevel<item.unlockLevel||!snapshot.season||!isCropInSeason(item.id,snapshot.season.name)||(snapshot.seedShop.find(stock=>stock.itemId===item.id)?.stockRemaining??0)<=0}>{snapshot.xpLevel<item.unlockLevel?`Level ${item.unlockLevel}`:!snapshot.season?"Syncing…":!isCropInSeason(item.id,snapshot.season.name)?"Out of season":(snapshot.seedShop.find(stock=>stock.itemId===item.id)?.stockRemaining??0)<=0?"Sold out":`${item.seedCost} NOVARA`}</button></div>)}</section>
        <section className="side-card" id="land-upgrade"><div className="side-heading"><div><span className="eyebrow">LONG-TERM PROGRESSION</span><h3>Land Expansion</h3></div><span><FarmIcon name="farmhouse" aria-hidden="true"/></span></div><p className="side-intro">XP level unlocks eligibility. You must then pay NOVARA Tokens to upgrade your land.</p><div className="storage-row"><span>XP Level</span><b>{snapshot.xpLevel}</b></div><div className="storage-row"><span>Current Land</span><b>Level {snapshot.landLevel}</b></div>{snapshot.nextLandLevel===null?<p className="empty-market">You have reached the initial maximum land level.</p>:<><div className="storage-row"><span>Next Land</span><b>Level {snapshot.nextLandLevel}</b></div>{!snapshot.landUpgradeEligible?<p className="empty-market">Reach XP Level {snapshot.nextLandLevel} to unlock this land upgrade.</p>:!snapshot.landUpgradeConfigured?<p className="empty-market">Fixed land price is not configured yet. Upgrades remain locked until the shared fixed-price schedule is approved.</p>:<><div className="storage-row"><span>Upgrade cost</span><b>{snapshot.landUpgradeCost} NOVARA</b></div><button className="action-primary" onClick={()=>void upgradeLand()} disabled={authState!=="ready"||landUpgradePending}>{landUpgradePending?"Processing secure upgrade…":"Upgrade land with NOVARA Tokens"}</button></>}</>}</section>
        <NpcDeliveryBoard orders={snapshot.deliveries||[]} inventory={snapshot.inventory} busy={authState!=="ready"||boardPending!==""} onClaim={(orderNo)=>void claimDelivery(orderNo)} />
        <section className="side-card" id="chore-board"><div className="side-heading"><div><span className="eyebrow">SMALL STEPS EVERY DAY</span><h3>Chore Board</h3></div><span><FarmIcon name="journal" aria-hidden="true"/></span></div><p className="side-intro">Complete farm actions, then claim each chore once. All XP shares the daily cap.</p>{(snapshot.chores||[]).map(chore=><div className="market-row" key={chore.choreId}><span className="market-crop"><FarmIcon name={chore.choreId==="plant"?"seedling":chore.choreId==="water"?"water":"harvest"} aria-hidden="true"/></span><span className="market-name"><b>{chore.title}</b><small>{chore.progress}/{chore.target} complete · {chore.xpReward} XP</small></span>{chore.claimed?<span className="plot-status">DONE</span>:<button onClick={()=>void claimChore(chore.choreId)} disabled={authState!=="ready"||boardPending!==""||chore.progress<chore.target}>{boardPending==="chore:"+chore.choreId?"Claiming…":"Claim XP"}</button>}</div>)}{snapshot.dailyTokenRewardConfigured?<button className="action-primary" onClick={()=>void claimDailyTokenReward()} disabled={authState!=="ready"||boardPending!==""}>{boardPending==="daily-reward"?"Claiming daily reward…":"Claim Daily NOVARA Reward"}</button>:<p className="empty-market">Daily NOVARA rewards are not activated yet. Complete all three chores and your level-based deliveries when the schedule opens.</p>}</section>
        <section className="side-card" id="player-market"><div className="side-heading"><div><span className="eyebrow">PLAYER EXCHANGE</span><h3>NOVARA Market</h3></div><span><FarmIcon name="market" aria-hidden="true"/></span></div><p className="side-intro">Trade harvested goods with other farmers using NOVARA Tokens.</p><div className="market-sell-form"><label>Item<select value={sellItem} onChange={e=>setSellItem(e.target.value as MarketItemId)}>{CROPS.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}{FRUITS.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}<optgroup label="Gathered resources"><option value="wood">Wood</option><option value="stone">Stone</option><option value="fiber">Fiber</option></optgroup><optgroup label="Crafted goods"><option value="plank">Wooden Plank</option><option value="stone_brick">Stone Brick</option><option value="rope">Rope</option><option value="sturdy_crate">Sturdy Crate</option></optgroup><optgroup label="Animal products"><option value="egg">Egg</option><option value="milk">Milk</option><option value="wool">Wool</option><option value="animal_feed">Animal Feed Bags</option></optgroup><optgroup label="Freshwater fish">{NOVARA_FISH_CATALOGUE.map(fish=><option key={fish.id} value={fish.id.replaceAll("-","_")}>{fish.name}</option>)}</optgroup></select></label><label>Qty<input type="number" min="1" max="10000" value={sellQuantity} onChange={e=>setSellQuantity(e.target.value)}/></label><label>Price / item<input type="number" min="0.00000001" step="0.00000001" value={sellPrice} onChange={e=>setSellPrice(e.target.value)}/></label><button onClick={()=>marketAction("list",{itemId:sellItem,quantity:Number(sellQuantity),priceEach:Number(sellPrice)})} disabled={authState==="preview"||Number(sellQuantity)<1||Number(sellPrice)<=0}>List item</button></div>{(snapshot.market||[]).length===0?<p className="empty-market">No active player listings yet. Be the first to list a harvest!</p>:(snapshot.market||[]).slice(0,12).map(listing=><div className="market-row" key={listing.id}><span className="market-crop"><FarmIcon name={listing.itemId.replaceAll("_","-")} aria-hidden="true"/></span><span className="market-name"><b>{CROPS.find(c=>c.id===listing.itemId)?.name||FRUITS.find(c=>c.id===listing.itemId)?.name||({egg:"Egg",milk:"Milk",wool:"Wool",animal_feed:"Animal Feed Bags"} as Record<string,string>)[listing.itemId]||NOVARA_FISH_CATALOGUE.find(f=>f.id.replaceAll("-","_")===listing.itemId)?.name||listing.itemId} ×{listing.quantity}</b><small>by {listing.sellerName||"NOVARA Farmer"}</small></span>{listing.isMine?<button onClick={()=>marketAction("cancel",{listingId:listing.id})}>Cancel listing</button>:<button onClick={()=>marketAction("buy",{listingId:listing.id})}>{Number(listing.priceEach)*listing.quantity} NOVARA</button>}</div>)}</section>
        <section className="side-card storage-card" id="bag" role="region" aria-label="Harvest basket inventory" tabIndex={0}><div className="side-heading"><div><span className="eyebrow">FRESH FROM THE FIELD</span><h3>Harvest Basket</h3></div><span><FarmIcon name="harvest" aria-hidden="true"/></span></div>{[...(CROPS||[]),...(FRUITS||[])].map(item=><div className="storage-row" key={item.id}><span><FarmIcon name={item.iconKey} aria-hidden="true"/> {item.name} · {item.sellPrice} NOVARA each</span><b>×{snapshot.inventory[item.id]||0}</b><button onClick={()=>void sellToShop(item.id,snapshot.inventory[item.id]||0)} disabled={authState!=="ready"||(snapshot.inventory[item.id]||0)<1}>Sell all</button></div>)}<div className="storage-row"><span><FarmIcon name="egg" aria-hidden="true"/> Egg · Player market only</span><b>×{snapshot.inventory.egg||0}</b></div><div className="storage-row"><span><FarmIcon name="milk" aria-hidden="true"/> Milk · Player market only</span><b>×{snapshot.inventory.milk||0}</b></div><div className="storage-row"><span><FarmIcon name="wool" aria-hidden="true"/> Wool · Player market only</span><b>×{snapshot.inventory.wool||0}</b></div>{NOVARA_FISH_CATALOGUE.map(fish=><div className="storage-row" key={fish.id}><span><FarmIcon name={fish.iconKey} aria-hidden="true"/> {fish.name} · Player market only</span><b>×{snapshot.inventory[fish.id.replaceAll("-","_")]||0}</b></div>)}<div className="storage-row"><span><FarmIcon name="vegetable_stew" aria-hidden="true"/> Vegetable Stew</span><b>×{snapshot.inventory.vegetable_stew||0}</b></div><div className="storage-row"><span><FarmIcon name="fruit_salad" aria-hidden="true"/> Orchard Fruit Salad</span><b>×{snapshot.inventory.fruit_salad||0}</b></div><div className="storage-row"><span><FarmIcon name="farmhouse_omelette" aria-hidden="true"/> Farmhouse Omelette</span><b>×{snapshot.inventory.farmhouse_omelette||0}</b></div><div className="basket-note">Every little harvest is a new beginning.</div></section>
        <section className="daily-card"><span><FarmIcon name="journal" aria-hidden="true"/></span><div><b>Farmer's journal</b><small>Plant, water and harvest to grow your farm.</small></div><span className="journal-arrow">↗</span></section>
      </aside>}
    </div>
    <footer className="farm-footer">Made with care for the NOVARA community · {authState === "preview" ? "Preview mode: progress is local and temporary." : "Secure Telegram account connected; farm actions and NOVARA Token balance are saved on the server."}</footer>
  </main>;
}
