// PROJECT NEXUS AI — Binance aggregate-trade sampler (REST, not a continuous WS feed)
// Deploy as Supabase Edge Function: nexus-binance-trades
// Gateway JWT verification should be OFF because this handler validates the
// Supabase Secret API key received in the `apikey` header.
// NEVER put a Supabase secret/service-role key in browser code or GitHub.

import { createClient } from "npm:@supabase/supabase-js@2";

const BINANCE_BASE = "https://data-api.binance.vision";
const EXCHANGE_CODE = "binance";
const SOURCE_CODE = "binance_spot_aggtrades_rest_sampled";
const SOURCE_NAME = "Binance Spot Aggregate Trades (REST sampled)";
const COLLECTOR_CODE = "binance_aggtrades_rest_sampled_v1";
const SAMPLE_MARKETS = 5;
const SAMPLE_TRADES_PER_MARKET = 10;
const REQUEST_TIMEOUT_MS = 12_000;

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
      // Try legacy fallback below.
    }
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
}

function positiveDecimal(value: unknown, label: string): string {
  const text = String(value ?? "");
  const n = Number(text);
  if (!text || !Number.isFinite(n) || n <= 0) {
    throw new Error(`Invalid ${label} in Binance aggregate trade.`);
  }
  return text;
}

// Multiply ordinary non-exponent decimal strings without introducing JS float
// rounding in the quote-quantity field stored in PostgreSQL numeric.
function multiplyDecimals(a: string, b: string): string {
  const parse = (input: string) => {
    const [wholeRaw, fractionRaw = ""] = input.split(".");
    const whole = wholeRaw || "0";
    const fraction = fractionRaw.replace(/\D/g, "");
    const digits = `${whole.replace(/^0+(?=\d)/, "")}${fraction}` || "0";
    return { units: BigInt(digits), scale: fraction.length };
  };
  const left = parse(a);
  const right = parse(b);
  const product = (left.units * right.units).toString();
  const scale = left.scale + right.scale;
  if (scale === 0) return product;
  const padded = product.padStart(scale + 1, "0");
  const splitAt = padded.length - scale;
  const whole = padded.slice(0, splitAt);
  const fraction = padded.slice(splitAt).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

async function fetchAggTrades(symbol: string): Promise<any[]> {
  const url = new URL(`${BINANCE_BASE}/api/v3/aggTrades`);
  url.searchParams.set("symbol", symbol);
  url.searchParams.set("limit", String(SAMPLE_TRADES_PER_MARKET));

  const response = await fetch(url.toString(), {
    headers: { "Accept": "application/json", "User-Agent": "PROJECT-NEXUS-AI/1.0" },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Binance aggTrades ${symbol} HTTP ${response.status}: ${text.slice(0, 300)}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error(`Binance returned invalid JSON for ${symbol}.`);
  }
  if (!Array.isArray(parsed)) throw new Error(`Unexpected Binance aggTrades response for ${symbol}.`);
  return parsed;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return jsonResponse({ ok: false, error: "POST required." }, 405);

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const supabaseSecret = getSupabaseSecret();
  if (!supabaseUrl || !supabaseSecret) {
    return jsonResponse({ ok: false, error: "Supabase server environment is missing SUPABASE_URL or a Secret API key." }, 500);
  }

  // Verify JWT is disabled for this function; authenticate service calls here.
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
    if (body?.action === "bootstrap" || body?.action === "collect") action = body.action;
    else return jsonResponse({ ok: false, error: "Use action 'bootstrap' or 'collect'." }, 400);
  } catch {
    return jsonResponse({ ok: false, error: "Request body must be valid JSON." }, 400);
  }

  const startedAt = new Date().toISOString();

  try {
    const { data: exchange, error: exchangeError } = await db
      .from("exchanges")
      .select("id")
      .eq("code", EXCHANGE_CODE)
      .maybeSingle();
    if (exchangeError || !exchange?.id) {
      throw new Error(`Binance exchange row was not found: ${exchangeError?.message ?? "run the Binance market bootstrap first"}`);
    }

    const { data: allMarkets, error: marketError } = await db
      .from("exchange_markets")
      .select("id,market_symbol")
      .eq("exchange_id", exchange.id)
      .eq("market_type", "spot")
      .eq("is_active", true);
    if (marketError) throw new Error(`Could not read Binance markets: ${marketError.message}`);
    if (!allMarkets?.length) throw new Error("No active Binance spot markets found. Run nexus-market-ingest bootstrap first.");

    const marketIds = allMarkets.map((m: any) => m.id);
    const { data: tickerRows, error: tickerError } = await db
      .from("market_tickers")
      .select("market_id,quote_volume_24h")
      .in("market_id", marketIds);
    if (tickerError) throw new Error(`Could not read Binance ticker volumes: ${tickerError.message}`);

    const volumeByMarket = new Map<string, number>();
    for (const row of tickerRows ?? []) {
      const value = Number(row.quote_volume_24h);
      volumeByMarket.set(row.market_id, Number.isFinite(value) ? value : 0);
    }

    const rankedMarkets = [...allMarkets]
      .sort((a: any, b: any) => (volumeByMarket.get(b.id) ?? 0) - (volumeByMarket.get(a.id) ?? 0))
      .slice(0, SAMPLE_MARKETS);

    const outcomes = await Promise.all(rankedMarkets.map(async (market: any) => {
      try {
        const trades = await fetchAggTrades(market.market_symbol);
        const validTrades = trades.map((trade: any) => {
          const price = positiveDecimal(trade.p, "price");
          const quantity = positiveDecimal(trade.q, "quantity");
          const tradeId = String(trade.a);
          const timeMs = Number(trade.T);
          if (!/^\d+$/.test(tradeId) || !Number.isFinite(timeMs) || timeMs <= 0) {
            throw new Error(`Invalid trade ID or timestamp for ${market.market_symbol}.`);
          }
          const buyerMaker = trade.m === true;
          return {
            market_id: market.id,
            exchange_trade_id: tradeId,
            trade_time: new Date(timeMs).toISOString(),
            price,
            base_quantity: quantity,
            quote_quantity: multiplyDecimals(price, quantity),
            // Binance m=true means buyer was maker; the seller was taker/aggressor.
            aggressor_side: buyerMaker ? "sell" : "buy",
            is_buyer_maker: buyerMaker,
            is_aggregated: true,
            capture_mode: "rest_sampled",
            source_event_time: new Date(timeMs).toISOString(),
            raw_payload: {
              first_trade_id: String(trade.f),
              last_trade_id: String(trade.l),
              is_best_match: trade.M === true,
            },
          };
        });

        if (validTrades.length) {
          const { error: insertError } = await db
            .from("market_trade_events")
            .upsert(validTrades, {
              onConflict: "market_id,exchange_trade_id",
              ignoreDuplicates: true,
            });
          if (insertError) throw new Error(`Trade insert failed for ${market.market_symbol}: ${insertError.message}`);

          const newest = validTrades.reduce((best: any, row: any) =>
            BigInt(row.exchange_trade_id) > BigInt(best.exchange_trade_id) ? row : best,
          validTrades[0]);

          const { error: cursorError } = await db
            .from("market_trade_cursors")
            .upsert({
              collector_code: COLLECTOR_CODE,
              market_id: market.id,
              cursor_value: newest.exchange_trade_id,
              last_trade_time: newest.trade_time,
              last_success_at: new Date().toISOString(),
              last_error_at: null,
              last_error: null,
              details: {
                mode: "rolling_latest_window_sample",
                capture_mode: "rest_sampled",
                requested_limit: SAMPLE_TRADES_PER_MARKET,
                returned_count: validTrades.length,
                newest_agg_trade_id: newest.exchange_trade_id,
              },
              updated_at: new Date().toISOString(),
            }, { onConflict: "collector_code,market_id" });
          if (cursorError) throw new Error(`Cursor update failed for ${market.market_symbol}: ${cursorError.message}`);
        }

        return {
          ok: true,
          market_symbol: market.market_symbol,
          trades_returned: validTrades.length,
          newest_trade_time: validTrades.length ? validTrades[validTrades.length - 1].trade_time : null,
        };
      } catch (error) {
        return {
          ok: false,
          market_symbol: market.market_symbol,
          error: error instanceof Error ? error.message : String(error),
        };
      }
    }));

    const successes = outcomes.filter((x: any) => x.ok);
    const failures = outcomes.filter((x: any) => !x.ok);
    if (successes.length === 0) {
      throw new Error(`All sampled Binance markets failed: ${failures.map((x: any) => `${x.market_symbol}: ${x.error}`).join(" | ")}`);
    }

    const now = new Date().toISOString();
    const status = failures.length === 0 ? "healthy" : "degraded";
    const { error: statusError } = await db
      .from("data_source_status")
      .upsert({
        source_code: SOURCE_CODE,
        source_name: SOURCE_NAME,
        status,
        last_success_at: now,
        last_error_at: failures.length ? now : null,
        last_error: failures.length ? failures.map((x: any) => `${x.market_symbol}: ${x.error}`).join(" | ").slice(0, 1500) : null,
        details: {
          capture_mode: "rest_sampled",
          note: "Latest-window sample only; not a continuous or complete trade feed.",
          selected_markets: rankedMarkets.length,
          market_success_count: successes.length,
          market_failure_count: failures.length,
          sample_limit_per_market: SAMPLE_TRADES_PER_MARKET,
          trade_rows_attempted: successes.reduce((sum: number, x: any) => sum + x.trades_returned, 0),
          started_at: startedAt,
          completed_at: now,
          markets: outcomes,
        },
        updated_at: now,
      }, { onConflict: "source_code" });
    if (statusError) throw new Error(`Could not update data-source health: ${statusError.message}`);

    return jsonResponse({
      ok: true,
      action,
      status,
      exchange: EXCHANGE_CODE,
      capture_mode: "rest_sampled",
      continuous_websocket: false,
      selected_markets: rankedMarkets.length,
      markets_succeeded: successes.length,
      markets_failed: failures.length,
      trade_rows_attempted: successes.reduce((sum: number, x: any) => sum + x.trades_returned, 0),
      sample_limit_per_market: SAMPLE_TRADES_PER_MARKET,
      note: "This is a latest-window REST sample, not a complete trade tape. Do not interpret its CVD or buy/sell volume as full-market totals.",
      markets: outcomes,
    }, failures.length ? 207 : 200);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const now = new Date().toISOString();
    await db.from("data_source_status").upsert({
      source_code: SOURCE_CODE,
      source_name: SOURCE_NAME,
      status: "down",
      last_error_at: now,
      last_error: message.slice(0, 1500),
      details: { capture_mode: "rest_sampled", started_at: startedAt, failed_at: now },
      updated_at: now,
    }, { onConflict: "source_code" });
    return jsonResponse({ ok: false, action, status: "down", exchange: EXCHANGE_CODE, error: message }, 502);
  }
});
