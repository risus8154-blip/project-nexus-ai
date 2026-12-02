// PROJECT NEXUS AI — OKX public Spot market-data ingestion
// Deploy as a separate Supabase Edge Function: nexus-okx-ingest
// Public market data only. This function never accesses accounts or places orders.
// bootstrap: select up to 15 liquid USDT spot pairs, save tickers and up to 200 recent 1m candles each.
// collect: refresh exchange catalogue + ticker snapshots only; WebSocket candle ingestion is a later module.

import { createClient } from "npm:@supabase/supabase-js@2";

const OKX_BASE = (Deno.env.get("OKX_REST_BASE") || "https://www.okx.com").replace(/\/$/, "");
const EXCHANGE_CODE = "okx";
const EXCHANGE_NAME = "OKX";
const SOURCE_CODE = "okx_spot_market";
const SOURCE_NAME = "OKX Spot Market Data";
const QUOTE_CURRENCY = "USDT";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200; // OKX endpoint maximum is 300 per request.
const COLLECT_CANDLE_LIMIT = 3; // Refresh recent bars during each scheduled collection.
const CANDLE_SECONDS = 60;
const REQUEST_GAP_MS = 130;
const EXCLUDED_BASES = new Set(["USDT", "USDC", "USDG", "DAI", "FDUSD", "TUSD", "USDE", "EUR", "USD"]);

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
async function fetchOkxJson(path: string, query?: Record<string, string>): Promise<any[]> {
  const waitMs = Math.max(0, REQUEST_GAP_MS - (Date.now() - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);
  const url = new URL(`${OKX_BASE}${path}`);
  if (query) for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  const response = await fetch(url.toString(), {
    headers: { "Accept": "application/json", "User-Agent": "PROJECT-NEXUS-AI/1.0 public-market-data" },
    signal: AbortSignal.timeout(15_000),
  });
  lastRequestAt = Date.now();
  const text = await response.text();
  if (!response.ok) throw new Error(`OKX HTTP ${response.status}: ${text.slice(0, 350)}`);
  let parsed: any;
  try { parsed = JSON.parse(text); } catch { throw new Error("OKX returned invalid JSON."); }
  if (String(parsed?.code) !== "0") {
    throw new Error(`OKX API error ${parsed?.code ?? "unknown"}: ${String(parsed?.msg ?? "No message").slice(0, 300)}`);
  }
  if (!Array.isArray(parsed?.data)) throw new Error("OKX response did not contain a data array.");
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
function decimalPlaces(value: unknown): number | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (!raw.includes(".")) return 0;
  const places = raw.split(".")[1]?.replace(/0+$/, "").length ?? 0;
  return Number.isInteger(places) && places >= 0 && places <= 18 ? places : null;
}
function isoMilliseconds(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid OKX millisecond timestamp.");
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
    const [instrumentRows, tickerRowsRaw] = await Promise.all([
      fetchOkxJson("/api/v5/public/instruments", { instType: "SPOT" }),
      fetchOkxJson("/api/v5/market/tickers", { instType: "SPOT" }),
    ]);

    const tickerByInstId = new Map<string, any>(tickerRowsRaw.map((row: any) => [String(row.instId), row]));
    const candidates = instrumentRows
      .filter((instrument: any) => {
        const base = String(instrument?.baseCcy ?? "").toUpperCase();
        const quote = String(instrument?.quoteCcy ?? "").toUpperCase();
        return instrument?.instType === "SPOT"
          && instrument?.state === "live"
          && quote === QUOTE_CURRENCY
          && base.length > 0
          && !EXCLUDED_BASES.has(base)
          && tickerByInstId.has(String(instrument.instId));
      })
      .map((instrument: any) => {
        const ticker = tickerByInstId.get(String(instrument.instId));
        const last = positive(ticker?.last);
        const baseVolume = positive(ticker?.vol24h);
        const quoteVolume = positive(ticker?.volCcy24h);
        return { instrument, ticker, last, baseVolume, quoteVolume };
      })
      .filter((item: any) => item.last !== null && item.baseVolume !== null && item.quoteVolume !== null)
      .sort((a: any, b: any) => b.quoteVolume - a.quoteVolume)
      .slice(0, MAX_MARKETS);

    if (!candidates.length) throw new Error("No eligible live OKX USDT Spot markets with ticker data were returned.");

    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://www.okx.com",
        supports_spot: true,
        supports_derivatives: false,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) throw new Error(`Could not upsert OKX exchange: ${exchangeError?.message ?? "missing id"}`);

    const symbols = Array.from(new Set([QUOTE_CURRENCY, ...candidates.map((item: any) => String(item.instrument.baseCcy).toUpperCase())]));
    const { data: existingAssets, error: existingAssetsError } = await db
      .from("assets")
      .select("id,symbol,network")
      .eq("network", "native")
      .in("symbol", symbols);
    if (existingAssetsError) throw new Error(`Could not read assets: ${existingAssetsError.message}`);

    const existingSymbols = new Set((existingAssets ?? []).map((row: any) => row.symbol));
    const stableSymbols = new Set(["USDT", "USDC", "USDG", "DAI", "FDUSD", "TUSD", "USDE"]);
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
      if (error) throw new Error(`Could not create OKX assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", symbols);
    if (assetMapError) throw new Error(`Could not load OKX asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [row.symbol, row.id]));
    if (!assetIdBySymbol.has(QUOTE_CURRENCY)) throw new Error("USDT asset row could not be created or found.");

    const marketRows = candidates.map((item: any) => {
      const base = String(item.instrument.baseCcy).toUpperCase();
      const baseId = assetIdBySymbol.get(base);
      if (!baseId) throw new Error(`Missing OKX base asset ${base}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get(QUOTE_CURRENCY),
        market_symbol: String(item.instrument.instId),
        market_type: "spot",
        is_active: true,
        price_precision: decimalPlaces(item.instrument.tickSz),
        quantity_precision: decimalPlaces(item.instrument.lotSz),
        min_quantity: positive(item.instrument.minSz) ? String(item.instrument.minSz) : null,
        min_notional: null,
      };
    });

    const { data: markets, error: marketsError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketsError || !markets) throw new Error(`Could not upsert OKX markets: ${marketsError?.message ?? "no rows returned"}`);
    const marketIdBySymbol = new Map<string, string>(markets.map((row: any) => [row.market_symbol, row.id]));

    const nowIso = new Date().toISOString();
    const tickerRows: any[] = [];
    const candleRows: any[] = [];
    const marketErrors: Array<{ symbol: string; stage: string; error: string }> = [];

    for (const item of candidates) {
      const instId = String(item.instrument.instId);
      const marketId = marketIdBySymbol.get(instId);
      if (!marketId) {
        marketErrors.push({ symbol: instId, stage: "database", error: "Market ID missing after upsert." });
        continue;
      }

      const ticker = item.ticker;
      const lastPrice = positive(item.last);
      if (lastPrice === null) {
        marketErrors.push({ symbol: instId, stage: "ticker", error: "Last price missing or invalid." });
        continue;
      }
      const open24h = positive(ticker?.open24h);
      const changePct = open24h !== null ? ((lastPrice - open24h) / open24h) * 100 : null;
      const eventTime = positive(ticker?.ts) ? isoMilliseconds(ticker.ts) : nowIso;
      tickerRows.push({
        market_id: marketId,
        last_price: String(lastPrice),
        bid_price: positive(ticker?.bidPx) ? String(ticker.bidPx) : null,
        ask_price: positive(ticker?.askPx) ? String(ticker.askPx) : null,
        base_volume_24h: String(item.baseVolume),
        quote_volume_24h: String(item.quoteVolume),
        change_percent_24h: changePct === null ? null : String(changePct),
        high_24h: positive(ticker?.high24h) ? String(ticker.high24h) : null,
        low_24h: positive(ticker?.low24h) ? String(ticker.low24h) : null,
        event_time: eventTime,
        ingested_at: nowIso,
      });

      {
        try {
          const candleLimit = action === "bootstrap" ? BOOTSTRAP_CANDLE_LIMIT : COLLECT_CANDLE_LIMIT;
          const candleData = await fetchOkxJson("/api/v5/market/candles", {
            instId,
            bar: "1m",
            limit: String(candleLimit),
          });
          for (const row of candleData) {
            if (!Array.isArray(row) || row.length < 9) continue;
            const [ts, open, high, low, close, volume, _volCcy, volCcyQuote, confirm] = row;
            const openMs = Number(ts);
            const openPrice = positive(open);
            const highPrice = positive(high);
            const lowPrice = positive(low);
            const closePrice = positive(close);
            if (!Number.isFinite(openMs) || openMs <= 0 || !openPrice || !highPrice || !lowPrice || !closePrice) continue;
            const openTime = isoMilliseconds(openMs);
            const closeTime = new Date(openMs + CANDLE_SECONDS * 1000 - 1).toISOString();
            const baseVol = Math.max(0, num(volume) ?? 0);
            const quoteVol = Math.max(0, num(volCcyQuote) ?? 0);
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
              is_final: String(confirm) === "1",
              source_event_time: closeTime,
            });
          }
        } catch (error) {
          marketErrors.push({ symbol: instId, stage: "candles_bootstrap", error: error instanceof Error ? error.message : String(error) });
        }
      }
    }

    if (!tickerRows.length) throw new Error("OKX returned no valid ticker rows.");
    const { error: tickerUpsertError } = await db.from("market_tickers").upsert(tickerRows, { onConflict: "market_id" });
    if (tickerUpsertError) throw new Error(`Could not upsert OKX tickers: ${tickerUpsertError.message}`);

    if (candleRows.length) {
      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db.from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert OKX candle batch: ${error.message}`);
      }
    }

    const finishedAt = new Date().toISOString();
    const finalStatus = marketErrors.length ? "degraded" : "healthy";
    const details = {
      action,
      quote_currency: QUOTE_CURRENCY,
      selected_markets: candidates.length,
      ticker_rows_upserted: tickerRows.length,
      candle_rows_upserted: candleRows.length,
      candle_timeframe: action === "bootstrap" ? "1m" : null,
      candle_mode: action === "bootstrap" ? "REST bootstrap; up to 200 recent 1m rows per selected market" : "REST polling of the latest 3 1m bars per selected market on each collection; use OKX WebSocket for sub-minute/tick-level updates",
      volume_note: "For Spot, OKX vol24h is base-currency volume and volCcy24h is quote-currency volume, used here for ranking and storage.",
      market_errors: marketErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://www.okx.com/docs-v5/en/#public-data-rest-api-get-instruments",
        "https://www.okx.com/docs-v5/en/#order-book-trading-market-data-get-tickers",
        "https://www.okx.com/docs-v5/en/#order-book-trading-market-data-get-candlesticks",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} OKX market(s) had partial candle errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`OKX data stored, but source status update failed: ${statusError.message}`);
    statusWritten = true;

    return jsonResponse({
      ok: true,
      action,
      status: finalStatus,
      exchange: EXCHANGE_CODE,
      quote_currency: QUOTE_CURRENCY,
      selected_markets: candidates.length,
      tickers_upserted: tickerRows.length,
      candles_upserted: candleRows.length,
      candle_timeframe: action === "bootstrap" ? "1m" : null,
      market_errors: marketErrors,
      note: action === "bootstrap"
        ? "OKX USDT Spot tickers and up to 200 recent 1m candles per selected market were saved."
        : "OKX USDT Spot tickers and the latest 3 one-minute candles per selected market were refreshed. WebSocket ingestion is still required for sub-minute and tick-level data.",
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
