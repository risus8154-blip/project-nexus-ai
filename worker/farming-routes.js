// NOVARA Farming route module extracted from the reviewed Farming source Worker.
// Authentication, JSON parsing, RPC transport and response security remain owned by the primary Worker.
export function createFarmingRouter({ json, parseJson, supabaseRpc, sessionFromRequest }) {
  function isUuid(value) {
    return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
  }

async function farmingStateForUser(env, userId) {
  const result = await supabaseRpc(env, "novara_farm_get_state", { p_telegram_user_id: userId });
  if (!result?.ok) return { ok: false, status: 403, body: result };
  const progression = await supabaseRpc(env, "novara_farm_get_progression", { p_telegram_user_id: userId });
  if (!progression?.ok) return { ok: false, status: 503, body: { ok: false, code: "farming_progression_unavailable" } };
  const dailyBoard = await supabaseRpc(env, "novara_farm_get_daily_board", { p_telegram_user_id: userId });
  if (!dailyBoard?.ok) return { ok: false, status: 503, body: { ok: false, code: "farming_daily_board_unavailable" } };
  const workshop = await supabaseRpc(env, "novara_farm_get_workshop_state", { p_telegram_user_id: userId });
  if (!workshop?.ok) return { ok: false, status: 503, body: { ok: false, code: "farming_workshop_unavailable" } };
  const animals = await supabaseRpc(env, "novara_farm_get_animal_state", { p_telegram_user_id: userId });
  if (!animals?.ok) return { ok: false, status: 503, body: { ok: false, code: "farming_animals_unavailable" } };
  return { ok: true, body: { ...result, ...progression, ...dailyBoard, gathering: workshop.gathering, animals: animals.animals, maxAnimals: animals.maxAnimals, barnLevel: animals.barnLevel, animalBuildings: animals.buildings } };
}
async function farmingActionResponse(env, userId, result, resultKey = "actionResult") {
  // The mutation RPC has committed before this read begins. A refresh failure
  // must not turn a successful spend/claim into an HTTP error that invites retry.
  try {
    const state = await farmingStateForUser(env, userId);
    if (state?.ok) return json({ ...state.body, [resultKey]: result }, 200);
  } catch {
    // Preserve the committed mutation result; the client can refresh state later.
  }
  return json({ ok: true, [resultKey]: result, stateRefreshPending: true }, 200);
}
async function handleFarmingState(request, env) {
  const session = await sessionFromRequest(request, env);
  const state = await farmingStateForUser(env, session.userId);
  return json(state.body, state.ok ? 200 : state.status);
}
async function handleFarmingWorldLayout(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (body.action === "get") {
    const result = await supabaseRpc(env, "novara_farm_world_layout_get", {
      p_telegram_user_id: session.userId
    });
    return json(result, result?.ok ? 200 : 403);
  }
  if (body.action === "save" && body.layout && typeof body.layout === "object" && !Array.isArray(body.layout)) {
    const result = await supabaseRpc(env, "novara_farm_world_layout_save", {
      p_telegram_user_id: session.userId,
      p_layout: body.layout
    });
    return json(result, result?.ok ? 200 : 400);
  }
  return json({ ok: false, code: "invalid_world_layout_request" }, 400);
}
async function handleFarmingDeliveryClaim(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!Number.isSafeInteger(body.orderNo) || body.orderNo < 1 || body.orderNo > 6 || !isUuid(body.actionId)) {
    return json({ ok: false, code: "invalid_delivery_claim" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_claim_delivery", {
    p_telegram_user_id: session.userId, p_order_no: body.orderNo, p_action_id: body.actionId
  });
  if (!result?.ok) return json(result, 400);
  return await farmingActionResponse(env, session.userId, result, "claim");
}
async function handleFarmingChoreClaim(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!["plant", "water", "harvest"].includes(body.choreId) || !isUuid(body.actionId)) {
    return json({ ok: false, code: "invalid_chore_claim" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_claim_chore", {
    p_telegram_user_id: session.userId, p_chore_id: body.choreId, p_action_id: body.actionId
  });
  if (!result?.ok) return json(result, 400);
  return await farmingActionResponse(env, session.userId, result, "claim");
}
async function handleFarmingDailyTokenRewardClaim(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!isUuid(body.actionId)) return json({ ok: false, code: "invalid_daily_reward_claim" }, 400);
  const result = await supabaseRpc(env, "novara_farm_claim_daily_token_reward", {
    p_telegram_user_id: session.userId, p_action_id: body.actionId
  });
  if (!result?.ok) return json(result, 400);
  return await farmingActionResponse(env, session.userId, result, "claim");
}
async function handleFarmingUpgrade(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!isUuid(body.actionId)) return json({ ok: false, code: "invalid_upgrade_request" }, 400);
  const result = await supabaseRpc(env, "novara_farm_upgrade_land", {
    p_telegram_user_id: session.userId,
    p_action_id: body.actionId
  });
  if (!result?.ok) return json(result, 400);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingAction(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const actions = ["buy_seed", "plant", "water", "harvest"];
  const crops = ["sunflower","potato","rhubarb","pumpkin","zucchini","carrot","yam","cabbage","broccoli","soybean","beetroot","pepper","cauliflower","parsnip","eggplant","corn","onion","radish","wheat","turnip","kale","artichoke","barley"];
  if (!actions.includes(body.action) || !isUuid(body.actionId) ||
      (body.action !== "buy_seed" && (!Number.isSafeInteger(body.plotIndex) || body.plotIndex < 0 || body.plotIndex > 15)) ||
      (body.action === "buy_seed" || body.action === "plant") && !crops.includes(body.cropId)) {
    return json({ ok: false, code: "invalid_farming_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_action", {
    p_telegram_user_id: session.userId,
    p_action: body.action,
    p_plot_index: Number.isSafeInteger(body.plotIndex) ? body.plotIndex : null,
    p_crop_id: typeof body.cropId === "string" ? body.cropId : null,
    p_action_id: body.actionId
  });
  if (!result?.ok) return json(result, 400);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingFruitAction(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const actions = ["buy_seed", "plant", "water", "harvest"];
  const fruits = ["tomato", "lemon", "blueberry", "orange", "apple", "banana"];
  if (!actions.includes(body.action) || !isUuid(body.actionId) ||
      (body.action !== "buy_seed" && (!Number.isSafeInteger(body.plotIndex) || body.plotIndex < 0 || body.plotIndex > 3)) ||
      (body.action === "buy_seed" || body.action === "plant") && !fruits.includes(body.cropId)) {
    return json({ ok: false, code: "invalid_fruit_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_fruit_action", {
    p_telegram_user_id: session.userId,
    p_action: body.action,
    p_plot_index: Number.isSafeInteger(body.plotIndex) ? body.plotIndex : null,
    p_crop_id: typeof body.cropId === "string" ? body.cropId : null,
    p_action_id: body.actionId
  });
  if (!result?.ok) return json(result, 400);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingWorkshop(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const actions = ["buy_tool", "repair", "gather", "craft"];
  const allowed = {
    buy_tool: ["axe", "pickaxe", "sickle"],
    repair: ["axe", "pickaxe", "sickle"],
    gather: ["wood", "stone", "fiber"],
    craft: ["plank", "stone_brick", "rope", "sturdy_crate"]
  };
  const quantity = body.action === "craft" ? body.quantity : 1;
  if (!actions.includes(body.action) || !allowed[body.action].includes(body.itemId) ||
      !isUuid(body.actionId) || !Number.isSafeInteger(quantity) || quantity < 1 || quantity > 10) {
    return json({ ok: false, code: "invalid_workshop_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_workshop_action", {
    p_telegram_user_id: session.userId,
    p_action: body.action,
    p_item_id: body.itemId,
    p_quantity: quantity,
    p_action_id: body.actionId
  });
  if (!result?.ok) return json(result, 400);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingFishing(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const habitats = ["pond", "river", "woodland-water"];
  if (body.action === "state") {
    const state = await supabaseRpc(env, "novara_farm_get_fishing_state", {
      p_telegram_user_id: session.userId
    });
    return json(state, state?.ok ? 200 : 403);
  }
  const actions = ["buy_rod", "repair_rod", "buy_bait", "cast", "reel"];
  if (!actions.includes(body.action) || !isUuid(body.actionId) ||
      (body.action === "buy_bait" && (!Number.isSafeInteger(body.quantity) || body.quantity < 1 || body.quantity > 20)) ||
      (body.action === "cast" && !habitats.includes(body.habitat)) ||
      (body.action === "reel" && !isUuid(body.castId))) {
    return json({ ok: false, code: "invalid_fishing_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_fishing_action", {
    p_telegram_user_id: session.userId,
    p_action: body.action,
    p_habitat: typeof body.habitat === "string" ? body.habitat : null,
    p_quantity: Number.isSafeInteger(body.quantity) ? body.quantity : null,
    p_cast_id: typeof body.castId === "string" ? body.castId : null,
    p_action_id: body.actionId
  });
  if (!result?.ok) return json(result, 400);
  let state = null;
  try {
    state = await supabaseRpc(env, "novara_farm_get_fishing_state", {
      p_telegram_user_id: session.userId
    });
  } catch {
    // The action RPC has already committed. Never report a committed purchase
    // as failed merely because the follow-up state read is temporarily down.
  }
  if (state?.ok) return json({ ...state, actionResult: result }, 200);
  return json({ ok: true, actionResult: result, stateRefreshPending: true }, 200);
}
async function handleFarmingCook(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  if (!["vegetable_stew", "fruit_salad", "farmhouse_omelette"].includes(body.recipeId) ||
      !Number.isSafeInteger(body.quantity) || body.quantity < 1 || body.quantity > 5 ||
      !isUuid(body.actionId)) {
    return json({ ok: false, code: "invalid_cooking_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_cook", {
    p_telegram_user_id: session.userId,
    p_recipe_id: body.recipeId,
    p_quantity: body.quantity,
    p_action_id: body.actionId
  });
  if (!result?.ok) return json(result, 400);
  let state = null;
  try {
    state = await farmingStateForUser(env, session.userId);
  } catch {
    // Cooking has already committed. A temporary state refresh failure must
    // never make the client retry a successful ingredient-consuming action.
  }
  if (state?.ok) return json({ ...state.body, cookingResult: result }, 200);
  return json({ ok: true, cookingResult: result, stateRefreshPending: true }, 200);
}
async function handleFarmingAnimals(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const actions = ["buy", "feed", "collect", "breed", "upgrade_barn", "treat", "produce_feed", "upgrade_building"];
  const animalTypes = ["chicken", "cow", "sheep"];
  if (!actions.includes(body.action) || !isUuid(body.actionId) ||
      (body.action === "buy" && !animalTypes.includes(body.animalType)) ||
      (["feed", "collect", "treat"].includes(body.action) && (!isUuid(body.animalId) || !animalTypes.includes(body.animalType))) ||
      (body.action === "breed" && (!isUuid(body.motherId) || !isUuid(body.fatherId))) ||
      (body.action === "produce_feed" && (!Number.isSafeInteger(body.batches) || body.batches<1 || body.batches>20)) ||
      (body.action === "upgrade_building" && !["feed_mill","vet_clinic","poultry_coop","dairy_shed","wool_loft"].includes(body.buildingId)) ) {
    return json({ ok: false, code: "invalid_animal_action" }, 400);
  }
  let result;
  if (body.action === "breed") {
    result = await supabaseRpc(env, "novara_farm_breed_animals", {
      p_telegram_user_id: session.userId, p_mother_id: body.motherId,
      p_father_id: body.fatherId, p_action_id: body.actionId
    });
  } else if (body.action === "produce_feed") {
    result = await supabaseRpc(env, "novara_farm_produce_animal_feed", {
      p_telegram_user_id: session.userId, p_batches: body.batches, p_action_id: body.actionId
    });
  } else if (body.action === "upgrade_building") {
    result = await supabaseRpc(env, "novara_farm_upgrade_building", {
      p_telegram_user_id: session.userId, p_building_id: body.buildingId, p_action_id: body.actionId
    });
  } else if (body.action === "upgrade_barn") {
    result = await supabaseRpc(env, "novara_farm_upgrade_barn", {
      p_telegram_user_id: session.userId, p_action_id: body.actionId
    });
  } else {
    result = await supabaseRpc(env, "novara_farm_animal_action", {
      p_telegram_user_id: session.userId, p_action: body.action,
      p_animal_type: body.animalType, p_animal_id: body.animalId || null,
      p_action_id: body.actionId
    });
  }
  if (!result?.ok) return json(result, 400);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingMarket(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const actions = ["list", "buy", "cancel"];
  const crops = ["sunflower","potato","rhubarb","pumpkin","zucchini","carrot","yam","cabbage","broccoli","soybean","beetroot","pepper","cauliflower","parsnip","eggplant","corn","onion","radish","wheat","turnip","kale","artichoke","barley","tomato","lemon","blueberry","orange","apple","banana","wood","stone","fiber","plank","stone_brick","rope","sturdy_crate","egg","milk","wool","animal_feed","silver_minnow","sunscale_perch","reed_carp","blueglass_trout","moonfin_koi"];
  if (!actions.includes(body.action) || !isUuid(body.actionId) ||
      (body.action !== "list" && !isUuid(body.listingId)) ||
      (body.action === "list" && (!crops.includes(body.itemId) ||
        !Number.isSafeInteger(body.quantity) || body.quantity < 1 || body.quantity > 10000 ||
        typeof body.priceEach !== "number" || !Number.isFinite(body.priceEach) || body.priceEach <= 0 || body.priceEach > 1000000000))) {
    return json({ ok: false, code: "invalid_market_action" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_market_action", {
    p_telegram_user_id: session.userId,
    p_action: body.action,
    p_action_id: body.actionId,
    p_listing_id: body.listingId || null,
    p_item_id: body.itemId || null,
    p_quantity: body.quantity || null,
    p_price_each: body.priceEach || null
  });
  if (!result?.ok) return json(result, 400);
  return await farmingActionResponse(env, session.userId, result);
}
async function handleFarmingSell(request, env) {
  const session = await sessionFromRequest(request, env);
  const body = await parseJson(request);
  const crops = ["sunflower","potato","rhubarb","pumpkin","zucchini","carrot","yam","cabbage","broccoli","soybean","beetroot","pepper","cauliflower","parsnip","eggplant","corn","onion","radish","wheat","turnip","kale","artichoke","barley","tomato","lemon","blueberry","orange","apple","banana"];
  if (!crops.includes(body.itemId) || !Number.isSafeInteger(body.quantity) ||
      body.quantity < 1 || body.quantity > 10000 || !isUuid(body.actionId)) {
    return json({ ok: false, code: "invalid_farming_sale" }, 400);
  }
  const result = await supabaseRpc(env, "novara_farm_sell_crop", {
    p_telegram_user_id: session.userId,
    p_item_id: body.itemId,
    p_quantity: body.quantity,
    p_action_id: body.actionId
  });
  if (!result?.ok) return json(result, 400);
  return await farmingActionResponse(env, session.userId, result, "sale");
}

  const routes = {
    "/api/farming/state": handleFarmingState,
    "/api/farming/world-layout": handleFarmingWorldLayout,
    "/api/farming/upgrade": handleFarmingUpgrade,
    "/api/farming/action": handleFarmingAction,
    "/api/farming/fruit-action": handleFarmingFruitAction,
    "/api/farming/workshop": handleFarmingWorkshop,
    "/api/farming/fishing": handleFarmingFishing,
    "/api/farming/cook": handleFarmingCook,
    "/api/farming/animals": handleFarmingAnimals,
    "/api/farming/market": handleFarmingMarket,
    "/api/farming/sell": handleFarmingSell,
    "/api/farming/delivery/claim": handleFarmingDeliveryClaim,
    "/api/farming/chore/claim": handleFarmingChoreClaim,
    "/api/farming/daily-reward/claim": handleFarmingDailyTokenRewardClaim
  };

  return async function handleFarmingRoute(request, pathname, env) {
    const handler = routes[pathname];
    if (!handler) return json({ ok: false, error: "Not found." }, 404);
    return handler(request, env);
  };
}
