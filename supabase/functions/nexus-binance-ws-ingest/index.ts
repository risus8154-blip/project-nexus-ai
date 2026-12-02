// NEXUS AI — authenticated ingestion endpoint for one-second Binance WebSocket buckets.
// Deploy as Supabase Edge Function: nexus-binance-ws-ingest
// In Supabase, turn Verify JWT OFF. withSupabase({ auth: "secret" }) validates
// the Supabase Secret API key sent in the `apikey` header and supplies an admin client.

import { withSupabase } from "npm:@supabase/server@1";

const EXCHANGE_CODE = "binance";
const SOURCE_CODE = "binance_spot_aggtrade_websocket_1s";
const SOURCE_NAME = "Binance Spot Aggregate Trade WebSocket (1-second buckets)";
const COLLECTOR_CODE = "binance_aggtrade_websocket_bucket_v1";
const ALLOWED_SYMBOLS = new Set(["BTCUSDT", "ETHUSDT"]);
const MAX_BATCH_ROWS = 300;

function positiveNumberString(value: unknown, name: string): string {
  const raw = String(value ?? "");
  const parsed = Number(raw);
  if (!raw || !Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Invalid ${name}.`);
  }
  return raw;
}

function validIso(value: unknown, name: string): string {
  const date = new Date(String(value ?? ""));
  if (!Number.isFinite(date.getTime())) throw new Error(`Invalid ${name}.`);
  return date.toISOString();
}

export default {
  fetch: withSupabase({ auth: "secret" }, async (request, ctx) => {
    if (request.method !== "POST") {
      return Response.json({ ok: false, error: "POST required." }, { status: 405 });
    }

    let body: any;
    try {
      body = await request.json();
    } catch {
      return Response.json({ ok: false, error: "Request body must be valid JSON." }, { status: 400 });
    }

    const input = body?.buckets;
    if (!Array.isArray(input) || input.length < 1 || input.length > MAX_BATCH_ROWS) {
      return Response.json({ ok: false, error: `buckets must contain 1-${MAX_BATCH_ROWS} rows.` }, { status: 400 });
    }

    try {
      const symbols = [...new Set(input.map((row: any) => String(row?.symbol ?? "").toUpperCase()))];
      for (const symbol of symbols) {
        if (!ALLOWED_SYMBOLS.has(symbol)) throw new Error(`Symbol not enabled in this pilot: ${symbol}`);
      }

      const admin = ctx.supabaseAdmin;
      const { data: exchange, error: exchangeError } = await admin
        .from("exchanges")
        .select("id")
        .eq("code", EXCHANGE_CODE)
        .maybeSingle();
      if (exchangeError || !exchange?.id) {
        throw new Error(`Binance exchange not found: ${exchangeError?.message ?? "run Binance market bootstrap first"}`);
      }

      const { data: markets, error: marketError } = await admin
        .from("exchange_markets")
        .select("id,market_symbol")
        .eq("exchange_id", exchange.id)
        .eq("market_type", "spot")
        .eq("is_active", true)
        .in("market_symbol", symbols);
      if (marketError) throw new Error(`Could not load Binance markets: ${marketError.message}`);

      const marketBySymbol = new Map((markets ?? []).map((row: any) => [row.market_symbol, row.id]));
      const missing = symbols.filter((symbol) => !marketBySymbol.has(symbol));
      if (missing.length) throw new Error(`Missing active Binance market rows: ${missing.join(", ")}. Run the Binance market bootstrap and confirm these pairs are active.`);

      const rows = input.map((bucket: any) => {
        const symbol = String(bucket.symbol ?? "").toUpperCase();
        const marketId = marketBySymbol.get(symbol);
        const bucketStart = validIso(bucket.bucket_start, "bucket_start");
        const open = positiveNumberString(bucket.open_price, "open_price");
        const high = positiveNumberString(bucket.high_price, "high_price");
        const low = positiveNumberString(bucket.low_price, "low_price");
        const close = positiveNumberString(bucket.close_price, "close_price");
        if ([open, high, low, close].some((v) => Number(v) <= 0)) throw new Error(`Prices must be greater than zero for ${symbol}.`);
        if (Number(high) < Math.max(Number(open), Number(close), Number(low)) || Number(low) > Math.min(Number(open), Number(close), Number(high))) {
          throw new Error(`Invalid OHLC values for ${symbol}.`);
        }
        const count = (value: unknown, name: string) => {
          const n = Number(value ?? 0);
          if (!Number.isInteger(n) || n < 0 || n > 2_000_000_000) throw new Error(`Invalid ${name}.`);
          return n;
        };
        return {
          market_id: marketId,
          bucket_start: bucketStart,
          open_price: open,
          high_price: high,
          low_price: low,
          close_price: close,
          total_base_volume: positiveNumberString(bucket.total_base_volume, "total_base_volume"),
          total_quote_volume: positiveNumberString(bucket.total_quote_volume, "total_quote_volume"),
          taker_buy_base_volume: positiveNumberString(bucket.taker_buy_base_volume, "taker_buy_base_volume"),
          taker_sell_base_volume: positiveNumberString(bucket.taker_sell_base_volume, "taker_sell_base_volume"),
          taker_buy_quote_volume: positiveNumberString(bucket.taker_buy_quote_volume, "taker_buy_quote_volume"),
          taker_sell_quote_volume: positiveNumberString(bucket.taker_sell_quote_volume, "taker_sell_quote_volume"),
          agg_trade_count: count(bucket.agg_trade_count, "agg_trade_count"),
          taker_buy_count: count(bucket.taker_buy_count, "taker_buy_count"),
          taker_sell_count: count(bucket.taker_sell_count, "taker_sell_count"),
          first_agg_trade_id: String(bucket.first_agg_trade_id ?? ""),
          last_agg_trade_id: String(bucket.last_agg_trade_id ?? ""),
          first_trade_time: validIso(bucket.first_trade_time, "first_trade_time"),
          last_trade_time: validIso(bucket.last_trade_time, "last_trade_time"),
          capture_mode: "websocket_continuous",
          ingested_at: new Date().toISOString(),
        };
      });

      const { error: upsertError } = await admin
        .from("market_trade_buckets_1s")
        .upsert(rows, { onConflict: "market_id,bucket_start" });
      if (upsertError) throw new Error(`1-second bucket upsert failed: ${upsertError.message}`);

      const cursorRows = symbols.map((symbol) => {
        const marketId = marketBySymbol.get(symbol);
        const symbolBuckets = rows.filter((row: any) => row.market_id === marketId);
        symbolBuckets.sort((a: any, b: any) => a.bucket_start.localeCompare(b.bucket_start));
        const latest = symbolBuckets[symbolBuckets.length - 1];
        return {
          collector_code: COLLECTOR_CODE,
          market_id: marketId,
          cursor_value: latest?.last_agg_trade_id ?? null,
          last_trade_time: latest?.last_trade_time ?? null,
          last_success_at: new Date().toISOString(),
          last_error_at: null,
          last_error: null,
          details: {
            capture_mode: "websocket_continuous",
            bucket_rows_received: symbolBuckets.length,
            last_bucket_start: latest?.bucket_start ?? null,
          },
          updated_at: new Date().toISOString(),
        };
      });
      const { error: cursorError } = await admin
        .from("market_trade_cursors")
        .upsert(cursorRows, { onConflict: "collector_code,market_id" });
      if (cursorError) throw new Error(`Trade cursor upsert failed: ${cursorError.message}`);

      const now = new Date().toISOString();
      const { error: statusError } = await admin
        .from("data_source_status")
        .upsert({
          source_code: SOURCE_CODE,
          source_name: SOURCE_NAME,
          status: "healthy",
          last_success_at: now,
          last_error_at: null,
          last_error: null,
          details: {
            capture_mode: "websocket_continuous",
            symbols,
            bucket_rows_saved: rows.length,
            persistence_batch: true,
            bucket_interval_seconds: 1,
            delivery_batch_seconds: 10,
          },
          updated_at: now,
        }, { onConflict: "source_code" });
      if (statusError) throw new Error(`Data source status update failed: ${statusError.message}`);

      return Response.json({
        ok: true,
        status: "healthy",
        exchange: EXCHANGE_CODE,
        capture_mode: "websocket_continuous",
        bucket_interval_seconds: 1,
        bucket_rows_saved: rows.length,
        symbols,
        note: "These are one-second aggregates from the subscribed Binance WebSocket streams. They cover only the enabled symbols and only intervals received while the stream is connected.",
      });
    } catch (error) {
      return Response.json({
        ok: false,
        status: "degraded",
        error: error instanceof Error ? error.message : String(error),
      }, { status: 500 });
    }
  }),
};
