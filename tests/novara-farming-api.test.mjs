import test from "node:test";
import assert from "node:assert/strict";
import worker, { createSessionToken } from "../worker/index.js";

const sessionSecret="test-session-secret-".padEnd(40,"x");
function makeEnv(calls){
  return {
    TELEGRAM_BOT_TOKEN:"test-bot-token",
    NOVARA_SESSION_SECRET:sessionSecret,
    SUPABASE_URL:"https://staging-project.supabase.co",
    SUPABASE_AUDIT_URL:"https://staging-audit.supabase.co",
    SUPABASE_SERVICE_ROLE_KEY:"sb_secret_staging",
    SUPABASE_AUDIT_SERVICE_ROLE_KEY:"sb_secret_audit",
    NOVARA_TURNSTILE_SITE_KEY:"test-site-key",
    NOVARA_TURNSTILE_SECRET_KEY:"test-turnstile-secret-".padEnd(40,"x"),
    FETCH:async(url,init)=>{
      calls.push({url:String(url),init});
      return new Response(JSON.stringify({ok:true,tokens:25,xp:3,plots:[],seeds:{},inventory:{},market:[]}),{
        status:200,headers:{"content-type":"application/json"}
      });
    }
  };
}
async function request(path,token,body){
  return new Request("https://staging.example"+path,{
    method:"POST",
    headers:{"content-type":"application/json",authorization:"Bearer "+token},
    body:JSON.stringify(body)
  });
}
test("Farming action identity comes only from the signed Telegram session",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("123456",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/action",token,{
    action:"plant",actionId:"123e4567-e89b-42d3-a456-426614174000",plotIndex:2,cropId:"sunflower",telegramUserId:"999999"
  }),env);
  assert.equal(response.status,200);
  const payload=JSON.parse(calls[0].init.body);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_action"),true);
  assert.equal(payload.p_telegram_user_id,"123456");
  assert.equal(payload.p_plot_index,2);
  assert.equal(payload.p_crop_id,"sunflower");
  assert.equal("telegramUserId" in payload,false);
});
test("Farming API rejects invalid actions before calling Supabase",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("123456",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/action",token,{
    action:"mint_tokens",actionId:"123e4567-e89b-42d3-a456-426614174000",plotIndex:2,cropId:"sunflower"
  }),env);
  assert.equal(response.status,400);
  assert.equal(calls.length,0);
});
test("Farming state uses the signed Telegram session identity",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("654321",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/state",token,{}),env);
  assert.equal(response.status,200);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_get_state"),true);
  assert.deepEqual(JSON.parse(calls[0].init.body),{p_telegram_user_id:"654321"});
});


test("Farming state loads server-authoritative XP and land progression",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("7654321",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/state",token,{}),env);
  assert.equal(response.status,200);
  assert.equal(calls.length,2);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_get_state"),true);
  assert.equal(calls[1].url.endsWith("/rpc/novara_farm_get_progression"),true);
  assert.deepEqual(JSON.parse(calls[1].init.body),{p_telegram_user_id:"7654321"});
});

test("Land upgrade uses signed Telegram identity and never accepts client price or user id",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("888123",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/upgrade",token,{
    actionId:"123e4567-e89b-42d3-a456-426614174000",
    telegramUserId:"999999",
    price:0.00000001
  }),env);
  assert.equal(response.status,200);
  assert.equal(calls.length,1);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_upgrade_land"),true);
  assert.deepEqual(JSON.parse(calls[0].init.body),{
    p_telegram_user_id:"888123",
    p_action_id:"123e4567-e89b-42d3-a456-426614174000"
  });
});

test("Land upgrade rejects malformed action IDs before calling Supabase",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("888123",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/upgrade",token,{actionId:"not-a-uuid"}),env);
  assert.equal(response.status,400);
  assert.equal(calls.length,0);
});

test("Farming market cancellation uses signed Telegram identity and validated listing ID",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("778899",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/market",token,{
    action:"cancel",
    actionId:"223e4567-e89b-42d3-a456-426614174000",
    listingId:"323e4567-e89b-42d3-a456-426614174000",
    telegramUserId:"999999"
  }),env);
  assert.equal(response.status,200);
  assert.equal(calls.length,1);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_market_action"),true);
  assert.deepEqual(JSON.parse(calls[0].init.body),{
    p_telegram_user_id:"778899",
    p_action:"cancel",
    p_action_id:"223e4567-e89b-42d3-a456-426614174000",
    p_listing_id:"323e4567-e89b-42d3-a456-426614174000",
    p_item_id:null,
    p_quantity:null,
    p_price_each:null
  });
});
