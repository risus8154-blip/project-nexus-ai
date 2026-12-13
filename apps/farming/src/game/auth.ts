export type TelegramWebApp = {
  initData?: string;
  ready?: () => void;
  expand?: () => void;
};

export type PlayerStats = {
  ok: boolean;
  profileComplete?: boolean;
  playerName?: string;
  [key: string]: unknown;
};

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

async function postJson<T>(path: string, body: Record<string, unknown>, token = ""): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: "Bearer " + token } : {})
    },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => null) as (T & { ok?: boolean; error?: string }) | null;
  if (!response.ok || !data || data.ok !== true) {
    throw new Error(typeof data?.error === "string" ? data.error : "NOVARA could not complete the request.");
  }
  return data as T;
}

export async function establishTelegramSession(webApp?: TelegramWebApp): Promise<{ sessionToken: string; stats: PlayerStats }> {
  if (!webApp || typeof webApp.initData !== "string" || !webApp.initData) {
    throw new Error("Open NOVARA Farming from the official Telegram bot menu.");
  }
  webApp.ready?.();
  webApp.expand?.();
  const session = await postJson<{ ok: true; sessionToken: string }>("/api/session", { initData: webApp.initData });
  if (typeof session.sessionToken !== "string" || !session.sessionToken) {
    throw new Error("NOVARA could not establish a secure Telegram session.");
  }
  const stats = await postJson<PlayerStats>("/api/me", {}, session.sessionToken);
  return { sessionToken: session.sessionToken, stats };
}

export async function saveTelegramPlayerProfile(sessionToken: string, playerName: string, ageYears: number): Promise<PlayerStats> {
  const cleanName = playerName.trim();
  if (!cleanName || cleanName.length > 100 || !Number.isSafeInteger(ageYears) || ageYears < 18 || ageYears > 120) {
    throw new Error("Enter a valid player name and confirm that you are 18 or older.");
  }
  await postJson<{ ok: true }>("/api/profile", {
    playerName: cleanName,
    ageYears,
    adultAttested: true
  }, sessionToken);
  return postJson<PlayerStats>("/api/me", {}, sessionToken);
}
