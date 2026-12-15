// PROJECT NEXUS AI — KuCoin public Spot market-data ingestion
// Deploy as a separate Supabase Edge Function: nexus-kucoin-ingest
// Public market data only: no private account data, no exchange trading keys, no orders.
//
// Actions:
//   bootstrap: select up to 15 liquid USDT Spot pairs, store tickers and up to
//              200 recent 1-minute candles per selected market.
//   collect:   refresh the selected liquid USDT Spot markets, tickers and the
//              latest five-minute window of 1m candles. Schedule only after tests.
//
// KuCoin public endpoints:
//   GET /api/v2/symbols
//   GET /api/v1/market/allTickers
//   GET /api/v1/market/candles?symbol=...&type=1min&startAt=...&endAt=...
//
// KuCoin candle array order: [time_seconds, open, close, high, low, base_volume, quote_turnover].

import { createClient } from "npm:@supabase/supabase-js@2";

const KUCOIN_BASE = (Deno.env.get("KUCOIN_REST_BASE") || "https://api.kucoin.com").replace(/\/$/, "");
const EXCHANGE_CODE = "kucoin";
const EXCHANGE_NAME = "KuCoin";
const SOURCE_CODE = "kucoin_spot_market";
const SOURCE_NAME = "KuCoin Spot Market Data";
const QUOTE_CURRENCY = "USDT";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const CANDLE_SECONDS = 60;
const REQUEST_GAP_MS = 180;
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
async function kucoinGet(path: string, query: Record<string, string> = {}): Promise<any> {
  const waitMs = Math.max(0, REQUEST_GAP_MS - (Date.now() - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);

  const url = new URL(`${KUCOIN_BASE}${path}`);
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
  if (!response.ok) throw new Error(`KuCoin HTTP ${response.status}: ${text.slice(0, 350)}`);

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("KuCoin returned invalid JSON.");
  }
  if (String(parsed?.code) !== "200000") {
    throw new Error(`KuCoin API error ${String(parsed?.code ?? "unknown")}: ${String(parsed?.msg ?? "No message")}`);
  }
  return parsed.data;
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

function decimalPlaces(value: unknown): number | null {
  const s = String(value ?? "").trim().toLowerCase();
  if (!s) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null;
  if (s.includes("e-")) {
    const [mantissa, exponent] = s.split("e-");
    const extra = Number(exponent);
    const decimals = (mantissa.split(".")[1] ?? "").length + extra;
    return Number.isInteger(decimals) && decimals >= 0 && decimals <= 18 ? decimals : null;
  }
  const decimals = (s.split(".")[1] ?? "").replace(/0+$/, "").length;
  return Number.isInteger(decimals) && decimals >= 0 && decimals <= 18 ? decimals : null;
}

function isoSeconds(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid KuCoin Unix-second timestamp.");
  return new Date(n * 1000).toISOString();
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
  // the Supabase Secret API key itself in the `apikey` request header.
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
    const [symbolsData, tickersData] = await Promise.all([
      kucoinGet("/api/v2/symbols"),
      kucoinGet("/api/v1/market/allTickers"),
    ]);

    if (!Array.isArray(symbolsData)) throw new Error("KuCoin symbols endpoint did not return an array.");
    const tickers = Array.isArray(tickersData?.ticker) ? tickersData.ticker : [];
    if (!tickers.length) throw new Error("KuCoin allTickers endpoint returned no ticker records.");

    const tickerBySymbol = new Map<string, any>(
      tickers.map((row: any) => [String(row?.symbol ?? "").toUpperCase(), row]),
    );
    const snapshotTimeMs = positive(tickersData?.time) ?? Date.now();

    const candidates = symbolsData
      .filter((pair: any) => {
        const base = String(pair?.baseCurrency ?? "").toUpperCase();
        const quote = String(pair?.quoteCurrency ?? "").toUpperCase();
        const symbol = String(pair?.symbol ?? "").toUpperCase();
        return quote === QUOTE_CURRENCY
          && pair?.enableTrading === true
          && base.length > 0
          && !EXCLUDED_BASES.has(base)
          && tickerBySymbol.has(symbol);
      })
      .map((pair: any) => {
        const symbol = String(pair.symbol).toUpperCase();
        const ticker = tickerBySymbol.get(symbol);
        return {
          pair,
          ticker,
          symbol,
          base: String(pair.baseCurrency).toUpperCase(),
          last: positive(ticker?.last),
          baseVolume: nonNegative(ticker?.vol),
          quoteVolume: nonNegative(ticker?.volValue),
        };
      })
      .filter((item: any) => item.last !== null && item.baseVolume !== null && item.quoteVolume !== null)
      .sort((a: any, b: any) => b.quoteVolume - a.quoteVolume)
      .slice(0, MAX_MARKETS);

    if (!candidates.length) {
      throw new Error("No eligible tradable KuCoin USDT Spot pairs with valid ticker data were returned.");
    }

    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://www.kucoin.com",
        supports_spot: true,
        supports_derivatives: false,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) {
      throw new Error(`Could not upsert KuCoin exchange: ${exchangeError?.message ?? "missing id"}`);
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
      if (error) throw new Error(`Could not create KuCoin assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", assetSymbols);
    if (assetMapError) throw new Error(`Could not load KuCoin asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [row.symbol, row.id]));
    if (!assetIdBySymbol.has(QUOTE_CURRENCY)) throw new Error("USDT asset row could not be created or found.");

    const nowIso = new Date().toISOString();
    const marketRows = candidates.map((item: any) => {
      const pair = item.pair;
      const baseId = assetIdBySymbol.get(item.base);
      if (!baseId) throw new Error(`Missing KuCoin base asset ${item.base}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get(QUOTE_CURRENCY),
        market_symbol: item.symbol,
        market_type: "spot",
        is_active: true,
        price_precision: decimalPlaces(pair.priceIncrement),
        quantity_precision: decimalPlaces(pair.baseIncrement),
        min_quantity: positive(pair.baseMinSize) ? String(pair.baseMinSize) : null,
        min_notional: positive(pair.minFunds ?? pair.quoteMinSize) ? String(pair.minFunds ?? pair.quoteMinSize) : null,
        updated_at: nowIso,
      };
    });

    // Deactivate only prior KuCoin Spot markets; keep historical rows and IDs.
    const { error: deactivateError } = await db.from("exchange_markets")
      .update({ is_active: false, updated_at: nowIso })
      .eq("exchange_id", exchange.id)
      .eq("market_type", "spot");
    if (deactivateError) throw new Error(`Could not refresh KuCoin market activation state: ${deactivateError.message}`);

    const { data: markets, error: marketsError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketsError || !markets) {
      throw new Error(`Could not upsert KuCoin markets: ${marketsError?.message ?? "no rows returned"}`);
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
      const rawChangeRate = num(ticker?.changeRate);
      tickerRows.push({
        market_id: marketId,
        last_price: String(item.last),
        bid_price: positive(ticker?.buy) ? String(ticker.buy) : null,
        ask_price: positive(ticker?.sell) ? String(ticker.sell) : null,
        base_volume_24h: String(item.baseVolume),
        quote_volume_24h: String(item.quoteVolume),
        // KuCoin changeRate is a fraction (e.g. -0.0014); store percentage points (-0.14).
        change_percent_24h: rawChangeRate === null ? null : String(rawChangeRate * 100),
        high_24h: positive(ticker?.high) ? String(ticker.high) : null,
        low_24h: positive(ticker?.low) ? String(ticker.low) : null,
        event_time: new Date(snapshotTimeMs).toISOString(),
        ingested_at: now,
      });

      try {
        const endAt = Math.floor(serverNow / 1000);
        const windowSeconds = action === "bootstrap" ? BOOTSTRAP_CANDLE_LIMIT * CANDLE_SECONDS : 5 * CANDLE_SECONDS;
        const startAt = endAt - windowSeconds;
        const candleData = await kucoinGet("/api/v1/market/candles", {
          symbol: item.symbol,
          type: "1min",
          startAt: String(startAt),
          endAt: String(endAt),
        });
        if (!Array.isArray(candleData)) throw new Error("KuCoin candle endpoint did not return an array.");

        for (const row of candleData) {
          if (!Array.isArray(row) || row.length < 7) continue;
          const [timestamp, open, close, high, low, baseVolume, quoteTurnover] = row;
          const openSec = Number(timestamp);
          const openPrice = positive(open);
          const highPrice = positive(high);
          const lowPrice = positive(low);
          const closePrice = positive(close);
          if (!Number.isFinite(openSec) || openSec <= 0 || !openPrice || !highPrice || !lowPrice || !closePrice) continue;

          const openTime = isoSeconds(openSec);
          const closeSec = openSec + CANDLE_SECONDS - 1;
          const closeTime = isoSeconds(closeSec);
          const baseVol = Math.max(0, num(baseVolume) ?? 0);
          const quoteVol = Math.max(0, num(quoteTurnover) ?? 0);

          candleRows.push({
            market_id: marketId,
            timeframe: "1m",
            open_time: openTime,
            close_time: closeTime,
            open: String(openPrice),
            high: String(highPrice),
            low: String(lowPrice),
            close: String(closePrice),
            volume: String(baseVol),
            quote_volume: String(quoteVol),
            trade_count: null,
            is_final: closeSec * 1000 <= serverNow,
            source_event_time: new Date(snapshotTimeMs).toISOString(),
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

    if (!tickerRows.length) throw new Error("KuCoin returned no valid ticker rows.");

    const { error: tickerUpsertError } = await db.from("market_tickers")
      .upsert(tickerRows, { onConflict: "market_id" });
    if (tickerUpsertError) throw new Error(`Could not upsert KuCoin tickers: ${tickerUpsertError.message}`);

    if (candleRows.length) {
      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db.from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert KuCoin candle batch: ${error.message}`);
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
        : "REST polling of a recent five-minute 1m window per selected market; use KuCoin WebSocket for sub-minute and tick-level updates",
      volume_note: "KuCoin vol is base-currency volume; volValue is quote-currency turnover. changeRate is a fraction and is converted to percentage points before storage.",
      market_errors: marketErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://www.kucoin.com/docs-new/rest/spot-trading/market-data/get-all-tickers",
        "https://www.kucoin.com/docs-new/rest/spot-trading/market-data/get-all-symbols",
        "https://www.kucoin.com/docs-new/rest/spot-trading/market-data/get-klines",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} KuCoin market(s) had partial candle errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`KuCoin data stored, but source status update failed: ${statusError.message}`);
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
        ? "KuCoin USDT Spot tickers and up to 200 recent 1m candles per selected market were saved."
        : "KuCoin USDT Spot tickers and recent 1m candles were refreshed. WebSocket ingestion is still required for sub-minute and tick-level data.",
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
