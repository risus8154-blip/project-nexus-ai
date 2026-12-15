// NEXUS AI - Binance Spot Market Data Ingestion
// Deploy as a Supabase Edge Function named: nexus-market-ingest
// IMPORTANT: Disable gateway JWT verification for this function, then this
// handler validates the Supabase Secret API key itself using the `apikey` header.
// Never put a Supabase secret/service-role key in browser code.

import { createClient } from "npm:@supabase/supabase-js@2";

const BINANCE_BASE = "https://data-api.binance.vision";
const SOURCE_CODE = "binance_spot_market";
const SOURCE_NAME = "Binance Spot Market Data";
const QUOTE_ASSET = "USDT";
const MAX_MARKETS = 30;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const COLLECT_CANDLE_LIMIT = 3;
const CANDLE_CONCURRENCY = 5;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status = 200) {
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
  // Current Supabase projects expose named secret keys as a JSON dictionary.
  const raw = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.default === "string") return parsed.default;
    } catch {
      // Continue to the legacy environment variable fallback.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

async function fetchJson(url: string): Promise<any> {
  const response = await fetch(url, {
    headers: { "Accept": "application/json" },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Binance HTTP ${response.status}: ${text.slice(0, 300)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Binance returned invalid JSON.");
  }
}

async function mapConcurrent<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = next++;
      if (index >= items.length) return;
      results[index] = await fn(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

function asIso(ms: unknown): string {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid Binance timestamp.");
  return new Date(n).toISOString();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "POST required." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseSecret = getSupabaseSecret();
  if (!supabaseUrl || !supabaseSecret) {
    return jsonResponse({
      ok: false,
      error: "Supabase server environment is missing SUPABASE_URL or a Secret API key.",
    }, 500);
  }

  // Gateway JWT verification is disabled for this function; protect it here.
  // Only the Supabase Secret API key is accepted. Do not use the publishable key.
  const suppliedKey = req.headers.get("apikey") ?? "";
  if (!suppliedKey || !timingSafeEqual(suppliedKey, supabaseSecret)) {
    return jsonResponse({ ok: false, error: "Unauthorized. A valid Supabase Secret API key is required in the apikey header." }, 401);
  }

  const db = createClient(supabaseUrl, supabaseSecret, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  let action = "collect";
  try {
    const body = await req.json().catch(() => ({}));
    action = body?.action === "bootstrap" ? "bootstrap" : "collect";
  } catch {
    action = "collect";
  }

  const startedAt = new Date().toISOString();
  let sourceStatusWritten = false;

  try {
    // Fetch the spot symbol catalogue and 24-hour ticker statistics.
    const [exchangeInfo, tickerStats] = await Promise.all([
      fetchJson(`${BINANCE_BASE}/api/v3/exchangeInfo`),
      fetchJson(`${BINANCE_BASE}/api/v3/ticker/24hr`),
    ]);

    if (!Array.isArray(exchangeInfo?.symbols) || !Array.isArray(tickerStats)) {
      throw new Error("Unexpected Binance exchangeInfo or ticker response.");
    }

    const excludedBaseAssets = new Set([
      "USDT", "USDC", "BUSD", "FDUSD", "TUSD", "DAI", "USDP", "USDE", "USTC", "EUR",
    ]);
    const tickerBySymbol = new Map<string, any>(tickerStats.map((t: any) => [t.symbol, t]));
    const symbolInfoBySymbol = new Map<string, any>();

    const candidates = exchangeInfo.symbols.filter((s: any) => {
      const spotAllowed = s.isSpotTradingAllowed !== false;
      return s.status === "TRADING" && s.quoteAsset === QUOTE_ASSET && spotAllowed && !excludedBaseAssets.has(s.baseAsset);
    });

    const ranked = candidates
      .map((s: any) => ({ info: s, ticker: tickerBySymbol.get(s.symbol) }))
      .filter((x: any) => x.ticker && Number(x.ticker.lastPrice) > 0 && Number(x.ticker.quoteVolume) > 0)
      .sort((a: any, b: any) => Number(b.ticker.quoteVolume) - Number(a.ticker.quoteVolume))
      .slice(0, MAX_MARKETS);

    if (!ranked.length) throw new Error("No eligible active USDT spot markets were returned by Binance.");
    for (const item of ranked) symbolInfoBySymbol.set(item.info.symbol, item.info);

    // Ensure the Binance exchange exists and is marked enabled.
    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: "binance",
        name: "Binance",
        website_url: "https://www.binance.com",
        supports_spot: true,
        supports_derivatives: true,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) throw new Error(`Could not upsert Binance exchange: ${exchangeError?.message ?? "missing id"}`);

    // Create missing native asset rows only; preserve seeded names for existing assets.
    const symbols = Array.from(new Set([QUOTE_ASSET, ...ranked.map((x: any) => x.info.baseAsset)]));
    const { data: existingAssets, error: existingAssetsError } = await db
      .from("assets")
      .select("id,symbol,network")
      .eq("network", "native")
      .in("symbol", symbols);
    if (existingAssetsError) throw new Error(`Could not read assets: ${existingAssetsError.message}`);

    const existingSet = new Set((existingAssets ?? []).map((a: any) => a.symbol));
    const stableSymbols = new Set(["USDT", "USDC", "BUSD", "FDUSD", "TUSD", "DAI", "USDP", "USDE", "USTC"]);
    const missingAssets = symbols
      .filter((symbol) => !existingSet.has(symbol))
      .map((symbol) => ({
        symbol,
        name: symbol,
        network: "native",
        is_stablecoin: stableSymbols.has(symbol),
        is_enabled: true,
      }));

    if (missingAssets.length) {
      const { error } = await db.from("assets").insert(missingAssets);
      if (error) throw new Error(`Could not create assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", symbols);
    if (assetMapError) throw new Error(`Could not load asset ids: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((a: any) => [a.symbol, a.id]));
    if (!assetIdBySymbol.has(QUOTE_ASSET)) throw new Error("USDT asset row is missing.");

    // Upsert only the top 30 liquid USDT spot markets.
    const marketRows = ranked.map((item: any) => {
      const info = item.info;
      const filters = Array.isArray(info.filters) ? info.filters : [];
      const lot = filters.find((f: any) => f.filterType === "LOT_SIZE");
      const notional = filters.find((f: any) => f.filterType === "NOTIONAL" || f.filterType === "MIN_NOTIONAL");
      const baseId = assetIdBySymbol.get(info.baseAsset);
      if (!baseId) throw new Error(`Missing base asset id for ${info.baseAsset}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get(QUOTE_ASSET),
        market_symbol: info.symbol,
        market_type: "spot",
        is_active: true,
        price_precision: Number.isInteger(info.quotePrecision) ? info.quotePrecision : null,
        quantity_precision: Number.isInteger(info.baseAssetPrecision) ? info.baseAssetPrecision : null,
        min_quantity: lot?.minQty ?? null,
        min_notional: notional?.minNotional ?? null,
      };
    });

    const { data: markets, error: marketsError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketsError || !markets) throw new Error(`Could not upsert exchange markets: ${marketsError?.message ?? "no markets returned"}`);

    const marketIdBySymbol = new Map<string, string>(markets.map((m: any) => [m.market_symbol, m.id]));
    const tickerRows = ranked.map((item: any) => {
      const t = item.ticker;
      const marketId = marketIdBySymbol.get(item.info.symbol);
      if (!marketId) throw new Error(`Missing market id for ${item.info.symbol}.`);
      return {
        market_id: marketId,
        last_price: t.lastPrice,
        bid_price: Number(t.bidPrice) > 0 ? t.bidPrice : null,
        ask_price: Number(t.askPrice) > 0 ? t.askPrice : null,
        base_volume_24h: t.volume,
        quote_volume_24h: t.quoteVolume,
        change_percent_24h: t.priceChangePercent,
        high_24h: t.highPrice,
        low_24h: t.lowPrice,
        event_time: asIso(t.closeTime),
        ingested_at: new Date().toISOString(),
      };
    });

    const { error: tickerError } = await db
      .from("market_tickers")
      .upsert(tickerRows, { onConflict: "market_id" });
    if (tickerError) throw new Error(`Could not upsert tickers: ${tickerError.message}`);

    const candleLimit = action === "bootstrap" ? BOOTSTRAP_CANDLE_LIMIT : COLLECT_CANDLE_LIMIT;
    const now = Date.now();
    const candleResults = await mapConcurrent(ranked, CANDLE_CONCURRENCY, async (item: any) => {
      try {
        const params = new URLSearchParams({
          symbol: item.info.symbol,
          interval: "1m",
          limit: String(candleLimit),
        });
        const raw = await fetchJson(`${BINANCE_BASE}/api/v3/klines?${params.toString()}`);
        if (!Array.isArray(raw)) throw new Error("Unexpected kline response.");
        const marketId = marketIdBySymbol.get(item.info.symbol)!;
        return {
          symbol: item.info.symbol,
          rows: raw.map((k: any[]) => ({
            market_id: marketId,
            timeframe: "1m",
            open_time: asIso(k[0]),
            close_time: asIso(k[6]),
            open: k[1],
            high: k[2],
            low: k[3],
            close: k[4],
            volume: k[5],
            quote_volume: k[7],
            trade_count: Number(k[8]),
            is_final: Number(k[6]) < now,
            source_event_time: asIso(k[6]),
          })),
          error: null,
        };
      } catch (error) {
        return { symbol: item.info.symbol, rows: [], error: error instanceof Error ? error.message : String(error) };
      }
    });

    const candleRows = candleResults.flatMap((r: any) => r.rows);
    const candleErrors = candleResults.filter((r: any) => r.error).map((r: any) => ({ symbol: r.symbol, error: r.error }));
    for (let i = 0; i < candleRows.length; i += 500) {
      const batch = candleRows.slice(i, i + 500);
      const { error } = await db
        .from("market_candles")
        .upsert(batch, { onConflict: "market_id,timeframe,open_time" });
      if (error) throw new Error(`Could not upsert candle batch: ${error.message}`);
    }

    const finishedAt = new Date().toISOString();
    const finalStatus = candleErrors.length ? "degraded" : "healthy";
    const details = {
      action,
      quote_asset: QUOTE_ASSET,
      selected_markets: ranked.length,
      ticker_rows: tickerRows.length,
      candle_rows_upserted: candleRows.length,
      candle_limit_per_market: candleLimit,
      candle_timeframe: "1m",
      candle_errors: candleErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      note: "Top 30 USDT spot markets by 24h quote volume; this is not a complete all-symbol or tick-by-tick archive.",
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: candleErrors.length ? finishedAt : null,
      last_error: candleErrors.length ? `${candleErrors.length} market(s) had candle fetch errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`Market data stored, but source status update failed: ${statusError.message}`);
    sourceStatusWritten = true;

    return jsonResponse({
      ok: true,
      action,
      status: finalStatus,
      exchange: "binance",
      quote_asset: QUOTE_ASSET,
      selected_markets: ranked.length,
      tickers_upserted: tickerRows.length,
      candles_upserted: candleRows.length,
      candle_limit_per_market: candleLimit,
      candle_timeframe: "1m",
      candle_errors: candleErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      note: "Market data has been saved to Supabase. This is not a tick-by-tick archive and covers only the selected top USDT spot pairs.",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!sourceStatusWritten) {
      try {
        const { error: statusUpdateError } = await db.from("data_source_status").upsert({
          source_code: SOURCE_CODE,
          source_name: SOURCE_NAME,
          status: "down",
          last_error_at: new Date().toISOString(),
          last_error: message.slice(0, 1000),
          details: { action, started_at: startedAt },
          updated_at: new Date().toISOString(),
        }, { onConflict: "source_code" });
        if (statusUpdateError) {
          console.warn("Could not persist source failure status:", statusUpdateError.message);
        }
      } catch (statusWriteError) {
        console.warn("Could not persist source failure status:", statusWriteError instanceof Error ? statusWriteError.message : String(statusWriteError));
      }
    }
    return jsonResponse({ ok: false, action, error: message }, 500);
  }
});
