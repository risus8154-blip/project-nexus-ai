import test from "node:test";
import assert from "node:assert/strict";
import {
  NEXUS_INTEGRATIONS,
  NEXUS_CURRENT_RUNTIME,
  NEXUS_ARCHITECTURE_GUIDANCE,
  integrationStats,
  filterIntegrations,
  validateIntegrationCatalog
} from "./nexus-integrations-hub.mjs";

test("catalog contains exactly the 40 requested upstream projects across 10 groups",()=>{
  assert.deepEqual(validateIntegrationCatalog(),[]);
  assert.equal(NEXUS_INTEGRATIONS.length,40);
  assert.equal(new Set(NEXUS_INTEGRATIONS.map(x=>x.category)).size,10);
});

test("repository identifiers and numbers are unique, links are GitHub HTTPS URLs",()=>{
  assert.equal(new Set(NEXUS_INTEGRATIONS.map(x=>x.id)).size,40);
  assert.equal(new Set(NEXUS_INTEGRATIONS.map(x=>x.number)).size,40);
  for(const item of NEXUS_INTEGRATIONS){
    const url=new URL(item.url);
    assert.equal(url.protocol,"https:");
    assert.equal(url.hostname,"github.com");
  }
});

test("only verified current integrations are labelled connected or CI",()=>{
  const stats=integrationStats();
  assert.equal(stats.total,40);
  assert.equal(stats.connected,5);
  assert.equal(stats.ci,1);
  assert.equal(NEXUS_INTEGRATIONS.find(x=>x.id==="supabase").state,"connected");
  assert.equal(NEXUS_INTEGRATIONS.find(x=>x.id==="postgresql").state,"connected");
  assert.equal(NEXUS_INTEGRATIONS.find(x=>x.id==="playwright").state,"ci");
  assert.equal(NEXUS_INTEGRATIONS.find(x=>x.id==="viem").state,"connected");
  assert.equal(NEXUS_INTEGRATIONS.find(x=>x.id==="ethers").state,"connected");
  assert.equal(NEXUS_INTEGRATIONS.find(x=>x.id==="mcp").state,"connected");
  assert.equal(NEXUS_INTEGRATIONS.find(x=>x.id==="temporal").state,"external");
  assert.equal(NEXUS_INTEGRATIONS.find(x=>x.id==="ollama").state,"local");
});

test("search filters by repository, role, deployment notes and category",()=>{
  assert.ok(filterIntegrations({query:"LangGraph"}).some(item=>item.id==="langgraph"));
  assert.equal(filterIntegrations({query:"GPU"}).some(x=>x.id==="vllm"),true);
  assert.equal(filterIntegrations({category:"Blockchain and Web3"}).length,5);
  assert.equal(filterIntegrations({state:"connected"}).length,5);
  assert.equal(filterIntegrations({query:"impossible-repository"}).length,0);
});

test("runtime and architecture guidance clearly represent the deployed stack and alternatives",()=>{
  assert.ok(NEXUS_CURRENT_RUNTIME.some(x=>x.includes("Cloudflare Workers")));
  assert.ok(NEXUS_CURRENT_RUNTIME.some(x=>x.includes("Supabase Cron")));
  assert.equal(NEXUS_ARCHITECTURE_GUIDANCE.length,10);
  assert.ok(NEXUS_ARCHITECTURE_GUIDANCE.some(x=>x.primary.includes("Supabase Edge Functions")));
});
