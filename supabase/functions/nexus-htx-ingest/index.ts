// PROJECT NEXUS AI — HTX (formerly Huobi) public Spot market-data ingestion
// Deploy as a separate Supabase Edge Function: nexus-htx-ingest
// Public market data only. This function does not read private account data or place orders.
//
// Actions:
//   bootstrap: choose up to 15 liquid online USDT spot pairs, upsert market metadata,
//              save 24h ticker snapshots and up to 200 recent 1-minute candles per pair.
//   collect:   refresh the same selected markets' tickers and latest 3 one-minute candles.
//
// Public endpoints documented by HTX:
//   GET /v1/common/symbols                 (legacy/deprecated symbol metadata endpoint)
//   GET /market/tickers                    (all-pairs 24h ticker snapshots)
//   GET /market/history/kline              (historical candles)
//
// HTX's documented all-ticker fields include close/open/high/low/amount/vol/count/bid/ask.
// `amount` is base-asset volume; `vol` is quote-asset turnover.
// No trading key is used. Consider migrating symbol metadata to the current settings API
// if HTX changes public access to the documented legacy endpoint.

import { createClient } from "npm:@supabase/supabase-js@2";

const HTX_BASE = (Deno.env.get("HTX_REST_BASE") || "https://api.huobi.pro").replace(/\/$/, "");
const EXCHANGE_CODE = "htx";
const EXCHANGE_NAME = "HTX";
const SOURCE_CODE = "htx_spot_market";
const SOURCE_NAME = "HTX Spot Market Data";
const QUOTE_CURRENCY = "usdt";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const COLLECT_CANDLE_LIMIT = 3;
const CANDLE_SECONDS = 60;
const REQUEST_GAP_MS = 130;
const EXCLUDED_BASES = new Set([
  "usdt", "usdc", "busd", "dai", "fdusd", "tusd", "usde", "usd", "eur", "gbp", "ht",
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
      // Fall through to legacy environment variable, if present.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let lastRequestAt = 0;
async function htxGet(path: string, query: Record<string, string> = {}): Promise<any> {
  const waitMs = Math.max(0, REQUEST_GAP_MS - (Date.now() - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);

  const url = new URL(`${HTX_BASE}${path}`);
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
  if (!response.ok) throw new Error(`HTX HTTP ${response.status}: ${text.slice(0, 350)}`);

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("HTX returned invalid JSON.");
  }
  if (!parsed || parsed.status !== "ok") {
    throw new Error(`HTX API error: ${String(parsed?.["err-code"] ?? parsed?.err_code ?? parsed?.err_msg ?? parsed?.["err-msg"] ?? parsed?.message ?? parsed?.status ?? "unknown response")}`);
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

function isoSeconds(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid HTX Unix-second timestamp.");
  return new Date(n * 1000).toISOString();
}

function isOnline(state: unknown): boolean {
  return String(state ?? "").toLowerCase() === "online";
}

function isLeveragedOrSyntheticBase(base: string): boolean {
  return /(?:\d+[ls]|up|down|bull|bear)$/.test(base);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "POST required." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseSecret = getSupabaseSecret();
  if (!supabaseUrl || !supabaseSecret) {
    return jsonResponse({ ok: false, error: "Supabase server environment is missing SUPABASE_URL or a Secret API key." }, 500);
  }

  // Set Gateway Verify JWT OFF only because this handler validates the project Secret key itself.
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
    const [symbolsResponse, tickersResponse] = await Promise.all([
      htxGet("/v1/common/symbols"),
      htxGet("/market/tickers"),
    ]);

    const symbols = Array.isArray(symbolsResponse?.data) ? symbolsResponse.data : [];
    const tickers = Array.isArray(tickersResponse?.data) ? tickersResponse.data : [];
    if (!symbols.length) throw new Error("HTX symbol metadata endpoint returned no symbols.");
    if (!tickers.length) throw new Error("HTX market tickers endpoint returned no ticker records.");

    const tickerBySymbol = new Map<string, any>(
      tickers.map((row: any) => [String(row?.symbol ?? "").toLowerCase(), row]),
    );

    const candidates = symbols
      .filter((pair: any) => {
        const base = String(pair?.["base-currency"] ?? pair?.baseCurrency ?? "").toLowerCase();
        const quote = String(pair?.["quote-currency"] ?? pair?.quoteCurrency ?? "").toLowerCase();
        const symbol = String(pair?.symbol ?? "").toLowerCase();
        return quote === QUOTE_CURRENCY
          && base.length > 0
          && isOnline(pair?.state)
          && !EXCLUDED_BASES.has(base)
          && !isLeveragedOrSyntheticBase(base)
          && tickerBySymbol.has(symbol);
      })
      .map((pair: any) => {
        const symbol = String(pair.symbol).toLowerCase();
        const ticker = tickerBySymbol.get(symbol);
        return {
          pair,
          ticker,
          symbol,
          base: String(pair?.["base-currency"] ?? pair?.baseCurrency).toUpperCase(),
          last: positive(ticker?.close),
          baseVolume: nonNegative(ticker?.amount),
          quoteVolume: nonNegative(ticker?.vol),
        };
      })
      .filter((item: any) => item.last !== null && item.baseVolume !== null && item.quoteVolume !== null)
      .sort((a: any, b: any) => b.quoteVolume - a.quoteVolume)
      .slice(0, MAX_MARKETS);

    if (!candidates.length) {
      throw new Error("No eligible online HTX USDT Spot pairs with valid 24h ticker data were returned.");
    }

    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://www.htx.com",
        supports_spot: true,
        supports_derivatives: false,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) {
      throw new Error(`Could not upsert HTX exchange: ${exchangeError?.message ?? "missing id"}`);
    }

    const assetSymbols = Array.from(new Set(["USDT", ...candidates.map((item: any) => item.base)]));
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
      if (error) throw new Error(`Could not create HTX assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", assetSymbols);
    if (assetMapError) throw new Error(`Could not load HTX asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [row.symbol, row.id]));
    if (!assetIdBySymbol.has("USDT")) throw new Error("USDT asset row could not be created or found.");

    const nowIso = new Date().toISOString();
    const marketRows = candidates.map((item: any) => {
      const pair = item.pair;
      const baseId = assetIdBySymbol.get(item.base);
      if (!baseId) throw new Error(`Missing HTX base asset ${item.base}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get("USDT"),
        market_symbol: item.symbol,
        market_type: "spot",
        is_active: true,
        price_precision: precision(pair?.["price-precision"] ?? pair?.pricePrecision),
        quantity_precision: precision(pair?.["amount-precision"] ?? pair?.amountPrecision),
        min_quantity: positive(pair?.["limit-order-min-order-amt"] ?? pair?.["min-order-amt"] ?? pair?.minOrderAmt),
        min_notional: positive(pair?.["min-order-value"] ?? pair?.minOrderValue),
        updated_at: nowIso,
      };
    });

    // Deactivate only previous HTX Spot rows; keep market IDs/history stable.
    const { error: deactivateError } = await db.from("exchange_markets")
      .update({ is_active: false, updated_at: nowIso })
      .eq("exchange_id", exchange.id)
      .eq("market_type", "spot");
    if (deactivateError) throw new Error(`Could not refresh HTX market activation state: ${deactivateError.message}`);

    const { data: markets, error: marketsError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketsError || !markets) {
      throw new Error(`Could not upsert HTX markets: ${marketsError?.message ?? "no rows returned"}`);
    }
    const marketIdBySymbol = new Map<string, string>(markets.map((row: any) => [row.market_symbol, row.id]));

    const serverNow = Date.now();
    const now = new Date(serverNow).toISOString();
    const tickerRows: any[] = [];
    const candleRows: any[] = [];
    const marketErrors: Array<{ symbol: string; stage: string; error: string }> = [];

    for (const item of candidates) {
      const marketId = marketIdBySymbol.get(item.symbol);
      if (!marketId) {
        marketErrors.push({ symbol: item.symbol, stage: "database", error: "Market ID missing after upsert." });
        continue;
      }

      const ticker = item.ticker;
      const open = positive(ticker?.open);
      const changePct = open ? ((item.last - open) / open) * 100 : null;
      const tickerEventTime = positive(tickersResponse?.ts) ?? serverNow;
      tickerRows.push({
        market_id: marketId,
        last_price: String(item.last),
        bid_price: positive(ticker?.bid) ? String(ticker.bid) : null,
        ask_price: positive(ticker?.ask) ? String(ticker.ask) : null,
        base_volume_24h: String(item.baseVolume),
        quote_volume_24h: String(item.quoteVolume),
        change_percent_24h: changePct === null ? null : String(changePct),
        high_24h: positive(ticker?.high) ? String(ticker.high) : null,
        low_24h: positive(ticker?.low) ? String(ticker.low) : null,
        event_time: new Date(tickerEventTime).toISOString(),
        ingested_at: now,
      });

      try {
        const limit = action === "bootstrap" ? BOOTSTRAP_CANDLE_LIMIT : COLLECT_CANDLE_LIMIT;
        const candleResponse = await htxGet("/market/history/kline", {
          symbol: item.symbol,
          period: "1min",
          size: String(limit),
        });
        const rawCandles = Array.isArray(candleResponse?.data) ? candleResponse.data : [];
        if (!rawCandles.length) throw new Error("HTX kline endpoint returned no candle rows.");

        for (const candle of rawCandles) {
          const openTime = Number(candle?.id);
          const openPrice = positive(candle?.open);
          const high = positive(candle?.high);
          const low = positive(candle?.low);
          const close = positive(candle?.close);
          const baseVolume = nonNegative(candle?.amount);
          const quoteVolume = nonNegative(candle?.vol);
          if (!Number.isFinite(openTime) || openTime <= 0 || openPrice === null || high === null || low === null || close === null || baseVolume === null) continue;
          const closeTime = openTime + CANDLE_SECONDS - 1;
          candleRows.push({
            market_id: marketId,
            timeframe: "1m",
            open_time: isoSeconds(openTime),
            close_time: isoSeconds(closeTime),
            open: String(openPrice),
            high: String(high),
            low: String(low),
            close: String(close),
            volume: String(baseVolume),
            quote_volume: String(quoteVolume ?? 0),
            trade_count: nonNegative(candle?.count),
            is_final: closeTime * 1000 <= serverNow,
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

    if (!tickerRows.length) throw new Error("HTX returned no valid ticker rows.");

    const { error: tickerUpsertError } = await db.from("market_tickers")
      .upsert(tickerRows, { onConflict: "market_id" });
    if (tickerUpsertError) throw new Error(`Could not upsert HTX tickers: ${tickerUpsertError.message}`);

    if (candleRows.length) {
      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db.from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert HTX candle batch: ${error.message}`);
      }
    }

    const finishedAt = new Date().toISOString();
    const finalStatus = marketErrors.length ? "degraded" : "healthy";
    const details = {
      action,
      category: "spot",
      quote_currency: "USDT",
      selected_markets: candidates.length,
      ticker_rows_upserted: tickerRows.length,
      candle_rows_upserted: candleRows.length,
      candle_timeframe: "1m",
      candle_mode: action === "bootstrap"
        ? "REST bootstrap; up to 200 recent 1m rows per selected market"
        : "REST polling of latest 3 1m rows per selected market; WebSocket is required for tick-level and sub-minute updates",
      market_errors: marketErrors,
      symbol_metadata_note: "Uses HTX's documented legacy public /v1/common/symbols endpoint for symbol metadata; migrate if HTX withdraws this deprecated route.",
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://huobiapi.github.io/docs/spot/v1/en/",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} HTX market(s) had partial candle errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`HTX data stored, but source status update failed: ${statusError.message}`);
    statusWritten = true;

    return jsonResponse({
      ok: true,
      action,
      status: finalStatus,
      exchange: EXCHANGE_CODE,
      category: "spot",
      quote_currency: "USDT",
      selected_markets: candidates.length,
      tickers_upserted: tickerRows.length,
      candles_upserted: candleRows.length,
      candle_timeframe: "1m",
      market_errors: marketErrors,
      note: action === "bootstrap"
        ? "HTX USDT Spot tickers and up to 200 recent 1m candles per selected market were saved."
        : "HTX USDT Spot tickers and latest 1m candles were refreshed. WebSocket ingestion is still required for sub-minute and tick-level data.",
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
        // Preserve the original ingestion failure if status logging also fails.
      }
    }
    return jsonResponse({ ok: false, action, exchange: EXCHANGE_CODE, error: message }, 500);
  }
});
