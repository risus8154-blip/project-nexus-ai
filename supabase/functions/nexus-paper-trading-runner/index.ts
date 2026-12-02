import { createClient } from "@supabase/supabase-js";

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
  if (!supabaseUrl || !serviceRoleKey) {
    return json({ ok: false, error: "Server configuration incomplete" }, 503);
  }

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "X-NEXUS-Runner": "paper-trading-v1" } },
  });

  const { data: authorized, error: authError } = await db.rpc(
    "verify_nexus_paper_runner_secret",
    { p_secret: suppliedSecret },
  );
  if (authError || authorized !== true) {
    return json({ ok: false, error: "Runner authentication failed" }, 401);
  }

  const startedAt = new Date().toISOString();
  const heartbeatStart = await db.from("paper_runner_status").upsert({
    id: "global",
    status: "degraded",
    last_heartbeat_at: startedAt,
    last_error: "Runner invocation in progress",
    updated_at: startedAt,
  }, { onConflict: "id" });
  if (heartbeatStart.error) {
    return json({ ok: false, error: "Could not record runner heartbeat" }, 503);
  }
  const summary = { bots_seen: 0, candles_processed: 0, opened: 0, closed: 0, blocked: 0, errors: 0 };
  const { data: settings, error: settingsError } = await db
    .from("paper_bot_settings")
    .select("id,account_id,user_id,market_id,timeframe,enabled,user_paused,status,last_processed_open_time")
    .eq("enabled", true)
    .in("status", ["enabled", "degraded", "paused", "error"])
    .order("updated_at", { ascending: true })
    .limit(MAX_BOTS_PER_RUN);

  if (settingsError) return json({ ok: false, error: "Could not load enabled paper bots" }, 500);

  for (const setting of (settings || []) as BotSetting[]) {
    summary.bots_seen++;
    try {
      const { data: rows, error: candleError } = await db
        .from("market_candles")
        .select("id,open_time,close_time,open,high,low,close,is_final")
        .eq("market_id", setting.market_id)
        .eq("timeframe", setting.timeframe)
        .eq("is_final", true)
        .order("open_time", { ascending: false })
        .limit(HISTORY_LIMIT);

      if (candleError) throw candleError;
      const history = ((rows || []) as Candle[]).reverse();
      const latest = history.at(-1);
      if (!latest?.close_time || Date.now() - new Date(latest.close_time).getTime() > STALE_AFTER_MS) {
        await db.from("paper_bot_settings").update({
          status: setting.user_paused ? "paused" : "degraded",
          last_heartbeat_at: new Date().toISOString(),
          last_error: "Market candle feed is stale; no paper decisions were executed.",
          updated_at: new Date().toISOString(),
        }).eq("id", setting.id);
        summary.blocked++;
        continue;
      }

      const pending = history.filter(c =>
        (!setting.last_processed_open_time
          || new Date(c.open_time).getTime() > new Date(setting.last_processed_open_time).getTime())
        && !!c.close_time
        && Date.now() - new Date(c.close_time).getTime() <= STALE_AFTER_MS
      ).slice(0, MAX_CANDLES_PER_BOT);

      if (!pending.length) {
        await db.from("paper_bot_settings").update({
          last_heartbeat_at: new Date().toISOString(),
          last_success_at: new Date().toISOString(),
          status: setting.user_paused ? "paused" : "enabled",
          last_error: null,
          updated_at: new Date().toISOString(),
        }).eq("id", setting.id);
        continue;
      }

      for (const candle of pending) {
        const candleIndex = history.findIndex(item => item.id === candle.id);
        const candleHistory = history.slice(0, candleIndex + 1);
        const decision = signalFor(candleHistory);
        const { data: result, error: processError } = await db.rpc("nexus_process_paper_candle", {
          p_setting_id: setting.id,
          p_candle_id: candle.id,
          p_signal: decision.signal,
          p_atr: decision.atr,
          p_snapshot: decision.snapshot,
        });
        if (processError) throw processError;

        summary.candles_processed++;
        if (result?.action === "opened") summary.opened++;
        if (result?.action === "closed") summary.closed++;
        if (["blocked", "duplicate"].includes(result?.action)) summary.blocked++;
      }
    } catch (error) {
      summary.errors++;
      await db.from("paper_bot_settings").update({
        status: setting.user_paused ? "paused" : "error",
        last_heartbeat_at: new Date().toISOString(),
        last_error: safeError(error),
        updated_at: new Date().toISOString(),
      }).eq("id", setting.id);
    }
  }

  const finishedAt = new Date().toISOString();
  const heartbeatFinish = await db.from("paper_runner_status").update({
    status: summary.errors === 0 ? "healthy" : "degraded",
    last_heartbeat_at: finishedAt,
    last_success_at: summary.errors === 0 ? finishedAt : undefined,
    last_error: summary.errors === 0 ? null : "One or more bot executions failed; inspect per-bot status.",
    bots_seen: summary.bots_seen,
    candles_processed: summary.candles_processed,
    updated_at: finishedAt,
  }).eq("id", "global");
  if (heartbeatFinish.error) {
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
