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
  assert.equal(calls.length,6);
  const payload=JSON.parse(calls[0].init.body);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_action"),true);
  assert.equal(calls[1].url.endsWith("/rpc/novara_farm_get_state"),true);
  assert.equal(calls[3].url.endsWith("/rpc/novara_farm_get_daily_board"),true);
  assert.equal(calls[4].url.endsWith("/rpc/novara_farm_get_workshop_state"),true);
  assert.equal(calls[5].url.endsWith("/rpc/novara_farm_get_animal_state"),true);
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
  assert.equal(calls.length,5);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_get_state"),true);
  assert.equal(calls[1].url.endsWith("/rpc/novara_farm_get_progression"),true);
  assert.equal(calls[2].url.endsWith("/rpc/novara_farm_get_daily_board"),true);
  assert.equal(calls[3].url.endsWith("/rpc/novara_farm_get_workshop_state"),true);
  assert.equal(calls[4].url.endsWith("/rpc/novara_farm_get_animal_state"),true);
  assert.deepEqual(JSON.parse(calls[1].init.body),{p_telegram_user_id:"7654321"});
  assert.deepEqual(JSON.parse(calls[2].init.body),{p_telegram_user_id:"7654321"});
});

test("Land upgrade uses signed Telegram identity and never accepts client price or user id",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("888123",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/upgrade",token,{
    actionId:"123e4567-e89b-42d3-a456-426614174000",
    telegramUserId:"999999",
    price:0.00000001
  }),env);
  assert.equal(response.status,200);
  assert.equal(calls.length,6);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_upgrade_land"),true);
  assert.equal(calls[3].url.endsWith("/rpc/novara_farm_get_daily_board"),true);
  assert.equal(calls[4].url.endsWith("/rpc/novara_farm_get_workshop_state"),true);
  assert.equal(calls[5].url.endsWith("/rpc/novara_farm_get_animal_state"),true);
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
  assert.equal(calls.length,6);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_market_action"),true);
  assert.equal(calls[3].url.endsWith("/rpc/novara_farm_get_daily_board"),true);
  assert.equal(calls[4].url.endsWith("/rpc/novara_farm_get_workshop_state"),true);
  assert.equal(calls[5].url.endsWith("/rpc/novara_farm_get_animal_state"),true);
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

test("Delivery claim uses signed Telegram identity and validated order number",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("998877",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/delivery/claim",token,{
    orderNo:2,actionId:"123e4567-e89b-42d3-a456-426614174000",telegramUserId:"111111"
  }),env);
  assert.equal(response.status,200);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_claim_delivery"),true);
  assert.deepEqual(JSON.parse(calls[0].init.body),{
    p_telegram_user_id:"998877",p_order_no:2,p_action_id:"123e4567-e89b-42d3-a456-426614174000"
  });
  assert.equal(calls[1].url.endsWith("/rpc/novara_farm_get_state"),true);
  assert.equal(calls[3].url.endsWith("/rpc/novara_farm_get_daily_board"),true);
});
test("Delivery claim rejects invalid order numbers before calling Supabase",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("998877",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/delivery/claim",token,{
    orderNo:99,actionId:"123e4567-e89b-42d3-a456-426614174000"
  }),env);
  assert.equal(response.status,400);
  assert.equal(calls.length,0);
});
test("Chore claim accepts only known chore IDs and uses signed identity",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("554433",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/chore/claim",token,{
    choreId:"water",actionId:"123e4567-e89b-42d3-a456-426614174000",telegramUserId:"111111"
  }),env);
  assert.equal(response.status,200);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_claim_chore"),true);
  assert.deepEqual(JSON.parse(calls[0].init.body),{
    p_telegram_user_id:"554433",p_chore_id:"water",p_action_id:"123e4567-e89b-42d3-a456-426614174000"
  });
});
test("Chore claim rejects unsupported chore IDs before calling Supabase",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("554433",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/chore/claim",token,{
    choreId:"mint_tokens",actionId:"123e4567-e89b-42d3-a456-426614174000"
  }),env);
  assert.equal(response.status,400);
  assert.equal(calls.length,0);
});

test("Fixed-price crop sale uses signed Telegram identity and validated item quantity",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("887766",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/sell",token,{
    itemId:"sunflower",quantity:12,actionId:"423e4567-e89b-42d3-a456-426614174000",telegramUserId:"111111"
  }),env);
  assert.equal(response.status,200);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_sell_crop"),true);
  assert.deepEqual(JSON.parse(calls[0].init.body),{
    p_telegram_user_id:"887766",p_item_id:"sunflower",p_quantity:12,p_action_id:"423e4567-e89b-42d3-a456-426614174000"
  });
});
test("Fixed-price crop sale rejects invalid quantities before Supabase",async()=>{
  for(const body of [{itemId:"sunflower",quantity:0,actionId:"423e4567-e89b-42d3-a456-426614174000"}]){
    const calls=[],env=makeEnv(calls),token=await createSessionToken("887766",sessionSecret);
    const response=await worker.fetch(await request("/api/farming/sell",token,body),env);
    assert.equal(response.status,400);assert.equal(calls.length,0);
  }
});

test("Expanded field crop planting accepts a valid unlocked crop using signed identity",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("123456",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/action",token,{
    action:"plant",actionId:"223e4567-e89b-42d3-a456-426614174000",plotIndex:3,cropId:"rhubarb",telegramUserId:"999999"
  }),env);
  assert.equal(response.status,200);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_action"),true);
  const payload=JSON.parse(calls[0].init.body);
  assert.equal(payload.p_crop_id,"rhubarb");
  assert.equal(payload.p_telegram_user_id,"123456");
});
test("Expanded field crop shop sales pass only the server-allowlisted item ID",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("123456",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/sell",token,{
    itemId:"cauliflower",quantity:3,actionId:"323e4567-e89b-42d3-a456-426614174000"
  }),env);
  assert.equal(response.status,200);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_sell_crop"),true);
  assert.deepEqual(JSON.parse(calls[0].init.body),{
    p_telegram_user_id:"123456",p_item_id:"cauliflower",p_quantity:3,p_action_id:"323e4567-e89b-42d3-a456-426614174000"
  });
});
test("Fruit Patch fruit remains blocked from ordinary field planting",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("123456",sessionSecret);
  const plant=await worker.fetch(await request("/api/farming/action",token,{
    action:"plant",actionId:"423e4567-e89b-42d3-a456-426614174000",plotIndex:1,cropId:"tomato"
  }),env);
  assert.equal(plant.status,400);
  assert.equal(calls.length,0);
});

test("Fruit Patch actions use signed Telegram identity and a dedicated RPC",async()=>{
 const calls=[],env=makeEnv(calls),token=await createSessionToken("441122",sessionSecret);
 const response=await worker.fetch(await request("/api/farming/fruit-action",token,{
  action:"plant",actionId:"623e4567-e89b-42d3-a456-426614174000",plotIndex:2,cropId:"blueberry",telegramUserId:"999999"
 }),env);
 assert.equal(response.status,200);
 assert.equal(calls[0].url.endsWith("/rpc/novara_farm_fruit_action"),true);
 assert.deepEqual(JSON.parse(calls[0].init.body),{p_telegram_user_id:"441122",p_action:"plant",p_plot_index:2,p_crop_id:"blueberry",p_action_id:"623e4567-e89b-42d3-a456-426614174000"});
});
test("Fruit Patch API rejects unsupported fruit and invalid bed index before Supabase",async()=>{
 for(const body of [{action:"plant",actionId:"723e4567-e89b-42d3-a456-426614174000",plotIndex:1,cropId:"sunflower"},{action:"harvest",actionId:"823e4567-e89b-42d3-a456-426614174000",plotIndex:4}]){
  const calls=[],env=makeEnv(calls),token=await createSessionToken("441122",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/fruit-action",token,body),env);
  assert.equal(response.status,400);assert.equal(calls.length,0);
 }
});
test("Fruit items can be listed on the NOVARA player market",async()=>{
 const calls=[],env=makeEnv(calls),token=await createSessionToken("554466",sessionSecret);
 const response=await worker.fetch(await request("/api/farming/market",token,{action:"list",actionId:"923e4567-e89b-42d3-a456-426614174000",itemId:"apple",quantity:2,priceEach:6}),env);
 assert.equal(response.status,200);assert.equal(calls[0].url.endsWith("/rpc/novara_farm_market_action"),true);
 assert.equal(JSON.parse(calls[0].init.body).p_item_id,"apple");
});
test("Fruit items can be sold to the fixed-price NOVARA shop",async()=>{
 const calls=[],env=makeEnv(calls),token=await createSessionToken("554466",sessionSecret);
 const response=await worker.fetch(await request("/api/farming/sell",token,{itemId:"banana",quantity:3,actionId:"a23e4567-e89b-42d3-a456-426614174000"}),env);
 assert.equal(response.status,200);assert.equal(calls[0].url.endsWith("/rpc/novara_farm_sell_crop"),true);
 assert.equal(JSON.parse(calls[0].init.body).p_item_id,"banana");
});

test("Gathering workshop actions use signed Telegram identity and server allowlists",async()=>{
 const calls=[],env=makeEnv(calls),token=await createSessionToken("665544",sessionSecret);
 const response=await worker.fetch(await request("/api/farming/workshop",token,{
  action:"gather",itemId:"wood",quantity:1,actionId:"b23e4567-e89b-42d3-a456-426614174000",telegramUserId:"111111"
 }),env);
 assert.equal(response.status,200);
 assert.equal(calls[0].url.endsWith("/rpc/novara_farm_workshop_action"),true);
 assert.deepEqual(JSON.parse(calls[0].init.body),{
  p_telegram_user_id:"665544",p_action:"gather",p_item_id:"wood",p_quantity:1,p_action_id:"b23e4567-e89b-42d3-a456-426614174000"
 });
 assert.equal(calls.some(call=>call.url.endsWith("/rpc/novara_farm_get_workshop_state")),true);
});
test("Workshop rejects unsupported resources, tools, recipes and quantities before Supabase",async()=>{
 const cases=[
  {action:"gather",itemId:"gold"},
  {action:"buy_tool",itemId:"laser"},
  {action:"craft",itemId:"magic_coin",quantity:1},
  {action:"craft",itemId:"plank",quantity:99}
 ];
 for(const body of cases){
  const calls=[],env=makeEnv(calls),token=await createSessionToken("665544",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/workshop",token,{
   ...body,actionId:"c23e4567-e89b-42d3-a456-426614174000"
  }),env);
  assert.equal(response.status,400);
  assert.equal(calls.length,0);
 }
});

test("Gathered resources and crafted goods can be listed on the NOVARA player market",async()=>{
 for(const itemId of ["wood","stone_brick","sturdy_crate"]){
  const calls=[],env=makeEnv(calls),token=await createSessionToken("554477",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/market",token,{
   action:"list",actionId:"d23e4567-e89b-42d3-a456-426614174000",itemId,quantity:2,priceEach:1
  }),env);
  assert.equal(response.status,200);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_market_action"),true);
  assert.equal(JSON.parse(calls[0].init.body).p_item_id,itemId);
 }
});

test("Animal purchase, feeding and collection require signed Telegram identity",async()=>{
 const calls=[],env=makeEnv(calls),token=await createSessionToken("432198",sessionSecret);
 const response=await worker.fetch(await request("/api/farming/animals",token,{
  action:"buy",animalType:"chicken",actionId:"523e4567-e89b-42d3-a456-426614174000",telegramUserId:"999999"
 }),env);
 assert.equal(response.status,200);
 assert.equal(calls[0].url.endsWith("/rpc/novara_farm_animal_action"),true);
 assert.deepEqual(JSON.parse(calls[0].init.body),{
  p_telegram_user_id:"432198",p_action:"buy",p_animal_type:"chicken",p_animal_id:null,p_action_id:"523e4567-e89b-42d3-a456-426614174000"
 });
 assert.equal(calls[5].url.endsWith("/rpc/novara_farm_get_animal_state"),true);
});
test("Animal action rejects invalid types and malformed UUIDs before Supabase",async()=>{
 for(const body of [
  {action:"buy",animalType:"dragon",actionId:"523e4567-e89b-42d3-a456-426614174000"},
  {action:"feed",animalType:"chicken",animalId:"not-a-uuid",actionId:"523e4567-e89b-42d3-a456-426614174000"},
  {action:"collect",animalType:"chicken",animalId:"523e4567-e89b-42d3-a456-426614174000",actionId:"bad"}
 ]){
  const calls=[],env=makeEnv(calls),token=await createSessionToken("432198",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/animals",token,body),env);
  assert.equal(response.status,400);assert.equal(calls.length,0);
 }
});

test("Animal breeding and barn upgrades use signed Telegram identity and server RPCs",async()=>{
 const token=await createSessionToken("432198",sessionSecret);
 const breedCalls=[],breedEnv=makeEnv(breedCalls);
 const breed=await worker.fetch(await request("/api/farming/animals",token,{
  action:"breed",motherId:"623e4567-e89b-42d3-a456-426614174000",
  fatherId:"723e4567-e89b-42d3-a456-426614174000",
  actionId:"823e4567-e89b-42d3-a456-426614174000",telegramUserId:"999999"
 }),breedEnv);
 assert.equal(breed.status,200);
 assert.equal(breedCalls[0].url.endsWith("/rpc/novara_farm_breed_animals"),true);
 assert.deepEqual(JSON.parse(breedCalls[0].init.body),{
  p_telegram_user_id:"432198",p_mother_id:"623e4567-e89b-42d3-a456-426614174000",
  p_father_id:"723e4567-e89b-42d3-a456-426614174000",p_action_id:"823e4567-e89b-42d3-a456-426614174000"
 });
 const barnCalls=[],barnEnv=makeEnv(barnCalls);
 const barn=await worker.fetch(await request("/api/farming/animals",token,{
  action:"upgrade_barn",actionId:"923e4567-e89b-42d3-a456-426614174000"
 }),barnEnv);
 assert.equal(barn.status,200);
 assert.equal(barnCalls[0].url.endsWith("/rpc/novara_farm_upgrade_barn"),true);
 assert.deepEqual(JSON.parse(barnCalls[0].init.body),{
  p_telegram_user_id:"432198",p_action_id:"923e4567-e89b-42d3-a456-426614174000"
 });
});
test("Animal breeding rejects malformed parent IDs before Supabase",async()=>{
 const calls=[],env=makeEnv(calls),token=await createSessionToken("432198",sessionSecret);
 const response=await worker.fetch(await request("/api/farming/animals",token,{
  action:"breed",motherId:"bad",fatherId:"723e4567-e89b-42d3-a456-426614174000",
  actionId:"823e4567-e89b-42d3-a456-426614174000"
 }),env);
 assert.equal(response.status,400);assert.equal(calls.length,0);
});

test("Animal care routes use signed identity and validated server RPCs",async()=>{
 const token=await createSessionToken("432198",sessionSecret);
 const cases=[
  {body:{action:"treat",animalType:"chicken",animalId:"623e4567-e89b-42d3-a456-426614174000",actionId:"823e4567-e89b-42d3-a456-426614174000"},rpc:"novara_farm_animal_action",expected:{p_telegram_user_id:"432198",p_action:"treat",p_animal_type:"chicken",p_animal_id:"623e4567-e89b-42d3-a456-426614174000",p_action_id:"823e4567-e89b-42d3-a456-426614174000"}},
  {body:{action:"produce_feed",batches:2,actionId:"923e4567-e89b-42d3-a456-426614174000"},rpc:"novara_farm_produce_animal_feed",expected:{p_telegram_user_id:"432198",p_batches:2,p_action_id:"923e4567-e89b-42d3-a456-426614174000"}},
  {body:{action:"upgrade_building",buildingId:"feed_mill",actionId:"a2345678-e89b-42d3-a456-426614174000"},rpc:"novara_farm_upgrade_building",expected:{p_telegram_user_id:"432198",p_building_id:"feed_mill",p_action_id:"a2345678-e89b-42d3-a456-426614174000"}}
 ];
 for(const item of cases){const calls=[],env=makeEnv(calls);const response=await worker.fetch(await request("/api/farming/animals",token,item.body),env);assert.equal(response.status,200);assert.equal(calls[0].url.endsWith("/rpc/"+item.rpc),true);assert.deepEqual(JSON.parse(calls[0].init.body),item.expected);}
});
test("Animal feed production rejects invalid batches and unknown building IDs",async()=>{
 const token=await createSessionToken("432198",sessionSecret);
 for(const body of [
  {action:"produce_feed",batches:21,actionId:"823e4567-e89b-42d3-a456-426614174000"},
  {action:"upgrade_building",buildingId:"admin",actionId:"923e4567-e89b-42d3-a456-426614174000"}
 ]){const calls=[],env=makeEnv(calls);const response=await worker.fetch(await request("/api/farming/animals",token,body),env);assert.equal(response.status,400);assert.equal(calls.length,0);}
});


test("Cooking rejects malformed recipes and quantities before Supabase",async()=>{
 const calls=[],env=makeEnv(calls),token=await createSessionToken("123456",sessionSecret);
 for(const body of [
  {recipeId:"unknown",quantity:1,actionId:"123e4567-e89b-42d3-a456-426614174000"},
  {recipeId:"vegetable_stew",quantity:6,actionId:"123e4567-e89b-42d3-a456-426614174000"},
  {recipeId:"fruit_salad",quantity:1,actionId:"bad"}
 ]){
  const response=await worker.fetch(await request("/api/farming/cook",token,body),env);
  assert.equal(response.status,400);
 }
 assert.equal(calls.length,0);
});
test("Cooking sends only the signed Telegram identity and server recipe fields",async()=>{
 const calls=[],env=makeEnv(calls),token=await createSessionToken("778899",sessionSecret);
 const response=await worker.fetch(await request("/api/farming/cook",token,{
  recipeId:"vegetable_stew",quantity:2,actionId:"123e4567-e89b-42d3-a456-426614174000",telegramUserId:"111111"
 }),env);
 assert.equal(response.status,200);
 assert.equal(calls[0].url.endsWith("/rpc/novara_farm_cook"),true);
 assert.deepEqual(JSON.parse(calls[0].init.body),{
  p_telegram_user_id:"778899",p_recipe_id:"vegetable_stew",p_quantity:2,p_action_id:"123e4567-e89b-42d3-a456-426614174000"
 });
});


test("Fishing state uses signed Telegram identity and the dedicated server RPC",async()=>{
 const calls=[],env=makeEnv(calls),token=await createSessionToken("881122",sessionSecret);
 const response=await worker.fetch(await request("/api/farming/fishing",token,{action:"state"}),env);
 assert.equal(response.status,200);
 assert.equal(calls.length,1);
 assert.equal(calls[0].url.endsWith("/rpc/novara_farm_get_fishing_state"),true);
 assert.deepEqual(JSON.parse(calls[0].init.body),{p_telegram_user_id:"881122"});
});

test("Fishing actions use signed Telegram identity and server-side RPC allowlists",async()=>{
 const calls=[],env=makeEnv(calls),token=await createSessionToken("772233",sessionSecret);
 const response=await worker.fetch(await request("/api/farming/fishing",token,{
  action:"buy_bait",quantity:4,actionId:"a23e4567-e89b-42d3-a456-426614174000",telegramUserId:"999999"
 }),env);
 assert.equal(response.status,200);
 assert.equal(calls.length,2);
 assert.equal(calls[0].url.endsWith("/rpc/novara_farm_fishing_action"),true);
 assert.deepEqual(JSON.parse(calls[0].init.body),{
  p_telegram_user_id:"772233",p_action:"buy_bait",p_habitat:null,p_quantity:4,
  p_cast_id:null,p_action_id:"a23e4567-e89b-42d3-a456-426614174000"
 });
 assert.equal(calls[1].url.endsWith("/rpc/novara_farm_get_fishing_state"),true);
});

test("Fishing cast and reel require valid habitats and cast IDs before Supabase",async()=>{
 const cases=[
  {action:"cast",habitat:"ocean",actionId:"b23e4567-e89b-42d3-a456-426614174000"},
  {action:"reel",castId:"not-a-uuid",actionId:"c23e4567-e89b-42d3-a456-426614174000"},
  {action:"buy_bait",quantity:21,actionId:"d23e4567-e89b-42d3-a456-426614174000"},
  {action:"hack",actionId:"e23e4567-e89b-42d3-a456-426614174000"}
 ];
 for(const body of cases){
  const calls=[],env=makeEnv(calls),token=await createSessionToken("661144",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/fishing",token,body),env);
  assert.equal(response.status,400);
  assert.equal(calls.length,0);
 }
});


test("Caught fish can be listed on the NOVARA player market",async()=>{
 for(const itemId of ["silver_minnow","sunscale_perch","reed_carp","blueglass_trout","moonfin_koi"]){
  const calls=[],env=makeEnv(calls),token=await createSessionToken("554466",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/market",token,{
   action:"list",actionId:crypto.randomUUID(),itemId,quantity:1,priceEach:2
  }),env);
  assert.equal(response.status,200);
  assert.equal(calls[0].url.endsWith("/rpc/novara_farm_market_action"),true);
  assert.equal(JSON.parse(calls[0].init.body).p_item_id,itemId);
 }
});

test("Caught fish stay in player trading and cannot enter the fixed-price crop shop",async()=>{
 for(const itemId of ["silver_minnow","sunscale_perch","reed_carp","blueglass_trout","moonfin_koi"]){
  const calls=[],env=makeEnv(calls),token=await createSessionToken("554466",sessionSecret);
  const response=await worker.fetch(await request("/api/farming/sell",token,{
   itemId,quantity:1,actionId:crypto.randomUUID()
  }),env);
  assert.equal(response.status,400);
  assert.equal(calls.length,0);
 }
});

test("Committed Farming mutations remain successful when the shared farm-state refresh fails",async()=>{
 const token=await createSessionToken("332211",sessionSecret);
 const cases=[
  {path:"/api/farming/action",body:{action:"harvest",plotIndex:0,actionId:crypto.randomUUID()},key:"actionResult",rpc:"novara_farm_action"},
  {path:"/api/farming/fruit-action",body:{action:"harvest",plotIndex:0,actionId:crypto.randomUUID()},key:"actionResult",rpc:"novara_farm_fruit_action"},
  {path:"/api/farming/workshop",body:{action:"gather",itemId:"wood",quantity:1,actionId:crypto.randomUUID()},key:"actionResult",rpc:"novara_farm_workshop_action"},
  {path:"/api/farming/animals",body:{action:"buy",animalType:"chicken",actionId:crypto.randomUUID()},key:"actionResult",rpc:"novara_farm_animal_action"},
  {path:"/api/farming/market",body:{action:"cancel",listingId:crypto.randomUUID(),actionId:crypto.randomUUID()},key:"actionResult",rpc:"novara_farm_market_action"},
  {path:"/api/farming/upgrade",body:{actionId:crypto.randomUUID()},key:"actionResult",rpc:"novara_farm_upgrade_land"},
  {path:"/api/farming/delivery/claim",body:{orderNo:1,actionId:crypto.randomUUID()},key:"claim",rpc:"novara_farm_claim_delivery"},
  {path:"/api/farming/chore/claim",body:{choreId:"plant",actionId:crypto.randomUUID()},key:"claim",rpc:"novara_farm_claim_chore"},
  {path:"/api/farming/sell",body:{itemId:"sunflower",quantity:1,actionId:crypto.randomUUID()},key:"sale",rpc:"novara_farm_sell_crop"}
 ];
 for(const item of cases){
  const calls=[],env=makeEnv(calls);
  env.FETCH=async(url,init)=>{
   calls.push({url:String(url),init});
   if(String(url).endsWith("/rpc/novara_farm_get_state")) return Response.json({message:"temporary state outage"},{status:503});
   return Response.json({ok:true,action:item.rpc});
  };
  const response=await worker.fetch(await request(item.path,token,item.body),env);
  const body=await response.json();
  assert.equal(response.status,200,item.path);
  assert.equal(body.ok,true,item.path);
  assert.equal(body.stateRefreshPending,true,item.path);
  assert.equal(body[item.key].action,item.rpc,item.path);
  assert.equal(calls.length,2,item.path);
  assert.equal(calls[0].url.endsWith("/rpc/"+item.rpc),true,item.path);
 }
});

test("Cooking action success is preserved when the follow-up farm state refresh fails",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("223344",sessionSecret);
  env.FETCH=async(url,init)=>{
    calls.push({url:String(url),init});
    if(String(url).endsWith("/rpc/novara_farm_cook")){
      return Response.json({ok:true,action:"cooked",recipeId:"vegetable_stew",quantity:1});
    }
    if(String(url).endsWith("/rpc/novara_farm_get_state")){
      return Response.json({message:"temporary state read failure"},{status:503});
    }
    return Response.json({ok:true});
  };
  const response=await worker.fetch(await request("/api/farming/cook",token,{
    recipeId:"vegetable_stew",quantity:1,actionId:"223e4567-e89b-42d3-a456-426614174000"
  }),env);
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.ok,true);
  assert.equal(body.cookingResult.action,"cooked");
  assert.equal(body.stateRefreshPending,true);
  assert.equal(calls.length,2);
});

test("Fishing action success is preserved when the follow-up state refresh fails",async()=>{
  const calls=[],env=makeEnv(calls),token=await createSessionToken("123456",sessionSecret);
  env.FETCH=async(url,init)=>{
    calls.push({url:String(url),init});
    if(String(url).endsWith("/rpc/novara_farm_fishing_action")){
      return Response.json({ok:true,action:"buy_bait",cost:5});
    }
    if(String(url).endsWith("/rpc/novara_farm_get_fishing_state")){
      return Response.json({message:"temporary state read failure"},{status:503});
    }
    return Response.json({ok:true});
  };
  const response=await worker.fetch(await request("/api/farming/fishing",token,{
    action:"buy_bait",quantity:5,actionId:"123e4567-e89b-42d3-a456-426614174000"
  }),env);
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.ok,true);
  assert.equal(body.actionResult.action,"buy_bait");
  assert.equal(body.stateRefreshPending,true);
  assert.equal(calls.length,2);
});
