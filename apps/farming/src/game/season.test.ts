import {describe,expect,it} from "vitest";
import {CROP_SEASONS,isCropInSeason,seasonAt} from "./season";
describe("NOVARA real-time seasonal calendar",()=>{
 const at=(value:string)=>seasonAt(new Date(value));
 it("uses the global Monday 00:00 UTC anchor and changes every seven days",()=>{
  expect(at("2026-12-07T00:00:00.000Z")).toMatchObject({name:"Spring",day:1,nextSeason:"Summer",nextSeasonAt:"2026-12-14T00:00:00.000Z",timezone:"UTC"});
  expect(at("2026-12-13T23:59:59.999Z").name).toBe("Spring");
  expect(at("2026-12-14T00:00:00.000Z")).toMatchObject({name:"Summer",day:1,nextSeason:"Autumn"});
  expect(at("2026-12-21T00:00:00.000Z").name).toBe("Autumn");
  expect(at("2026-12-28T00:00:00.000Z").name).toBe("Winter");
  expect(at("2027-01-04T00:00:00.000Z")).toMatchObject({name:"Spring",day:1});
 });
 it("matches all 23 field crop season windows",()=>{
  expect(Object.keys(CROP_SEASONS).filter(id=>!["tomato","lemon","blueberry","orange","apple","banana"].includes(id))).toHaveLength(23);
  expect(isCropInSeason("sunflower","Spring")).toBe(true);
  expect(isCropInSeason("sunflower","Winter")).toBe(false);
  expect(isCropInSeason("pumpkin","Autumn")).toBe(true);
  expect(isCropInSeason("pumpkin","Spring")).toBe(false);
  expect(isCropInSeason("wheat","Winter")).toBe(true);
 });
 it("does not allow an unknown crop to be seasonally planted",()=>{expect(isCropInSeason("unknown-crop","Spring")).toBe(false);});
});
