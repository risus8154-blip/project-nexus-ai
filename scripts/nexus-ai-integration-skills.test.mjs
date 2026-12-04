import test from "node:test";
import assert from "node:assert/strict";
import {
  NEXUS_INTEGRATION_SKILLS,
  NEXUS_INTEGRATION_POLICY,
  matchNexusIntegrationSkills,
  buildNexusIntegrationContext,
  validateNexusIntegrationSkills
} from "../supabase/functions/_shared/nexus-integration-skills.mjs";

test("skill registry maps all 37 upstream repositories with accurate connection states",()=>{
  assert.deepEqual(validateNexusIntegrationSkills(),[]);
  assert.equal(NEXUS_INTEGRATION_SKILLS.length,37);
  assert.equal(new Set(NEXUS_INTEGRATION_SKILLS.map(x=>x.id)).size,37);
  assert.equal(NEXUS_INTEGRATION_SKILLS.filter(x=>x.connection_status==="connected").length,3);
  assert.equal(NEXUS_INTEGRATION_SKILLS.filter(x=>x.connection_status==="not_connected").length,34);
  for(const id of ["viem","ethers","mcp"]) assert.equal(NEXUS_INTEGRATION_SKILLS.find(x=>x.id===id).connection_status,"connected");
});

test("skill entries teach capabilities, NEXUS usage, infrastructure and guardrails",()=>{
  for(const skill of NEXUS_INTEGRATION_SKILLS){
    assert.ok(skill.features.length>=3,skill.id);
    assert.ok(skill.nexus_use.length>20,skill.id);
    assert.ok(skill.nexus_equivalent.length>10,skill.id);
    assert.ok(skill.guardrail.length>10,skill.id);
  }
});

test("task router selects relevant AI, workflow and model skills",()=>{
  const ai=matchNexusIntegrationSkills({query:"plan a multi agent workflow with recovery",limit:8});
  assert.ok(ai.some(x=>x.id==="langgraph"));
  assert.ok(ai.some(x=>x.id==="crewai"));
  const model=matchNexusIntegrationSkills({query:"route model provider fallback and limits",limit:8});
  assert.ok(model.some(x=>x.id==="litellm"));
  assert.ok(model.some(x=>x.id==="portkey"));
  const queue=matchNexusIntegrationSkills({query:"schedule retry persistent background jobs",limit:10});
  assert.ok(queue.some(x=>x.id==="temporal"));
  assert.ok(queue.some(x=>x.id==="hatchet"));
});

test("category and exact ID filters are bounded and deterministic",()=>{
  assert.equal(matchNexusIntegrationSkills({category:"Blockchain and Web3",limit:37}).length,5);
  assert.deepEqual(matchNexusIntegrationSkills({ids:["qdrant","viem"],limit:37}).map(x=>x.id),["qdrant","viem"]);
  assert.equal(matchNexusIntegrationSkills({query:"not-a-real-feature"}).length,0);
  assert.equal(matchNexusIntegrationSkills({limit:100}).length,37);
});

test("policies prohibit fake connections, wallet signing and unsafe browser automation",()=>{
  assert.ok(NEXUS_INTEGRATION_POLICY.some(x=>x.includes("NOT_CONNECTED")));
  assert.ok(NEXUS_INTEGRATION_POLICY.some(x=>x.includes("wallet signing")));
  assert.ok(NEXUS_INTEGRATION_POLICY.some(x=>x.includes("CAPTCHA")));
});

test("automatic task context selects relevant live alternatives before model planning",()=>{
  const context=buildNexusIntegrationContext("schedule reliable background jobs with retries and queue recovery",7);
  assert.equal(context.routing_mode,"automatic_task_skill_routing");
  assert.ok(context.selected.some(x=>x.id==="temporal"));
  assert.ok(context.selected.some(x=>x.id==="hatchet"));
  assert.ok(context.selected.some(x=>x.id==="apscheduler"));
  assert.ok(context.selected.every(x=>x.connection_status==="connected" || typeof x.nexus_equivalent==="string"));
  assert.ok(context.policy.some(x=>x.includes("NOT_CONNECTED")));
});

test("automatic routing keeps read-only Web3 and browser safety boundaries",()=>{
  const web3=buildNexusIntegrationContext("read blockchain address balance and inspect smart contract",7);
  assert.ok(web3.selected.some(x=>x.id==="viem"));
  assert.ok(web3.selected.some(x=>x.id==="ethers"));
  assert.ok(web3.selected.every(x=>x.guardrail.length>10));
  const browser=buildNexusIntegrationContext("automate browser tasks with Playwright and test website",7);
  assert.ok(browser.selected.some(x=>x.id==="browser-use"));
  assert.ok(browser.selected.every(x=>x.guardrail.length>10));
});
