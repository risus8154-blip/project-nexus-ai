export type SeasonName = "Spring" | "Summer" | "Autumn" | "Winter";
export const SEASON_ORDER:SeasonName[]=["Spring","Summer","Autumn","Winter"];
// NOVARA global season clock: Monday 00:00 UTC, 7 days per season.
// The first NOVARA Spring week begins on 2026-12-07 00:00 UTC.
export const SEASON_ANCHOR_UTC=Date.UTC(2026,11,7,0,0,0);
export const SEASON_SECONDS=7*24*60*60;
export const CROP_SEASONS:Record<string,SeasonName[]>={
 sunflower:["Spring","Summer"],potato:["Summer","Autumn","Winter"],rhubarb:["Spring"],
 pumpkin:["Autumn"],zucchini:["Summer"],carrot:["Spring","Autumn"],yam:["Autumn"],
 cabbage:["Spring","Winter"],broccoli:["Autumn"],soybean:["Spring","Autumn"],
 beetroot:["Summer","Winter"],pepper:["Summer"],cauliflower:["Summer","Winter"],
 parsnip:["Winter"],eggplant:["Summer"],corn:["Spring"],onion:["Winter"],
 radish:["Summer"],wheat:["Spring","Summer","Autumn","Winter"],turnip:["Winter"],
 kale:["Spring","Winter"],artichoke:["Autumn"],barley:["Spring","Autumn"],
 tomato:["Spring","Autumn"],lemon:["Summer","Winter"],blueberry:["Spring","Winter"],
 orange:["Spring","Summer"],apple:["Autumn","Winter"],banana:["Summer","Autumn"]
};
export interface SeasonInfo{
 name:SeasonName;day:number;week:number;timezone:"UTC";serverTime:string;
 startsAt:string;nextSeason:SeasonName;nextSeasonAt:string;
}
export function seasonAt(date:Date):SeasonInfo{
 const week=Math.floor((date.getTime()-SEASON_ANCHOR_UTC)/(SEASON_SECONDS*1000));
 const safeWeek=((week%4)+4)%4;
 const start=SEASON_ANCHOR_UTC+week*SEASON_SECONDS*1000;
 return {name:SEASON_ORDER[safeWeek],day:Math.floor((date.getTime()-start)/86400000)+1,week:week+1,timezone:"UTC",serverTime:date.toISOString(),startsAt:new Date(start).toISOString(),nextSeason:SEASON_ORDER[(safeWeek+1)%4],nextSeasonAt:new Date(start+SEASON_SECONDS*1000).toISOString()};
}
export const isCropInSeason=(cropId:string,season:SeasonName)=>CROP_SEASONS[cropId]?.includes(season)===true;


/**
 * Treat server season data as untrusted input. Older or partially migrated
 * state RPC responses may include a season object without its display fields.
 * Reconstruct missing fields from the server timestamp so the Farm UI remains
 * usable without changing any economy or gameplay state.
 */
export function normalizeSeasonInfo(value: unknown, fallbackDate: Date = new Date()): SeasonInfo | null {
 if(!value || typeof value !== "object" || Array.isArray(value)) return null;
 const raw=value as Partial<SeasonInfo>;
 const parsedServerTime=typeof raw.serverTime==="string" ? Date.parse(raw.serverTime) : Number.NaN;
 const referenceDate=Number.isFinite(parsedServerTime) ? new Date(parsedServerTime) : fallbackDate;
 const computed=seasonAt(referenceDate);
 const isSeasonName=(candidate: unknown): candidate is SeasonName =>
  typeof candidate==="string" && SEASON_ORDER.includes(candidate as SeasonName);
 const validDate=(candidate: unknown, fallback: string): string =>
  typeof candidate==="string" && Number.isFinite(Date.parse(candidate)) ? candidate : fallback;
 const day=Number(raw.day);
 const week=Number(raw.week);
 return {
  name:isSeasonName(raw.name)?raw.name:computed.name,
  day:Number.isInteger(day)&&day>=1&&day<=7?day:computed.day,
  week:Number.isInteger(week)&&week>=1?week:computed.week,
  timezone:"UTC",
  serverTime:validDate(raw.serverTime,computed.serverTime),
  startsAt:validDate(raw.startsAt,computed.startsAt),
  nextSeason:isSeasonName(raw.nextSeason)?raw.nextSeason:computed.nextSeason,
  nextSeasonAt:validDate(raw.nextSeasonAt,computed.nextSeasonAt)
 };
}
