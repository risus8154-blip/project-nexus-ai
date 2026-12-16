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


describe("NOVARA Farming Worker route registry", () => {
 const routes=readFileSync(join(process.cwd(),"../../worker/farming-routes.js"),"utf8");
 const worker=readFileSync(join(process.cwd(),"../../worker/index.js"),"utf8");
 it("registers all 13 Farming API route families",()=>{
  for (const route of [
   "/api/farming/state","/api/farming/upgrade","/api/farming/action",
   "/api/farming/fruit-action","/api/farming/workshop","/api/farming/fishing",
   "/api/farming/cook","/api/farming/animals","/api/farming/market",
   "/api/farming/sell","/api/farming/delivery/claim","/api/farming/chore/claim",
   "/api/farming/daily-reward/claim"
  ]) expect(routes).toContain(route);
 });
 it("keeps route dispatch behind the primary Worker configuration and session boundary",()=>{
  expect(worker).toContain('url.pathname.startsWith("/api/farming/")');
  expect(worker).toContain("createFarmingRouter({ json, parseJson, supabaseRpc, sessionFromRequest })");
  expect(routes).toContain("const session = await sessionFromRequest(request, env)");
 });
 it("retains fail-closed championship IP eligibility without browser fingerprinting",()=>{
  expect(worker).toContain('url.pathname === "/api/championship/eligibility"');
  expect(worker).toContain("NOVARA_CHAMPIONSHIP_IP_V1:");
  expect(worker).not.toContain("fingerprint");
 });
});
