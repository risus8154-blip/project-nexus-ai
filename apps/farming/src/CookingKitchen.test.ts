import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("cooking endpoint and server recipe rules", () => {
 const worker=readFileSync(join(process.cwd(),"../../worker/index.js"),"utf8");
 const farmingRoutes=readFileSync(join(process.cwd(),"../../worker/farming-routes.js"),"utf8");
 const migration=readFileSync(join(process.cwd(),"../../supabase/changes/20261214_novara_farming_cooking.sql"),"utf8");
 it("routes cooking through a signed-session RPC and ignores client identity",()=>{
  expect(farmingRoutes).toContain('"/api/farming/cook"');
  expect(farmingRoutes).toContain('"novara_farm_cook"');
  expect(farmingRoutes).toContain("p_telegram_user_id: session.userId");
 });
 it("keeps recipe, quantity, eligibility and ingredient validation on the server",()=>{
  expect(migration).toContain("p_quantity not between 1 and 5");
  expect(migration).toContain("insufficient_ingredients");
  expect(migration).toContain("novara_farm_level_from_xp");
  expect(migration).toContain("pg_advisory_xact_lock");
 });
 it("does not award token balance or XP for cooking",()=>{
  expect(migration).not.toContain("novara_farm_award_xp");
  expect(migration).not.toContain("novara_farm_token_ledger");
 });
});
