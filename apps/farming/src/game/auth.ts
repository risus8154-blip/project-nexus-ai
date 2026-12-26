import type { CropId, FieldCropId, FruitId } from "./crops";
import type { SeasonName } from "./season";

export class NovaraApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "NovaraApiError";
  }
}

export type TelegramWebApp = {
  initData?: string;
  ready?: () => void;
  expand?: () => void;
};

export type PlayerStats = {
  ok: boolean;
  profileComplete?: boolean;
  playerName?: string;
  championshipEligible?: boolean;
  championshipEligibilityCode?: string;
  [key: string]: unknown;
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

async function postJson<T>(path: string, body: Record<string, unknown>, token = ""): Promise<T> {
  const bearerToken = token.trim();
  if (path !== "/api/session" && !bearerToken) {
    throw new Error("Your secure NOVARA session is missing. Reopen the game from Telegram.");
  }
  let response: Response;
  try {
    response = await fetch(path, {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        ...(bearerToken ? { authorization: "Bearer " + bearerToken } : {})
      },
      body: JSON.stringify(body)
    });
  } catch {
    throw new Error("NOVARA could not reach the server. Check your connection and try again.");
  }
  const data = await response.json().catch(() => null) as (T & { ok?: boolean; error?: string; code?: string }) | null;
  if (!response.ok || !data || data.ok !== true) {
    const serverMessage = typeof data?.error === "string" && data.error.trim()
      ? data.error
      : typeof data?.code === "string" && data.code.trim()
        ? data.code.replace(/_/g, " ")
        : "NOVARA could not complete the request.";
    throw new NovaraApiError(serverMessage, response.status);
  }
  return data as T;
}

export async function establishTelegramSession(webApp?: TelegramWebApp): Promise<{ sessionToken: string; stats: PlayerStats }> {
  if (!webApp || typeof webApp.initData !== "string" || !webApp.initData) {
    throw new Error("Open NOVARA Farming from the official Telegram bot menu.");
  }
  // These Telegram UI helpers are optional presentation hints. A host WebView
  // may expose them but reject the call; authentication must still use initData.
  try { webApp.ready?.(); } catch { /* Continue with the signed initData. */ }
  try { webApp.expand?.(); } catch { /* Viewport expansion is non-critical. */ }
  const session = await postJson<{ ok: true; sessionToken: string }>("/api/session", { initData: webApp.initData });
  if (typeof session.sessionToken !== "string" || !session.sessionToken.trim()) {
    throw new Error("NOVARA could not establish a secure Telegram session.");
  }
  const sessionToken = session.sessionToken.trim();
  const stats = await postJson<PlayerStats>("/api/me", {}, sessionToken);
  return { sessionToken, stats };
}

export type PlayerAvatarAppearance = {
  schemaVersion: 2;
  faceWidth: number; jaw: number; eyeScale: number; eyeSpacing: number; eyeShape: number; browShape: number;
  nose: number; noseWidth: number; mouthWidth: number; lipFullness: number; earSize: number;
  bodyHeight: number; bodyBuild: number; shoulderWidth: number; torsoLength: number; legLength: number;
  skin: string; hair: string; hairStyle: "short" | "long" | "curly" | "braided" | "bun";
  browStyle: "soft" | "straight" | "arched" | "thick";
  facialHair: "none" | "stubble" | "beard";
  outfitStyle: "traveler" | "guard" | "royal";
  outfitColor: string;
  accessory: "none" | "scarf" | "cape" | "shoulder-guard";
};
export type PlayerAvatarState = {
  ok: true;
  appearance: PlayerAvatarAppearance;
  version: number;
};
export async function getPlayerAvatar(sessionToken: string): Promise<PlayerAvatarState> {
  return postJson<PlayerAvatarState>("/api/player/avatar", { action: "get" }, sessionToken);
}
export async function savePlayerAvatar(
  sessionToken: string, appearance: PlayerAvatarAppearance, expectedVersion: number
): Promise<PlayerAvatarState> {
  return postJson<PlayerAvatarState>("/api/player/avatar", {
    action: "save", appearance, expectedVersion
  }, sessionToken);
}
export async function resetPlayerAvatar(
  sessionToken: string, expectedVersion: number
): Promise<PlayerAvatarState> {
  return postJson<PlayerAvatarState>("/api/player/avatar", {
    action: "reset", expectedVersion
  }, sessionToken);
}

export async function saveTelegramPlayerProfile(sessionToken: string, playerName: string, ageYears: number): Promise<PlayerStats> {
  const cleanName = playerName.trim();
  if (!cleanName || cleanName.length > 100 || !Number.isSafeInteger(ageYears) || ageYears < 18 || ageYears > 120) {
    throw new Error("Enter a valid player name and confirm that you are 18 or older.");
  }
  await postJson<{ ok: true }>("/api/profile", {
    playerName: cleanName,
    ageYears,
    adultAttested: true
  }, sessionToken);
  return postJson<PlayerStats>("/api/me", {}, sessionToken);
}



export type ChampionshipEligibility = {
  ok: boolean;
  eligible: boolean;
  code: string;
};
export async function getChampionshipEligibility(sessionToken:string):Promise<ChampionshipEligibility>{
  return postJson<ChampionshipEligibility>("/api/championship/eligibility",{},sessionToken);
}

export type FarmApiState = {
  ok: true;
  tokens: number;
  xp: number;
  xpLevel: number;
  xpIntoLevel: number;
  xpToNextLevel: number;
  xpDailyCap: number;
  xpEarnedToday: number;
  xpRemainingToday: number;
  landLevel: number;
  nextLandLevel: number | null;
  landUpgradeEligible: boolean;
  landUpgradeConfigured: boolean;
  landUpgradeCost: string | null;
  dailyTokenRewardConfigured?: boolean;
  plots: Array<{ plotIndex:number; cropId:FieldCropId|null; plantedAt:string|null; watered:boolean }>;
  fruitPlots: Array<{plotIndex:number;cropId:FruitId|null;plantedAt:string|null;watered:boolean;nextHarvestAt:string|null;harvestsRemaining:number}>;
  seeds: Record<string,number>;
  inventory: Record<string,number>;
  market: Array<{ id:string; itemId:string; quantity:number; priceEach:number; createdAt:string; sellerName?:string; isMine?:boolean }>;
  seedShop?: Array<{ itemId:FieldCropId; season:SeasonName; stockRemaining:number; maxStock:number; restockAt:string }>;
  taskDay: string;
  deliveryOrderCount: number;
  deliveries: Array<{ orderNo:number; itemId:CropId; quantity:number; xpReward:number; completed:boolean }>;
  chores: Array<{ choreId:"plant"|"water"|"harvest"; title:string; target:number; progress:number; xpReward:number; claimed:boolean }>;
  gathering: { tools:Array<{toolId:"axe"|"pickaxe"|"sickle";durability:number;maxDurability:number}>; daily:{wood:number;stone:number;fiber:number;limit:number;resetsAt:string}; progress:{wood:number;stone:number;fiber:number} };
  animals: Array<{id:string;type:"chicken"|"cow"|"sheep";sex:"female"|"male";matureAt:string;mature:boolean;motherId:string|null;fatherId:string|null;breedReadyAt:string|null;fedAt:string|null;readyAt:string|null;productReady:boolean;needsFeed:boolean;product:"egg"|"milk"|"wool";disease:string|null;sick:boolean}>;
  maxAnimals:number;
  barnLevel:number;
  animalBuildings:Record<string,{level:number;updatedAt:string}>;
  season: { name:SeasonName; day:number; week:number; timezone:"UTC"; serverTime:string; startsAt:string; nextSeason:SeasonName; nextSeasonAt:string };
};
export type FarmingActionResponse = Partial<FarmApiState> & {
  ok: true;
  stateRefreshPending?: boolean;
  actionResult?: Record<string, unknown>;
  claim?: Record<string, unknown>;
  sale?: Record<string, unknown>;
};
export async function getFarmingState(sessionToken:string):Promise<FarmApiState>{
  return postJson<FarmApiState>("/api/farming/state",{},sessionToken);
}
export async function submitFarmingAction(sessionToken:string,action:"buy_seed"|"plant"|"water"|"harvest",plotIndex?:number,cropId?:string):Promise<FarmingActionResponse>{
  return postJson<FarmApiState>("/api/farming/action",{action,actionId:crypto.randomUUID(),plotIndex,cropId},sessionToken);
}
export async function submitFarmingMarketAction(sessionToken:string,action:"list"|"buy"|"cancel",details:Record<string,unknown>):Promise<FarmingActionResponse>{
  return postJson<FarmApiState>("/api/farming/market",{action,actionId:crypto.randomUUID(),...details},sessionToken);
}
export async function submitFarmingLandUpgrade(sessionToken:string):Promise<FarmingActionResponse>{
  return postJson<FarmApiState>("/api/farming/upgrade",{actionId:crypto.randomUUID()},sessionToken);
}

export async function submitFarmingDeliveryClaim(sessionToken:string,orderNo:number):Promise<FarmingActionResponse>{
  return postJson<FarmApiState>("/api/farming/delivery/claim",{orderNo,actionId:crypto.randomUUID()},sessionToken);
}
export async function submitFarmingChoreClaim(sessionToken:string,choreId:"plant"|"water"|"harvest"):Promise<FarmingActionResponse>{
  return postJson<FarmApiState>("/api/farming/chore/claim",{choreId,actionId:crypto.randomUUID()},sessionToken);
}

export async function submitFarmingDailyTokenRewardClaim(sessionToken:string):Promise<FarmingActionResponse>{
  return postJson<FarmApiState>("/api/farming/daily-reward/claim",{actionId:crypto.randomUUID()},sessionToken);
}

export async function submitFarmingShopSale(sessionToken:string,itemId:CropId,quantity:number):Promise<FarmingActionResponse>{
  return postJson<FarmApiState>("/api/farming/sell",{itemId,quantity,actionId:crypto.randomUUID()},sessionToken);
}

export async function submitFarmingFruitAction(sessionToken:string,action:"buy_seed"|"plant"|"water"|"harvest",plotIndex?:number,cropId?:FruitId):Promise<FarmingActionResponse>{
 return postJson<FarmApiState>("/api/farming/fruit-action",{action,actionId:crypto.randomUUID(),plotIndex,cropId},sessionToken);
}

export async function submitFarmingWorkshopAction(sessionToken:string,action:"buy_tool"|"repair"|"gather"|"craft",itemId:string,quantity=1):Promise<FarmingActionResponse>{
 return postJson<FarmApiState>("/api/farming/workshop",{action,itemId,quantity,actionId:crypto.randomUUID()},sessionToken);
}

export async function submitFarmingAnimalAction(sessionToken:string,action:"buy"|"feed"|"collect",animalType:"chicken"|"cow"|"sheep",animalId?:string):Promise<FarmingActionResponse>{
 return postJson<FarmApiState>("/api/farming/animals",{action,animalType,animalId,actionId:crypto.randomUUID()},sessionToken);
}
export async function submitFarmingBreedAnimals(sessionToken:string,motherId:string,fatherId:string):Promise<FarmingActionResponse>{
 return postJson<FarmApiState>("/api/farming/animals",{action:"breed",motherId,fatherId,actionId:crypto.randomUUID()},sessionToken);
}
export async function submitFarmingBarnUpgrade(sessionToken:string):Promise<FarmingActionResponse>{
 return postJson<FarmApiState>("/api/farming/animals",{action:"upgrade_barn",actionId:crypto.randomUUID()},sessionToken);
}

export async function submitFarmingAnimalCareAction(sessionToken:string,animalId:string):Promise<FarmingActionResponse>{
 return postJson<FarmApiState>("/api/farming/animals",{action:"treat",animalType:"chicken",animalId,actionId:crypto.randomUUID()},sessionToken);
}
export async function submitFarmingAnimalFeedProduction(sessionToken:string,batches:number):Promise<FarmingActionResponse>{
 return postJson<FarmApiState>("/api/farming/animals",{action:"produce_feed",batches,actionId:crypto.randomUUID()},sessionToken);
}
export async function submitFarmingAnimalBuildingUpgrade(sessionToken:string,buildingId:string):Promise<FarmingActionResponse>{
 return postJson<FarmApiState>("/api/farming/animals",{action:"upgrade_building",buildingId,actionId:crypto.randomUUID()},sessionToken);
}

export type FarmingCookingActionResponse = Partial<FarmApiState> & {
 ok: true;
 cookingResult: Record<string, unknown>;
 stateRefreshPending?: boolean;
};
export async function submitFarmingCook(sessionToken:string,recipeId:"vegetable_stew"|"fruit_salad"|"farmhouse_omelette",quantity:number):Promise<FarmingCookingActionResponse>{
 return postJson<FarmingCookingActionResponse>("/api/farming/cook",{recipeId,quantity,actionId:crypto.randomUUID()},sessionToken);
}


export type FarmingFishingState = {
  ok: true;
  fishing: {
    rodOwned: boolean;
    rodDurability: number;
    rodMaxDurability: number;
    bait: number;
    activeCast: { castId: string; habitat: "pond"|"river"|"woodland-water"; biteAt: string; expiresAt: string } | null;
    habitats: Array<"pond"|"river"|"woodland-water">;
  };
};
export type FarmingFishingAction = "buy_rod"|"repair_rod"|"buy_bait"|"cast"|"reel";
export async function getFarmingFishingState(sessionToken:string):Promise<FarmingFishingState>{
 return postJson<FarmingFishingState>("/api/farming/fishing",{action:"state"},sessionToken);
}
export type FarmingFishingActionResponse = {
  ok: true;
  fishing?: FarmingFishingState["fishing"];
  actionResult: Record<string, unknown>;
  stateRefreshPending?: boolean;
};
export async function submitFarmingFishingAction(
 sessionToken:string,
 action:FarmingFishingAction,
 details:Record<string,unknown>={}
):Promise<FarmingFishingActionResponse>{
 return postJson<FarmingFishingActionResponse>(
  "/api/farming/fishing",{action,actionId:crypto.randomUUID(),...details},sessionToken
 );
}


export type FarmWorldLayout = Record<string, { x: number; z: number; rotationY: number }>;

export async function getFarmingWorldLayout(sessionToken: string): Promise<FarmWorldLayout> {
  const result = await postJson<{ ok: true; layout?: FarmWorldLayout }>("/api/farming/world-layout", { action: "get" }, sessionToken);
  return result.layout && typeof result.layout === "object" ? result.layout : {};
}

export async function saveFarmingWorldLayout(sessionToken: string, layout: FarmWorldLayout): Promise<void> {
  await postJson<{ ok: true }>("/api/farming/world-layout", { action: "save", layout }, sessionToken);
}
