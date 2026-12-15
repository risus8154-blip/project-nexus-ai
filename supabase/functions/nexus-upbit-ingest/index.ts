// PROJECT NEXUS AI — Upbit Korea KRW Spot public market-data ingestion
// Deploy as a separate Supabase Edge Function: nexus-upbit-ingest
// Public quotation data only. This function never accesses user accounts or places orders.
//
// IMPORTANT MARKET CONVENTION:
//   This connector uses Upbit Korea's public API (https://api.upbit.com)
//   and KRW-quoted spot markets such as KRW-BTC. These prices are in KRW,
//   not USDT/USD. Do not directly compare raw prices across quote currencies.
//
// Actions:
//   bootstrap: select up to 15 eligible KRW Spot markets by 24h traded value,
//              store ticker + best-effort orderbook snapshot + up to 200 recent 1m candles.
//   collect:   refresh the selected market set, tickers, best-effort orderbook snapshot,
//              and latest 3 one-minute candles per selected market.
//
// Official public endpoints:
//   GET /v1/market/all?is_details=true
//   GET /v1/ticker?markets=KRW-BTC,...
//   GET /v1/orderbook?markets=KRW-BTC,...
//   GET /v1/candles/minutes/1?market=KRW-BTC&count=...
// Public quotation APIs do not require Upbit account credentials.

import { createClient } from "npm:@supabase/supabase-js@2";

const UPBIT_BASE = (Deno.env.get("UPBIT_REST_BASE") || "https://api.upbit.com").replace(/\/$/, "");
const EXCHANGE_CODE = "upbit_kr";
const EXCHANGE_NAME = "Upbit Korea";
const SOURCE_CODE = "upbit_krw_spot_market";
const SOURCE_NAME = "Upbit Korea KRW Spot Market Data";
const QUOTE_CURRENCY = "KRW";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const COLLECT_CANDLE_LIMIT = 3;
const CANDLE_SECONDS = 60;
const REQUEST_GAP_MS = 150; // Upbit documents up to 10 requests/sec per endpoint group/IP.
const TICKER_BATCH_SIZE = 80;
const EXCLUDED_BASES = new Set([
  "KRW", "USD", "USDT", "USDC", "USDE", "DAI", "FDUSD", "TUSD", "BUSD", "PYUSD",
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
      // Use the legacy fallback below.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let lastRequestAt = 0;
async function upbitGet(path: string, query: Record<string, string> = {}): Promise<any> {
  const waitMs = Math.max(0, REQUEST_GAP_MS - (Date.now() - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);

  const url = new URL(`${UPBIT_BASE}${path}`);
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
  if (!response.ok) throw new Error(`Upbit HTTP ${response.status}: ${text.slice(0, 400)}`);

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Upbit returned invalid JSON.");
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
function utcIsoFromNaive(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) throw new Error("Invalid Upbit UTC candle timestamp.");
  const text = value.trim();
  const normalized = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(text) ? text : `${text}Z`;
  const ms = Date.parse(normalized);
  if (!Number.isFinite(ms)) throw new Error(`Could not parse Upbit candle timestamp: ${text}`);
  return new Date(ms).toISOString();
}
function isoMilliseconds(value: unknown): string | null {
  const n = num(value);
  return n !== null && n > 0 ? new Date(n).toISOString() : null;
}
function precisionFromStep(_value: unknown): number | null {
  // Upbit price tick rules vary by KRW price band; do not invent a single precision.
  return null;
}
function isLeveragedOrSyntheticBase(base: string): boolean {
  return /(?:\d+[LS]|UP|DOWN|BULL|BEAR)$/i.test(base);
}

async function fetchTickersForMarkets(markets: string[]): Promise<any[]> {
  const all: any[] = [];
  for (let i = 0; i < markets.length; i += TICKER_BATCH_SIZE) {
    const batch = markets.slice(i, i + TICKER_BATCH_SIZE);
    const rows = await upbitGet("/v1/ticker", { markets: batch.join(",") });
    if (!Array.isArray(rows)) throw new Error("Upbit ticker endpoint did not return an array.");
    all.push(...rows);
  }
  return all;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "POST required." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseSecret = getSupabaseSecret();
  if (!supabaseUrl || !supabaseSecret) {
    return jsonResponse({ ok: false, error: "Supabase server environment is missing SUPABASE_URL or a Secret API key." }, 500);
  }

  // Gateway Verify JWT may be OFF only because this handler validates the Supabase Secret API key itself.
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

    const marketList = await upbitGet("/v1/market/all", { is_details: "true" });
    if (!Array.isArray(marketList) || !marketList.length) {
      throw new Error("Upbit market-list endpoint returned no markets.");
    }

    const eligibleMarkets = marketList.filter((row: any) => {
      const market = String(row?.market ?? "").toUpperCase();
      if (!market.startsWith(`${QUOTE_CURRENCY}-`)) return false;
      const base = market.slice(`${QUOTE_CURRENCY}-`.length);
      if (!base || EXCLUDED_BASES.has(base) || isLeveragedOrSyntheticBase(base)) return false;
      // Exclude Upbit's caution-designated pairs from this initial signal universe.
      if (String(row?.market_warning ?? "NONE").toUpperCase() === "CAUTION") return false;
      return true;
    });
    if (!eligibleMarkets.length) {
      throw new Error(`No eligible ${QUOTE_CURRENCY} Spot markets found. Check UPBIT_REST_BASE and regional availability.`);
    }

    const tickerRowsAll = await fetchTickersForMarkets(eligibleMarkets.map((row: any) => String(row.market)));
    const tickerByMarket = new Map<string, any>(tickerRowsAll.map((row: any) => [String(row?.market ?? "").toUpperCase(), row]));

    const candidates = eligibleMarkets.map((pair: any) => {
      const market = String(pair.market).toUpperCase();
      const ticker = tickerByMarket.get(market);
      const base = market.slice(`${QUOTE_CURRENCY}-`.length);
      return {
        pair,
        market,
        base,
        name: String(pair?.english_name ?? base),
        ticker,
        last: positive(ticker?.trade_price),
        baseVolume: nonNegative(ticker?.acc_trade_volume_24h),
        quoteVolume: nonNegative(ticker?.acc_trade_price_24h),
      };
    })
      .filter((item: any) => item.ticker && item.last !== null && item.baseVolume !== null && item.quoteVolume !== null)
      .sort((a: any, b: any) => b.quoteVolume - a.quoteVolume)
      .slice(0, MAX_MARKETS);

    if (!candidates.length) throw new Error("No eligible Upbit KRW Spot pairs with valid 24h ticker data were returned.");

    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://upbit.com",
        supports_spot: true,
        supports_derivatives: false,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) {
      throw new Error(`Could not upsert Upbit exchange: ${exchangeError?.message ?? "missing id"}`);
    }

    const assetNames = new Map<string, string>();
    assetNames.set(QUOTE_CURRENCY, "South Korean Won");
    for (const item of candidates) assetNames.set(item.base, item.name);
    const assetSymbols = Array.from(assetNames.keys());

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
        name: assetNames.get(symbol) ?? symbol,
        network: "native",
        is_stablecoin: stableSymbols.has(symbol),
        is_enabled: true,
      }));
    if (missingAssets.length) {
      const { error } = await db.from("assets").upsert(missingAssets, {
        onConflict: "symbol,network",
        ignoreDuplicates: true,
      });
      if (error) throw new Error(`Could not create Upbit assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", assetSymbols);
    if (assetMapError) throw new Error(`Could not load Upbit asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [row.symbol, row.id]));
    if (!assetIdBySymbol.has(QUOTE_CURRENCY)) throw new Error("KRW quote asset row could not be created or found.");

    const nowIso = new Date().toISOString();
    const marketRows = candidates.map((item: any) => {
      const baseId = assetIdBySymbol.get(item.base);
      if (!baseId) throw new Error(`Missing Upbit base asset ${item.base}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get(QUOTE_CURRENCY),
        market_symbol: item.market,
        market_type: "spot",
        is_active: true,
        price_precision: precisionFromStep(null),
        quantity_precision: null,
        min_quantity: null,
        min_notional: null,
        updated_at: nowIso,
      };
    });

    // Deactivate only previous Upbit Korea Spot markets, then reactivate current top markets.
    const { error: deactivateError } = await db.from("exchange_markets")
      .update({ is_active: false, updated_at: nowIso })
      .eq("exchange_id", exchange.id)
      .eq("market_type", "spot");
    if (deactivateError) throw new Error(`Could not refresh Upbit market activation state: ${deactivateError.message}`);

    const { data: markets, error: marketsError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketsError || !markets) {
      throw new Error(`Could not upsert Upbit markets: ${marketsError?.message ?? "no rows returned"}`);
    }
    const marketIdBySymbol = new Map<string, string>(markets.map((row: any) => [row.market_symbol, row.id]));

    const marketCodes = candidates.map((item: any) => item.market);
    const tickerRows: any[] = [];
    const candleRows: any[] = [];
    const orderbookRows: any[] = [];
    const bestQuoteByMarket = new Map<string, { bid: number | null; ask: number | null }>();
    const marketErrors: Array<{ symbol: string; stage: string; error: string }> = [];
    const serverNow = Date.now();
    const now = new Date(serverNow).toISOString();

    // A single ticker snapshot request for selected markets gives consistent field mapping.
    const selectedTickers = await upbitGet("/v1/ticker", { markets: marketCodes.join(",") });
    if (!Array.isArray(selectedTickers)) throw new Error("Upbit selected ticker endpoint did not return an array.");
    const selectedTickerByMarket = new Map<string, any>(selectedTickers.map((row: any) => [String(row?.market ?? "").toUpperCase(), row]));

    // Orderbook is best-effort: core ticker/candle ingestion can still succeed if it is temporarily unavailable.
    try {
      const orderbooks = await upbitGet("/v1/orderbook", { markets: marketCodes.join(",") });
      if (!Array.isArray(orderbooks)) throw new Error("Upbit orderbook endpoint did not return an array.");
      for (const ob of orderbooks) {
        const marketCode = String(ob?.market ?? "").toUpperCase();
        const marketId = marketIdBySymbol.get(marketCode);
        const units = Array.isArray(ob?.orderbook_units) ? ob.orderbook_units : [];
        if (!marketId || !units.length) continue;
        const bids = units.map((u: any) => ({ price: num(u?.bid_price), size: nonNegative(u?.bid_size) }))
          .filter((x: any) => x.price !== null && x.size !== null);
        const asks = units.map((u: any) => ({ price: num(u?.ask_price), size: nonNegative(u?.ask_size) }))
          .filter((x: any) => x.price !== null && x.size !== null);
        const bestBid = positive(units[0]?.bid_price);
        const bestAsk = positive(units[0]?.ask_price);
        bestQuoteByMarket.set(marketCode, { bid: bestBid, ask: bestAsk });
        const orderbookTime = isoMilliseconds(ob?.timestamp) ?? now;
        orderbookRows.push({
          market_id: marketId,
          best_bid: bestBid === null ? null : String(bestBid),
          best_ask: bestAsk === null ? null : String(bestAsk),
          spread: bestBid !== null && bestAsk !== null ? String(bestAsk - bestBid) : null,
          bids,
          asks,
          snapshot_time: orderbookTime,
          ingested_at: now,
        });
      }
    } catch (error) {
      marketErrors.push({ symbol: "ALL_SELECTED", stage: "orderbook", error: error instanceof Error ? error.message : String(error) });
    }

    for (const item of candidates) {
      const marketId = marketIdBySymbol.get(item.market);
      if (!marketId) {
        marketErrors.push({ symbol: item.market, stage: "database", error: "Market ID missing after upsert." });
        continue;
      }
      const ticker = selectedTickerByMarket.get(item.market);
      if (!ticker) {
        marketErrors.push({ symbol: item.market, stage: "ticker", error: "Selected ticker snapshot missing." });
        continue;
      }
      const last = positive(ticker?.trade_price);
      if (last === null) {
        marketErrors.push({ symbol: item.market, stage: "ticker", error: "Invalid trade_price." });
        continue;
      }
      const opening = positive(ticker?.opening_price);
      const changePct = num(ticker?.signed_change_rate);
      const timestamp = positive(ticker?.timestamp) ?? serverNow;
      const bestQuote = bestQuoteByMarket.get(item.market);
      tickerRows.push({
        market_id: marketId,
        last_price: String(last),
        bid_price: bestQuote?.bid === null || bestQuote?.bid === undefined ? null : String(bestQuote.bid),
        ask_price: bestQuote?.ask === null || bestQuote?.ask === undefined ? null : String(bestQuote.ask),
        base_volume_24h: String(nonNegative(ticker?.acc_trade_volume_24h) ?? item.baseVolume),
        quote_volume_24h: String(nonNegative(ticker?.acc_trade_price_24h) ?? item.quoteVolume),
        change_percent_24h: changePct === null ? (opening ? String(((last - opening) / opening) * 100) : null) : String(changePct * 100),
        high_24h: positive(ticker?.high_price) === null ? null : String(ticker.high_price),
        low_24h: positive(ticker?.low_price) === null ? null : String(ticker.low_price),
        event_time: new Date(timestamp).toISOString(),
        ingested_at: now,
      });

      try {
        const candleLimit = action === "bootstrap" ? BOOTSTRAP_CANDLE_LIMIT : COLLECT_CANDLE_LIMIT;
        const candleResponse = await upbitGet("/v1/candles/minutes/1", {
          market: item.market,
          count: String(candleLimit),
        });
        if (!Array.isArray(candleResponse)) throw new Error("Upbit candle endpoint did not return an array.");
        for (const candle of candleResponse) {
          const open = positive(candle?.opening_price);
          const high = positive(candle?.high_price);
          const low = positive(candle?.low_price);
          const close = positive(candle?.trade_price);
          const volume = nonNegative(candle?.candle_acc_trade_volume);
          const quoteVolume = nonNegative(candle?.candle_acc_trade_price);
          if (open === null || high === null || low === null || close === null || volume === null) continue;
          const openTime = utcIsoFromNaive(candle?.candle_date_time_utc);
          const openMs = Date.parse(openTime);
          const closeTime = new Date(openMs + CANDLE_SECONDS * 1000 - 1).toISOString();
          const eventTime = isoMilliseconds(candle?.timestamp) ?? now;
          candleRows.push({
            market_id: marketId,
            timeframe: "1m",
            open_time: openTime,
            close_time: closeTime,
            open: String(open),
            high: String(high),
            low: String(low),
            close: String(close),
            volume: String(volume),
            quote_volume: String(quoteVolume ?? 0),
            trade_count: null,
            is_final: openMs + CANDLE_SECONDS * 1000 <= serverNow,
            source_event_time: eventTime,
          });
        }
      } catch (error) {
        marketErrors.push({
          symbol: item.market,
          stage: action === "bootstrap" ? "candles_bootstrap" : "candles_collect",
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    if (!tickerRows.length) throw new Error("Upbit returned no valid ticker rows for the selected markets.");

    const { error: tickerUpsertError } = await db.from("market_tickers")
      .upsert(tickerRows, { onConflict: "market_id" });
    if (tickerUpsertError) throw new Error(`Could not upsert Upbit tickers: ${tickerUpsertError.message}`);

    if (candleRows.length) {
      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db.from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert Upbit candle batch: ${error.message}`);
      }
    }

    if (orderbookRows.length) {
      for (let i = 0; i < orderbookRows.length; i += 100) {
        const { error } = await db.from("orderbook_snapshots").insert(orderbookRows.slice(i, i + 100));
        if (error) marketErrors.push({ symbol: "ALL_SELECTED", stage: "orderbook_storage", error: error.message });
      }
    }

    const finishedAt = new Date().toISOString();
    const finalStatus = marketErrors.length ? "degraded" : "healthy";
    const details = {
      action,
      category: "spot",
      quote_currency: QUOTE_CURRENCY,
      quote_currency_note: "KRW prices are not directly comparable with USDT/USD prices without FX conversion.",
      selected_markets: candidates.length,
      ticker_rows_upserted: tickerRows.length,
      candle_rows_upserted: candleRows.length,
      orderbook_snapshots_inserted: orderbookRows.length,
      candle_timeframe: "1m",
      candle_mode: action === "bootstrap"
        ? "REST bootstrap; up to 200 recent 1m candles per selected KRW market"
        : "REST polling of latest 3 1m candles per selected KRW market; WebSocket is required for sub-minute/tick-level streaming",
      market_warning_filter: "CAUTION-designated pairs are excluded from this initial market universe.",
      candle_note: "Upbit creates candles only when trades occur; missing time intervals can be normal.",
      market_errors: marketErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://docs.upbit.com/kr/reference/list-trading-pairs",
        "https://docs.upbit.com/kr/reference/list-tickers",
        "https://docs.upbit.com/kr/reference/list-orderbooks",
        "https://docs.upbit.com/kr/reference/list-candles-minutes",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} Upbit data-stage warning(s); inspect details.market_errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`Upbit data stored, but source status update failed: ${statusError.message}`);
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
      orderbook_snapshots_inserted: orderbookRows.length,
      candle_timeframe: "1m",
      market_errors: marketErrors,
      note: action === "bootstrap"
        ? "Upbit Korea KRW Spot tickers, best-effort orderbook snapshots and up to 200 recent 1m candles per selected market were saved."
        : "Upbit Korea KRW Spot tickers, best-effort orderbook snapshots and latest 1m candles were refreshed. WebSocket ingestion is still required for true real-time trade/orderbook streaming.",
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
          details: { action, started_at: startedAt, base_url: UPBIT_BASE },
          updated_at: new Date().toISOString(),
        }, { onConflict: "source_code" });
      } catch {
        // Preserve the original ingestion failure if status logging also fails.
      }
    }
    return jsonResponse({ ok: false, action, exchange: EXCHANGE_CODE, error: message }, 500);
  }
});
