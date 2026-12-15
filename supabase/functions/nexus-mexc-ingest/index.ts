// PROJECT NEXUS AI — MEXC public Spot market-data ingestion
// Deploy as a separate Supabase Edge Function: nexus-mexc-ingest
// Public market data only: no private account data, no trading credentials, no orders.
//
// Actions:
//   bootstrap: select up to 15 liquid USDT Spot pairs, store tickers and up to
//              200 recent 1-minute candles per selected market.
//   collect:   refresh selected market metadata, tickers and latest three 1m candles.
//
// MEXC Spot API v3 public endpoints:
//   GET /api/v3/exchangeInfo
//   GET /api/v3/ticker/24hr
//   GET /api/v3/klines?symbol=...&interval=1m&limit=...
//
// Candle array order (official docs):
//   [openTimeMs, open, high, low, close, volume, closeTimeMs, quoteVolume]
//
// Important data note: MEXC's documented 24hr ticker example can return quoteVolume=null.
// When quoteVolume is absent, quote_volume_24h is estimated as base volume * last price.
// The response and data_source_status.details explicitly report the number of estimates.

import { createClient } from "npm:@supabase/supabase-js@2";

const MEXC_BASE = (Deno.env.get("MEXC_REST_BASE") || "https://api.mexc.com").replace(/\/$/, "");
const EXCHANGE_CODE = "mexc";
const EXCHANGE_NAME = "MEXC";
const SOURCE_CODE = "mexc_spot_market";
const SOURCE_NAME = "MEXC Spot Market Data";
const QUOTE_CURRENCY = "USDT";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const COLLECT_CANDLE_LIMIT = 3;
const CANDLE_SECONDS = 60;
const REQUEST_GAP_MS = 140;
const EXCLUDED_BASES = new Set([
  "USDT", "USDC", "BUSD", "DAI", "FDUSD", "TUSD", "USDE", "USD", "EUR", "GBP",
]);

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
      // Fall through to the legacy environment-variable fallback.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let lastRequestAt = 0;
async function mexcGet(path: string, query: Record<string, string> = {}): Promise<any> {
  const waitMs = Math.max(0, REQUEST_GAP_MS - (Date.now() - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);

  const url = new URL(`${MEXC_BASE}${path}`);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);

  const response = await fetch(url.toString(), {
    headers: {
      "Accept": "application/json",
      "User-Agent": "PROJECT-NEXUS-AI/1.0 public-market-data",
    },
    signal: AbortSignal.timeout(15_000),
  });
  lastRequestAt = Date.now();
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`MEXC HTTP ${response.status}: ${text.slice(0, 350)}`);
  }

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("MEXC returned invalid JSON.");
  }

  // Most Spot v3 market endpoints return raw arrays/objects. Some endpoints may
  // return an envelope; handle that without mistaking an API error for data.
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && parsed.code !== undefined) {
    const code = String(parsed.code);
    if (!["200", "0", "200000"].includes(code)) {
      throw new Error(`MEXC API error ${code}: ${String(parsed.msg ?? parsed.message ?? "No message")}`);
    }
  }
  return parsed;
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

function nonNegative(value: unknown): number | null {
  const n = num(value);
  return n !== null && n >= 0 ? n : null;
}

function precision(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 18 ? n : null;
}

function toIsoMs(value: unknown): string {
  let n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid MEXC Unix timestamp.");
  if (n < 1_000_000_000_000) n *= 1000;
  return new Date(n).toISOString();
}

function unwrapArray(value: any, key?: string): any[] {
  if (Array.isArray(value)) return value;
  if (key && Array.isArray(value?.[key])) return value[key];
  if (Array.isArray(value?.data)) return value.data;
  return [];
}

function isOnlineSymbol(row: any): boolean {
  const status = String(row?.status ?? "").toUpperCase();
  // MEXC documents 1=online, 2=paused, 3=offline; some examples show ENABLED.
  return status === "1" || status === "ENABLED" || status === "ONLINE" || status === "TRADING";
}

function isLeveragedOrSyntheticBase(base: string): boolean {
  return /(?:\d+[LS]|UP|DOWN|BULL|BEAR)$/.test(base);
}

function getFilterValue(info: any, filterTypes: string[], fields: string[]): number | null {
  const filters = Array.isArray(info?.filters) ? info.filters : [];
  const filter = filters.find((f: any) => filterTypes.includes(String(f?.filterType ?? "").toUpperCase()));
  if (!filter) return null;
  for (const field of fields) {
    const value = positive(filter[field]);
    if (value !== null) return value;
  }
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "POST required." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseSecret = getSupabaseSecret();
  if (!supabaseUrl || !supabaseSecret) {
    return jsonResponse({ ok: false, error: "Supabase server environment is missing SUPABASE_URL or a Secret API key." }, 500);
  }

  // Deploy with gateway Verify JWT disabled only because this handler validates
  // the project's Supabase Secret API key itself in the `apikey` request header.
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
  } catch {
    action = "invalid";
  }
  if (action === "invalid") return jsonResponse({ ok: false, error: "Use action 'bootstrap' or 'collect'." }, 400);

  const startedAt = new Date().toISOString();
  let statusWritten = false;

  try {
    lastRequestAt = 0;
    const [exchangeInfoRaw, tickerRaw] = await Promise.all([
      mexcGet("/api/v3/exchangeInfo"),
      mexcGet("/api/v3/ticker/24hr"),
    ]);

    const exchangeInfoRows = unwrapArray(exchangeInfoRaw, "symbols");
    const tickerRowsRaw = unwrapArray(tickerRaw);
    if (!exchangeInfoRows.length) throw new Error("MEXC exchangeInfo returned no symbol metadata.");
    if (!tickerRowsRaw.length) throw new Error("MEXC 24hr ticker endpoint returned no ticker records.");

    const tickerBySymbol = new Map<string, any>(
      tickerRowsRaw.map((row: any) => [String(row?.symbol ?? "").toUpperCase(), row]),
    );

    const candidates = exchangeInfoRows
      .filter((pair: any) => {
        const base = String(pair?.baseAsset ?? "").toUpperCase();
        const quote = String(pair?.quoteAsset ?? "").toUpperCase();
        const symbol = String(pair?.symbol ?? "").toUpperCase();
        return quote === QUOTE_CURRENCY
          && base.length > 0
          && isOnlineSymbol(pair)
          && !EXCLUDED_BASES.has(base)
          && !isLeveragedOrSyntheticBase(base)
          && tickerBySymbol.has(symbol);
      })
      .map((pair: any) => {
        const symbol = String(pair.symbol).toUpperCase();
        const ticker = tickerBySymbol.get(symbol);
        const last = positive(ticker?.lastPrice);
        const baseVolume = nonNegative(ticker?.volume);
        const reportedQuoteVolume = nonNegative(ticker?.quoteVolume);
        // MEXC's docs show quoteVolume may be null. This fallback is an estimate,
        // not exchange-reported quote turnover; it is labelled in status metadata.
        const quoteVolume = reportedQuoteVolume !== null
          ? reportedQuoteVolume
          : (baseVolume !== null && last !== null ? baseVolume * last : null);
        return {
          pair,
          ticker,
          symbol,
          base: String(pair.baseAsset).toUpperCase(),
          last,
          baseVolume,
          quoteVolume,
          quoteVolumeEstimated: reportedQuoteVolume === null && quoteVolume !== null,
        };
      })
      .filter((item: any) => item.last !== null && item.baseVolume !== null && item.quoteVolume !== null)
      .sort((a: any, b: any) => b.quoteVolume - a.quoteVolume)
      .slice(0, MAX_MARKETS);

    if (!candidates.length) {
      throw new Error("No eligible online MEXC USDT Spot pairs with valid 24hr ticker data were returned.");
    }

    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://www.mexc.com",
        supports_spot: true,
        supports_derivatives: false,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) {
      throw new Error(`Could not upsert MEXC exchange: ${exchangeError?.message ?? "missing id"}`);
    }

    const assetSymbols = Array.from(new Set([
      QUOTE_CURRENCY,
      ...candidates.map((item: any) => item.base),
    ]));
    const { data: existingAssets, error: existingAssetsError } = await db
      .from("assets")
      .select("id,symbol,network")
      .eq("network", "native")
      .in("symbol", assetSymbols);
    if (existingAssetsError) throw new Error(`Could not read assets: ${existingAssetsError.message}`);

    const existingSymbols = new Set((existingAssets ?? []).map((row: any) => row.symbol));
    const stableSymbols = new Set(["USDT", "USDC", "DAI", "FDUSD", "TUSD", "USDE"]);
    const missingAssets = assetSymbols
      .filter((symbol) => !existingSymbols.has(symbol))
      .map((symbol) => ({
        symbol,
        name: symbol === "USDT" ? "Tether USD" : symbol,
        network: "native",
        is_stablecoin: stableSymbols.has(symbol),
        is_enabled: true,
      }));
    if (missingAssets.length) {
      const { error } = await db.from("assets").upsert(missingAssets, {
        onConflict: "symbol,network",
        ignoreDuplicates: true,
      });
      if (error) throw new Error(`Could not create MEXC assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", assetSymbols);
    if (assetMapError) throw new Error(`Could not load MEXC asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [row.symbol, row.id]));
    if (!assetIdBySymbol.has(QUOTE_CURRENCY)) throw new Error("USDT asset row could not be created or found.");

    const nowIso = new Date().toISOString();
    const marketRows = candidates.map((item: any) => {
      const pair = item.pair;
      const baseId = assetIdBySymbol.get(item.base);
      if (!baseId) throw new Error(`Missing MEXC base asset ${item.base}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get(QUOTE_CURRENCY),
        market_symbol: item.symbol,
        market_type: "spot",
        is_active: true,
        price_precision: precision(pair.quoteAssetPrecision ?? pair.quotePrecision),
        quantity_precision: precision(pair.baseAssetPrecision),
        min_quantity: getFilterValue(pair, ["LOT_SIZE", "MARKET_LOT_SIZE"], ["minQty", "minQuantity"]),
        min_notional: getFilterValue(pair, ["MIN_NOTIONAL", "NOTIONAL"], ["minNotional", "notional", "minQuoteAmount"]),
        updated_at: nowIso,
      };
    });

    // Deactivate only prior MEXC Spot markets; preserve historical rows and IDs.
    const { error: deactivateError } = await db.from("exchange_markets")
      .update({ is_active: false, updated_at: nowIso })
      .eq("exchange_id", exchange.id)
      .eq("market_type", "spot");
    if (deactivateError) throw new Error(`Could not refresh MEXC market activation state: ${deactivateError.message}`);

    const { data: markets, error: marketsError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketsError || !markets) {
      throw new Error(`Could not upsert MEXC markets: ${marketsError?.message ?? "no rows returned"}`);
    }
    const marketIdBySymbol = new Map<string, string>(markets.map((row: any) => [row.market_symbol, row.id]));

    const serverNow = Date.now();
    const now = new Date(serverNow).toISOString();
    const tickerRows: any[] = [];
    const candleRows: any[] = [];
    const marketErrors: Array<{ symbol: string; stage: string; error: string }> = [];
    let quoteVolumeEstimatedCount = 0;

    for (const item of candidates) {
      const marketId = marketIdBySymbol.get(item.symbol);
      if (!marketId) {
        marketErrors.push({ symbol: item.symbol, stage: "database", error: "Market ID missing after upsert." });
        continue;
      }

      const ticker = item.ticker;
      const rawChangeFraction = num(ticker?.priceChangePercent);
      const eventTime = new Date(positive(ticker?.closeTime) ?? serverNow).toISOString();
      if (item.quoteVolumeEstimated) quoteVolumeEstimatedCount++;
      tickerRows.push({
        market_id: marketId,
        last_price: String(item.last),
        bid_price: positive(ticker?.bidPrice) ? String(ticker.bidPrice) : null,
        ask_price: positive(ticker?.askPrice) ? String(ticker.askPrice) : null,
        base_volume_24h: String(item.baseVolume),
        quote_volume_24h: String(item.quoteVolume),
        // MEXC's documented example is a fraction (0.004 = 0.4%); store percentage points.
        change_percent_24h: rawChangeFraction === null ? null : String(rawChangeFraction * 100),
        high_24h: positive(ticker?.highPrice) ? String(ticker.highPrice) : null,
        low_24h: positive(ticker?.lowPrice) ? String(ticker.lowPrice) : null,
        event_time: eventTime,
        ingested_at: now,
      });

      try {
        const candleLimit = action === "bootstrap" ? BOOTSTRAP_CANDLE_LIMIT : COLLECT_CANDLE_LIMIT;
        const candleDataRaw = await mexcGet("/api/v3/klines", {
          symbol: item.symbol,
          interval: "1m",
          limit: String(candleLimit),
        });
        const candleData = unwrapArray(candleDataRaw);
        if (!candleData.length) throw new Error("MEXC klines endpoint returned no candle rows.");

        for (const row of candleData) {
          if (!Array.isArray(row) || row.length < 6) continue;
          const openTimeMs = Number(row[0]);
          const open = positive(row[1]);
          const high = positive(row[2]);
          const low = positive(row[3]);
          const close = positive(row[4]);
          const baseVolume = nonNegative(row[5]);
          if (!Number.isFinite(openTimeMs) || openTimeMs <= 0 || open === null || high === null || low === null || close === null || baseVolume === null) continue;

          const closeTimeValue = row.length > 6 && positive(row[6]) !== null
            ? Number(row[6])
            : openTimeMs + CANDLE_SECONDS * 1000 - 1;
          const quoteVolume = row.length > 7 ? nonNegative(row[7]) : null;
          const closeTimeMs = Number.isFinite(closeTimeValue) ? closeTimeValue : openTimeMs + CANDLE_SECONDS * 1000 - 1;
          candleRows.push({
            market_id: marketId,
            timeframe: "1m",
            open_time: toIsoMs(openTimeMs),
            close_time: toIsoMs(closeTimeMs),
            open: String(open),
            high: String(high),
            low: String(low),
            close: String(close),
            volume: String(baseVolume),
            quote_volume: String(quoteVolume ?? 0),
            trade_count: null,
            is_final: closeTimeMs <= serverNow,
            source_event_time: now,
          });
        }
      } catch (error) {
        marketErrors.push({
          symbol: item.symbol,
          stage: action === "bootstrap" ? "candles_bootstrap" : "candles_collect",
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    if (!tickerRows.length) throw new Error("MEXC returned no valid ticker rows.");

    const { error: tickerUpsertError } = await db.from("market_tickers")
      .upsert(tickerRows, { onConflict: "market_id" });
    if (tickerUpsertError) throw new Error(`Could not upsert MEXC tickers: ${tickerUpsertError.message}`);

    if (candleRows.length) {
      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db.from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert MEXC candle batch: ${error.message}`);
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
      quote_volume_estimated_count: quoteVolumeEstimatedCount,
      quote_volume_note: "MEXC's documented 24hr ticker example may return quoteVolume=null. Where absent, NEXUS estimates quote turnover as base volume multiplied by last price; inspect this field before treating it as exact exchange-reported turnover.",
      candle_mode: action === "bootstrap"
        ? "REST bootstrap; up to 200 recent 1m rows per selected market"
        : "REST polling of latest three 1m rows per selected market; WebSocket is required for sub-minute and tick-level updates",
      market_errors: marketErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://mexcdevelop.github.io/apidocs/spot_v3_en/",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} MEXC market(s) had partial candle errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`MEXC data stored, but source status update failed: ${statusError.message}`);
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
      quote_volume_estimated_count: quoteVolumeEstimatedCount,
      market_errors: marketErrors,
      note: action === "bootstrap"
        ? "MEXC USDT Spot tickers and up to 200 recent 1m candles per selected market were saved."
        : "MEXC USDT Spot tickers and latest 1m candles were refreshed. WebSocket ingestion is still required for sub-minute and tick-level data.",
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
        // Preserve original ingestion error; source status logging is best effort.
      }
    }
    return jsonResponse({ ok: false, action, exchange: EXCHANGE_CODE, error: message }, 500);
  }
});
