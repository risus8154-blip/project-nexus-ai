// PROJECT NEXUS AI — Crypto.com Exchange Spot public market-data ingestion
// Deploy as a separate Supabase Edge Function: nexus-cryptocom-ingest
// Public market data only. This function never accesses user accounts or places orders.
//
// Actions:
//   bootstrap: choose up to 15 active Crypto.com USD/USDT/USDC spot pairs by
//              24h USD notional, store tickers, best-effort depth-10 books,
//              and up to 200 recent 1m candles per selected market.
//   collect:   refresh the same selected market set, ticker snapshots,
//              best-effort depth-10 order books, and latest 3 one-minute candles.
//
// Official public endpoints (GET):
//   /public/get-instruments
//   /public/get-tickers
//   /public/get-book?instrument_name=BTC_USDT&depth=10
//   /public/get-candlestick?instrument_name=BTC_USDT&timeframe=1m&count=200
// Public endpoints do not require Crypto.com API credentials.

import { createClient } from "npm:@supabase/supabase-js@2";

const CRYPTOCOM_BASE = (Deno.env.get("CRYPTOCOM_REST_BASE") || "https://api.crypto.com/exchange/v1").replace(/\/$/, "");
const EXCHANGE_CODE = "crypto_com_exchange";
const EXCHANGE_NAME = "Crypto.com Exchange";
const SOURCE_CODE = "crypto_com_spot_market";
const SOURCE_NAME = "Crypto.com Exchange Spot Market Data";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const COLLECT_CANDLE_LIMIT = 3;
const CANDLE_SECONDS = 60;
const ORDERBOOK_DEPTH = 10;
const API_CONCURRENCY = 4;
const QUOTE_CURRENCIES = new Set(["USD", "USDT", "USDC"]);
const STABLE_BASES = new Set(["USD", "USDT", "USDC", "DAI", "USDE", "FDUSD", "TUSD", "PYUSD", "BUSD"]);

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
      // Use legacy fallback below.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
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
function isoFromMs(value: unknown): string | null {
  const n = num(value);
  return n !== null && n > 0 ? new Date(n).toISOString() : null;
}
function decimalPlaces(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const text = String(value);
  if (!text.includes(".")) return 0;
  return text.split(".")[1].replace(/0+$/, "").length;
}
function assetDisplayName(symbol: string): string {
  const names: Record<string, string> = {
    USD: "US Dollar",
    USDT: "Tether USD",
    USDC: "USD Coin",
  };
  return names[symbol] ?? symbol;
}
function changeToPercent(value: unknown): number | null {
  const n = num(value);
  if (n === null) return null;
  // Crypto.com ticker `c` is a decimal 24h change ratio (e.g. -0.0045 = -0.45%).
  return Math.abs(n) <= 1 ? n * 100 : n;
}
function quoteVolumeForMarket(quote: string, baseVolume: number, lastPrice: number, usdVolume: number | null): { value: number; isEstimated: boolean } {
  if (quote === "USD" && usdVolume !== null) return { value: usdVolume, isEstimated: false };
  // Crypto.com `vv` is USD notional. For USDT/USDC quoted pairs, store quote-currency
  // notional estimated as base volume × last price (do not label USD `vv` as USDT/USDC).
  return { value: baseVolume * lastPrice, isEstimated: true };
}

async function fetchCryptoComJson(path: string, query: Record<string, string> = {}): Promise<any> {
  const url = new URL(`${CRYPTOCOM_BASE}${path}`);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);

  const response = await fetch(url.toString(), {
    method: "GET",
    headers: {
      "Accept": "application/json",
      "User-Agent": "PROJECT-NEXUS-AI/1.0 public-market-data",
    },
    signal: AbortSignal.timeout(15_000),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`Crypto.com HTTP ${response.status}: ${text.slice(0, 400)}`);

  let payload: any;
  try {
    payload = JSON.parse(text);
  } catch {
    throw new Error(`Crypto.com returned invalid JSON for ${path}.`);
  }
  if (Number(payload?.code) !== 0) {
    throw new Error(`Crypto.com ${path} code ${String(payload?.code)}: ${String(payload?.message ?? "unknown API error")}`);
  }
  return payload;
}

async function mapWithConcurrency<T, R>(items: T[], concurrency: number, worker: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const index = nextIndex++;
      if (index >= items.length) return;
      results[index] = await worker(items[index], index);
    }
  });
  await Promise.all(runners);
  return results;
}

function normalizeBook(raw: any): { bids: any[]; asks: any[]; bestBid: number | null; bestAsk: number | null } {
  const source = Array.isArray(raw?.result?.data)
    ? raw.result.data[0]
    : (raw?.result?.data ?? raw?.result ?? raw);
  const parseLevels = (levels: any): any[] => {
    if (!Array.isArray(levels)) return [];
    return levels.map((level: any) => {
      if (Array.isArray(level)) {
        return { price: num(level[0]), size: nonNegative(level[1]), orders: num(level[2]) };
      }
      return { price: num(level?.price ?? level?.p), size: nonNegative(level?.quantity ?? level?.qty ?? level?.q), orders: num(level?.num_orders ?? level?.n) };
    }).filter((x: any) => x.price !== null && x.size !== null);
  };
  const bids = parseLevels(source?.bids);
  const asks = parseLevels(source?.asks);
  const bestBid = bids.length ? Math.max(...bids.map((x: any) => x.price)) : null;
  const bestAsk = asks.length ? Math.min(...asks.map((x: any) => x.price)) : null;
  return { bids, asks, bestBid, bestAsk };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "POST required." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseSecret = getSupabaseSecret();
  if (!supabaseUrl || !supabaseSecret) {
    return jsonResponse({ ok: false, error: "Supabase server environment is missing SUPABASE_URL or a Secret API key." }, 500);
  }

  // Verify JWT may be OFF only because this handler validates the Supabase Secret API key.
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
    // Instruments and tickers are batch endpoints. Crypto.com documents public
    // GET access and recommends WebSockets for lower-latency continuous feeds.
    const [instrumentPayload, tickerPayload] = await Promise.all([
      fetchCryptoComJson("/public/get-instruments"),
      fetchCryptoComJson("/public/get-tickers"),
    ]);
    const instruments = instrumentPayload?.result?.data;
    const allTickers = tickerPayload?.result?.data;
    if (!Array.isArray(instruments) || !instruments.length) throw new Error("Crypto.com get-instruments returned no instrument rows.");
    if (!Array.isArray(allTickers) || !allTickers.length) throw new Error("Crypto.com get-tickers returned no ticker rows.");

    const tickerBySymbol = new Map<string, any>(allTickers.map((row: any) => [String(row?.i ?? "").toUpperCase(), row]));
    const candidates = instruments
      .filter((row: any) => {
        const symbol = String(row?.symbol ?? "").toUpperCase();
        const base = String(row?.base_ccy ?? "").toUpperCase();
        const quote = String(row?.quote_ccy ?? "").toUpperCase();
        return row?.inst_type === "CCY_PAIR"
          && row?.tradable === true
          && row?.product_type === "DIGITAL_CURRENCIES"
          && QUOTE_CURRENCIES.has(quote)
          && base.length > 0
          && !STABLE_BASES.has(base)
          && symbol === `${base}_${quote}`;
      })
      .map((instrument: any) => {
        const symbol = String(instrument.symbol).toUpperCase();
        const ticker = tickerBySymbol.get(symbol);
        const last = positive(ticker?.a);
        const baseVolume = nonNegative(ticker?.v);
        const usdVolume = nonNegative(ticker?.vv);
        const quote = String(instrument.quote_ccy).toUpperCase();
        const quoteVolume = last !== null && baseVolume !== null
          ? quoteVolumeForMarket(quote, baseVolume, last, usdVolume)
          : null;
        return { instrument, symbol, ticker, last, baseVolume, usdVolume, quoteVolume };
      })
      .filter((item: any) => item.ticker && item.last !== null && item.baseVolume !== null && item.quoteVolume !== null)
      .sort((a: any, b: any) => (b.usdVolume ?? b.quoteVolume.value) - (a.usdVolume ?? a.quoteVolume.value))
      .slice(0, MAX_MARKETS);

    if (!candidates.length) {
      throw new Error("No eligible Crypto.com CCY_PAIR digital-currency spot instruments with USD/USDT/USDC quotes and valid tickers were returned.");
    }

    const { data: exchange, error: exchangeError } = await db.from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://crypto.com/exchange",
        supports_spot: true,
        supports_derivatives: true,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) {
      throw new Error(`Could not upsert Crypto.com exchange: ${exchangeError?.message ?? "missing id"}`);
    }

    const assetNames = new Map<string, string>();
    for (const item of candidates) {
      assetNames.set(String(item.instrument.base_ccy).toUpperCase(), String(item.instrument.base_ccy).toUpperCase());
      const quote = String(item.instrument.quote_ccy).toUpperCase();
      assetNames.set(quote, assetDisplayName(quote));
    }
    const assetSymbols = Array.from(assetNames.keys());

    const { data: existingAssets, error: existingAssetsError } = await db.from("assets")
      .select("id,symbol,network")
      .eq("network", "native")
      .in("symbol", assetSymbols);
    if (existingAssetsError) throw new Error(`Could not read Crypto.com assets: ${existingAssetsError.message}`);

    const existingSymbols = new Set((existingAssets ?? []).map((row: any) => String(row.symbol).toUpperCase()));
    const stableSymbols = new Set(["USDT", "USDC", "DAI", "USDE", "FDUSD", "TUSD", "PYUSD", "BUSD"]);
    const missingAssets = assetSymbols.filter((symbol) => !existingSymbols.has(symbol)).map((symbol) => ({
      symbol,
      name: assetNames.get(symbol) ?? symbol,
      network: "native",
      is_stablecoin: stableSymbols.has(symbol),
      is_enabled: true,
    }));
    if (missingAssets.length) {
      const { error } = await db.from("assets").insert(missingAssets);
      if (error) throw new Error(`Could not create Crypto.com assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db.from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", assetSymbols);
    if (assetMapError) throw new Error(`Could not load Crypto.com asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [String(row.symbol).toUpperCase(), row.id]));

    const marketRows = candidates.map((item: any) => {
      const base = String(item.instrument.base_ccy).toUpperCase();
      const quote = String(item.instrument.quote_ccy).toUpperCase();
      const baseId = assetIdBySymbol.get(base);
      const quoteId = assetIdBySymbol.get(quote);
      if (!baseId || !quoteId) throw new Error(`Missing Crypto.com asset mapping for ${item.symbol}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: quoteId,
        market_symbol: item.symbol,
        market_type: "spot",
        is_active: true,
        price_precision: num(item.instrument.quote_decimals) ?? decimalPlaces(item.instrument.price_tick_size),
        quantity_precision: num(item.instrument.quantity_decimals) ?? decimalPlaces(item.instrument.qty_tick_size),
        min_quantity: null,
        min_notional: null,
      };
    });

    const { data: markets, error: marketError } = await db.from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketError || !markets) {
      throw new Error(`Could not upsert Crypto.com markets: ${marketError?.message ?? "no rows returned"}`);
    }
    const marketIdBySymbol = new Map<string, string>(markets.map((row: any) => [String(row.market_symbol).toUpperCase(), row.id]));

    const marketErrors: Array<{ symbol: string; stage: string; error: string }> = [];
    const selectedTickers: any[] = [];
    const candleRows: any[] = [];
    const orderbookRows: any[] = [];
    const serverNow = Date.now();
    const nowIso = new Date(serverNow).toISOString();

    for (const item of candidates) {
      const ticker = item.ticker;
      const marketId = marketIdBySymbol.get(item.symbol);
      if (!marketId) {
        marketErrors.push({ symbol: item.symbol, stage: "database", error: "Market ID missing after upsert." });
        continue;
      }
      const last = positive(ticker?.a);
      const baseVolume = nonNegative(ticker?.v);
      if (last === null || baseVolume === null) {
        marketErrors.push({ symbol: item.symbol, stage: "ticker", error: "Ticker is missing a valid last price or base volume." });
        continue;
      }
      const quote = String(item.instrument.quote_ccy).toUpperCase();
      const usdVolume = nonNegative(ticker?.vv);
      const quoteVolume = quoteVolumeForMarket(quote, baseVolume, last, usdVolume);
      const eventTime = isoFromMs(ticker?.t) ?? nowIso;
      const changePct = changeToPercent(ticker?.c);
      selectedTickers.push({
        marketId,
        symbol: item.symbol,
        last,
        bid: positive(ticker?.b),
        ask: positive(ticker?.k),
        baseVolume,
        quoteVolume: quoteVolume.value,
        quoteVolumeEstimated: quoteVolume.isEstimated,
        changePct,
        high: positive(ticker?.h),
        low: positive(ticker?.l),
        eventTime,
      });
    }

    // Historical candles are imported on bootstrap; latest 3 candles are refreshed on each collect.
    const candleResults = await mapWithConcurrency(selectedTickers, API_CONCURRENCY, async (item) => {
      try {
        const count = action === "bootstrap" ? BOOTSTRAP_CANDLE_LIMIT : COLLECT_CANDLE_LIMIT;
        const response = await fetchCryptoComJson("/public/get-candlestick", {
          instrument_name: item.symbol,
          timeframe: "1m",
          count: String(count),
        });
        const rows = response?.result?.data;
        if (!Array.isArray(rows)) throw new Error("Candlestick endpoint did not return result.data array.");
        const mapped: any[] = [];
        for (const candle of rows) {
          const open = positive(candle?.o);
          const high = positive(candle?.h);
          const low = positive(candle?.l);
          const close = positive(candle?.c);
          const volume = nonNegative(candle?.v);
          const timestamp = num(candle?.t);
          if (open === null || high === null || low === null || close === null || volume === null || timestamp === null) continue;
          const openTime = new Date(timestamp).toISOString();
          const closeTime = new Date(timestamp + CANDLE_SECONDS * 1000 - 1).toISOString();
          mapped.push({
            market_id: item.marketId,
            timeframe: "1m",
            open_time: openTime,
            close_time: closeTime,
            open: String(open),
            high: String(high),
            low: String(low),
            close: String(close),
            volume: String(volume),
            // Crypto.com candle API supplies base volume only; quote notional is estimated.
            quote_volume: String(volume * close),
            trade_count: null,
            is_final: timestamp + CANDLE_SECONDS * 1000 <= serverNow,
            source_event_time: closeTime,
          });
        }
        return { symbol: item.symbol, rows: mapped, error: null as string | null };
      } catch (error) {
        return { symbol: item.symbol, rows: [] as any[], error: error instanceof Error ? error.message : String(error) };
      }
    });
    for (const result of candleResults) {
      candleRows.push(...result.rows);
      if (result.error) marketErrors.push({ symbol: result.symbol, stage: "candles", error: result.error });
    }

    // Capture depth-10 order-book snapshots for the selected symbols.
    const bookResults = await mapWithConcurrency(selectedTickers, API_CONCURRENCY, async (item) => {
      try {
        const response = await fetchCryptoComJson("/public/get-book", {
          instrument_name: item.symbol,
          depth: String(ORDERBOOK_DEPTH),
        });
        const book = normalizeBook(response);
        if (!book.bids.length && !book.asks.length) throw new Error("Order-book response contained no bid/ask levels.");
        const snapshotTime = isoFromMs(response?.result?.t) ?? nowIso;
        return {
          symbol: item.symbol,
          row: {
            market_id: item.marketId,
            best_bid: book.bestBid === null ? null : String(book.bestBid),
            best_ask: book.bestAsk === null ? null : String(book.bestAsk),
            spread: book.bestBid !== null && book.bestAsk !== null ? String(book.bestAsk - book.bestBid) : null,
            bids: book.bids,
            asks: book.asks,
            snapshot_time: snapshotTime,
            ingested_at: nowIso,
          },
          error: null as string | null,
        };
      } catch (error) {
        return { symbol: item.symbol, row: null, error: error instanceof Error ? error.message : String(error) };
      }
    });
    for (const result of bookResults) {
      if (result.row) orderbookRows.push(result.row);
      if (result.error) marketErrors.push({ symbol: result.symbol, stage: "orderbook", error: result.error });
    }

    const tickerRows = selectedTickers.map((item) => ({
      market_id: item.marketId,
      last_price: String(item.last),
      bid_price: item.bid === null ? null : String(item.bid),
      ask_price: item.ask === null ? null : String(item.ask),
      base_volume_24h: String(item.baseVolume),
      quote_volume_24h: String(item.quoteVolume),
      change_percent_24h: item.changePct === null ? null : String(item.changePct),
      high_24h: item.high === null ? null : String(item.high),
      low_24h: item.low === null ? null : String(item.low),
      event_time: item.eventTime,
      ingested_at: nowIso,
    }));
    if (!tickerRows.length) throw new Error("Crypto.com returned no valid ticker rows for selected spot markets.");

    const { error: tickerError } = await db.from("market_tickers")
      .upsert(tickerRows, { onConflict: "market_id" });
    if (tickerError) throw new Error(`Could not upsert Crypto.com tickers: ${tickerError.message}`);

    if (candleRows.length) {
      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db.from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert Crypto.com candles: ${error.message}`);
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
      quote_currencies: Array.from(QUOTE_CURRENCIES),
      selected_markets: candidates.length,
      ticker_rows_upserted: tickerRows.length,
      candle_rows_upserted: candleRows.length,
      orderbook_snapshots_inserted: orderbookRows.length,
      candle_timeframe: "1m",
      candle_mode: action === "bootstrap"
        ? "REST bootstrap; up to 200 recent 1m candles per selected USD/USDT/USDC spot market"
        : "REST polling of latest 3 1m candles per selected market; Crypto.com WebSocket is still required for lower-latency event streaming",
      ticker_notes: {
        quote_volume: "USD-quoted pairs use exchange-reported vv; USDT/USDC quote notional is estimated as base volume × last price because vv is denominated in USD.",
        change_percent: "Ticker field c is normalized as a decimal ratio to percent (e.g. -0.0045 => -0.45%).",
      },
      candle_quote_volume_note: "Crypto.com candlestick endpoint returns base volume v; quote volume is estimated as base volume × candle close.",
      orderbook_depth: ORDERBOOK_DEPTH,
      market_errors: marketErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://exchange-developer.crypto.com/exchange/v1/docs/api/rest/public-get-instruments",
        "https://exchange-developer.crypto.com/exchange/v1/docs/api/rest/public-get-tickers",
        "https://exchange-developer.crypto.com/exchange/v1/docs/api/rest/public-get-candlestick",
        "https://exchange-developer.crypto.com/exchange/v1/docs/api/rest/public-get-book",
        "https://exchange-developer.crypto.com/exchange/v1/docs/api/websocket-single-page/",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} Crypto.com market-data warning(s); inspect details.market_errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`Crypto.com data stored, but source status update failed: ${statusError.message}`);
    statusWritten = true;

    return jsonResponse({
      ok: true,
      action,
      status: finalStatus,
      exchange: EXCHANGE_CODE,
      category: "spot",
      quote_currencies: Array.from(QUOTE_CURRENCIES),
      selected_markets: candidates.length,
      tickers_upserted: tickerRows.length,
      candles_upserted: candleRows.length,
      orderbook_snapshots_inserted: orderbookRows.length,
      candle_timeframe: "1m",
      market_errors: marketErrors,
      note: action === "bootstrap"
        ? "Crypto.com Spot tickers, depth-10 order-book snapshots and up to 200 recent 1m candles per selected market were saved."
        : "Crypto.com Spot tickers, depth-10 order-book snapshots and latest 1m candles were refreshed. WebSocket ingestion is still required for sub-second trade/order-book streaming.",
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
          details: { action, started_at: startedAt, base_url: CRYPTOCOM_BASE },
          updated_at: new Date().toISOString(),
        }, { onConflict: "source_code" });
      } catch {
        // Preserve original ingestion failure if status logging also fails.
      }
    }
    return jsonResponse({ ok: false, action, exchange: EXCHANGE_CODE, error: message }, 500);
  }
});
