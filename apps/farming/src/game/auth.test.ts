import { afterEach, describe, expect, it, vi } from "vitest";
import { establishTelegramSession, saveTelegramPlayerProfile, getFarmingState, submitFarmingAction, submitFarmingMarketAction, submitFarmingLandUpgrade } from "./auth";

const response = (payload: unknown) => new Response(JSON.stringify(payload), {
  status: 200,
  headers: { "content-type": "application/json" }
});

afterEach(() => vi.unstubAllGlobals());

describe("NOVARA Farming Telegram identity", () => {
  it("rejects missing Telegram initData without making a request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(establishTelegramSession()).rejects.toThrow("official Telegram bot menu");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("exchanges Telegram initData for a server session and loads the shared player profile", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ ok: true, sessionToken: "short-lived-session" }))
      .mockResolvedValueOnce(response({ ok: true, profileComplete: true, playerName: "Farmer" }));
    vi.stubGlobal("fetch", fetchMock);
    const ready = vi.fn();
    const expand = vi.fn();
    const result = await establishTelegramSession({ initData: "signed-telegram-init-data", ready, expand });
    expect(result.sessionToken).toBe("short-lived-session");
    expect(result.stats.profileComplete).toBe(true);
    expect(ready).toHaveBeenCalledOnce();
    expect(expand).toHaveBeenCalledOnce();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ initData: "signed-telegram-init-data" });
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "content-type": "application/json" }
    });
    expect(fetchMock.mock.calls[0][1].headers).not.toHaveProperty("authorization");
    expect(fetchMock.mock.calls[1][1]).toMatchObject({
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer short-lived-session"
      }
    });
  });


  it("handles an unavailable session service with a safe fallback error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("upstream unavailable", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(establishTelegramSession({ initData: "signed-init-data" }))
      .rejects.toThrow("could not complete the request");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/session");
  });

  it("shows a connection message when Telegram sign-in cannot reach the server", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(establishTelegramSession({ initData: "signed-init-data" }))
      .rejects.toThrow("could not reach the server");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not request player data when the session endpoint returns an HTTP error", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ok: false,
      error: "Telegram initData verification failed."
    }), { status: 401, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(establishTelegramSession({ initData: "tampered-init-data" }))
      .rejects.toThrow("Telegram initData verification failed.");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/session");
  });

  it("does not request player data when the session response is malformed JSON", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("not-json", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(establishTelegramSession({ initData: "signed-init-data" }))
      .rejects.toThrow("could not complete the request");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("supports Telegram WebApp clients where optional viewport helpers are absent", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ ok: true, sessionToken: "legacy-client-session" }))
      .mockResolvedValueOnce(response({ ok: true, profileComplete: true }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await establishTelegramSession({ initData: "signed-init-data-without-viewport-helpers" });
    expect(result.sessionToken).toBe("legacy-client-session");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });


  it("continues secure sign-in when optional Telegram UI helpers throw", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ ok: true, sessionToken: "helper-error-session" }))
      .mockResolvedValueOnce(response({ ok: true, profileComplete: true }));
    vi.stubGlobal("fetch", fetchMock);
    const ready = vi.fn(() => { throw new Error("ready unavailable"); });
    const expand = vi.fn(() => { throw new Error("expand unavailable"); });
    const result = await establishTelegramSession({ initData: "valid-signed-init-data", ready, expand });
    expect(result.sessionToken).toBe("helper-error-session");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ initData: "valid-signed-init-data" });
  });


  it("stops sign-in when the server rejects Telegram initData", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ok: false,
      error: "Telegram authentication expired."
    }), { status: 401, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(establishTelegramSession({ initData: "expired-signed-init-data" }))
      .rejects.toThrow("Telegram authentication expired.");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/session");
  });

  it("rejects a whitespace-only server session token before requesting player data", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ ok: true, sessionToken: "   \t " }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(establishTelegramSession({ initData: "signed-init-data" }))
      .rejects.toThrow("secure Telegram session");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("trims the server session token before using it as a bearer credential", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ ok: true, sessionToken: "  trimmed-session  " }))
      .mockResolvedValueOnce(response({ ok: true, profileComplete: true }));
    vi.stubGlobal("fetch", fetchMock);
    const result = await establishTelegramSession({ initData: "signed-init-data" });
    expect(result.sessionToken).toBe("trimmed-session");
    expect(fetchMock.mock.calls[1][1].headers.authorization).toBe("Bearer trimmed-session");
  });

  it("rejects an empty server session token before requesting player data", async () => {
    const fetchMock = vi.fn().mockResolvedValue(response({ ok: true, sessionToken: "" }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(establishTelegramSession({ initData: "signed-init-data" }))
      .rejects.toThrow("secure Telegram session");
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("does not continue when the authenticated player profile request is unauthorized", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ ok: true, sessionToken: "short-lived-session" }))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        ok: false,
        error: "Session expired."
      }), { status: 401, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(establishTelegramSession({ initData: "signed-init-data" }))
      .rejects.toThrow("Session expired.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls[1][0]).toBe("/api/me");
  });

  it("does not reload player data when the profile save endpoint rejects the update", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      ok: false,
      error: "Profile update rejected."
    }), { status: 403, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(saveTelegramPlayerProfile("session", "Farmer", 25))
      .rejects.toThrow("Profile update rejected.");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/profile");
  });

  it("does not submit a profile for anyone under 18", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(saveTelegramPlayerProfile("session", "Farmer", 17)).rejects.toThrow("18 or older");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["blank name", "   ", 18],
    ["overlong name", "F".repeat(101), 18],
    ["fractional age", "Farmer", 18.5],
    ["age below minimum", "Farmer", 17],
    ["age above maximum", "Farmer", 121]
  ])("rejects invalid profile input: %s without a network request", async (_case, name, age) => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(saveTelegramPlayerProfile("session", name, age)).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts the maximum supported age and trims the player name", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ ok: true }))
      .mockResolvedValueOnce(response({ ok: true, profileComplete: true }));
    vi.stubGlobal("fetch", fetchMock);
    await saveTelegramPlayerProfile("session", "  Senior Farmer  ", 120);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      playerName: "Senior Farmer",
      ageYears: 120,
      adultAttested: true
    });
  });

  it("saves an 18+ attested profile through the existing NOVARA endpoint", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(response({ ok: true }))
      .mockResolvedValueOnce(response({ ok: true, profileComplete: true }));
    vi.stubGlobal("fetch", fetchMock);
    const stats = await saveTelegramPlayerProfile("session", "  Meadow Farmer  ", 18);
    expect(stats.profileComplete).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
      playerName: "Meadow Farmer",
      ageYears: 18,
      adultAttested: true
    });
    expect(fetchMock.mock.calls[0][1].headers.authorization).toBe("Bearer session");
  });
});


describe("NOVARA Farming server authority",()=>{
  it("rejects farming API calls without a secure session before reaching the Worker",async()=>{
    const fetchMock=vi.fn();vi.stubGlobal("fetch",fetchMock);
    await expect(getFarmingState("")).rejects.toThrow("secure NOVARA session is missing");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("shows a retryable connection message when a farming action loses network access",async()=>{
    const fetchMock=vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));vi.stubGlobal("fetch",fetchMock);
    await expect(submitFarmingAction("farm-session","water",2)).rejects.toThrow("could not reach the server");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/farming/action");
  });
  it("shows a useful server code when a farming API error has no error message", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: false, code: "fishing_cooldown_active" }), {
      status: 409, headers: { "content-type": "application/json" }
    }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(getFarmingState("farm-session")).rejects.toMatchObject({
      name: "NovaraApiError", status: 409, message: "fishing cooldown active"
    });
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("stops a farm-state request when the server rejects an expired session",async()=>{
    const fetchMock=vi.fn().mockResolvedValue(new Response(JSON.stringify({ok:false,error:"Session expired."}),{status:401,headers:{"content-type":"application/json"}}));
    vi.stubGlobal("fetch",fetchMock);
    await expect(getFarmingState("expired-session")).rejects.toMatchObject({name:"NovaraApiError",status:401,message:"Session expired."});
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/farming/state");
  });
  it("loads the persisted farm with the short-lived Telegram session",async()=>{
    const payload={ok:true,tokens:42,xp:9,plots:[],seeds:{sunflower:2},inventory:{},market:[]};
    const fetchMock=vi.fn().mockResolvedValue(response(payload));vi.stubGlobal("fetch",fetchMock);
    const state=await getFarmingState("farm-session");
    expect(state.tokens).toBe(42);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/farming/state");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({credentials:"same-origin",cache:"no-store",method:"POST"});
    expect(fetchMock.mock.calls[0][1].headers.authorization).toBe("Bearer farm-session");
  });
  it("sends farming actions with an idempotency UUID and no client-supplied identity",async()=>{
    const fetchMock=vi.fn().mockResolvedValue(response({ok:true,tokens:39,xp:0,plots:[],seeds:{},inventory:{},market:[]}));
    vi.stubGlobal("fetch",fetchMock);
    await submitFarmingAction("farm-session","plant",3,"sunflower");
    const body=JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.action).toBe("plant");expect(body.plotIndex).toBe(3);expect(body.cropId).toBe("sunflower");
    expect(body.actionId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(body).not.toHaveProperty("telegramUserId");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({credentials:"same-origin",cache:"no-store",method:"POST"});
    expect(fetchMock.mock.calls[0][1].headers.authorization).toBe("Bearer farm-session");
  });
  it("routes marketplace listing requests through the authenticated Worker API",async()=>{
    const fetchMock=vi.fn().mockResolvedValue(response({ok:true,tokens:20,xp:0,plots:[],seeds:{},inventory:{},market:[]}));
    vi.stubGlobal("fetch",fetchMock);
    await submitFarmingMarketAction("farm-session","list",{itemId:"sunflower",quantity:2,priceEach:4});
    expect(fetchMock.mock.calls[0][0]).toBe("/api/farming/market");
    const body=JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.action).toBe("list");expect(body.itemId).toBe("sunflower");expect(body.quantity).toBe(2);
    expect(body.actionId).toMatch(/^[0-9a-f-]{36}$/i);
  });
});

it("sends player purchases with the listing identifier and a unique action key",async()=>{
  const fetchMock=vi.fn().mockResolvedValue(response({ok:true,tokens:18,xp:0,plots:[],seeds:{},inventory:{},market:[]}));
  vi.stubGlobal("fetch",fetchMock);
  await submitFarmingMarketAction("farm-session","buy",{listingId:"123e4567-e89b-42d3-a456-426614174000"});
  const body=JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(body.action).toBe("buy");
  expect(body.listingId).toBe("123e4567-e89b-42d3-a456-426614174000");
  expect(body.actionId).toMatch(/^[0-9a-f-]{36}$/i);
});


it("submits land upgrades with an idempotency key and no client-controlled price",async()=>{
  const fetchMock=vi.fn().mockResolvedValue(response({ok:true,tokens:18,xp:125,plots:[],seeds:{},inventory:{},market:[]}));
  vi.stubGlobal("fetch",fetchMock);
  await submitFarmingLandUpgrade("farm-session");
  expect(fetchMock.mock.calls[0][0]).toBe("/api/farming/upgrade");
  expect(fetchMock.mock.calls[0][1].headers.authorization).toBe("Bearer farm-session");
  const body=JSON.parse(fetchMock.mock.calls[0][1].body);
  expect(body.actionId).toMatch(/^[0-9a-f-]{36}$/i);
  expect(body).not.toHaveProperty("price");
  expect(body).not.toHaveProperty("telegramUserId");
});
