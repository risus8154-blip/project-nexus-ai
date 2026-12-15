// PROJECT NEXUS AI — Bybit V5 public Spot market-data ingestion
// Deploy as a separate Supabase Edge Function: nexus-bybit-ingest
// Public market data only. This function never accesses accounts or places orders.
// bootstrap: select up to 15 liquid USDT Spot pairs, save ticker snapshots and up to 200 recent 1m candles each.
// collect: refresh the selected market catalogue, ticker snapshots, and latest 3 one-minute candles.
// Futures/derivatives, order-book depth and WebSocket tick ingestion are separate future modules.

import { createClient } from "npm:@supabase/supabase-js@2";

const BYBIT_BASE = (Deno.env.get("BYBIT_REST_BASE") || "https://api.bybit.com").replace(/\/$/, "");
const EXCHANGE_CODE = "bybit";
const EXCHANGE_NAME = "Bybit";
const SOURCE_CODE = "bybit_spot_market";
const SOURCE_NAME = "Bybit Spot Market Data";
const QUOTE_CURRENCY = "USDT";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const COLLECT_CANDLE_LIMIT = 3;
const CANDLE_SECONDS = 60;
const REQUEST_GAP_MS = 120;
const EXCLUDED_BASES = new Set(["USDT", "USDC", "DAI", "FDUSD", "TUSD", "USDE", "EUR", "USD"]);

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function getSupabaseSecret(): string {
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.default === "string") return parsed.default;
    } catch {
      // Fall back to the legacy service-role environment variable.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let lastRequestAt = 0;
async function fetchBybit(path: string, query: Record<string, string>): Promise<{ list: any[]; serverTime: number | null }> {
  const waitMs = Math.max(0, REQUEST_GAP_MS - (Date.now() - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);

  const url = new URL(`${BYBIT_BASE}${path}`);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  const response = await fetch(url.toString(), {
    headers: { "Accept": "application/json", "User-Agent": "PROJECT-NEXUS-AI/1.0 public-market-data" },
    signal: AbortSignal.timeout(15_000),
  });
  lastRequestAt = Date.now();
  const text = await response.text();
  if (!response.ok) throw new Error(`Bybit HTTP ${response.status}: ${text.slice(0, 350)}`);

  let parsed: any;
  try { parsed = JSON.parse(text); } catch { throw new Error("Bybit returned invalid JSON."); }
  if (Number(parsed?.retCode) !== 0) {
    throw new Error(`Bybit API error ${parsed?.retCode ?? "unknown"}: ${String(parsed?.retMsg ?? "No message").slice(0, 300)}`);
  }
  if (!Array.isArray(parsed?.result?.list)) throw new Error("Bybit response did not contain result.list.");
  const serverTime = Number(parsed?.time);
  return {
    list: parsed.result.list,
    serverTime: Number.isFinite(serverTime) && serverTime > 0 ? serverTime : null,
  };
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function positive(value: unknown): number | null {
  const n = num(value);
  return n !== null && n > 0 ? n : null;
}
function decimalPlaces(value: unknown): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!raw.includes(".")) return 0;
  const places = raw.split(".")[1]?.replace(/0+$/, "").length ?? 0;
  return Number.isInteger(places) && places >= 0 && places <= 18 ? places : null;
}
function isoMilliseconds(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid Bybit millisecond timestamp.");
  return new Date(n).toISOString();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "POST required." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseSecret = getSupabaseSecret();
  if (!supabaseUrl || !supabaseSecret) {
    return jsonResponse({ ok: false, error: "Supabase server environment is missing SUPABASE_URL or a Secret API key." }, 500);
  }

  // Deploy with gateway Verify JWT disabled only because this function validates the
  // Supabase Secret API key itself in the `apikey` header. Never expose that key client-side.
  const suppliedKey = req.headers.get("apikey") ?? "";
  if (!suppliedKey || !timingSafeEqual(suppliedKey, supabaseSecret)) {
    return jsonResponse({ ok: false, error: "Unauthorized. Supply the Supabase Secret API key in the apikey header." }, 401);
  }

  const db = createClient(supabaseUrl, supabaseSecret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  let action = "collect";
  try {
    const body = await req.json().catch(() => ({}));
    action = body?.action === "bootstrap" ? "bootstrap" : body?.action === "collect" ? "collect" : "invalid";
  } catch { action = "invalid"; }
  if (action === "invalid") return jsonResponse({ ok: false, error: "Use action 'bootstrap' or 'collect'." }, 400);

  const startedAt = new Date().toISOString();
  let statusWritten = false;

  try {
    lastRequestAt = 0;
    const [instrumentResult, tickerResult] = await Promise.all([
      fetchBybit("/v5/market/instruments-info", { category: "spot" }),
      fetchBybit("/v5/market/tickers", { category: "spot" }),
    ]);

    const tickerBySymbol = new Map<string, any>(tickerResult.list.map((row: any) => [String(row.symbol), row]));
    const candidates = instrumentResult.list
      .filter((instrument: any) => {
        const base = String(instrument?.baseCoin ?? "").toUpperCase();
        const quote = String(instrument?.quoteCoin ?? "").toUpperCase();
        return instrument?.status === "Trading"
          && quote === QUOTE_CURRENCY
          && base.length > 0
          && !EXCLUDED_BASES.has(base)
          && tickerBySymbol.has(String(instrument.symbol));
      })
      .map((instrument: any) => {
        const ticker = tickerBySymbol.get(String(instrument.symbol));
        return {
          instrument,
          ticker,
          last: positive(ticker?.lastPrice),
          baseVolume: positive(ticker?.volume24h),
          quoteVolume: positive(ticker?.turnover24h),
        };
      })
      .filter((item: any) => item.last !== null && item.baseVolume !== null && item.quoteVolume !== null)
      .sort((a: any, b: any) => b.quoteVolume - a.quoteVolume)
      .slice(0, MAX_MARKETS);

    if (!candidates.length) throw new Error("No eligible live Bybit USDT Spot markets with ticker data were returned.");

    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://www.bybit.com",
        supports_spot: true,
        supports_derivatives: false,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) throw new Error(`Could not upsert Bybit exchange: ${exchangeError?.message ?? "missing id"}`);

    const symbols = Array.from(new Set([QUOTE_CURRENCY, ...candidates.map((item: any) => String(item.instrument.baseCoin).toUpperCase())]));
    const { data: existingAssets, error: existingAssetsError } = await db
      .from("assets")
      .select("id,symbol,network")
      .eq("network", "native")
      .in("symbol", symbols);
    if (existingAssetsError) throw new Error(`Could not read assets: ${existingAssetsError.message}`);

    const existingSymbols = new Set((existingAssets ?? []).map((row: any) => row.symbol));
    const stableSymbols = new Set(["USDT", "USDC", "DAI", "FDUSD", "TUSD", "USDE"]);
    const missingAssets = symbols
      .filter((symbol) => !existingSymbols.has(symbol))
      .map((symbol) => ({
        symbol,
        name: symbol === "USDT" ? "Tether USD" : symbol,
        network: "native",
        is_stablecoin: stableSymbols.has(symbol),
        is_enabled: true,
      }));
    if (missingAssets.length) {
      const { error } = await db.from("assets").upsert(missingAssets, { onConflict: "symbol,network", ignoreDuplicates: true });
      if (error) throw new Error(`Could not create Bybit assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", symbols);
    if (assetMapError) throw new Error(`Could not load Bybit asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [row.symbol, row.id]));
    if (!assetIdBySymbol.has(QUOTE_CURRENCY)) throw new Error("USDT asset row could not be created or found.");

    const nowIso = new Date().toISOString();
    const marketRows = candidates.map((item: any) => {
      const instrument = item.instrument;
      const base = String(instrument.baseCoin).toUpperCase();
      const baseId = assetIdBySymbol.get(base);
      if (!baseId) throw new Error(`Missing Bybit base asset ${base}.`);
      const lot = instrument.lotSizeFilter ?? {};
      const price = instrument.priceFilter ?? {};
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get(QUOTE_CURRENCY),
        market_symbol: String(instrument.symbol),
        market_type: "spot",
        is_active: true,
        price_precision: decimalPlaces(price.tickSize),
        quantity_precision: decimalPlaces(lot.basePrecision),
        min_quantity: positive(lot.minOrderQty) ? String(lot.minOrderQty) : null,
        min_notional: positive(lot.minOrderAmt) ? String(lot.minOrderAmt) : null,
        updated_at: nowIso,
      };
    });

    // Mark this exchange's previously selected Spot markets inactive before refreshing the current top-volume set.
    // Historical candles remain stored; only the active market catalogue changes.
    const { error: deactivateError } = await db.from("exchange_markets")
      .update({ is_active: false, updated_at: nowIso })
      .eq("exchange_id", exchange.id)
      .eq("market_type", "spot");
    if (deactivateError) throw new Error(`Could not refresh Bybit market activation state: ${deactivateError.message}`);

    const { data: markets, error: marketsError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketsError || !markets) throw new Error(`Could not upsert Bybit markets: ${marketsError?.message ?? "no rows returned"}`);
    const marketIdBySymbol = new Map<string, string>(markets.map((row: any) => [row.market_symbol, row.id]));

    const serverNow = tickerResult.serverTime ?? instrumentResult.serverTime ?? Date.now();
    const now = new Date().toISOString();
    const tickerRows: any[] = [];
    const candleRows: any[] = [];
    const marketErrors: Array<{ symbol: string; stage: string; error: string }> = [];

    for (const item of candidates) {
      const symbol = String(item.instrument.symbol);
      const marketId = marketIdBySymbol.get(symbol);
      if (!marketId) {
        marketErrors.push({ symbol, stage: "database", error: "Market ID missing after upsert." });
        continue;
      }

      const ticker = item.ticker;
      const eventTime = new Date(serverNow).toISOString();
      const rawChange = num(ticker?.price24hPcnt);
      tickerRows.push({
        market_id: marketId,
        last_price: String(item.last),
        bid_price: positive(ticker?.bid1Price) ? String(ticker.bid1Price) : null,
        ask_price: positive(ticker?.ask1Price) ? String(ticker.ask1Price) : null,
        base_volume_24h: String(item.baseVolume),
        quote_volume_24h: String(item.quoteVolume),
        change_percent_24h: rawChange === null ? null : String(rawChange * 100),
        high_24h: positive(ticker?.highPrice24h) ? String(ticker.highPrice24h) : null,
        low_24h: positive(ticker?.lowPrice24h) ? String(ticker.lowPrice24h) : null,
        event_time: eventTime,
        ingested_at: now,
      });

      try {
        const candleLimit = action === "bootstrap" ? BOOTSTRAP_CANDLE_LIMIT : COLLECT_CANDLE_LIMIT;
        const candleResult = await fetchBybit("/v5/market/kline", {
          category: "spot",
          symbol,
          interval: "1",
          limit: String(candleLimit),
        });
        for (const row of candleResult.list) {
          if (!Array.isArray(row) || row.length < 7) continue;
          const [startTime, open, high, low, close, volume, turnover] = row;
          const openMs = Number(startTime);
          const openPrice = positive(open);
          const highPrice = positive(high);
          const lowPrice = positive(low);
          const closePrice = positive(close);
          if (!Number.isFinite(openMs) || openMs <= 0 || !openPrice || !highPrice || !lowPrice || !closePrice) continue;
          const openTime = isoMilliseconds(openMs);
          const closeMs = openMs + CANDLE_SECONDS * 1000 - 1;
          const closeTime = isoMilliseconds(closeMs);
          candleRows.push({
            market_id: marketId,
            timeframe: "1m",
            open_time: openTime,
            close_time: closeTime,
            open: String(openPrice),
            high: String(highPrice),
            low: String(lowPrice),
            close: String(closePrice),
            volume: String(Math.max(0, num(volume) ?? 0)),
            quote_volume: String(Math.max(0, num(turnover) ?? 0)),
            trade_count: null,
            is_final: closeMs <= serverNow,
            source_event_time: eventTime,
          });
        }
      } catch (error) {
        marketErrors.push({ symbol, stage: action === "bootstrap" ? "candles_bootstrap" : "candles_collect", error: error instanceof Error ? error.message : String(error) });
      }
    }

    if (!tickerRows.length) throw new Error("Bybit returned no valid ticker rows.");
    const { error: tickerUpsertError } = await db.from("market_tickers").upsert(tickerRows, { onConflict: "market_id" });
    if (tickerUpsertError) throw new Error(`Could not upsert Bybit tickers: ${tickerUpsertError.message}`);

    if (candleRows.length) {
      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db.from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert Bybit candle batch: ${error.message}`);
      }
    }

    const finishedAt = new Date().toISOString();
    const finalStatus = marketErrors.length ? "degraded" : "healthy";
    const details = {
      action,
      category: "spot",
      quote_currency: QUOTE_CURRENCY,
      selected_markets: candidates.length,
      ticker_rows_upserted: tickerRows.length,
      candle_rows_upserted: candleRows.length,
      candle_timeframe: "1m",
      candle_mode: action === "bootstrap"
        ? "REST bootstrap; up to 200 recent 1m rows per selected market"
        : "REST polling of latest 3 1m bars per selected market on each scheduled collection; use Bybit WebSocket for sub-minute and tick-level updates",
      volume_note: "Bybit Spot volume24h is base-coin volume and turnover24h is quote-currency turnover; price24hPcnt is a decimal fraction converted to percentage points.",
      market_errors: marketErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://bybit-exchange.github.io/docs/v5/market/instrument",
        "https://bybit-exchange.github.io/docs/v5/market/tickers",
        "https://bybit-exchange.github.io/docs/v5/market/kline",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} Bybit market(s) had partial candle errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`Bybit data stored, but source status update failed: ${statusError.message}`);
    statusWritten = true;

    return jsonResponse({
      ok: true,
      action,
      status: finalStatus,
      exchange: EXCHANGE_CODE,
      category: "spot",
      quote_currency: QUOTE_CURRENCY,
      selected_markets: candidates.length,
      tickers_upserted: tickerRows.length,
      candles_upserted: candleRows.length,
      candle_timeframe: "1m",
      market_errors: marketErrors,
      note: action === "bootstrap"
        ? "Bybit USDT Spot tickers and up to 200 recent 1m candles per selected market were saved."
        : "Bybit USDT Spot tickers and the latest 3 one-minute candles per selected market were refreshed. WebSocket ingestion is still required for sub-minute and tick-level data.",
      started_at: startedAt,
      finished_at: finishedAt,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!statusWritten) {
      try {
        await db.from("data_source_status").upsert({
          source_code: SOURCE_CODE,
          source_name: SOURCE_NAME,
          status: "down",
          last_error_at: new Date().toISOString(),
          last_error: message.slice(0, 1000),
          details: { action, started_at: startedAt },
          updated_at: new Date().toISOString(),
        }, { onConflict: "source_code" });
      } catch {
        // Preserve the original ingestion error; status logging is best effort.
      }
    }
    return jsonResponse({ ok: false, action, exchange: EXCHANGE_CODE, error: message }, 500);
  }
});
