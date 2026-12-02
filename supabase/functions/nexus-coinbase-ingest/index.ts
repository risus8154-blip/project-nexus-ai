// PROJECT NEXUS AI — Coinbase Exchange public Spot data ingestion
// Deploy as Supabase Edge Function: nexus-coinbase-ingest
// This function ingests public market data only. It never places orders.
// `collect` refreshes ticker/stat snapshots. `bootstrap` also imports up to
// 200 recent 1-minute candles per selected market. Coinbase recommends using
// its WebSocket feed for real-time updates instead of frequently polling candles.

import { createClient } from "npm:@supabase/supabase-js@2";

const COINBASE_BASE = "https://api.exchange.coinbase.com";
const EXCHANGE_CODE = "coinbase";
const EXCHANGE_NAME = "Coinbase Exchange";
const SOURCE_CODE = "coinbase_exchange_spot";
const SOURCE_NAME = "Coinbase Exchange Spot Market Data";
const QUOTE_CURRENCY = "USD";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const CANDLE_SECONDS = 60;
const REQUEST_GAP_MS = 420; // Conservative pacing for public REST endpoints.
const EXCLUDED_BASES = new Set(["USD", "USDC", "USDT", "EUR", "GBP", "DAI", "PYUSD"]);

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
async function fetchCoinbaseJson(url: string): Promise<any> {
  const waitMs = Math.max(0, REQUEST_GAP_MS - (Date.now() - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);
  const response = await fetch(url, {
    headers: {
      "Accept": "application/json",
      "User-Agent": "PROJECT-NEXUS-AI/1.0 market-data-collector",
    },
    signal: AbortSignal.timeout(15_000),
  });
  lastRequestAt = Date.now();
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Coinbase HTTP ${response.status}: ${text.slice(0, 350)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error("Coinbase returned invalid JSON.");
  }
}

function flattenRecords(value: any): any[] {
  if (Array.isArray(value)) return value.flatMap((item) => flattenRecords(item));
  if (value && typeof value === "object") return [value];
  return [];
}

function asIsoFromSeconds(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid Coinbase candle timestamp.");
  return new Date(n * 1000).toISOString();
}

function asIso(value: unknown): string {
  const d = new Date(String(value));
  if (!Number.isFinite(d.getTime())) throw new Error("Invalid Coinbase ticker timestamp.");
  return d.toISOString();
}

function decimalPlaces(value: unknown): number | null {
  if (typeof value !== "string" || !value.includes(".")) return 0;
  const places = value.split(".")[1]?.replace(/0+$/, "").length ?? 0;
  return Number.isFinite(places) ? places : null;
}

function positiveNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function getSpotVolume(row: any): number {
  const raw = row?.spot_volume_24hour;
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "POST required." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseSecret = getSupabaseSecret();
  if (!supabaseUrl || !supabaseSecret) {
    return jsonResponse({ ok: false, error: "Supabase server environment is missing SUPABASE_URL or a Secret API key." }, 500);
  }

  // Keep Verify JWT disabled only because this handler authenticates the
  // request itself using the Supabase Secret API key in the `apikey` header.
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
  if (action === "invalid") {
    return jsonResponse({ ok: false, error: "Use action 'bootstrap' or 'collect'." }, 400);
  }

  const startedAt = new Date().toISOString();
  let statusWritten = false;

  try {
    lastRequestAt = 0;

    // Coinbase documents these public endpoints for product catalogue and
    // 24-hour product volume. No Coinbase account or API key is needed.
    const productsRaw = await fetchCoinbaseJson(`${COINBASE_BASE}/products`);
    const volumeRaw = await fetchCoinbaseJson(`${COINBASE_BASE}/products/volume-summary`);
    if (!Array.isArray(productsRaw)) throw new Error("Unexpected Coinbase products response.");
    const volumeRows = flattenRecords(volumeRaw);
    if (!volumeRows.length) throw new Error("Coinbase volume-summary did not return product rows.");

    const productById = new Map<string, any>();
    for (const product of productsRaw) {
      if (!product || typeof product.id !== "string") continue;
      productById.set(product.id, product);
    }

    const rankedProducts = volumeRows
      .map((v: any) => {
        const product = productById.get(String(v?.id ?? ""));
        return { volumeRow: v, product, spotVolume: getSpotVolume(v) };
      })
      .filter(({ volumeRow, product, spotVolume }) => {
        if (!product || spotVolume <= 0) return false;
        if (product.status !== "online" || product.trading_disabled === true) return false;
        if (product.quote_currency !== QUOTE_CURRENCY) return false;
        if (EXCLUDED_BASES.has(String(product.base_currency ?? "").toUpperCase())) return false;
        const marketTypes = Array.isArray(volumeRow.market_types) ? volumeRow.market_types : [];
        return marketTypes.length === 0 || marketTypes.some((x: any) => String(x).toLowerCase() === "spot");
      })
      .sort((a, b) => b.spotVolume - a.spotVolume)
      .slice(0, MAX_MARKETS);

    if (!rankedProducts.length) {
      throw new Error("No eligible online Coinbase USD spot markets with 24-hour spot volume were returned.");
    }

    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://www.coinbase.com",
        supports_spot: true,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) {
      throw new Error(`Could not upsert Coinbase exchange: ${exchangeError?.message ?? "missing id"}`);
    }

    const symbols = Array.from(new Set(["USD", ...rankedProducts.map(({ product }) => String(product.base_currency).toUpperCase())]));
    const { data: existingAssets, error: existingAssetsError } = await db
      .from("assets")
      .select("id,symbol,network")
      .eq("network", "native")
      .in("symbol", symbols);
    if (existingAssetsError) throw new Error(`Could not read assets: ${existingAssetsError.message}`);

    const existingSymbols = new Set((existingAssets ?? []).map((row: any) => row.symbol));
    const stableSymbols = new Set(["USDC", "USDT", "DAI", "PYUSD"]);
    const missingAssets = symbols
      .filter((symbol) => !existingSymbols.has(symbol))
      .map((symbol) => ({
        symbol,
        name: symbol === "USD" ? "US Dollar" : symbol,
        network: "native",
        is_stablecoin: stableSymbols.has(symbol),
        is_enabled: true,
      }));
    if (missingAssets.length) {
      const { error } = await db.from("assets").insert(missingAssets);
      if (error) throw new Error(`Could not create Coinbase assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", symbols);
    if (assetMapError) throw new Error(`Could not load Coinbase asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [row.symbol, row.id]));
    if (!assetIdBySymbol.has("USD")) throw new Error("USD asset row could not be created or found.");

    const marketRows = rankedProducts.map(({ product }) => {
      const base = String(product.base_currency).toUpperCase();
      const baseId = assetIdBySymbol.get(base);
      if (!baseId) throw new Error(`Missing Coinbase base asset ${base}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get("USD"),
        market_symbol: String(product.id), // Coinbase product ID, e.g. BTC-USD
        market_type: "spot",
        is_active: true,
        price_precision: decimalPlaces(product.quote_increment),
        quantity_precision: decimalPlaces(product.base_increment),
        min_quantity: null,
        min_notional: positiveNumber(product.min_market_funds),
      };
    });

    const { data: markets, error: marketError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketError || !markets) {
      throw new Error(`Could not upsert Coinbase markets: ${marketError?.message ?? "no rows returned"}`);
    }
    const marketIdBySymbol = new Map<string, string>(markets.map((m: any) => [m.market_symbol, m.id]));

    const tickerRows: any[] = [];
    const candleRows: any[] = [];
    const marketErrors: Array<{ symbol: string; stage: string; error: string }> = [];
    const now = Date.now();

    // Deliberately keep calls serial and paced. This avoids hammering public REST endpoints.
    for (const { product } of rankedProducts) {
      const productId = String(product.id);
      const marketId = marketIdBySymbol.get(productId);
      if (!marketId) {
        marketErrors.push({ symbol: productId, stage: "database", error: "Market ID missing after upsert." });
        continue;
      }
      try {
        const ticker = await fetchCoinbaseJson(`${COINBASE_BASE}/products/${encodeURIComponent(productId)}/ticker`);
        const stats = await fetchCoinbaseJson(`${COINBASE_BASE}/products/${encodeURIComponent(productId)}/stats`);
        const lastPrice = positiveNumber(ticker?.price);
        if (!lastPrice) throw new Error("Ticker did not contain a positive last price.");

        const baseVolume = positiveNumber(stats?.volume) ?? positiveNumber(ticker?.volume) ?? 0;
        const openPrice = positiveNumber(stats?.open);
        const changePct = openPrice ? ((lastPrice - openPrice) / openPrice) * 100 : null;
        const tickerTime = ticker?.time ? asIso(ticker.time) : new Date().toISOString();

        tickerRows.push({
          market_id: marketId,
          last_price: String(lastPrice),
          bid_price: positiveNumber(ticker?.bid) ? String(ticker.bid) : null,
          ask_price: positiveNumber(ticker?.ask) ? String(ticker.ask) : null,
          base_volume_24h: String(baseVolume),
          // Approximate quote notional = 24h base volume × last price; not an exchange-reported quote-volume field.
          quote_volume_24h: String(baseVolume * lastPrice),
          change_percent_24h: changePct === null ? null : String(changePct),
          high_24h: positiveNumber(stats?.high) ? String(stats.high) : null,
          low_24h: positiveNumber(stats?.low) ? String(stats.low) : null,
          event_time: tickerTime,
          ingested_at: new Date().toISOString(),
        });

        // Bootstrap historical candles once. Frequent REST candle polling is
        // intentionally avoided; a WebSocket candle builder is a later module.
        if (action === "bootstrap") {
          const endSeconds = Math.floor(Date.now() / 1000);
          const startSeconds = endSeconds - BOOTSTRAP_CANDLE_LIMIT * CANDLE_SECONDS;
          const qs = new URLSearchParams({
            granularity: String(CANDLE_SECONDS),
            start: new Date(startSeconds * 1000).toISOString(),
            end: new Date(endSeconds * 1000).toISOString(),
          });
          const rawCandles = await fetchCoinbaseJson(
            `${COINBASE_BASE}/products/${encodeURIComponent(productId)}/candles?${qs.toString()}`,
          );
          if (!Array.isArray(rawCandles)) throw new Error("Unexpected Coinbase candle response.");
          for (const candle of rawCandles) {
            if (!Array.isArray(candle) || candle.length < 6) continue;
            const [time, low, high, open, close, volume] = candle;
            const openTime = asIsoFromSeconds(time);
            const closeTime = new Date(Number(time) * 1000 + CANDLE_SECONDS * 1000 - 1).toISOString();
            const v = Number(volume);
            const c = Number(close);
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
              // Estimated quote volume; Coinbase candle endpoint returns base volume only.
              quote_volume: String(Number.isFinite(v * c) ? v * c : 0),
              trade_count: null,
              is_final: Number(time) * 1000 + CANDLE_SECONDS * 1000 <= now,
              source_event_time: closeTime,
            });
          }
        }
      } catch (error) {
        marketErrors.push({
          symbol: productId,
          stage: action === "bootstrap" ? "ticker_stats_candles" : "ticker_stats",
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }

    if (!tickerRows.length) throw new Error("Coinbase returned no valid ticker rows. Check public API availability and product data.");

    const { error: tickerUpsertError } = await db
      .from("market_tickers")
      .upsert(tickerRows, { onConflict: "market_id" });
    if (tickerUpsertError) throw new Error(`Could not upsert Coinbase tickers: ${tickerUpsertError.message}`);

    if (candleRows.length) {
      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db
          .from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert Coinbase candle batch: ${error.message}`);
      }
    }

    const finishedAt = new Date().toISOString();
    const finalStatus = marketErrors.length ? "degraded" : "healthy";
    const details = {
      action,
      quote_currency: QUOTE_CURRENCY,
      selected_markets: rankedProducts.length,
      ticker_rows_upserted: tickerRows.length,
      candle_rows_upserted: candleRows.length,
      candle_timeframe: action === "bootstrap" ? "1m" : null,
      candle_mode: action === "bootstrap" ? "one-time REST bootstrap" : "not polled during collect; use WebSocket ingestion for live candles",
      quote_volume_note: "market_tickers.quote_volume_24h is estimated from base volume × last price; Coinbase ticker/stats volume is in base units.",
      candle_quote_volume_note: "market_candles.quote_volume is estimated from base volume × candle close; Coinbase candle endpoint supplies base volume.",
      market_errors: marketErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-all-known-trading-pairs",
        "https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-all-product-volume",
        "https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-ticker",
        "https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-stats",
        "https://docs.cdp.coinbase.com/api-reference/exchange-api/rest-api/products/get-product-candles",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} Coinbase market(s) had partial errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`Coinbase data stored, but source status update failed: ${statusError.message}`);
    statusWritten = true;

    return jsonResponse({
      ok: true,
      action,
      status: finalStatus,
      exchange: EXCHANGE_CODE,
      quote_currency: QUOTE_CURRENCY,
      selected_markets: rankedProducts.length,
      tickers_upserted: tickerRows.length,
      candles_upserted: candleRows.length,
      candle_timeframe: action === "bootstrap" ? "1m" : null,
      market_errors: marketErrors,
      note: action === "bootstrap"
        ? "Coinbase USD Spot tickers/stats and up to 200 recent 1m candles per selected market were saved. Candle quote volume is estimated."
        : "Coinbase USD Spot ticker/stat snapshots were refreshed. Historical candles are not polled on each collect; use the Coinbase WebSocket feed for ongoing candle construction.",
      started_at: startedAt,
      finished_at: finishedAt,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!statusWritten) {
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
