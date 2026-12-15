// PROJECT NEXUS AI — Gate.io public Spot market-data ingestion
// Deploy as a separate Supabase Edge Function: nexus-gateio-ingest
// Public market data only: no private account data, no trading credentials, no orders.
//
// Actions:
//   bootstrap: select up to 15 liquid USDT Spot pairs, store tickers and up to
//              200 recent 1-minute candles per selected market.
//   collect:   refresh selected market metadata, tickers and latest 3 one-minute
//              candles per selected market. Schedule only after both tests pass.
//
// Gate API v4 public endpoints:
//   GET /api/v4/spot/currency_pairs
//   GET /api/v4/spot/tickers
//   GET /api/v4/spot/candlesticks?currency_pair=...&interval=1m&limit=...
//
// Gate candle array order (official docs):
//   [unix_seconds, quote_volume, close, high, low, open, base_volume, closed]

import { createClient } from "npm:@supabase/supabase-js@2";

const GATE_BASE = (Deno.env.get("GATEIO_REST_BASE") || "https://api.gateio.ws").replace(/\/$/, "");
const EXCHANGE_CODE = "gateio";
const EXCHANGE_NAME = "Gate.io";
const SOURCE_CODE = "gateio_spot_market";
const SOURCE_NAME = "Gate.io Spot Market Data";
const QUOTE_CURRENCY = "USDT";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const COLLECT_CANDLE_LIMIT = 3;
const CANDLE_SECONDS = 60;
const REQUEST_GAP_MS = 160;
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
async function fetchGate(path: string, query: Record<string, string> = {}): Promise<any[]> {
  const waitMs = Math.max(0, REQUEST_GAP_MS - (Date.now() - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);

  const url = new URL(`${GATE_BASE}${path}`);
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
  if (!response.ok) throw new Error(`Gate.io HTTP ${response.status}: ${text.slice(0, 350)}`);

  let parsed: any;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Gate.io returned invalid JSON.");
  }
  if (!Array.isArray(parsed)) throw new Error("Gate.io response did not contain an array.");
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

function precision(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 18 ? n : null;
}

function isoSeconds(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid Gate.io Unix-second timestamp.");
  return new Date(n * 1000).toISOString();
}

function isClosedFlag(value: unknown): boolean {
  return value === true || String(value).toLowerCase() === "true" || String(value) === "1";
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

    // Pair metadata and tickers are both public, unauthenticated Gate API v4 endpoints.
    const [pairs, tickers] = await Promise.all([
      fetchGate("/api/v4/spot/currency_pairs"),
      fetchGate("/api/v4/spot/tickers"),
    ]);

    const tickerByPair = new Map<string, any>(
      tickers.map((row: any) => [String(row?.currency_pair ?? "").toUpperCase(), row]),
    );

    const candidates = pairs
      .filter((pair: any) => {
        const base = String(pair?.base ?? "").toUpperCase();
        const quote = String(pair?.quote ?? "").toUpperCase();
        const tradeStatus = String(pair?.trade_status ?? "").toLowerCase();
        const pairType = String(pair?.type ?? "normal").toLowerCase();
        return quote === QUOTE_CURRENCY
          && tradeStatus === "tradable"
          && pairType === "normal"
          && pair?.st_tag !== true
          && base.length > 0
          && !EXCLUDED_BASES.has(base)
          && tickerByPair.has(String(pair?.id ?? "").toUpperCase());
      })
      .map((pair: any) => {
        const symbol = String(pair.id).toUpperCase();
        const ticker = tickerByPair.get(symbol);
        return {
          pair,
          ticker,
          symbol,
          last: positive(ticker?.last),
          baseVolume: positive(ticker?.base_volume),
          quoteVolume: positive(ticker?.quote_volume),
        };
      })
      .filter((item: any) => item.last !== null && item.baseVolume !== null && item.quoteVolume !== null)
      .sort((a: any, b: any) => b.quoteVolume - a.quoteVolume)
      .slice(0, MAX_MARKETS);

    if (!candidates.length) {
      throw new Error("No eligible tradable normal Gate.io USDT Spot pairs with valid ticker data were returned.");
    }

    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://www.gate.com",
        supports_spot: true,
        supports_derivatives: false,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) {
      throw new Error(`Could not upsert Gate.io exchange: ${exchangeError?.message ?? "missing id"}`);
    }

    const assetSymbols = Array.from(new Set([
      QUOTE_CURRENCY,
      ...candidates.map((item: any) => String(item.pair.base).toUpperCase()),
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
      if (error) throw new Error(`Could not create Gate.io assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", assetSymbols);
    if (assetMapError) throw new Error(`Could not load Gate.io asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [row.symbol, row.id]));
    if (!assetIdBySymbol.has(QUOTE_CURRENCY)) throw new Error("USDT asset row could not be created or found.");

    const nowIso = new Date().toISOString();
    const marketRows = candidates.map((item: any) => {
      const pair = item.pair;
      const base = String(pair.base).toUpperCase();
      const baseId = assetIdBySymbol.get(base);
      if (!baseId) throw new Error(`Missing Gate.io base asset ${base}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get(QUOTE_CURRENCY),
        market_symbol: String(pair.id).toUpperCase(),
        market_type: "spot",
        is_active: true,
        price_precision: precision(pair.precision),
        quantity_precision: precision(pair.amount_precision),
        min_quantity: positive(pair.min_base_amount) ? String(pair.min_base_amount) : null,
        min_notional: positive(pair.min_quote_amount) ? String(pair.min_quote_amount) : null,
        updated_at: nowIso,
      };
    });

    // Deactivate only prior Gate.io Spot markets; historical rows remain intact.
    const { error: deactivateError } = await db.from("exchange_markets")
      .update({ is_active: false, updated_at: nowIso })
      .eq("exchange_id", exchange.id)
      .eq("market_type", "spot");
    if (deactivateError) throw new Error(`Could not refresh Gate.io market activation state: ${deactivateError.message}`);

    const { data: markets, error: marketsError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketsError || !markets) {
      throw new Error(`Could not upsert Gate.io markets: ${marketsError?.message ?? "no rows returned"}`);
    }
    const marketIdBySymbol = new Map<string, string>(markets.map((row: any) => [row.market_symbol, row.id]));

    const serverNow = Date.now();
    const now = new Date(serverNow).toISOString();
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
      const tickerTime = num(ticker?.timestamp);
      const eventTime = new Date(tickerTime !== null && tickerTime > 0 ? tickerTime * 1000 : serverNow).toISOString();
      const rawChange = num(ticker?.change_percentage);
      tickerRows.push({
        market_id: marketId,
        last_price: String(item.last),
        bid_price: positive(ticker?.highest_bid) ? String(ticker.highest_bid) : null,
        ask_price: positive(ticker?.lowest_ask) ? String(ticker.lowest_ask) : null,
        base_volume_24h: String(item.baseVolume),
        quote_volume_24h: String(item.quoteVolume),
        // Gate.io already returns percentage points (e.g. -8.91), so do not multiply by 100.
        change_percent_24h: rawChange === null ? null : String(rawChange),
        high_24h: positive(ticker?.high_24h) ? String(ticker.high_24h) : null,
        low_24h: positive(ticker?.low_24h) ? String(ticker.low_24h) : null,
        event_time: eventTime,
        ingested_at: now,
      });

      try {
        const candleLimit = action === "bootstrap" ? BOOTSTRAP_CANDLE_LIMIT : COLLECT_CANDLE_LIMIT;
        const candles = await fetchGate("/api/v4/spot/candlesticks", {
          currency_pair: symbol,
          interval: "1m",
          limit: String(candleLimit),
        });

        for (const row of candles) {
          if (!Array.isArray(row) || row.length < 7) continue;
          const [timestamp, quoteVolume, close, high, low, open, baseVolume, closed] = row;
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
          const quoteVol = Math.max(0, num(quoteVolume) ?? 0);
          const finalByExchange = row.length >= 8 ? isClosedFlag(closed) : closeSec * 1000 <= serverNow;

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
            is_final: finalByExchange && closeSec * 1000 <= serverNow,
            source_event_time: now,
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

    if (!tickerRows.length) throw new Error("Gate.io returned no valid ticker rows.");

    const { error: tickerUpsertError } = await db.from("market_tickers")
      .upsert(tickerRows, { onConflict: "market_id" });
    if (tickerUpsertError) throw new Error(`Could not upsert Gate.io tickers: ${tickerUpsertError.message}`);

    if (candleRows.length) {
      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db.from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert Gate.io candle batch: ${error.message}`);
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
        : "REST polling of latest 3 1m bars per selected market on each scheduled collection; use Gate.io WebSocket for sub-minute and tick-level updates",
      volume_note: "Gate.io spot ticker base_volume and quote_volume are stored as base and quote turnover respectively. change_percentage is already in percentage points and is not multiplied by 100.",
      market_errors: marketErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://www.gate.com/docs/developers/apiv4/en/spot/",
        "https://www.gate.com/docs/apiv4/index.html",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} Gate.io market(s) had partial candle errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`Gate.io data stored, but source status update failed: ${statusError.message}`);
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
        ? "Gate.io USDT Spot tickers and up to 200 recent 1m candles per selected market were saved."
        : "Gate.io USDT Spot tickers and the latest 3 one-minute candles per selected market were refreshed. WebSocket ingestion is still required for sub-minute and tick-level data.",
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
