import { afterEach, describe, expect, it, vi } from "vitest";
import { establishTelegramSession, saveTelegramPlayerProfile } from "./auth";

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
    expect(fetchMock.mock.calls[1][1].headers.authorization).toBe("Bearer short-lived-session");
  });

  it("does not submit a profile for anyone under 18", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(saveTelegramPlayerProfile("session", "Farmer", 17)).rejects.toThrow("18 or older");
    expect(fetchMock).not.toHaveBeenCalled();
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
