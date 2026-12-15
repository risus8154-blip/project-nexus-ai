// PROJECT NEXUS AI — Kraken Spot public market-data ingestion
// Deploy as a separate Supabase Edge Function: nexus-kraken-ingest
// Public data only. This function NEVER places orders or accesses user accounts.
// bootstrap: up to 15 liquid USD spot markets, ticker snapshots and up to 200 recent 1m candles each.
// collect: refreshes tickers/statistics only. Continuous candles should later use Kraken WebSocket.

import { createClient } from "npm:@supabase/supabase-js@2";

const KRAKEN_BASE = "https://api.kraken.com/0/public";
const EXCHANGE_CODE = "kraken";
const EXCHANGE_NAME = "Kraken";
const SOURCE_CODE = "kraken_spot_market";
const SOURCE_NAME = "Kraken Spot Market Data";
const QUOTE_CURRENCY = "USD";
const MAX_MARKETS = 15;
const BOOTSTRAP_CANDLE_LIMIT = 200;
const CANDLE_SECONDS = 60;
const REQUEST_GAP_MS = 350;
const EXCLUDED_BASES = new Set(["USD", "USDC", "USDT", "DAI", "PYUSD", "USDE"]);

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
async function fetchKrakenJson(url: string): Promise<any> {
  const waitMs = Math.max(0, REQUEST_GAP_MS - (Date.now() - lastRequestAt));
  if (waitMs > 0) await sleep(waitMs);
  const response = await fetch(url, {
    headers: { "Accept": "application/json", "User-Agent": "PROJECT-NEXUS-AI/1.0 market-data-collector" },
    signal: AbortSignal.timeout(20_000),
  });
  lastRequestAt = Date.now();
  const text = await response.text();
  if (!response.ok) throw new Error(`Kraken HTTP ${response.status}: ${text.slice(0, 350)}`);
  let parsed: any;
  try { parsed = JSON.parse(text); } catch { throw new Error("Kraken returned invalid JSON."); }
  if (Array.isArray(parsed?.error) && parsed.error.length) {
    throw new Error(`Kraken API error: ${parsed.error.join("; ")}`);
  }
  if (!parsed?.result || typeof parsed.result !== "object") throw new Error("Kraken response did not contain a result object.");
  return parsed.result;
}

function num(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}
function positive(value: unknown): number | null {
  const n = num(value);
  return n !== null && n > 0 ? n : null;
}
function isoSeconds(value: unknown): string {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new Error("Invalid Kraken candle timestamp.");
  return new Date(n * 1000).toISOString();
}
function normalizeAssetSymbol(raw: unknown): string {
  const value = String(raw ?? "").toUpperCase().trim();
  // wsname is Kraken's human-readable display pair. Only normalize known
  // display aliases; do not strip a leading X from symbols such as XRP/XLM/XTZ.
  const aliases: Record<string, string> = {
    XBT: "BTC", XXBT: "BTC", XBTC: "BTC",
    XDG: "DOGE", XXDG: "DOGE",
    USD: "USD", ZUSD: "USD",
    EUR: "EUR", ZEUR: "EUR",
    GBP: "GBP", ZGBP: "GBP",
    JPY: "JPY", ZJPY: "JPY",
    CAD: "CAD", ZCAD: "CAD",
    AUD: "AUD", ZAUD: "AUD",
  };
  return aliases[value] ?? value;
}
function precision(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 18 ? n : null;
}
function splitWsName(wsname: unknown): { base: string; quote: string } | null {
  if (typeof wsname !== "string" || !wsname.includes("/")) return null;
  const [base, quote] = wsname.split("/");
  if (!base || !quote) return null;
  return { base: normalizeAssetSymbol(base), quote: normalizeAssetSymbol(quote) };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "POST required." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseSecret = getSupabaseSecret();
  if (!supabaseUrl || !supabaseSecret) {
    return jsonResponse({ ok: false, error: "Supabase server environment is missing SUPABASE_URL or a Secret API key." }, 500);
  }

  // Deploy with Verify JWT disabled only because this handler validates the Secret API key itself.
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

    // AssetPairs provides REST pair identifiers, human-readable wsname, pair/lot precision and minimum order.
    const [assetPairs, allTickers] = await Promise.all([
      fetchKrakenJson(`${KRAKEN_BASE}/AssetPairs`),
      fetchKrakenJson(`${KRAKEN_BASE}/Ticker`),
    ]);

    const pairCandidates = Object.entries(assetPairs)
      .map(([pairKey, raw]: [string, any]) => {
        const symbols = splitWsName(raw?.wsname);
        if (!symbols || symbols.quote !== QUOTE_CURRENCY) return null;
        if (!raw?.altname || !raw?.wsname) return null;
        if (raw?.status && raw.status !== "online") return null;
        if (EXCLUDED_BASES.has(symbols.base)) return null;
        const ticker = allTickers[pairKey];
        if (!ticker) return null;
        const last = positive(ticker?.c?.[0]);
        const volume24h = positive(ticker?.v?.[1]);
        const vwap24h = positive(ticker?.p?.[1]);
        if (!last || !volume24h) return null;
        // Quote volume is estimated from base volume × 24h VWAP where available.
        const quoteVolumeEstimate = volume24h * (vwap24h ?? last);
        return { pairKey, pair: raw, base: symbols.base, quote: symbols.quote, ticker, last, volume24h, vwap24h, quoteVolumeEstimate };
      })
      .filter((x: any) => x !== null)
      .sort((a: any, b: any) => b.quoteVolumeEstimate - a.quoteVolumeEstimate)
      .slice(0, MAX_MARKETS) as any[];

    if (!pairCandidates.length) throw new Error("No eligible online Kraken USD spot markets with ticker data were returned.");

    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .upsert({
        code: EXCHANGE_CODE,
        name: EXCHANGE_NAME,
        website_url: "https://www.kraken.com",
        supports_spot: true,
        supports_derivatives: false,
        is_enabled: true,
      }, { onConflict: "code" })
      .select("id")
      .single();
    if (exchangeError || !exchange?.id) throw new Error(`Could not upsert Kraken exchange: ${exchangeError?.message ?? "missing id"}`);

    const symbols = Array.from(new Set([QUOTE_CURRENCY, ...pairCandidates.map((p) => p.base)]));
    const { data: existingAssets, error: existingAssetsError } = await db
      .from("assets")
      .select("id,symbol,network")
      .eq("network", "native")
      .in("symbol", symbols);
    if (existingAssetsError) throw new Error(`Could not read assets: ${existingAssetsError.message}`);

    const existingSymbols = new Set((existingAssets ?? []).map((row: any) => row.symbol));
    const stableSymbols = new Set(["USDC", "USDT", "DAI", "PYUSD", "USDE"]);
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
      const { error } = await db.from("assets").upsert(missingAssets, { onConflict: "symbol,network", ignoreDuplicates: true });
      if (error) throw new Error(`Could not create Kraken assets: ${error.message}`);
    }

    const { data: allAssets, error: assetMapError } = await db
      .from("assets")
      .select("id,symbol")
      .eq("network", "native")
      .in("symbol", symbols);
    if (assetMapError) throw new Error(`Could not load Kraken asset IDs: ${assetMapError.message}`);
    const assetIdBySymbol = new Map<string, string>((allAssets ?? []).map((row: any) => [row.symbol, row.id]));
    if (!assetIdBySymbol.has(QUOTE_CURRENCY)) throw new Error("USD asset row could not be created or found.");

    const marketRows = pairCandidates.map((item) => {
      const baseId = assetIdBySymbol.get(item.base);
      if (!baseId) throw new Error(`Missing Kraken base asset ${item.base}.`);
      return {
        exchange_id: exchange.id,
        base_asset_id: baseId,
        quote_asset_id: assetIdBySymbol.get(QUOTE_CURRENCY),
        market_symbol: String(item.pair.wsname), // e.g. XBT/USD. REST pair key is retained in details below.
        market_type: "spot",
        is_active: true,
        price_precision: precision(item.pair.pair_decimals),
        quantity_precision: precision(item.pair.lot_decimals),
        min_quantity: positive(item.pair.ordermin) ? String(item.pair.ordermin) : null,
        min_notional: null,
      };
    });

    const { data: markets, error: marketsError } = await db
      .from("exchange_markets")
      .upsert(marketRows, { onConflict: "exchange_id,market_symbol,market_type" })
      .select("id,market_symbol");
    if (marketsError || !markets) throw new Error(`Could not upsert Kraken markets: ${marketsError?.message ?? "no rows returned"}`);

    const marketIdBySymbol = new Map<string, string>(markets.map((m: any) => [m.market_symbol, m.id]));
    const nowIso = new Date().toISOString();
    const tickerRows = pairCandidates.map((item) => {
      const marketId = marketIdBySymbol.get(String(item.pair.wsname));
      if (!marketId) throw new Error(`Missing database market ID for ${item.pair.wsname}.`);
      const open24h = positive(item.ticker?.o);
      const changePct = open24h ? ((item.last - open24h) / open24h) * 100 : null;
      return {
        market_id: marketId,
        last_price: String(item.last),
        bid_price: positive(item.ticker?.b?.[0]) ? String(item.ticker.b[0]) : null,
        ask_price: positive(item.ticker?.a?.[0]) ? String(item.ticker.a[0]) : null,
        base_volume_24h: String(item.volume24h),
        quote_volume_24h: String(item.quoteVolumeEstimate),
        change_percent_24h: changePct === null ? null : String(changePct),
        high_24h: positive(item.ticker?.h?.[1]) ? String(item.ticker.h[1]) : null,
        low_24h: positive(item.ticker?.l?.[1]) ? String(item.ticker.l[1]) : null,
        event_time: nowIso, // Kraken public REST ticker response has no exchange event timestamp.
        ingested_at: nowIso,
      };
    });

    const { error: tickerError } = await db
      .from("market_tickers")
      .upsert(tickerRows, { onConflict: "market_id" });
    if (tickerError) throw new Error(`Could not upsert Kraken tickers: ${tickerError.message}`);

    const candleRows: any[] = [];
    const marketErrors: Array<{ symbol: string; stage: string; error: string }> = [];
    if (action === "bootstrap") {
      // One OHLC request per selected pair; pace calls and keep latest 200 rows.
      for (const item of pairCandidates) {
        try {
          const qs = new URLSearchParams({ pair: String(item.pair.altname), interval: "1" });
          const ohlc = await fetchKrakenJson(`${KRAKEN_BASE}/OHLC?${qs.toString()}`);
          const resultKey = Object.keys(ohlc).find((key) => key !== "last");
          const rows = resultKey ? ohlc[resultKey] : null;
          if (!Array.isArray(rows)) throw new Error("Kraken OHLC response did not contain candle rows.");
          const marketId = marketIdBySymbol.get(String(item.pair.wsname));
          if (!marketId) throw new Error("Database market ID missing.");
          const latest = rows.slice(-BOOTSTRAP_CANDLE_LIMIT);
          for (const candle of latest) {
            if (!Array.isArray(candle) || candle.length < 8) continue;
            const [time, open, high, low, close, vwap, volume, count] = candle;
            const openTime = isoSeconds(time);
            const openMs = Number(time) * 1000;
            const closeTime = new Date(openMs + CANDLE_SECONDS * 1000 - 1).toISOString();
            const v = Math.max(0, num(volume) ?? 0);
            const vw = positive(vwap) ?? positive(close) ?? 0;
            candleRows.push({
              market_id: marketId,
              timeframe: "1m",
              open_time: openTime,
              close_time: closeTime,
              open: String(open),
              high: String(high),
              low: String(low),
              close: String(close),
              volume: String(v),
              quote_volume: String(v * vw),
              trade_count: Number.isFinite(Number(count)) && Number(count) >= 0 ? Math.trunc(Number(count)) : null,
              is_final: openMs + CANDLE_SECONDS * 1000 <= Date.now(),
              source_event_time: closeTime,
            });
          }
        } catch (error) {
          marketErrors.push({ symbol: String(item.pair.wsname), stage: "ohlc_bootstrap", error: error instanceof Error ? error.message : String(error) });
        }
      }

      for (let i = 0; i < candleRows.length; i += 500) {
        const { error } = await db.from("market_candles")
          .upsert(candleRows.slice(i, i + 500), { onConflict: "market_id,timeframe,open_time" });
        if (error) throw new Error(`Could not upsert Kraken candle batch: ${error.message}`);
      }
    }

    const finishedAt = new Date().toISOString();
    const finalStatus = marketErrors.length ? "degraded" : "healthy";
    const details = {
      action,
      quote_currency: QUOTE_CURRENCY,
      selected_markets: pairCandidates.length,
      ticker_rows_upserted: tickerRows.length,
      candle_rows_upserted: candleRows.length,
      candle_timeframe: action === "bootstrap" ? "1m" : null,
      candle_mode: action === "bootstrap" ? "one-time REST bootstrap; max 200 stored per selected market" : "ticker collection only; use Kraken WebSocket for continuous candles",
      quote_volume_note: "Estimated as 24h base volume × 24h VWAP (or last price fallback); not an exchange-reported quote notional.",
      symbol_mapping_note: "Kraken XBT is normalized to BTC and XDG to DOGE in the shared assets table; exchange market_symbol preserves Kraken wsname.",
      market_errors: marketErrors,
      started_at: startedAt,
      finished_at: finishedAt,
      api_docs: [
        "https://docs.kraken.com/api/docs/rest-api/get-tradable-asset-pairs",
        "https://docs.kraken.com/api/docs/rest-api/get-ticker-information",
        "https://docs.kraken.com/api/docs/rest-api/get-ohlc-data",
      ],
    };

    const { error: statusError } = await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: finalStatus,
      last_success_at: finishedAt,
      last_error_at: marketErrors.length ? finishedAt : null,
      last_error: marketErrors.length ? `${marketErrors.length} Kraken market(s) had partial OHLC errors.` : null,
      details,
      updated_at: finishedAt,
    }, { onConflict: "source_code" });
    if (statusError) throw new Error(`Kraken data stored, but source status update failed: ${statusError.message}`);
    statusWritten = true;

    return jsonResponse({
      ok: true,
      action,
      status: finalStatus,
      exchange: EXCHANGE_CODE,
      quote_currency: QUOTE_CURRENCY,
      selected_markets: pairCandidates.length,
      tickers_upserted: tickerRows.length,
      candles_upserted: candleRows.length,
      candle_timeframe: action === "bootstrap" ? "1m" : null,
      market_errors: marketErrors,
      note: action === "bootstrap"
        ? "Kraken USD Spot tickers and up to 200 recent 1m candles per selected market were saved. Quote volume is estimated from base volume × 24h VWAP."
        : "Kraken USD Spot ticker snapshots were refreshed. Continuous live candles require a Kraken WebSocket ingestion worker.",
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
    return jsonResponse({ ok: false, action, exchange: EXCHANGE_CODE, error: message }, 500);
  }
});
