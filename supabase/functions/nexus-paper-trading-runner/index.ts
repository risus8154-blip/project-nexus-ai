type Candle = {
  id: number;
  open_time: string;
  close_time: string | null;
  open: number | string;
  high: number | string;
  low: number | string;
  close: number | string;
  is_final: boolean;
};

type BotSetting = {
  id: string;
  account_id: string;
  user_id: string;
  market_id: string;
  timeframe: "1m";
  enabled: boolean;
  user_paused: boolean;
  status: string;
  last_processed_open_time: string | null;
};

const MAX_BOTS_PER_RUN = 10;
const MAX_CANDLES_PER_BOT = 1;
const HISTORY_LIMIT = 120;
const STALE_AFTER_MS = 3 * 60 * 1000;

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function createDatabaseClient(url: string, serviceRoleKey: string) {
  const headers = {
    apikey: serviceRoleKey,
    Authorization: "Bearer " + serviceRoleKey,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  async function request(path: string, init: RequestInit = {}) {
    const requestHeaders = new Headers(headers);
    new Headers(init.headers).forEach((value, key) => requestHeaders.set(key, value));
    const response = await fetch(url + path, {
      ...init,
      headers: requestHeaders,
    });
    const raw = await response.text();
    let data: unknown = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
    if (!response.ok) {
      const detail = typeof data === "object" && data !== null
        ? String((data as Record<string, unknown>).message || (data as Record<string, unknown>).details || (data as Record<string, unknown>).hint || raw)
        : String(data || raw);
      throw new Error("Supabase HTTP " + response.status + ": " + detail.slice(0, 400));
    }
    return data;
  }
  const query = (params: Record<string, string>) => new URLSearchParams(params).toString();
  return {
    select: (table: string, params: Record<string, string>) =>
      request("/rest/v1/" + encodeURIComponent(table) + "?" + query(params)) as Promise<Record<string, unknown>[]>,
    update: (table: string, values: Record<string, unknown>, filters: Record<string, string>) =>
      request("/rest/v1/" + encodeURIComponent(table) + "?" + query(filters), {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(values),
      }),
    upsert: (table: string, values: Record<string, unknown>, conflict: string) =>
      request("/rest/v1/" + encodeURIComponent(table) + "?on_conflict=" + encodeURIComponent(conflict), {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(values),
      }),
    rpc: (name: string, args: Record<string, unknown>) =>
      request("/rest/v1/rpc/" + encodeURIComponent(name), {
        method: "POST",
        body: JSON.stringify(args),
      }),
  };
}

function ema(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const alpha = 2 / (period + 1);
  let result = values.slice(0, period).reduce((sum, n) => sum + n, 0) / period;
  for (const value of values.slice(period)) result = value * alpha + result * (1 - alpha);
  return result;
}

function rsi(values: number[], period = 14): number | null {
  if (values.length <= period) return null;
  let gains = 0;
  let losses = 0;
  for (let i = values.length - period; i < values.length; i++) {
    const change = values[i] - values[i - 1];
    if (change > 0) gains += change;
    else losses -= change;
  }
  if (losses === 0) return gains > 0 ? 100 : 50;
  const rs = (gains / period) / (losses / period);
  return 100 - 100 / (1 + rs);
}

function atr(candles: Candle[], period = 14): number | null {
  if (candles.length <= period) return null;
  const ranges: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    const high = Number(candles[i].high);
    const low = Number(candles[i].low);
    const previousClose = Number(candles[i - 1].close);
    ranges.push(Math.max(high - low, Math.abs(high - previousClose), Math.abs(low - previousClose)));
  }
  const sample = ranges.slice(-period);
  return sample.length === period ? sample.reduce((sum, n) => sum + n, 0) / period : null;
}

function signalFor(history: Candle[]) {
  const closes = history.map(c => Number(c.close));
  if (closes.length < 35) {
    return { signal: "HOLD", atr: null, snapshot: { reason: "Warm-up: at least 35 finalized candles required" } };
  }
  const previous = closes.slice(0, -1);
  const fastNow = ema(closes, 9);
  const slowNow = ema(closes, 21);
  const fastPrevious = ema(previous, 9);
  const slowPrevious = ema(previous, 21);
  const rsiNow = rsi(closes, 14);
  const atrNow = atr(history, 14);
  let signal = "HOLD";
  let reason = "No EMA crossover";
  if ([fastNow, slowNow, fastPrevious, slowPrevious, rsiNow].every(v => v !== null)) {
    if (fastPrevious! <= slowPrevious! && fastNow! > slowNow! && rsiNow! >= 50 && rsiNow! < 72) {
      signal = "ENTRY_LONG";
      reason = "EMA 9 crossed above EMA 21 with RSI confirmation";
    } else if (fastPrevious! >= slowPrevious! && fastNow! < slowNow!) {
      signal = "EXIT_LONG";
      reason = "EMA 9 crossed below EMA 21";
    }
  }
  return {
    signal,
    atr: atrNow,
    snapshot: {
      strategy: "ema_9_21_rsi_v1",
      timeframe: "1m",
      fast_ema_9: fastNow,
      slow_ema_21: slowNow,
      rsi_14: rsiNow,
      atr_14: atrNow,
      reason,
      candle_count: history.length,
      candle_open_time: history.at(-1)?.open_time,
    },
  };
}

function safeError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/(service_role|secret|apikey|bearer)\s*[:=]?\s*[A-Za-z0-9._-]+/gi, "$1=[redacted]").slice(0, 500);
}

Deno.serve(async (request: Request) => {
  if (request.method !== "POST") return json({ ok: false, error: "POST required" }, 405);
  const suppliedSecret = request.headers.get("x-nexus-runner-secret")
    || request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!suppliedSecret || suppliedSecret.length < 32 || suppliedSecret.length > 256) {
    return json({ ok: false, error: "Runner authentication failed" }, 401);
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return json({ ok: false, error: "Server configuration incomplete" }, 503);
  const db = createDatabaseClient(supabaseUrl, serviceRoleKey);

  try {
    const authorized = await db.rpc("verify_nexus_paper_runner_secret", { p_secret: suppliedSecret });
    if (authorized !== true) return json({ ok: false, error: "Runner authentication failed" }, 401);
  } catch {
    return json({ ok: false, error: "Runner authentication failed" }, 401);
  }

  const startedAt = new Date().toISOString();
  try {
    await db.upsert("paper_runner_status", {
      id: "global",
      status: "degraded",
      last_heartbeat_at: startedAt,
      last_error: "Runner invocation in progress",
      updated_at: startedAt,
    }, "id");
  } catch {
    return json({ ok: false, error: "Could not record runner heartbeat" }, 503);
  }

  const summary = { bots_seen: 0, candles_processed: 0, opened: 0, closed: 0, blocked: 0, errors: 0 };
  let settings: Record<string, unknown>[];
  try {
    settings = await db.select("paper_bot_settings", {
      select: "id,account_id,user_id,market_id,timeframe,enabled,user_paused,status,last_processed_open_time",
      enabled: "eq.true",
      status: "in.(enabled,degraded,paused,error)",
      order: "updated_at.asc",
      limit: String(MAX_BOTS_PER_RUN),
    });
  } catch {
    return json({ ok: false, error: "Could not load enabled paper bots" }, 500);
  }

  for (const rawSetting of settings || []) {
    const setting = rawSetting as unknown as BotSetting;
    summary.bots_seen++;
    try {
      const rows = await db.select("market_candles", {
        select: "id,open_time,close_time,open,high,low,close,is_final",
        market_id: "eq." + setting.market_id,
        timeframe: "eq." + setting.timeframe,
        is_final: "eq.true",
        order: "open_time.desc",
        limit: String(HISTORY_LIMIT),
      });
      const history = (rows as unknown as Candle[]).reverse();
      const latest = history.at(-1);
      const latestCloseTime = latest?.close_time ? new Date(latest.close_time).getTime() : 0;
      if (!latest?.close_time || !Number.isFinite(latestCloseTime)
        || latestCloseTime > Date.now()
        || Date.now() - latestCloseTime > STALE_AFTER_MS) {
        await db.update("paper_bot_settings", {
          status: setting.user_paused ? "paused" : "degraded",
          last_heartbeat_at: new Date().toISOString(),
          last_error: "Market candle feed is stale; no paper decisions were executed.",
          updated_at: new Date().toISOString(),
        }, { id: "eq." + setting.id });
        summary.blocked++;
        continue;
      }

      const pending = history.filter(c => {
        const closeTime = c.close_time ? new Date(c.close_time).getTime() : 0;
        return (!setting.last_processed_open_time
          || new Date(c.open_time).getTime() > new Date(setting.last_processed_open_time).getTime())
          && Number.isFinite(closeTime)
          && closeTime > 0
          && closeTime <= Date.now()
          && Date.now() - closeTime <= STALE_AFTER_MS;
      }).slice(0, MAX_CANDLES_PER_BOT);

      if (!pending.length) {
        await db.update("paper_bot_settings", {
          last_heartbeat_at: new Date().toISOString(),
          last_success_at: new Date().toISOString(),
          status: setting.user_paused ? "paused" : "enabled",
          last_error: null,
          updated_at: new Date().toISOString(),
        }, { id: "eq." + setting.id });
        continue;
      }

      for (const candle of pending) {
        const candleIndex = history.findIndex(item => item.id === candle.id);
        const candleHistory = history.slice(0, candleIndex + 1);
        const decision = signalFor(candleHistory);
        const result = await db.rpc("nexus_process_paper_candle", {
          p_setting_id: setting.id,
          p_candle_id: candle.id,
          p_signal: decision.signal,
          p_atr: decision.atr,
          p_snapshot: decision.snapshot,
        }) as Record<string, unknown>;

        summary.candles_processed++;
        if (result?.action === "opened") summary.opened++;
        if (result?.action === "closed") summary.closed++;
        if (["blocked", "duplicate"].includes(String(result?.action))) summary.blocked++;
      }
    } catch (error) {
      summary.errors++;
      try {
        await db.update("paper_bot_settings", {
          status: setting.user_paused ? "paused" : "error",
          last_heartbeat_at: new Date().toISOString(),
          last_error: safeError(error),
          updated_at: new Date().toISOString(),
        }, { id: "eq." + setting.id });
      } catch {
        // Keep the aggregate run failure; never expose secrets in the response.
      }
    }
  }

  const finishedAt = new Date().toISOString();
  try {
    await db.update("paper_runner_status", {
      status: summary.errors === 0 ? "healthy" : "degraded",
      last_heartbeat_at: finishedAt,
      ...(summary.errors === 0 ? { last_success_at: finishedAt } : {}),
      last_error: summary.errors === 0 ? null : "One or more bot executions failed; inspect per-bot status.",
      bots_seen: summary.bots_seen,
      candles_processed: summary.candles_processed,
      updated_at: finishedAt,
    }, { id: "eq.global" });
  } catch {
    return json({ ok: false, error: "Could not finalize runner heartbeat" }, 500);
  }

  return json({
    ok: summary.errors === 0,
    service: "nexus-paper-trading-runner",
    mode: "paper_only",
    started_at: startedAt,
    finished_at: finishedAt,
    summary,
  });
});
