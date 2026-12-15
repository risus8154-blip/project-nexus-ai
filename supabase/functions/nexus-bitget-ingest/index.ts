// PROJECT NEXUS AI — Bitget public Spot market-data ingestion
// Deploy as a separate Supabase Edge Function: nexus-bitget-ingest
// This function reads public market data only. It never reads account balances,
// uses trading credentials, or places exchange orders.
//
// Actions:
//   bootstrap: select up to 15 liquid USDT Spot markets, store tickers and up to
//              200 recent 1-minute candles per selected market.
//   collect:   refresh selected market metadata, tickers and latest 3 one-minute
//              candles per selected market. Schedule with Supabase Cron only
//              after bootstrap and collect have both been tested successfully.
//
// Bitget official public API endpoints (Classic Spot V2):
//   GET /api/v2/spot/public/symbols
//   GET /api/v2/spot/market/tickers
//   GET /api/v2/spot/market/candles?symbol=...&granularity=1min&limit=...

import { createClient } from "npm:@supabase/supabase-js@2";

const BITGET_BASE = (Deno.env.get("BITGET_REST_BASE") || "https://api.bitget.com").replace(/\/$/, "");
const EXCHANGE_CODE = "bitget";
const EXCHANGE_NAME = "Bitget";
const SOURCE_CODE = "bitget_spot_market";
const SOURCE_NAME = "Bitget Spot Market Data";
const QUOTE_CURRENCY = "USDT";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const COLLECT_CANDLE_LIMIT = 3;
const CANDLE_SECONDS = 60;
const REQUEST_GAP_MS = 150; // Stay comfortably below Bitget's published IP rate limits.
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
async function fetchBitget(path: string, query: Record<string, string>): Promise<{ data: any[]; requestTime: number | null }> {
  const waitMs = Math.max(0, REQUEST_GAP_MS - (Date.now() - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);

  const url = new URL(`${BITGET_BASE}${path}`);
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
  if (!response.ok) throw new Error(`Bitget HTTP ${response.status}: ${text.slice(0, 350)}`);

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Bitget returned invalid JSON.");
  }
  if (String(parsed?.code) !== "00000") {
    throw new Error(`Bitget API error ${parsed?.code ?? "unknown"}: ${String(parsed?.msg ?? "No message").slice(0, 300)}`);
  }
  if (!Array.isArray(parsed?.data)) throw new Error("Bitget response did not contain a data array.");
  const requestTime = Number(parsed?.requestTime);
  return {
    data: parsed.data,
    requestTime: Number.isFinite(requestTime) && requestTime > 0 ? requestTime : null,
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

function precision(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 18 ? n : null;
}

function isoMilliseconds(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid Bitget millisecond timestamp.");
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

    // Bitget Classic Spot public endpoints. Symbols provide trading status,
    // asset names and precision; tickers provide live price and 24h turnover.
    const symbolsResult = await fetchBitget("/api/v2/spot/public/symbols", {});
    const tickersResult = await fetchBitget("/api/v2/spot/market/tickers", {});

    const tickerBySymbol = new Map<string, any>(
      tickersResult.data.map((row: any) => [String(row?.symbol ?? "").toUpperCase(), row]),
    );

    const candidates = symbolsResult.data
      .filter((instrument: any) => {
        const base = String(instrument?.baseCoin ?? "").toUpperCase();
        const quote = String(instrument?.quoteCoin ?? "").toUpperCase();
        const status = String(instrument?.status ?? "").toLowerCase();
        return status === "online"
          && quote === QUOTE_CURRENCY
          && base.length > 0
          && !EXCLUDED_BASES.has(base)
          && tickerBySymbol.has(String(instrument?.symbol ?? "").toUpperCase());
      })
      .map((instrument: any) => {
        const symbol = String(instrument.symbol).toUpperCase();
        const ticker = tickerBySymbol.get(symbol);
        return {
          instrument,
          ticker,
          symbol,
          last: positive(ticker?.lastPr),
          baseVolume: positive(ticker?.baseVolume),
          quoteVolume: positive(ticker?.usdtVolume) ?? positive(ticker?.quoteVolume),
        };
      })
      .filter((item: any) => item.last !== null && item.baseVolume !== null && item.quoteVolume !== null)
      .sort((a: any, b: any) => b.quoteVolume - a.quoteVolume)
      .slice(0, MAX_MARKETS);

    if (!candidates.length) {
      throw new Error("No eligible online Bitget USDT Spot markets with valid ticker data were returned.");
    }

    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://www.bitget.com",
        supports_spot: true,
        supports_derivatives: false,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) {
      throw new Error(`Could not upsert Bitget exchange: ${exchangeError?.message ?? "missing id"}`);
    }

    const symbols = Array.from(new Set([
      QUOTE_CURRENCY,
      ...candidates.map((item: any) => String(item.instrument.baseCoin).toUpperCase()),
    ]));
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
      const { error } = await db.from("assets").upsert(missingAssets, {
        onConflict: "symbol,network",
        ignoreDuplicates: true,
      });
      if (error) throw new Error(`Could not create Bitget assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", symbols);
    if (assetMapError) throw new Error(`Could not load Bitget asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [row.symbol, row.id]));
    if (!assetIdBySymbol.has(QUOTE_CURRENCY)) throw new Error("USDT asset row could not be created or found.");

    const nowIso = new Date().toISOString();
    const marketRows = candidates.map((item: any) => {
      const instrument = item.instrument;
      const base = String(instrument.baseCoin).toUpperCase();
      const baseId = assetIdBySymbol.get(base);
      if (!baseId) throw new Error(`Missing Bitget base asset ${base}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get(QUOTE_CURRENCY),
        market_symbol: String(instrument.symbol).toUpperCase(),
        market_type: "spot",
        is_active: true,
        price_precision: precision(instrument.pricePrecision),
        quantity_precision: precision(instrument.quantityPrecision),
        // Bitget marks minTradeAmount as obsolete; do not persist it as a live trading rule.
        min_quantity: null,
        min_notional: positive(instrument.minTradeUSDT) ? String(instrument.minTradeUSDT) : null,
        updated_at: nowIso,
      };
    });

    // Keep only the current selected top-volume set marked active for this exchange.
    // Existing market rows and historical candle data are retained.
    const { error: deactivateError } = await db.from("exchange_markets")
      .update({ is_active: false, updated_at: nowIso })
      .eq("exchange_id", exchange.id)
      .eq("market_type", "spot");
    if (deactivateError) throw new Error(`Could not refresh Bitget market activation state: ${deactivateError.message}`);

    const { data: markets, error: marketsError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketsError || !markets) {
      throw new Error(`Could not upsert Bitget markets: ${marketsError?.message ?? "no rows returned"}`);
    }
    const marketIdBySymbol = new Map<string, string>(markets.map((row: any) => [row.market_symbol, row.id]));

    const serverNow = tickersResult.requestTime ?? symbolsResult.requestTime ?? Date.now();
    const now = new Date().toISOString();
    const tickerRows: any[] = [];
    const candleRows: any[] = [];
    const marketErrors: Array<{ symbol: string; stage: string; error: string }> = [];

    for (const item of candidates) {
      const symbol = item.symbol;
      const marketId = marketIdBySymbol.get(symbol);
      if (!marketId) {
        marketErrors.push({ symbol, stage: "database", error: "Market ID missing after upsert." });
        continue;
      }

      const ticker = item.ticker;
      const tickerTime = Number(ticker?.ts);
      const eventTime = new Date(Number.isFinite(tickerTime) && tickerTime > 0 ? tickerTime : serverNow).toISOString();
      const rawChange = num(ticker?.change24h);
      tickerRows.push({
        market_id: marketId,
        last_price: String(item.last),
        bid_price: positive(ticker?.bidPr) ? String(ticker.bidPr) : null,
        ask_price: positive(ticker?.askPr) ? String(ticker.askPr) : null,
        base_volume_24h: String(item.baseVolume),
        quote_volume_24h: String(item.quoteVolume),
        change_percent_24h: rawChange === null ? null : String(rawChange * 100),
        high_24h: positive(ticker?.high24h) ? String(ticker.high24h) : null,
        low_24h: positive(ticker?.low24h) ? String(ticker.low24h) : null,
        event_time: eventTime,
        ingested_at: now,
      });

      try {
        const candleLimit = action === "bootstrap" ? BOOTSTRAP_CANDLE_LIMIT : COLLECT_CANDLE_LIMIT;
        const candleResult = await fetchBitget("/api/v2/spot/market/candles", {
          symbol,
          granularity: "1min",
          limit: String(candleLimit),
        });
        for (const row of candleResult.data) {
          if (!Array.isArray(row) || row.length < 7) continue;
          const [startTime, open, high, low, close, baseVolume, usdtVolume, quoteVolume] = row;
          const openMs = Number(startTime);
          const openPrice = positive(open);
          const highPrice = positive(high);
          const lowPrice = positive(low);
          const closePrice = positive(close);
          if (!Number.isFinite(openMs) || openMs <= 0 || !openPrice || !highPrice || !lowPrice || !closePrice) continue;
          const openTime = isoMilliseconds(openMs);
          const closeMs = openMs + CANDLE_SECONDS * 1000 - 1;
          const closeTime = isoMilliseconds(closeMs);
          const baseVol = Math.max(0, num(baseVolume) ?? 0);
          const quoteVol = Math.max(0, num(quoteVolume) ?? num(usdtVolume) ?? 0);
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
            is_final: closeMs <= serverNow,
            source_event_time: new Date(serverNow).toISOString(),
          });
        }
      } catch (error) {
        marketErrors.push({
          symbol,
          stage: action === "bootstrap" ? "candles_bootstrap" : "candles_collect",
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    if (!tickerRows.length) throw new Error("Bitget returned no valid ticker rows.");

    const { error: tickerUpsertError } = await db.from("market_tickers")
      .upsert(tickerRows, { onConflict: "market_id" });
    if (tickerUpsertError) throw new Error(`Could not upsert Bitget tickers: ${tickerUpsertError.message}`);

    if (candleRows.length) {
      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db.from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert Bitget candle batch: ${error.message}`);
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
        : "REST polling of latest 3 1m bars per selected market on each scheduled collection; use Bitget WebSocket for sub-minute and tick-level updates",
      volume_note: "Bitget Spot ticker usdtVolume is preferred for ranking USDT markets; baseVolume is stored as base volume and quoteVolume is stored as quote turnover. change24h is a decimal fraction converted to percentage points.",
      market_errors: marketErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://www.bitget.com/legacy-docs/classic/spot/market/Get-Symbols",
        "https://www.bitget.com/legacy-docs/classic/spot/market/Get-Tickers",
        "https://www.bitget.com/legacy-docs/classic/spot/market/Get-Candle-Data",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} Bitget market(s) had partial candle errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`Bitget data stored, but source status update failed: ${statusError.message}`);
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
        ? "Bitget USDT Spot tickers and up to 200 recent 1m candles per selected market were saved."
        : "Bitget USDT Spot tickers and the latest 3 one-minute candles per selected market were refreshed. WebSocket ingestion is still required for sub-minute and tick-level data.",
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
