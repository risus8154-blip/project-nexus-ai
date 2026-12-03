# NEXUS production public-schema metadata snapshot

This file is a read-only catalog snapshot generated from the live Supabase database. It contains schema metadata only, not table rows, credentials, Vault secret values, or auth users. It is **not** a pg_dump replacement or directly executable migration.

Captured at: 2026-12-03T11:19:26.819029+00:00
Project ref: `wqhtyceefghgubfagcym`

Counts: {"relations":71,"columns":864,"constraints":328,"indexes":166,"policies":81,"triggers":3,"views":5,"routines":12,"grants":1626}

```json
{
  "scope": "public schema metadata only; no row data or secret values",
  "views": [
    {
      "name": "v_nexus_cross_exchange_price_summary",
      "definition": " SELECT canonical_base_symbol,\n    quote_comparison_group,\n    array_agg(DISTINCT quote_symbol ORDER BY quote_symbol) AS quote_symbols_included,\n    count(*) AS market_count,\n    count(DISTINCT exchange_code) AS exchange_count,\n    min(approximate_usd_price) AS lowest_approx_usd_price,\n    (array_agg(exchange_code ORDER BY approximate_usd_price))[1] AS lowest_price_exchange,\n    max(approximate_usd_price) AS highest_approx_usd_price,\n    (array_agg(exchange_code ORDER BY approximate_usd_price DESC))[1] AS highest_price_exchange,\n    avg(approximate_usd_price) AS average_approx_usd_price,\n        CASE\n            WHEN (min(approximate_usd_price) > (0)::numeric) THEN (((max(approximate_usd_price) - min(approximate_usd_price)) / min(approximate_usd_price)) * (100)::numeric)\n            ELSE NULL::numeric\n        END AS indicative_cross_exchange_spread_pct,\n    max(ingested_at) AS newest_snapshot_at,\n    min(ingested_at) AS oldest_snapshot_at,\n    count(*) FILTER (WHERE (freshness_status = 'fresh'::text)) AS fresh_market_count,\n    count(*) FILTER (WHERE (freshness_status = 'delayed'::text)) AS delayed_market_count,\n    count(*) FILTER (WHERE (freshness_status = 'stale'::text)) AS stale_market_count\n   FROM v_nexus_exchange_ticker_feed\n  WHERE ((market_type = 'spot'::text) AND (quote_comparison_group = 'USD_APPROX'::text) AND (approximate_usd_price IS NOT NULL) AND (freshness_status <> 'stale'::text))\n  GROUP BY canonical_base_symbol, quote_comparison_group;"
    },
    {
      "name": "v_nexus_exchange_market_coverage",
      "definition": " WITH market_counts AS (\n         SELECT exchange_markets.exchange_id,\n            count(*) FILTER (WHERE (exchange_markets.is_active = true)) AS active_markets\n           FROM exchange_markets\n          GROUP BY exchange_markets.exchange_id\n        ), ticker_stats AS (\n         SELECT m.exchange_id,\n            count(*) AS markets_with_tickers,\n            count(*) FILTER (WHERE (t.ingested_at >= (now() - '00:02:00'::interval))) AS fresh_ticker_markets,\n            max(t.ingested_at) AS latest_ticker_ingested_at\n           FROM (market_tickers t\n             JOIN exchange_markets m ON ((m.id = t.market_id)))\n          GROUP BY m.exchange_id\n        ), candle_stats AS (\n         SELECT m.exchange_id,\n            count(*) AS stored_1m_candle_rows,\n            max(c.ingested_at) AS latest_1m_candle_ingested_at\n           FROM (market_candles c\n             JOIN exchange_markets m ON ((m.id = c.market_id)))\n          WHERE (c.timeframe = '1m'::text)\n          GROUP BY m.exchange_id\n        )\n SELECT e.code AS exchange_code,\n    e.name AS exchange_name,\n    e.is_enabled,\n    COALESCE(mc.active_markets, (0)::bigint) AS active_markets,\n    COALESCE(ts.markets_with_tickers, (0)::bigint) AS markets_with_tickers,\n    COALESCE(ts.fresh_ticker_markets, (0)::bigint) AS fresh_ticker_markets,\n    ts.latest_ticker_ingested_at,\n    COALESCE(cs.stored_1m_candle_rows, (0)::bigint) AS stored_1m_candle_rows,\n    cs.latest_1m_candle_ingested_at\n   FROM (((exchanges e\n     LEFT JOIN market_counts mc ON ((mc.exchange_id = e.id)))\n     LEFT JOIN ticker_stats ts ON ((ts.exchange_id = e.id)))\n     LEFT JOIN candle_stats cs ON ((cs.exchange_id = e.id)));"
    },
    {
      "name": "v_nexus_exchange_ticker_feed",
      "definition": " SELECT e.code AS exchange_code,\n    e.name AS exchange_name,\n    m.id AS market_id,\n    m.market_type,\n    m.market_symbol,\n    base.symbol AS raw_base_symbol,\n    COALESCE(alias.canonical_symbol, base.symbol) AS canonical_base_symbol,\n    quote.symbol AS quote_symbol,\n        CASE\n            WHEN (quote.symbol = ANY (ARRAY['USD'::text, 'USDT'::text, 'USDC'::text])) THEN 'USD_APPROX'::text\n            ELSE quote.symbol\n        END AS quote_comparison_group,\n    t.last_price,\n        CASE\n            WHEN (quote.symbol = 'USD'::text) THEN t.last_price\n            WHEN (quote.symbol = ANY (ARRAY['USDT'::text, 'USDC'::text])) THEN t.last_price\n            ELSE NULL::numeric\n        END AS approximate_usd_price,\n        CASE\n            WHEN (quote.symbol = 'USD'::text) THEN 'direct_usd_quote'::text\n            WHEN (quote.symbol = ANY (ARRAY['USDT'::text, 'USDC'::text])) THEN 'assumed_1_to_1_stablecoin_peg'::text\n            ELSE 'no_quote_conversion_available'::text\n        END AS approximate_usd_method,\n    t.bid_price,\n    t.ask_price,\n        CASE\n            WHEN ((t.bid_price IS NOT NULL) AND (t.ask_price IS NOT NULL) AND (t.ask_price >= t.bid_price)) THEN (t.ask_price - t.bid_price)\n            ELSE NULL::numeric\n        END AS bid_ask_spread,\n        CASE\n            WHEN ((t.bid_price IS NOT NULL) AND (t.ask_price IS NOT NULL) AND (t.bid_price > (0)::numeric) AND (t.ask_price >= t.bid_price) AND ((t.bid_price + t.ask_price) > (0)::numeric)) THEN (((t.ask_price - t.bid_price) / ((t.ask_price + t.bid_price) / 2.0)) * (100)::numeric)\n            ELSE NULL::numeric\n        END AS spread_pct,\n    t.base_volume_24h,\n    t.quote_volume_24h,\n    t.change_percent_24h,\n    t.high_24h,\n    t.low_24h,\n    t.event_time,\n    t.ingested_at,\n    (GREATEST((0)::numeric, EXTRACT(epoch FROM (now() - t.ingested_at))))::bigint AS data_age_seconds,\n        CASE\n            WHEN (t.ingested_at >= (now() - '00:02:00'::interval)) THEN 'fresh'::text\n            WHEN (t.ingested_at >= (now() - '00:05:00'::interval)) THEN 'delayed'::text\n            ELSE 'stale'::text\n        END AS freshness_status\n   FROM (((((market_tickers t\n     JOIN exchange_markets m ON ((m.id = t.market_id)))\n     JOIN exchanges e ON ((e.id = m.exchange_id)))\n     JOIN assets base ON ((base.id = m.base_asset_id)))\n     JOIN assets quote ON ((quote.id = m.quote_asset_id)))\n     LEFT JOIN LATERAL ( SELECT a.canonical_symbol\n           FROM asset_symbol_aliases a\n          WHERE ((a.raw_symbol = base.symbol) AND (a.exchange_code = ANY (ARRAY[e.code, '*'::text])))\n          ORDER BY\n                CASE\n                    WHEN (a.exchange_code = e.code) THEN 0\n                    ELSE 1\n                END\n         LIMIT 1) alias ON (true))\n  WHERE (m.is_active = true);"
    },
    {
      "name": "v_nexus_orderflow_1m",
      "definition": " WITH minute_flow AS (\n         SELECT market_trade_events.market_id,\n            date_trunc('minute'::text, market_trade_events.trade_time) AS bucket_start,\n            sum(market_trade_events.base_quantity) AS total_base_volume,\n            sum(market_trade_events.quote_quantity) AS total_quote_volume,\n            sum(market_trade_events.quote_quantity) FILTER (WHERE (market_trade_events.aggressor_side = 'buy'::text)) AS taker_buy_quote_volume,\n            sum(market_trade_events.quote_quantity) FILTER (WHERE (market_trade_events.aggressor_side = 'sell'::text)) AS taker_sell_quote_volume,\n            sum(market_trade_events.base_quantity) FILTER (WHERE (market_trade_events.aggressor_side = 'buy'::text)) AS taker_buy_base_volume,\n            sum(market_trade_events.base_quantity) FILTER (WHERE (market_trade_events.aggressor_side = 'sell'::text)) AS taker_sell_base_volume,\n            count(*) AS trade_count,\n            count(*) FILTER (WHERE (market_trade_events.aggressor_side = 'buy'::text)) AS taker_buy_count,\n            count(*) FILTER (WHERE (market_trade_events.aggressor_side = 'sell'::text)) AS taker_sell_count,\n            count(*) FILTER (WHERE (market_trade_events.aggressor_side = 'unknown'::text)) AS unknown_side_count,\n            (sum((market_trade_events.price * market_trade_events.base_quantity)) / NULLIF(sum(market_trade_events.base_quantity), (0)::numeric)) AS vwap,\n            min(market_trade_events.price) AS low_price,\n            max(market_trade_events.price) AS high_price,\n            array_agg(DISTINCT market_trade_events.capture_mode) AS capture_modes,\n            max(market_trade_events.trade_time) AS last_trade_time,\n            max(market_trade_events.ingested_at) AS latest_ingested_at\n           FROM market_trade_events\n          WHERE (market_trade_events.trade_time >= (now() - '7 days'::interval))\n          GROUP BY market_trade_events.market_id, (date_trunc('minute'::text, market_trade_events.trade_time))\n        ), with_delta AS (\n         SELECT minute_flow.market_id,\n            minute_flow.bucket_start,\n            minute_flow.total_base_volume,\n            minute_flow.total_quote_volume,\n            minute_flow.taker_buy_quote_volume,\n            minute_flow.taker_sell_quote_volume,\n            minute_flow.taker_buy_base_volume,\n            minute_flow.taker_sell_base_volume,\n            minute_flow.trade_count,\n            minute_flow.taker_buy_count,\n            minute_flow.taker_sell_count,\n            minute_flow.unknown_side_count,\n            minute_flow.vwap,\n            minute_flow.low_price,\n            minute_flow.high_price,\n            minute_flow.capture_modes,\n            minute_flow.last_trade_time,\n            minute_flow.latest_ingested_at,\n            (COALESCE(minute_flow.taker_buy_quote_volume, (0)::numeric) - COALESCE(minute_flow.taker_sell_quote_volume, (0)::numeric)) AS net_delta_quote,\n                CASE\n                    WHEN (COALESCE(minute_flow.total_quote_volume, (0)::numeric) > (0)::numeric) THEN (((COALESCE(minute_flow.taker_buy_quote_volume, (0)::numeric) - COALESCE(minute_flow.taker_sell_quote_volume, (0)::numeric)) / minute_flow.total_quote_volume) * (100)::numeric)\n                    ELSE NULL::numeric\n                END AS trade_imbalance_pct\n           FROM minute_flow\n        )\n SELECT d.market_id,\n    e.code AS exchange_code,\n    e.name AS exchange_name,\n    m.market_symbol,\n    base.symbol AS base_symbol,\n    quote.symbol AS quote_symbol,\n    d.bucket_start,\n    d.total_base_volume,\n    d.total_quote_volume,\n    d.taker_buy_base_volume,\n    d.taker_sell_base_volume,\n    d.taker_buy_quote_volume,\n    d.taker_sell_quote_volume,\n    d.net_delta_quote,\n    sum(d.net_delta_quote) OVER (PARTITION BY d.market_id ORDER BY d.bucket_start ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS rolling_7d_cvd_quote,\n    d.trade_imbalance_pct,\n    d.trade_count,\n    d.taker_buy_count,\n    d.taker_sell_count,\n    d.unknown_side_count,\n    d.vwap,\n    d.low_price,\n    d.high_price,\n    d.capture_modes,\n        CASE\n            WHEN (('rest_sampled'::text = ANY (d.capture_modes)) OR ('historical_backfill'::text = ANY (d.capture_modes)) OR (d.unknown_side_count > 0)) THEN 'partial_or_mixed_capture'::text\n            WHEN ('websocket_continuous'::text = ANY (d.capture_modes)) THEN 'websocket_capture_observed'::text\n            ELSE 'unknown_capture_quality'::text\n        END AS capture_quality,\n    d.last_trade_time,\n    d.latest_ingested_at\n   FROM ((((with_delta d\n     JOIN exchange_markets m ON ((m.id = d.market_id)))\n     JOIN exchanges e ON ((e.id = m.exchange_id)))\n     JOIN assets base ON ((base.id = m.base_asset_id)))\n     JOIN assets quote ON ((quote.id = m.quote_asset_id)));"
    },
    {
      "name": "v_nexus_orderflow_1s_ws",
      "definition": " SELECT b.market_id,\n    e.code AS exchange_code,\n    e.name AS exchange_name,\n    m.market_symbol,\n    base.symbol AS base_symbol,\n    quote.symbol AS quote_symbol,\n    b.bucket_start,\n    b.open_price,\n    b.high_price,\n    b.low_price,\n    b.close_price,\n    b.total_base_volume,\n    b.total_quote_volume,\n    b.taker_buy_base_volume,\n    b.taker_sell_base_volume,\n    b.taker_buy_quote_volume,\n    b.taker_sell_quote_volume,\n    (b.taker_buy_quote_volume - b.taker_sell_quote_volume) AS net_delta_quote,\n        CASE\n            WHEN (b.total_quote_volume > (0)::numeric) THEN (((b.taker_buy_quote_volume - b.taker_sell_quote_volume) / b.total_quote_volume) * (100)::numeric)\n            ELSE NULL::numeric\n        END AS trade_imbalance_pct,\n    sum((b.taker_buy_quote_volume - b.taker_sell_quote_volume)) OVER (PARTITION BY b.market_id ORDER BY b.bucket_start RANGE BETWEEN '24:00:00'::interval PRECEDING AND CURRENT ROW) AS rolling_24h_cvd_quote,\n    b.agg_trade_count,\n    b.taker_buy_count,\n    b.taker_sell_count,\n        CASE\n            WHEN (b.total_base_volume > (0)::numeric) THEN (b.total_quote_volume / b.total_base_volume)\n            ELSE NULL::numeric\n        END AS vwap,\n    b.first_agg_trade_id,\n    b.last_agg_trade_id,\n    b.first_trade_time,\n    b.last_trade_time,\n    b.capture_mode,\n    b.ingested_at\n   FROM ((((market_trade_buckets_1s b\n     JOIN exchange_markets m ON ((m.id = b.market_id)))\n     JOIN exchanges e ON ((e.id = m.exchange_id)))\n     JOIN assets base ON ((base.id = m.base_asset_id)))\n     JOIN assets quote ON ((quote.id = m.quote_asset_id)));"
    }
  ],
  "routines": [
    {
      "args": "",
      "kind": "f",
      "name": "create_nexus_paper_account",
      "result": "uuid",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.create_nexus_paper_account()\n RETURNS uuid\n LANGUAGE plpgsql\n SET search_path TO 'public', 'pg_temp'\nAS $function$\ndeclare\n  v_user uuid := auth.uid();\n  v_account uuid;\n  v_market uuid;\nbegin\n  if v_user is null then\n    raise exception 'Authentication required' using errcode = '28000';\n  end if;\n  perform pg_advisory_xact_lock(hashtextextended(v_user::text, 0));\n\n  select id into v_market\n  from public.exchange_markets m\n  join public.exchanges e on e.id = m.exchange_id\n  where e.code = 'binance'\n    and m.market_symbol = 'BTCUSDT'\n    and m.market_type = 'spot'\n    and m.is_active = true\n    and e.is_enabled = true\n    and e.supports_spot = true\n  limit 1;\n\n  if v_market is null then\n    raise exception 'Default Binance BTCUSDT spot market is not available';\n  end if;\n\n  select id into v_account\n  from public.paper_accounts\n  where user_id = v_user and status <> 'closed'\n  order by created_at\n  limit 1;\n\n  if v_account is null then\n    insert into public.paper_accounts(user_id, account_name, currency, initial_balance, cash_balance)\n    values (v_user, 'NEXUS Server Paper Account', 'USD', 10000, 10000)\n    returning id into v_account;\n  end if;\n\n  insert into public.paper_bot_settings(account_id, user_id, market_id)\n  values (v_account, v_user, v_market)\n  on conflict (account_id) do nothing;\n\n  return v_account;\nend;\n$function$\n",
      "volatility": "v",
      "security_definer": false
    },
    {
      "args": "",
      "kind": "f",
      "name": "handle_new_user",
      "result": "trigger",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.handle_new_user()\n RETURNS trigger\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'public'\nAS $function$\r\nbegin\r\n  insert into public.profiles (id, email, display_name)\r\n  values (\r\n    new.id,\r\n    new.email,\r\n    coalesce(\r\n      new.raw_user_meta_data->>'name',\r\n      split_part(coalesce(new.email, ''), '@', 1)\r\n    )\r\n  )\r\n  on conflict (id) do nothing;\r\n\r\n  return new;\r\nend;\r\n$function$\n",
      "volatility": "v",
      "security_definer": true
    },
    {
      "args": "",
      "kind": "f",
      "name": "initialize_nexus_ecosystem",
      "result": "jsonb",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.initialize_nexus_ecosystem()\n RETURNS jsonb\n LANGUAGE plpgsql\n SET search_path TO ''\nAS $function$\r\nDECLARE\r\n    v_user UUID;\r\n    v_core UUID;\r\n    v_department UUID;\r\n    v_boss UUID;\r\n    v_name TEXT;\r\n    v_description TEXT;\r\n    v_created INTEGER := 0;\r\nBEGIN\r\n    v_user := auth.uid();\r\n\r\n    IF v_user IS NULL THEN\r\n        RAISE EXCEPTION 'Authentication required';\r\n    END IF;\r\n\r\n    -- Check or create Main AI\r\n    SELECT id INTO v_core\r\n    FROM public.nexus_core\r\n    WHERE user_id = v_user\r\n    LIMIT 1;\r\n\r\n    IF v_core IS NULL THEN\r\n        INSERT INTO public.nexus_core\r\n            (user_id, core_name, system_instructions)\r\n        VALUES (\r\n            v_user,\r\n            'NEXUS CORE',\r\n            'You are the central coordinator of the NEXUS AI ecosystem. Delegate tasks, coordinate departments, verify results and request human approval for sensitive actions.'\r\n        )\r\n        RETURNING id INTO v_core;\r\n    END IF;\r\n\r\n    -- Create six departments and their Boss agents\r\n    FOR v_name, v_description IN\r\n        SELECT * FROM (\r\n            VALUES\r\n            ('Research Boss', 'Web research and knowledge discovery'),\r\n            ('Crypto Boss', 'Crypto and airdrop research'),\r\n            ('Development Boss', 'Software and AI development'),\r\n            ('Security Boss', 'Security monitoring and verification'),\r\n            ('Data Boss', 'Data processing and analytics'),\r\n            ('Operations Boss', 'Task scheduling and workforce management')\r\n        ) AS departments(name, description)\r\n    LOOP\r\n\r\n        SELECT id INTO v_department\r\n        FROM public.nexus_departments\r\n        WHERE user_id = v_user\r\n        AND name = v_name\r\n        LIMIT 1;\r\n\r\n        IF v_department IS NULL THEN\r\n            INSERT INTO public.nexus_departments\r\n                (user_id, name)\r\n            VALUES\r\n                (v_user, v_name)\r\n            RETURNING id INTO v_department;\r\n        END IF;\r\n\r\n        SELECT id INTO v_boss\r\n        FROM public.nexus_agents\r\n        WHERE user_id = v_user\r\n        AND department_id = v_department\r\n        AND agent_type = 'boss'\r\n        LIMIT 1;\r\n\r\n        IF v_boss IS NULL THEN\r\n            INSERT INTO public.nexus_agents\r\n                (\r\n                    user_id,\r\n                    name,\r\n                    role,\r\n                    agent_type,\r\n                    agent_level,\r\n                    department_id,\r\n                    instructions,\r\n                    status\r\n                )\r\n            VALUES\r\n                (\r\n                    v_user,\r\n                    v_name,\r\n                    'department_manager',\r\n                    'boss',\r\n                    1,\r\n                    v_department,\r\n                    v_description,\r\n                    'idle'\r\n                )\r\n            RETURNING id INTO v_boss;\r\n\r\n            v_created := v_created + 1;\r\n        END IF;\r\n\r\n        UPDATE public.nexus_departments\r\n        SET boss_agent_id = v_boss\r\n        WHERE id = v_department\r\n        AND user_id = v_user;\r\n\r\n        v_department := NULL;\r\n        v_boss := NULL;\r\n\r\n    END LOOP;\r\n\r\n    RETURN jsonb_build_object(\r\n        'success', TRUE,\r\n        'main_ai', 'NEXUS CORE',\r\n        'departments', 6,\r\n        'new_bosses_created', v_created,\r\n        'message', 'NEXUS ecosystem initialized'\r\n    );\r\nEND;\r\n$function$\n",
      "volatility": "v",
      "security_definer": false
    },
    {
      "args": "p_parent_task_id uuid, p_worker_id uuid, p_task_title text, p_task_description text, p_input_data jsonb",
      "kind": "f",
      "name": "nexus_assign_worker_task",
      "result": "jsonb",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.nexus_assign_worker_task(p_parent_task_id uuid, p_worker_id uuid, p_task_title text, p_task_description text, p_input_data jsonb DEFAULT '{}'::jsonb)\n RETURNS jsonb\n LANGUAGE plpgsql\n SET search_path TO ''\nAS $function$\r\nDECLARE\r\n    v_user UUID;\r\n    v_parent RECORD;\r\n    v_mapping RECORD;\r\n    v_new_task UUID;\r\nBEGIN\r\n    v_user := auth.uid();\r\n\r\n    IF v_user IS NULL THEN\r\n        RAISE EXCEPTION 'Authentication required';\r\n    END IF;\r\n\r\n    SELECT id, user_id, worker_id, status\r\n    INTO v_parent\r\n    FROM public.nexus_ai_tasks\r\n    WHERE id = p_parent_task_id\r\n      AND user_id = v_user;\r\n\r\n    IF NOT FOUND THEN\r\n        RAISE EXCEPTION 'Parent task not found';\r\n    END IF;\r\n\r\n    IF v_parent.status NOT IN ('pending', 'in_progress') THEN\r\n        RAISE EXCEPTION 'Parent task is not active';\r\n    END IF;\r\n\r\n    SELECT m.worker_id, m.department_id, a.id AS agent_id\r\n    INTO v_mapping\r\n    FROM public.nexus_agent_worker_map m\r\n    JOIN public.nexus_agents a\r\n      ON a.id = m.agent_id\r\n    WHERE m.user_id = v_user\r\n      AND m.worker_id = p_worker_id\r\n      AND a.name = 'Research Boss'\r\n      AND a.agent_type = 'boss'\r\n      AND a.user_id = v_user\r\n    LIMIT 1;\r\n\r\n    IF NOT FOUND THEN\r\n        RAISE EXCEPTION 'Worker is not assigned to Research Boss';\r\n    END IF;\r\n\r\n    INSERT INTO public.nexus_ai_tasks (\r\n        user_id,\r\n        worker_id,\r\n        task_type,\r\n        task_title,\r\n        task_description,\r\n        priority,\r\n        status,\r\n        input_data,\r\n        parent_task_id,\r\n        assigned_by_agent_id\r\n    )\r\n    VALUES (\r\n        v_user,\r\n        p_worker_id,\r\n        'research_subtask',\r\n        p_task_title,\r\n        p_task_description,\r\n        5,\r\n        'pending',\r\n        COALESCE(p_input_data, '{}'::JSONB),\r\n        p_parent_task_id,\r\n        v_mapping.agent_id\r\n    )\r\n    RETURNING id INTO v_new_task;\r\n\r\n    RETURN jsonb_build_object(\r\n        'success', true,\r\n        'message', 'Worker task assigned',\r\n        'task_id', v_new_task,\r\n        'parent_task_id', p_parent_task_id,\r\n        'worker_id', p_worker_id\r\n    );\r\nEND;\r\n$function$\n",
      "volatility": "v",
      "security_definer": false
    },
    {
      "args": "p_batch_size integer, p_runner_id text, p_lease_seconds integer",
      "kind": "f",
      "name": "nexus_claim_worker_tasks",
      "result": "SETOF nexus_ai_tasks",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.nexus_claim_worker_tasks(p_batch_size integer DEFAULT 3, p_runner_id text DEFAULT 'nexus-v7-runner'::text, p_lease_seconds integer DEFAULT 180)\n RETURNS SETOF nexus_ai_tasks\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO ''\nAS $function$\r\n\r\nDECLARE\r\n  v_candidate record;\r\n  v_claimed public.nexus_ai_tasks%ROWTYPE;\r\n\r\n  v_claimed_workers uuid[] := ARRAY[]::uuid[];\r\n\r\n  v_limit integer;\r\n  v_lease_seconds integer;\r\n  v_claim_count integer := 0;\r\n\r\nBEGIN\r\n\r\n  IF auth.role() IS DISTINCT FROM 'service_role' THEN\r\n    RAISE EXCEPTION 'Service role required';\r\n  END IF;\r\n\r\n  IF p_runner_id IS NULL\r\n     OR length(trim(p_runner_id)) = 0\r\n     OR length(p_runner_id) > 120 THEN\r\n\r\n    RAISE EXCEPTION\r\n      'A valid runner_id (1-120 characters) is required';\r\n\r\n  END IF;\r\n\r\n  v_limit :=\r\n    LEAST(GREATEST(COALESCE(p_batch_size, 1), 1), 3);\r\n\r\n  v_lease_seconds :=\r\n    LEAST(GREATEST(COALESCE(p_lease_seconds, 180), 30), 600);\r\n\r\n\r\n  FOR v_candidate IN\r\n\r\n    SELECT\r\n      t.id,\r\n      t.worker_id\r\n\r\n    FROM public.nexus_ai_tasks AS t\r\n\r\n    JOIN public.nexus_ai_workers AS w\r\n      ON w.id = t.worker_id\r\n     AND w.status = 'active'\r\n\r\n    JOIN public.nexus_agent_worker_map AS m\r\n      ON m.worker_id = w.id\r\n     AND m.user_id = t.user_id\r\n\r\n    JOIN public.nexus_agents AS a\r\n      ON a.id = m.agent_id\r\n     AND a.user_id = t.user_id\r\n     AND a.status NOT IN ('paused', 'error')\r\n\r\n    JOIN public.nexus_departments AS d\r\n      ON d.id = m.department_id\r\n     AND d.user_id = t.user_id\r\n     AND d.id = a.department_id\r\n     AND d.status = 'active'\r\n\r\n    WHERE t.status = 'pending'\r\n      AND t.worker_id IS NOT NULL\r\n      AND t.attempt_count < t.max_attempts\r\n\r\n      AND (\r\n        t.next_retry_at IS NULL\r\n        OR t.next_retry_at <= now()\r\n      )\r\n\r\n      AND (\r\n        t.assigned_by_agent_id IS NULL\r\n        OR t.assigned_by_agent_id = a.id\r\n      )\r\n\r\n      AND (\r\n        SELECT count(*)\r\n        FROM public.nexus_worker_permissions AS wp\r\n        WHERE wp.worker_id = w.id\r\n          AND wp.permission IN (\r\n            'read_assigned_task',\r\n            'public_web_research',\r\n            'write_task_result',\r\n            'write_worker_logs'\r\n          )\r\n          AND wp.requires_approval IS FALSE\r\n      ) = 4\r\n\r\n      AND NOT EXISTS (\r\n        SELECT 1\r\n        FROM public.nexus_ai_tasks AS active_task\r\n        WHERE active_task.worker_id = t.worker_id\r\n          AND active_task.status = 'in_progress'\r\n      )\r\n\r\n    ORDER BY\r\n      t.priority ASC,\r\n      t.created_at ASC\r\n\r\n    LIMIT 100\r\n\r\n    FOR UPDATE OF t SKIP LOCKED\r\n\r\n  LOOP\r\n\r\n    -- Avoid assigning multiple tasks to the same worker\r\n    -- during this runner invocation.\r\n\r\n    IF v_candidate.worker_id = ANY(v_claimed_workers) THEN\r\n      CONTINUE;\r\n    END IF;\r\n\r\n\r\n    -- Acquire worker-specific advisory transaction lock.\r\n\r\n    IF NOT pg_catalog.pg_try_advisory_xact_lock(\r\n      pg_catalog.hashtextextended(\r\n        v_candidate.worker_id::text,\r\n        0\r\n      )\r\n    ) THEN\r\n      CONTINUE;\r\n    END IF;\r\n\r\n\r\n    -- Recheck after acquiring the worker lock.\r\n\r\n    IF EXISTS (\r\n      SELECT 1\r\n      FROM public.nexus_ai_tasks AS active_task\r\n      WHERE active_task.worker_id = v_candidate.worker_id\r\n        AND active_task.status = 'in_progress'\r\n    ) THEN\r\n      CONTINUE;\r\n    END IF;\r\n\r\n\r\n    -- Claim task and create execution lease.\r\n\r\n    UPDATE public.nexus_ai_tasks AS t\r\n\r\n    SET\r\n      status = 'in_progress',\r\n\r\n      attempt_count = t.attempt_count + 1,\r\n\r\n      lease_owner = trim(p_runner_id),\r\n\r\n      lease_expires_at =\r\n        now() + make_interval(secs => v_lease_seconds),\r\n\r\n      heartbeat_at = now(),\r\n\r\n      started_at = COALESCE(t.started_at, now()),\r\n\r\n      error_message = NULL\r\n\r\n    WHERE t.id = v_candidate.id\r\n      AND t.status = 'pending'\r\n\r\n    RETURNING t.*\r\n    INTO v_claimed;\r\n\r\n\r\n    IF FOUND THEN\r\n\r\n      v_claimed_workers :=\r\n        array_append(\r\n          v_claimed_workers,\r\n          v_claimed.worker_id\r\n        );\r\n\r\n      v_claim_count := v_claim_count + 1;\r\n\r\n\r\n      INSERT INTO public.nexus_ai_worker_logs (\r\n        worker_id,\r\n        task_id,\r\n        log_level,\r\n        message,\r\n        details,\r\n        user_id\r\n      )\r\n\r\n      VALUES (\r\n        v_claimed.worker_id,\r\n        v_claimed.id,\r\n        'info',\r\n        'Task claimed by NEXUS V7 worker runner.',\r\n\r\n        jsonb_build_object(\r\n          'runner_id', trim(p_runner_id),\r\n          'attempt_count', v_claimed.attempt_count,\r\n          'lease_expires_at', v_claimed.lease_expires_at\r\n        ),\r\n\r\n        v_claimed.user_id\r\n      );\r\n\r\n\r\n      RETURN NEXT v_claimed;\r\n\r\n      EXIT WHEN v_claim_count >= v_limit;\r\n\r\n    END IF;\r\n\r\n  END LOOP;\r\n\r\n  RETURN;\r\n\r\nEND;\r\n$function$\n",
      "volatility": "v",
      "security_definer": true
    },
    {
      "args": "p_setting_id uuid, p_candle_id bigint, p_signal text, p_atr numeric, p_snapshot jsonb",
      "kind": "f",
      "name": "nexus_process_paper_candle",
      "result": "jsonb",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.nexus_process_paper_candle(p_setting_id uuid, p_candle_id bigint, p_signal text, p_atr numeric, p_snapshot jsonb DEFAULT '{}'::jsonb)\n RETURNS jsonb\n LANGUAGE plpgsql\n SET search_path TO 'public', 'pg_temp'\nAS $function$\ndeclare\n  v_setting public.paper_bot_settings%rowtype;\n  v_account public.paper_accounts%rowtype;\n  v_candle public.market_candles%rowtype;\n  v_position public.paper_positions%rowtype;\n  v_event_id bigint;\n  v_order_id uuid;\n  v_position_id uuid;\n  v_existing boolean;\n  v_signal text := upper(coalesce(p_signal, 'HOLD'));\n  v_action text := 'none';\n  v_reason text := 'No strategy action';\n  v_fee_rate numeric := 0.001;\n  v_slippage_rate numeric := 0.0003;\n  v_equity numeric;\n  v_open_exposure numeric;\n  v_remaining_exposure numeric;\n  v_risk_pct numeric;\n  v_daily_limit numeric;\n  v_daily_pnl numeric;\n  v_max_exposure numeric;\n  v_max_positions integer;\n  v_open_count integer;\n  v_stop_distance numeric;\n  v_qty numeric;\n  v_fill numeric;\n  v_fee numeric;\n  v_notional numeric;\n  v_entry_fee numeric;\n  v_net numeric;\n  v_raw_exit numeric;\n  v_exit_reason text;\n  v_min_notional numeric;\n  v_min_quantity numeric;\n  v_quantity_precision integer;\n  v_price_precision integer;\nbegin\n  if p_signal not in ('HOLD','ENTRY_LONG','EXIT_LONG') then\n    raise exception 'Invalid paper signal';\n  end if;\n\n  select * into v_setting\n  from public.paper_bot_settings\n  where id = p_setting_id\n  for update;\n  if not found or not v_setting.enabled then\n    return jsonb_build_object('ok', true, 'action', 'blocked', 'reason', 'Bot disabled');\n  end if;\n\n  select * into v_account\n  from public.paper_accounts\n  where id = v_setting.account_id and user_id = v_setting.user_id\n  for update;\n  if not found or v_account.status <> 'active' then\n    return jsonb_build_object('ok', true, 'action', 'blocked', 'reason', 'Account inactive');\n  end if;\n\n  select * into v_candle\n  from public.market_candles\n  where id = p_candle_id\n    and market_id = v_setting.market_id\n    and timeframe = v_setting.timeframe\n    and is_final = true;\n  if not found or v_candle.close_time is null or v_candle.close <= 0 or v_candle.high < v_candle.low\n     or v_candle.open_time <= coalesce(v_setting.last_processed_open_time, '-infinity'::timestamptz)\n     or v_candle.close_time > now()\n     or v_candle.close_time < now() - interval '3 minutes' then\n    return jsonb_build_object('ok', false, 'action', 'blocked', 'reason', 'Candle is not fresh, final, or newer than checkpoint');\n  end if;\n\n  select coalesce(m.min_notional, 5), coalesce(m.min_quantity, 0),\n         greatest(0, least(12, coalesce(m.quantity_precision, 8))),\n         greatest(0, least(12, coalesce(m.price_precision, 8)))\n  into v_min_notional, v_min_quantity, v_quantity_precision, v_price_precision\n  from public.exchange_markets m\n  join public.exchanges e on e.id = m.exchange_id\n  where m.id = v_setting.market_id\n    and m.is_active = true\n    and e.is_enabled = true\n    and e.supports_spot = true;\n  if not found then\n    return jsonb_build_object('ok', false, 'action', 'blocked', 'reason', 'Market or exchange is disabled');\n  end if;\n\n  insert into public.paper_bot_events(\n    setting_id, account_id, user_id, market_id, candle_id,\n    candle_open_time, signal, snapshot\n  )\n  values (\n    v_setting.id, v_setting.account_id, v_setting.user_id, v_setting.market_id,\n    v_candle.id, v_candle.open_time, v_signal, coalesce(p_snapshot, '{}'::jsonb)\n  )\n  on conflict (setting_id, candle_open_time) do nothing\n  returning id into v_event_id;\n\n  if v_event_id is null then\n    return jsonb_build_object('ok', true, 'action', 'duplicate', 'reason', 'Candle already processed');\n  end if;\n\n  update public.paper_bot_settings\n  set last_processed_open_time = v_candle.open_time,\n      last_heartbeat_at = now(),\n      last_success_at = now(),\n      status = case when user_paused then 'paused' else 'enabled' end,\n      last_error = null,\n      updated_at = now()\n  where id = v_setting.id;\n\n  if v_setting.daily_pnl_date <> (timezone('utc', now()))::date then\n    update public.paper_bot_settings\n    set daily_pnl_date = (timezone('utc', now()))::date,\n        daily_realized_pnl = 0\n    where id = v_setting.id;\n    v_setting.daily_realized_pnl := 0;\n  end if;\n\n  select * into v_position\n  from public.paper_positions\n  where account_id = v_account.id\n    and market_id = v_setting.market_id\n    and status = 'open'\n  order by opened_at\n  limit 1\n  for update;\n\n  if found then\n    update public.paper_positions\n    set mark_price = v_candle.close,\n        unrealized_pnl = (v_candle.close - average_entry_price) * quantity\n    where id = v_position.id;\n  end if;\n\n  -- Stops are evaluated before targets if both were touched inside one candle.\n  if found and (\n    v_signal = 'EXIT_LONG'\n    or (v_position.stop_loss is not null and v_candle.low <= v_position.stop_loss)\n    or (v_position.take_profit is not null and v_candle.high >= v_position.take_profit)\n  ) then\n    if v_position.stop_loss is not null and v_candle.low <= v_position.stop_loss then\n      v_raw_exit := least(v_position.stop_loss, v_candle.open);\n      v_exit_reason := 'Stop loss';\n    elsif v_position.take_profit is not null and v_candle.high >= v_position.take_profit then\n      v_raw_exit := greatest(v_position.take_profit, v_candle.open);\n      v_exit_reason := 'Take profit';\n    else\n      v_raw_exit := v_candle.close;\n      v_exit_reason := 'EMA bearish crossover';\n    end if;\n\n    v_fill := round(v_raw_exit * (1 - v_slippage_rate), v_price_precision);\n    v_fee := v_fill * v_position.quantity * v_fee_rate;\n    select coalesce(sum(fee_amount), 0) into v_entry_fee\n    from public.paper_fills where position_id = v_position.id;\n    v_net := (v_fill - v_position.average_entry_price) * v_position.quantity\n             - v_entry_fee - v_fee;\n\n    insert into public.paper_orders(\n      user_id, account_id, market_id, client_order_id, execution_mode,\n      side, order_type, time_in_force, quantity, status, average_fill_price,\n      filled_quantity, fees_paid, slippage_paid, decision_reason, decision_snapshot\n    )\n    values (\n      v_setting.user_id, v_account.id, v_setting.market_id,\n      v_setting.id::text || ':' || v_candle.id::text || ':exit',\n      'paper', 'sell', 'market', 'IOC', v_position.quantity, 'filled',\n      v_fill, v_position.quantity, v_fee,\n      abs(v_raw_exit - v_fill) * v_position.quantity, v_exit_reason,\n      coalesce(p_snapshot, '{}'::jsonb)\n    )\n    returning id into v_order_id;\n\n    insert into public.paper_fills(\n      user_id, account_id, order_id, position_id, fill_price,\n      fill_quantity, fee_amount, slippage_amount\n    )\n    values (\n      v_setting.user_id, v_account.id, v_order_id, v_position.id,\n      v_fill, v_position.quantity, v_fee,\n      abs(v_raw_exit - v_fill) * v_position.quantity\n    );\n\n    update public.paper_positions\n    set quantity = 0, mark_price = v_fill, realized_pnl = v_net,\n        unrealized_pnl = 0, status = 'closed', closed_at = now()\n    where id = v_position.id;\n\n    update public.paper_accounts\n    set cash_balance = cash_balance + (v_fill * v_position.quantity) - v_fee,\n        realized_pnl = realized_pnl + v_net,\n        updated_at = now()\n    where id = v_account.id;\n\n    update public.paper_bot_settings\n    set daily_realized_pnl = daily_realized_pnl + v_net,\n        updated_at = now()\n    where id = v_setting.id;\n\n    if v_setting.user_paused and not exists (\n      select 1 from public.paper_positions\n      where account_id = v_account.id and status = 'open'\n    ) then\n      update public.paper_bot_settings\n      set enabled = false, status = 'paused', updated_at = now()\n      where id = v_setting.id;\n    end if;\n\n    v_action := 'closed';\n    v_reason := v_exit_reason;\n\n  elsif not found and v_signal = 'ENTRY_LONG' and not v_setting.user_paused then\n    v_risk_pct := greatest(0.05, least(2, coalesce((v_account.risk_settings->>'risk_per_trade_pct')::numeric, 0.5)));\n    v_daily_limit := greatest(0.5, least(10, coalesce((v_account.risk_settings->>'max_daily_loss_pct')::numeric, 2)));\n    v_max_exposure := greatest(1, least(50, coalesce((v_account.risk_settings->>'max_exposure_pct')::numeric, 25)));\n    v_max_positions := least(5, greatest(1, coalesce((v_account.risk_settings->>'max_open_positions')::integer, 1)));\n\n    select count(*) into v_open_count\n    from public.paper_positions\n    where account_id = v_account.id and status = 'open';\n\n    v_equity := v_account.cash_balance + coalesce((\n      select sum(quantity * coalesce(mark_price, average_entry_price))\n      from public.paper_positions\n      where account_id = v_account.id and status = 'open'\n    ), 0);\n\n    v_daily_pnl := v_setting.daily_realized_pnl + coalesce((\n      select sum(unrealized_pnl)\n      from public.paper_positions\n      where account_id = v_account.id and status = 'open'\n    ), 0);\n\n    if v_daily_pnl <= -(v_equity * v_daily_limit / 100) then\n      v_action := 'blocked'; v_reason := 'Daily loss limit reached';\n    elsif v_open_count >= v_max_positions then\n      v_action := 'blocked'; v_reason := 'Maximum open positions reached';\n    elsif p_atr is null or p_atr <= 0 then\n      v_action := 'blocked'; v_reason := 'ATR unavailable';\n    else\n      v_stop_distance := greatest(p_atr * 1.5, v_candle.close * 0.003);\n      select coalesce(sum(quantity * coalesce(mark_price, average_entry_price)), 0)\n      into v_open_exposure\n      from public.paper_positions\n      where account_id = v_account.id and status = 'open';\n      v_remaining_exposure := greatest(0, (v_equity * v_max_exposure / 100) - v_open_exposure);\n\n      v_qty := trunc(least(\n        (v_equity * v_risk_pct / 100) / v_stop_distance,\n        v_remaining_exposure / (v_candle.close * (1 + v_slippage_rate) * (1 + v_fee_rate)),\n        v_account.cash_balance / (v_candle.close * (1 + v_slippage_rate) * (1 + v_fee_rate))\n      ), v_quantity_precision);\n      v_fill := round(v_candle.close * (1 + v_slippage_rate), v_price_precision);\n      v_notional := v_qty * v_fill;\n      v_fee := v_notional * v_fee_rate;\n\n      if v_qty <= 0 or v_qty < v_min_quantity or v_notional < v_min_notional\n         or (v_notional + v_fee) > v_account.cash_balance then\n        v_action := 'blocked'; v_reason := 'Position size below minimum or cash limit';\n      else\n        insert into public.paper_orders(\n          user_id, account_id, market_id, client_order_id, execution_mode,\n          side, order_type, time_in_force, quantity, status, average_fill_price,\n          filled_quantity, fees_paid, slippage_paid, decision_reason, decision_snapshot\n        )\n        values (\n          v_setting.user_id, v_account.id, v_setting.market_id,\n          v_setting.id::text || ':' || v_candle.id::text || ':entry',\n          'paper', 'buy', 'market', 'IOC', v_qty, 'filled', v_fill,\n          v_qty, v_fee, abs(v_fill - v_candle.close) * v_qty,\n          'EMA 9/21 bullish crossover with RSI confirmation',\n          coalesce(p_snapshot, '{}'::jsonb)\n        )\n        returning id into v_order_id;\n\n        insert into public.paper_positions(\n          user_id, account_id, market_id, side, quantity,\n          average_entry_price, mark_price, stop_loss, take_profit,\n          realized_pnl, unrealized_pnl, status\n        )\n        values (\n          v_setting.user_id, v_account.id, v_setting.market_id, 'long',\n          v_qty, v_fill, v_candle.close,\n          round(v_fill - v_stop_distance, v_price_precision),\n          round(v_fill + (v_stop_distance * 2), v_price_precision),\n          0, (v_candle.close - v_fill) * v_qty, 'open'\n        )\n        returning id into v_position_id;\n\n        insert into public.paper_fills(\n          user_id, account_id, order_id, position_id, fill_price,\n          fill_quantity, fee_amount, slippage_amount\n        )\n        values (\n          v_setting.user_id, v_account.id, v_order_id, v_position_id,\n          v_fill, v_qty, v_fee, abs(v_fill - v_candle.close) * v_qty\n        );\n\n        update public.paper_accounts\n        set cash_balance = cash_balance - v_notional - v_fee,\n            updated_at = now()\n        where id = v_account.id;\n\n        v_action := 'opened';\n        v_reason := 'EMA 9/21 bullish crossover with RSI confirmation';\n      end if;\n    end if;\n  end if;\n\n  update public.paper_bot_events\n  set action = v_action, reason = v_reason\n  where id = (\n    select id from public.paper_bot_events\n    where setting_id = v_setting.id and candle_open_time = v_candle.open_time\n  );\n\n  return jsonb_build_object(\n    'ok', true, 'action', v_action, 'reason', v_reason,\n    'candle_open_time', v_candle.open_time, 'signal', v_signal\n  );\nend;\n$function$\n",
      "volatility": "v",
      "security_definer": false
    },
    {
      "args": "",
      "kind": "f",
      "name": "nexus_recover_expired_worker_tasks",
      "result": "integer",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.nexus_recover_expired_worker_tasks()\n RETURNS integer\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO ''\nAS $function$\r\n\r\nDECLARE\r\n  v_recovered integer := 0;\r\n\r\nBEGIN\r\n\r\n  IF auth.role() IS DISTINCT FROM 'service_role' THEN\r\n    RAISE EXCEPTION 'Service role required';\r\n  END IF;\r\n\r\n  WITH recovered AS (\r\n    UPDATE public.nexus_ai_tasks AS t\r\n    SET\r\n      status = CASE\r\n        WHEN t.attempt_count < t.max_attempts\r\n          THEN 'pending'\r\n        ELSE 'failed'\r\n      END,\r\n\r\n      next_retry_at = CASE\r\n        WHEN t.attempt_count < t.max_attempts THEN\r\n          now() + make_interval(\r\n            secs => LEAST(\r\n              900,\r\n              15 * (\r\n                power(\r\n                  2::numeric,\r\n                  LEAST(\r\n                    GREATEST(t.attempt_count - 1, 0),\r\n                    6\r\n                  )\r\n                )\r\n              )::integer\r\n            )\r\n          )\r\n        ELSE NULL\r\n      END,\r\n\r\n      error_message =\r\n        'Worker lease expired; task recovered by NEXUS V7.',\r\n\r\n      last_error_at = now(),\r\n      lease_owner = NULL,\r\n      lease_expires_at = NULL,\r\n      heartbeat_at = NULL\r\n\r\n    WHERE t.status = 'in_progress'\r\n      AND t.worker_id IS NOT NULL\r\n      AND t.lease_expires_at IS NOT NULL\r\n      AND t.lease_expires_at <= now()\r\n\r\n    RETURNING\r\n      t.id,\r\n      t.worker_id,\r\n      t.user_id,\r\n      t.status,\r\n      t.attempt_count\r\n\r\n  ),\r\n\r\n  logged AS (\r\n    INSERT INTO public.nexus_ai_worker_logs (\r\n      worker_id,\r\n      task_id,\r\n      log_level,\r\n      message,\r\n      details,\r\n      user_id\r\n    )\r\n    SELECT\r\n      r.worker_id,\r\n      r.id,\r\n      'warning',\r\n      'Worker lease expired; task recovered by NEXUS V7.',\r\n      jsonb_build_object(\r\n        'new_status', r.status,\r\n        'attempt_count', r.attempt_count\r\n      ),\r\n      r.user_id\r\n\r\n    FROM recovered AS r\r\n\r\n    RETURNING id\r\n  )\r\n\r\n  SELECT count(*)::integer\r\n  INTO v_recovered\r\n  FROM recovered;\r\n\r\n  RETURN v_recovered;\r\n\r\nEND;\r\n$function$\n",
      "volatility": "v",
      "security_definer": true
    },
    {
      "args": "p_task_id uuid, p_decision text, p_notes text",
      "kind": "f",
      "name": "nexus_review_worker_task",
      "result": "jsonb",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.nexus_review_worker_task(p_task_id uuid, p_decision text, p_notes text DEFAULT NULL::text)\n RETURNS jsonb\n LANGUAGE plpgsql\n SET search_path TO ''\nAS $function$\r\nDECLARE\r\n    v_user UUID;\r\n    v_task RECORD;\r\nBEGIN\r\n    v_user := auth.uid();\r\n\r\n    IF v_user IS NULL THEN\r\n        RAISE EXCEPTION 'Authentication required';\r\n    END IF;\r\n\r\n    IF p_decision NOT IN ('approved', 'rejected') THEN\r\n        RAISE EXCEPTION 'Decision must be approved or rejected';\r\n    END IF;\r\n\r\n    SELECT\r\n        t.id,\r\n        t.status,\r\n        t.assigned_by_agent_id,\r\n        a.name AS boss_name\r\n    INTO v_task\r\n    FROM public.nexus_ai_tasks t\r\n    JOIN public.nexus_agents a\r\n      ON a.id = t.assigned_by_agent_id\r\n    WHERE t.id = p_task_id\r\n      AND t.user_id = v_user\r\n      AND a.user_id = v_user\r\n      AND a.name = 'Research Boss'\r\n      AND a.agent_type = 'boss';\r\n\r\n    IF NOT FOUND THEN\r\n        RAISE EXCEPTION 'Task not assigned by your Research Boss';\r\n    END IF;\r\n\r\n    IF v_task.status <> 'completed' THEN\r\n        RAISE EXCEPTION 'Only completed tasks can be reviewed';\r\n    END IF;\r\n\r\n    UPDATE public.nexus_ai_tasks\r\n    SET\r\n        review_status = p_decision,\r\n        review_notes = p_notes,\r\n        reviewed_by_agent_id = v_task.assigned_by_agent_id,\r\n        reviewed_at = now()\r\n    WHERE id = p_task_id\r\n      AND user_id = v_user;\r\n\r\n    RETURN jsonb_build_object(\r\n        'success', true,\r\n        'task_id', p_task_id,\r\n        'review_status', p_decision,\r\n        'reviewed_by', v_task.boss_name,\r\n        'reviewed_at', now()\r\n    );\r\nEND;\r\n$function$\n",
      "volatility": "v",
      "security_definer": false
    },
    {
      "args": "",
      "kind": "f",
      "name": "nexus_set_updated_at",
      "result": "trigger",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.nexus_set_updated_at()\n RETURNS trigger\n LANGUAGE plpgsql\n SET search_path TO ''\nAS $function$\r\nbegin\r\n  new.updated_at := now();\r\n  return new;\r\nend;\r\n$function$\n",
      "volatility": "v",
      "security_definer": false
    },
    {
      "args": "",
      "kind": "f",
      "name": "rls_auto_enable",
      "result": "event_trigger",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.rls_auto_enable()\n RETURNS event_trigger\n LANGUAGE plpgsql\n SECURITY DEFINER\n SET search_path TO 'pg_catalog'\nAS $function$\nDECLARE\n  cmd record;\n  tbl name;\nBEGIN\n  FOR cmd IN\n    SELECT *\n    FROM pg_event_trigger_ddl_commands()\n    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')\n      AND object_type IN ('table','partitioned table')\n  LOOP\n     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN\n      BEGIN\n        SELECT c.relname INTO tbl FROM pg_catalog.pg_class c WHERE c.oid = cmd.objid;\n        EXECUTE format('alter table if exists %I.%I enable row level security', cmd.schema_name, tbl);\n        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;\n      EXCEPTION\n        WHEN OTHERS THEN\n          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;\n      END;\n     ELSE\n        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;\n     END IF;\n  END LOOP;\nEND;\n$function$\n",
      "volatility": "v",
      "security_definer": true
    },
    {
      "args": "p_account_id uuid, p_enabled boolean, p_market_symbol text",
      "kind": "f",
      "name": "set_nexus_paper_bot",
      "result": "jsonb",
      "language": "plpgsql",
      "definition": "CREATE OR REPLACE FUNCTION public.set_nexus_paper_bot(p_account_id uuid, p_enabled boolean, p_market_symbol text DEFAULT 'BTCUSDT'::text)\n RETURNS jsonb\n LANGUAGE plpgsql\n SET search_path TO 'public', 'pg_temp'\nAS $function$\ndeclare\n  v_user uuid := auth.uid();\n  v_market uuid;\n  v_has_open_position boolean := false;\n  v_should_run boolean := false;\n  v_setting public.paper_bot_settings%rowtype;\n  v_latest timestamptz;\nbegin\n  if v_user is null then\n    raise exception 'Authentication required' using errcode = '28000';\n  end if;\n  if p_enabled is null then\n    raise exception 'p_enabled must be true or false';\n  end if;\n  if not exists (\n    select 1 from public.paper_accounts\n    where id = p_account_id and user_id = v_user and status = 'active'\n  ) then\n    raise exception 'Paper account not found or not active';\n  end if;\n\n  -- Lock in the same order as the execution RPC (settings, then account).\n  select * into v_setting\n  from public.paper_bot_settings\n  where account_id = p_account_id\n  for update;\n\n  perform 1 from public.paper_accounts\n  where id = p_account_id and user_id = v_user and status = 'active'\n  for update;\n  if not found then\n    raise exception 'Paper account not found or not active';\n  end if;\n\n  select m.id into v_market\n  from public.exchange_markets m\n  join public.exchanges e on e.id = m.exchange_id\n  where e.code = 'binance'\n    and m.market_symbol = upper(trim(p_market_symbol))\n    and m.market_type = 'spot'\n    and m.is_active = true\n    and e.is_enabled = true\n    and e.supports_spot = true\n  limit 1;\n  if v_market is null then\n    raise exception 'Selected Binance spot market is not available';\n  end if;\n\n  select exists (\n    select 1 from public.paper_positions\n    where account_id = p_account_id and status = 'open'\n  ) into v_has_open_position;\n\n  if v_has_open_position and exists (\n    select 1 from public.paper_positions\n    where account_id = p_account_id and status = 'open' and market_id <> v_market\n  ) then\n    raise exception 'Close the existing position before changing the bot market';\n  end if;\n\n  v_should_run := p_enabled or v_has_open_position;\n\n  select max(open_time) into v_latest\n  from public.market_candles\n  where market_id = v_market and timeframe = '1m' and is_final = true;\n\n  insert into public.paper_bot_settings(\n    account_id, user_id, market_id, enabled, user_paused, status,\n    last_processed_open_time, last_error, updated_at\n  )\n  values (\n    p_account_id, v_user, v_market, v_should_run, not p_enabled,\n    case when p_enabled then 'enabled' else 'paused' end,\n    v_latest, null, now()\n  )\n  on conflict (account_id) do update set\n    market_id = excluded.market_id,\n    enabled = excluded.enabled,\n    user_paused = excluded.user_paused,\n    status = excluded.status,\n    last_processed_open_time = case\n      when excluded.market_id <> public.paper_bot_settings.market_id\n        or (excluded.enabled and public.paper_bot_settings.enabled = false)\n      then excluded.last_processed_open_time\n      else public.paper_bot_settings.last_processed_open_time\n    end,\n    last_error = null,\n    updated_at = now()\n  returning * into v_setting;\n\n  return jsonb_build_object(\n    'ok', true,\n    'account_id', p_account_id,\n    'enabled', v_setting.enabled,\n    'status', v_setting.status,\n    'market_id', v_setting.market_id,\n    'timeframe', v_setting.timeframe,\n    'last_processed_open_time', v_setting.last_processed_open_time\n  );\nend;\n$function$\n",
      "volatility": "v",
      "security_definer": false
    },
    {
      "args": "p_secret text",
      "kind": "f",
      "name": "verify_nexus_paper_runner_secret",
      "result": "boolean",
      "language": "sql",
      "definition": "CREATE OR REPLACE FUNCTION public.verify_nexus_paper_runner_secret(p_secret text)\n RETURNS boolean\n LANGUAGE sql\n SECURITY DEFINER\n SET search_path TO 'public', 'vault', 'pg_temp'\nAS $function$\n  select coalesce(bool_or(decrypted_secret = p_secret), false)\n  from vault.decrypted_secrets\n  where name = 'nexus_paper_runner_secret'\n    and p_secret is not null;\n$function$\n",
      "volatility": "v",
      "security_definer": true
    }
  ],
  "relations": [
    {
      "name": "ai_experiments",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "model_version_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "experiment_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "hypothesis",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'queued'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "dataset_version",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "configuration",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "results",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "started_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "completed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "ai_experiments_pkey",
          "definition": "CREATE UNIQUE INDEX ai_experiments_pkey ON public.ai_experiments USING btree (id)"
        },
        {
          "name": "idx_experiments_user_created",
          "definition": "CREATE INDEX idx_experiments_user_created ON public.ai_experiments USING btree (user_id, created_at DESC)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own experiments",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "ai_experiments_model_version_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (model_version_id) REFERENCES model_versions(id) ON DELETE SET NULL"
        },
        {
          "name": "ai_experiments_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "ai_experiments_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['queued'::text, 'running'::text, 'completed'::text, 'failed'::text, 'cancelled'::text]))"
        },
        {
          "name": "ai_experiments_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "ai_research",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "agent_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "research_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "asset_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "title",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "conclusion",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "confidence",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "evidence",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "source_refs",
          "type": "jsonb",
          "default": "'[]'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "ai_research_pkey",
          "definition": "CREATE UNIQUE INDEX ai_research_pkey ON public.ai_research USING btree (id)"
        },
        {
          "name": "idx_research_user_created",
          "definition": "CREATE INDEX idx_research_user_created ON public.ai_research USING btree (user_id, created_at DESC)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own research",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "ai_research_asset_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE SET NULL"
        },
        {
          "name": "ai_research_confidence_check",
          "type": "c",
          "definition": "CHECK (confidence IS NULL OR confidence >= 0::numeric AND confidence <= 1::numeric)"
        },
        {
          "name": "ai_research_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE SET NULL"
        },
        {
          "name": "ai_research_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "ai_research_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "airdrop_alerts",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "campaign_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "alert_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "title",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "message",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "scheduled_for",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "delivered_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_read",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "metadata",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "airdrop_alerts_pkey",
          "definition": "CREATE UNIQUE INDEX airdrop_alerts_pkey ON public.airdrop_alerts USING btree (id)"
        },
        {
          "name": "idx_airdrop_alerts_user_read",
          "definition": "CREATE INDEX idx_airdrop_alerts_user_read ON public.airdrop_alerts USING btree (user_id, is_read, created_at DESC)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own alerts",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "airdrop_alerts_alert_type_check",
          "type": "c",
          "definition": "CHECK (alert_type = ANY (ARRAY['new_campaign'::text, 'eligibility_change'::text, 'task_deadline'::text, 'snapshot_warning'::text, 'claim_open'::text, 'claim_deadline'::text, 'risk_warning'::text, 'task_verified'::text, 'other'::text]))"
        },
        {
          "name": "airdrop_alerts_campaign_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (campaign_id) REFERENCES airdrop_campaigns(id) ON DELETE CASCADE"
        },
        {
          "name": "airdrop_alerts_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "airdrop_alerts_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "airdrop_campaigns",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "source_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "external_campaign_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "slug",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "project_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "ticker",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "chain_family",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "_text",
          "name": "chain_ids",
          "type": "ARRAY",
          "default": "'{}'::text[]",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "official_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "official_domain",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "text",
          "name": "announcement_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "text",
          "name": "campaign_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "text",
          "name": "terms_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "start_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "end_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 15,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "snapshot_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 16,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "claim_start_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 17,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "claim_end_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 18,
          "generated": null
        },
        {
          "udt": "text",
          "name": "campaign_status",
          "type": "text",
          "default": "'discovered'::text",
          "identity": null,
          "nullable": false,
          "position": 19,
          "generated": null
        },
        {
          "udt": "text",
          "name": "verification_status",
          "type": "text",
          "default": "'unverified'::text",
          "identity": null,
          "nullable": false,
          "position": 20,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "risk_score",
          "type": "integer",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 21,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "risk_flags",
          "type": "jsonb",
          "default": "'[]'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 22,
          "generated": null
        },
        {
          "udt": "text",
          "name": "eligibility_summary",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 23,
          "generated": null
        },
        {
          "udt": "text",
          "name": "requirements_summary",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 24,
          "generated": null
        },
        {
          "udt": "text",
          "name": "reward_description",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 25,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "reward_value_low_usd",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 26,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "reward_value_high_usd",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 27,
          "generated": null
        },
        {
          "udt": "text",
          "name": "reward_value_confidence",
          "type": "text",
          "default": "'unknown'::text",
          "identity": null,
          "nullable": false,
          "position": 28,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "estimated_cost_usd",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 29,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "estimated_time_minutes",
          "type": "integer",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 30,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "source_published_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 31,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_verified_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 32,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_seen_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 33,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "source_payload",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 34,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_published",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 35,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 36,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 37,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "airdrop_campaigns_pkey",
          "definition": "CREATE UNIQUE INDEX airdrop_campaigns_pkey ON public.airdrop_campaigns USING btree (id)"
        },
        {
          "name": "airdrop_campaigns_source_id_external_campaign_id_key",
          "definition": "CREATE UNIQUE INDEX airdrop_campaigns_source_id_external_campaign_id_key ON public.airdrop_campaigns USING btree (source_id, external_campaign_id)"
        },
        {
          "name": "idx_airdrop_campaigns_status_end",
          "definition": "CREATE INDEX idx_airdrop_campaigns_status_end ON public.airdrop_campaigns USING btree (campaign_status, end_at)"
        },
        {
          "name": "idx_airdrop_campaigns_verification",
          "definition": "CREATE INDEX idx_airdrop_campaigns_verification ON public.airdrop_campaigns USING btree (verification_status, risk_score)"
        }
      ],
      "policies": [
        {
          "name": "Published airdrop campaigns readable",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "(is_published = true)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "airdrop_campaigns_campaign_status_check",
          "type": "c",
          "definition": "CHECK (campaign_status = ANY (ARRAY['discovered'::text, 'researching'::text, 'upcoming'::text, 'active'::text, 'ended'::text, 'claim_open'::text, 'claim_closed'::text, 'unknown'::text]))"
        },
        {
          "name": "airdrop_campaigns_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "airdrop_campaigns_reward_value_confidence_check",
          "type": "c",
          "definition": "CHECK (reward_value_confidence = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text, 'unknown'::text]))"
        },
        {
          "name": "airdrop_campaigns_risk_score_check",
          "type": "c",
          "definition": "CHECK (risk_score >= 0 AND risk_score <= 100)"
        },
        {
          "name": "airdrop_campaigns_source_id_external_campaign_id_key",
          "type": "u",
          "definition": "UNIQUE (source_id, external_campaign_id)"
        },
        {
          "name": "airdrop_campaigns_source_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (source_id) REFERENCES airdrop_sources(id) ON DELETE SET NULL"
        },
        {
          "name": "airdrop_campaigns_verification_status_check",
          "type": "c",
          "definition": "CHECK (verification_status = ANY (ARRAY['unverified'::text, 'verified'::text, 'needs_review'::text, 'suspicious'::text, 'rejected'::text]))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "airdrop_discovery_runs",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "source_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "source_code",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "run_status",
          "type": "text",
          "default": "'started'::text",
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "items_found",
          "type": "integer",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "items_saved",
          "type": "integer",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "error_message",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "checked_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "details",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "airdrop_discovery_runs_pkey",
          "definition": "CREATE UNIQUE INDEX airdrop_discovery_runs_pkey ON public.airdrop_discovery_runs USING btree (id)"
        },
        {
          "name": "idx_airdrop_discovery_runs_checked",
          "definition": "CREATE INDEX idx_airdrop_discovery_runs_checked ON public.airdrop_discovery_runs USING btree (checked_at DESC)"
        }
      ],
      "policies": [
        {
          "name": "Authenticated users read discovery runs",
          "roles": [
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "airdrop_discovery_runs_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "airdrop_discovery_runs_run_status_check",
          "type": "c",
          "definition": "CHECK (run_status = ANY (ARRAY['started'::text, 'healthy'::text, 'partial'::text, 'failed'::text]))"
        },
        {
          "name": "airdrop_discovery_runs_source_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (source_id) REFERENCES airdrop_sources(id) ON DELETE SET NULL"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "airdrop_research_reports",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "campaign_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "report_type",
          "type": "text",
          "default": "'campaign_research'::text",
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "title",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "summary",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "thesis",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "evidence_sources",
          "type": "jsonb",
          "default": "'[]'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "risk_analysis",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "generated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "model_version",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_published",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "airdrop_research_reports_pkey",
          "definition": "CREATE UNIQUE INDEX airdrop_research_reports_pkey ON public.airdrop_research_reports USING btree (id)"
        },
        {
          "name": "idx_airdrop_reports_campaign",
          "definition": "CREATE INDEX idx_airdrop_reports_campaign ON public.airdrop_research_reports USING btree (campaign_id, generated_at DESC)"
        }
      ],
      "policies": [
        {
          "name": "Published airdrop reports readable",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "(is_published = true)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "airdrop_research_reports_campaign_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (campaign_id) REFERENCES airdrop_campaigns(id) ON DELETE CASCADE"
        },
        {
          "name": "airdrop_research_reports_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "airdrop_research_reports_report_type_check",
          "type": "c",
          "definition": "CHECK (report_type = ANY (ARRAY['campaign_research'::text, 'hidden_gems'::text, 'weekly_alpha'::text, 'monthly_playbook'::text, 'wallet_eligibility'::text, 'portfolio_defense'::text]))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "airdrop_sources",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "source_code",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "display_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "source_type",
          "type": "text",
          "default": "'aggregator'::text",
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "homepage_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "api_docs_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "terms_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "integration_mode",
          "type": "text",
          "default": "'manual_or_public_feed'::text",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "enabled",
          "type": "boolean",
          "default": "true",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_checked_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "text",
          "name": "health_status",
          "type": "text",
          "default": "'unknown'::text",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 13,
          "generated": null
        },
        {
          "udt": "text",
          "name": "feed_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "airdrop_sources_pkey",
          "definition": "CREATE UNIQUE INDEX airdrop_sources_pkey ON public.airdrop_sources USING btree (id)"
        },
        {
          "name": "airdrop_sources_source_code_key",
          "definition": "CREATE UNIQUE INDEX airdrop_sources_source_code_key ON public.airdrop_sources USING btree (source_code)"
        },
        {
          "name": "idx_airdrop_sources_feed_enabled",
          "definition": "CREATE INDEX idx_airdrop_sources_feed_enabled ON public.airdrop_sources USING btree (enabled) WHERE (feed_url IS NOT NULL)"
        }
      ],
      "policies": [
        {
          "name": "Airdrop sources readable",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "(enabled = true)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "airdrop_sources_health_status_check",
          "type": "c",
          "definition": "CHECK (health_status = ANY (ARRAY['healthy'::text, 'degraded'::text, 'down'::text, 'unknown'::text]))"
        },
        {
          "name": "airdrop_sources_integration_mode_check",
          "type": "c",
          "definition": "CHECK (integration_mode = ANY (ARRAY['official_api'::text, 'public_feed'::text, 'manual_or_public_feed'::text, 'disabled'::text]))"
        },
        {
          "name": "airdrop_sources_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "airdrop_sources_source_code_key",
          "type": "u",
          "definition": "UNIQUE (source_code)"
        },
        {
          "name": "airdrop_sources_source_type_check",
          "type": "c",
          "definition": "CHECK (source_type = ANY (ARRAY['aggregator'::text, 'quest_platform'::text, 'project_official'::text, 'chain_data'::text, 'community'::text]))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "airdrop_task_execution_logs",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "task_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "progress_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "execution_mode",
          "type": "text",
          "default": "'manual'::text",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "execution_status",
          "type": "text",
          "default": "'queued'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "idempotency_key",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "request_summary",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "result_summary",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "error_message",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "started_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "finished_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 13,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "airdrop_task_execution_logs_pkey",
          "definition": "CREATE UNIQUE INDEX airdrop_task_execution_logs_pkey ON public.airdrop_task_execution_logs USING btree (id)"
        },
        {
          "name": "airdrop_task_execution_logs_user_id_idempotency_key_key",
          "definition": "CREATE UNIQUE INDEX airdrop_task_execution_logs_user_id_idempotency_key_key ON public.airdrop_task_execution_logs USING btree (user_id, idempotency_key)"
        }
      ],
      "policies": [
        {
          "name": "Users read own execution logs",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "airdrop_task_execution_logs_execution_mode_check",
          "type": "c",
          "definition": "CHECK (execution_mode = ANY (ARRAY['read_only'::text, 'official_api'::text, 'oauth_with_user_approval'::text, 'wallet_user_approval'::text, 'manual'::text]))"
        },
        {
          "name": "airdrop_task_execution_logs_execution_status_check",
          "type": "c",
          "definition": "CHECK (execution_status = ANY (ARRAY['queued'::text, 'started'::text, 'awaiting_user'::text, 'succeeded'::text, 'failed'::text, 'cancelled'::text, 'blocked'::text]))"
        },
        {
          "name": "airdrop_task_execution_logs_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "airdrop_task_execution_logs_progress_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (progress_id) REFERENCES user_airdrop_task_progress(id) ON DELETE SET NULL"
        },
        {
          "name": "airdrop_task_execution_logs_task_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (task_id) REFERENCES airdrop_tasks(id) ON DELETE SET NULL"
        },
        {
          "name": "airdrop_task_execution_logs_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "airdrop_task_execution_logs_user_id_idempotency_key_key",
          "type": "u",
          "definition": "UNIQUE (user_id, idempotency_key)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "airdrop_tasks",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "campaign_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "external_task_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "title",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "description",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "task_type",
          "type": "text",
          "default": "'other'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "automation_mode",
          "type": "text",
          "default": "'manual'::text",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "action_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "official_domain",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "chain_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "estimated_cost_usd",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "requires_funds",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "requires_wallet_signature",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 13,
          "generated": null
        },
        {
          "udt": "text",
          "name": "verification_method",
          "type": "text",
          "default": "'manual'::text",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "proof_requirements",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 15,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "risk_flags",
          "type": "jsonb",
          "default": "'[]'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 16,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "sequence_no",
          "type": "integer",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 17,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_required",
          "type": "boolean",
          "default": "true",
          "identity": null,
          "nullable": false,
          "position": 18,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 19,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 20,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "airdrop_tasks_campaign_id_external_task_id_key",
          "definition": "CREATE UNIQUE INDEX airdrop_tasks_campaign_id_external_task_id_key ON public.airdrop_tasks USING btree (campaign_id, external_task_id)"
        },
        {
          "name": "airdrop_tasks_pkey",
          "definition": "CREATE UNIQUE INDEX airdrop_tasks_pkey ON public.airdrop_tasks USING btree (id)"
        },
        {
          "name": "idx_airdrop_tasks_campaign",
          "definition": "CREATE INDEX idx_airdrop_tasks_campaign ON public.airdrop_tasks USING btree (campaign_id, sequence_no)"
        }
      ],
      "policies": [
        {
          "name": "Published airdrop tasks readable",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "(EXISTS ( SELECT 1\n   FROM airdrop_campaigns c\n  WHERE ((c.id = airdrop_tasks.campaign_id) AND (c.is_published = true))))",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "airdrop_tasks_automation_mode_check",
          "type": "c",
          "definition": "CHECK (automation_mode = ANY (ARRAY['read_only'::text, 'official_api_allowed'::text, 'user_oauth_approval'::text, 'wallet_approval_required'::text, 'manual'::text, 'unsupported'::text]))"
        },
        {
          "name": "airdrop_tasks_campaign_id_external_task_id_key",
          "type": "u",
          "definition": "UNIQUE (campaign_id, external_task_id)"
        },
        {
          "name": "airdrop_tasks_campaign_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (campaign_id) REFERENCES airdrop_campaigns(id) ON DELETE CASCADE"
        },
        {
          "name": "airdrop_tasks_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "airdrop_tasks_task_type_check",
          "type": "c",
          "definition": "CHECK (task_type = ANY (ARRAY['social'::text, 'community'::text, 'quiz'::text, 'learning'::text, 'referral'::text, 'wallet_connect'::text, 'onchain'::text, 'claim'::text, 'snapshot'::text, 'identity'::text, 'other'::text]))"
        },
        {
          "name": "airdrop_tasks_verification_method_check",
          "type": "c",
          "definition": "CHECK (verification_method = ANY (ARRAY['official_api'::text, 'onchain_read'::text, 'platform_callback'::text, 'manual'::text, 'unknown'::text]))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "airdrop_transaction_approvals",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "campaign_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "task_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "wallet_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "chain_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "to_address",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "contract_address",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "transaction_value",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "token_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "text",
          "name": "decoded_action_summary",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "text",
          "name": "spender_address",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "text",
          "name": "allowance_amount",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "risk_flags",
          "type": "jsonb",
          "default": "'[]'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        },
        {
          "udt": "text",
          "name": "approval_status",
          "type": "text",
          "default": "'needs_review'::text",
          "identity": null,
          "nullable": false,
          "position": 15,
          "generated": null
        },
        {
          "udt": "text",
          "name": "tx_hash",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 16,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "reviewed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 17,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "broadcast_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 18,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "confirmed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 19,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 20,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 21,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "airdrop_transaction_approvals_pkey",
          "definition": "CREATE UNIQUE INDEX airdrop_transaction_approvals_pkey ON public.airdrop_transaction_approvals USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users read own transaction approvals",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "airdrop_transaction_approvals_approval_status_check",
          "type": "c",
          "definition": "CHECK (approval_status = ANY (ARRAY['needs_review'::text, 'approved_by_user'::text, 'rejected'::text, 'broadcast'::text, 'confirmed'::text, 'failed'::text, 'expired'::text]))"
        },
        {
          "name": "airdrop_transaction_approvals_campaign_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (campaign_id) REFERENCES airdrop_campaigns(id) ON DELETE SET NULL"
        },
        {
          "name": "airdrop_transaction_approvals_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "airdrop_transaction_approvals_task_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (task_id) REFERENCES airdrop_tasks(id) ON DELETE SET NULL"
        },
        {
          "name": "airdrop_transaction_approvals_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "airdrop_transaction_approvals_wallet_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (wallet_id) REFERENCES user_wallets(id) ON DELETE SET NULL"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "asset_symbol_aliases",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "exchange_code",
          "type": "text",
          "default": "'*'::text",
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "raw_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "canonical_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "mapping_reason",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "asset_symbol_aliases_exchange_code_raw_symbol_key",
          "definition": "CREATE UNIQUE INDEX asset_symbol_aliases_exchange_code_raw_symbol_key ON public.asset_symbol_aliases USING btree (exchange_code, raw_symbol)"
        },
        {
          "name": "asset_symbol_aliases_pkey",
          "definition": "CREATE UNIQUE INDEX asset_symbol_aliases_pkey ON public.asset_symbol_aliases USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Public can read asset symbol aliases",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "asset_symbol_aliases_canonical_symbol_check",
          "type": "c",
          "definition": "CHECK (length(TRIM(BOTH FROM canonical_symbol)) > 0)"
        },
        {
          "name": "asset_symbol_aliases_exchange_code_check",
          "type": "c",
          "definition": "CHECK (length(TRIM(BOTH FROM exchange_code)) > 0)"
        },
        {
          "name": "asset_symbol_aliases_exchange_code_raw_symbol_key",
          "type": "u",
          "definition": "UNIQUE (exchange_code, raw_symbol)"
        },
        {
          "name": "asset_symbol_aliases_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "asset_symbol_aliases_raw_symbol_check",
          "type": "c",
          "definition": "CHECK (length(TRIM(BOTH FROM raw_symbol)) > 0)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "assets",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "network",
          "type": "text",
          "default": "'native'::text",
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "coingecko_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_stablecoin",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_enabled",
          "type": "boolean",
          "default": "true",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "assets_pkey",
          "definition": "CREATE UNIQUE INDEX assets_pkey ON public.assets USING btree (id)"
        },
        {
          "name": "assets_symbol_network_key",
          "definition": "CREATE UNIQUE INDEX assets_symbol_network_key ON public.assets USING btree (symbol, network)"
        }
      ],
      "policies": [
        {
          "name": "Public can read assets",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "assets_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "assets_symbol_network_key",
          "type": "u",
          "definition": "UNIQUE (symbol, network)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "audit_logs",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "int8",
          "name": "id",
          "type": "bigint",
          "default": null,
          "identity": "ALWAYS",
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "actor_type",
          "type": "text",
          "default": "'system'::text",
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "action",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "entity_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "entity_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "details",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "audit_logs_pkey",
          "definition": "CREATE UNIQUE INDEX audit_logs_pkey ON public.audit_logs USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own audit logs",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "audit_logs_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "audit_logs_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "backtest_runs",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "strategy_version_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "timeframe",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "start_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "end_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "initial_balance",
          "type": "numeric",
          "default": "10000",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'queued'::text",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "config",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "metrics",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "text",
          "name": "error_message",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "started_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "completed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 15,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "backtest_runs_pkey",
          "definition": "CREATE UNIQUE INDEX backtest_runs_pkey ON public.backtest_runs USING btree (id)"
        },
        {
          "name": "idx_backtests_user_created",
          "definition": "CREATE INDEX idx_backtests_user_created ON public.backtest_runs USING btree (user_id, created_at DESC)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own backtests",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "backtest_runs_initial_balance_check",
          "type": "c",
          "definition": "CHECK (initial_balance > 0::numeric)"
        },
        {
          "name": "backtest_runs_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE SET NULL"
        },
        {
          "name": "backtest_runs_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "backtest_runs_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['queued'::text, 'running'::text, 'completed'::text, 'failed'::text, 'cancelled'::text]))"
        },
        {
          "name": "backtest_runs_strategy_version_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (strategy_version_id) REFERENCES strategy_versions(id) ON DELETE SET NULL"
        },
        {
          "name": "backtest_runs_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "data_source_status",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "source_code",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "source_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'not_configured'::text",
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_success_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_error_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "last_error",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "details",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "data_source_status_pkey",
          "definition": "CREATE UNIQUE INDEX data_source_status_pkey ON public.data_source_status USING btree (id)"
        },
        {
          "name": "data_source_status_source_code_key",
          "definition": "CREATE UNIQUE INDEX data_source_status_source_code_key ON public.data_source_status USING btree (source_code)"
        }
      ],
      "policies": [],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "data_source_status_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "data_source_status_source_code_key",
          "type": "u",
          "definition": "UNIQUE (source_code)"
        },
        {
          "name": "data_source_status_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['healthy'::text, 'degraded'::text, 'down'::text, 'not_configured'::text]))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "exchange_markets",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "exchange_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "base_asset_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "quote_asset_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "market_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "market_type",
          "type": "text",
          "default": "'spot'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_active",
          "type": "boolean",
          "default": "true",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "price_precision",
          "type": "integer",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "quantity_precision",
          "type": "integer",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "min_quantity",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "min_notional",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 13,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "exchange_markets_exchange_id_market_symbol_market_type_key",
          "definition": "CREATE UNIQUE INDEX exchange_markets_exchange_id_market_symbol_market_type_key ON public.exchange_markets USING btree (exchange_id, market_symbol, market_type)"
        },
        {
          "name": "exchange_markets_pkey",
          "definition": "CREATE UNIQUE INDEX exchange_markets_pkey ON public.exchange_markets USING btree (id)"
        },
        {
          "name": "idx_markets_base_quote",
          "definition": "CREATE INDEX idx_markets_base_quote ON public.exchange_markets USING btree (base_asset_id, quote_asset_id)"
        },
        {
          "name": "idx_markets_exchange",
          "definition": "CREATE INDEX idx_markets_exchange ON public.exchange_markets USING btree (exchange_id)"
        }
      ],
      "policies": [
        {
          "name": "Public can read exchange markets",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "exchange_markets_base_asset_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (base_asset_id) REFERENCES assets(id) ON DELETE RESTRICT"
        },
        {
          "name": "exchange_markets_exchange_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (exchange_id) REFERENCES exchanges(id) ON DELETE RESTRICT"
        },
        {
          "name": "exchange_markets_exchange_id_market_symbol_market_type_key",
          "type": "u",
          "definition": "UNIQUE (exchange_id, market_symbol, market_type)"
        },
        {
          "name": "exchange_markets_market_type_check",
          "type": "c",
          "definition": "CHECK (market_type = ANY (ARRAY['spot'::text, 'perpetual'::text, 'future'::text, 'option'::text]))"
        },
        {
          "name": "exchange_markets_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "exchange_markets_quote_asset_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (quote_asset_id) REFERENCES assets(id) ON DELETE RESTRICT"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "exchanges",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "code",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "website_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "supports_spot",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "supports_derivatives",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_enabled",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "exchanges_code_key",
          "definition": "CREATE UNIQUE INDEX exchanges_code_key ON public.exchanges USING btree (code)"
        },
        {
          "name": "exchanges_pkey",
          "definition": "CREATE UNIQUE INDEX exchanges_pkey ON public.exchanges USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Public can read exchanges",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "exchanges_code_key",
          "type": "u",
          "definition": "UNIQUE (code)"
        },
        {
          "name": "exchanges_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "market_candles",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "int8",
          "name": "id",
          "type": "bigint",
          "default": null,
          "identity": "ALWAYS",
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "timeframe",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "open_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "close_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "open",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "high",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "low",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "close",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "volume",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "quote_volume",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "trade_count",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_final",
          "type": "boolean",
          "default": "true",
          "identity": null,
          "nullable": false,
          "position": 13,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "source_event_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "ingested_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 15,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_candles_market_time",
          "definition": "CREATE INDEX idx_candles_market_time ON public.market_candles USING btree (market_id, timeframe, open_time DESC)"
        },
        {
          "name": "market_candles_market_id_timeframe_open_time_key",
          "definition": "CREATE UNIQUE INDEX market_candles_market_id_timeframe_open_time_key ON public.market_candles USING btree (market_id, timeframe, open_time)"
        },
        {
          "name": "market_candles_pkey",
          "definition": "CREATE UNIQUE INDEX market_candles_pkey ON public.market_candles USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Public can read candles",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "market_candles_close_check",
          "type": "c",
          "definition": "CHECK (close > 0::numeric)"
        },
        {
          "name": "market_candles_high_check",
          "type": "c",
          "definition": "CHECK (high > 0::numeric)"
        },
        {
          "name": "market_candles_low_check",
          "type": "c",
          "definition": "CHECK (low > 0::numeric)"
        },
        {
          "name": "market_candles_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE CASCADE"
        },
        {
          "name": "market_candles_market_id_timeframe_open_time_key",
          "type": "u",
          "definition": "UNIQUE (market_id, timeframe, open_time)"
        },
        {
          "name": "market_candles_open_check",
          "type": "c",
          "definition": "CHECK (open > 0::numeric)"
        },
        {
          "name": "market_candles_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "market_candles_quote_volume_check",
          "type": "c",
          "definition": "CHECK (quote_volume >= 0::numeric)"
        },
        {
          "name": "market_candles_timeframe_check",
          "type": "c",
          "definition": "CHECK (timeframe = ANY (ARRAY['1s'::text, '1m'::text, '3m'::text, '5m'::text, '15m'::text, '30m'::text, '1h'::text, '2h'::text, '4h'::text, '6h'::text, '8h'::text, '12h'::text, '1d'::text, '3d'::text, '1w'::text, '1M'::text]))"
        },
        {
          "name": "market_candles_trade_count_check",
          "type": "c",
          "definition": "CHECK (trade_count IS NULL OR trade_count >= 0)"
        },
        {
          "name": "market_candles_volume_check",
          "type": "c",
          "definition": "CHECK (volume >= 0::numeric)"
        },
        {
          "name": "valid_candle_ohlc",
          "type": "c",
          "definition": "CHECK (high >= GREATEST(open, close, low) AND low <= LEAST(open, close, high))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "market_tickers",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "int8",
          "name": "id",
          "type": "bigint",
          "default": null,
          "identity": "ALWAYS",
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "last_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "bid_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "ask_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "base_volume_24h",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "quote_volume_24h",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "change_percent_24h",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "high_24h",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "low_24h",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "event_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "ingested_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_tickers_ingested",
          "definition": "CREATE INDEX idx_tickers_ingested ON public.market_tickers USING btree (ingested_at DESC)"
        },
        {
          "name": "market_tickers_market_id_key",
          "definition": "CREATE UNIQUE INDEX market_tickers_market_id_key ON public.market_tickers USING btree (market_id)"
        },
        {
          "name": "market_tickers_pkey",
          "definition": "CREATE UNIQUE INDEX market_tickers_pkey ON public.market_tickers USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Public can read tickers",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "market_tickers_ask_price_check",
          "type": "c",
          "definition": "CHECK (ask_price IS NULL OR ask_price > 0::numeric)"
        },
        {
          "name": "market_tickers_bid_price_check",
          "type": "c",
          "definition": "CHECK (bid_price IS NULL OR bid_price > 0::numeric)"
        },
        {
          "name": "market_tickers_last_price_check",
          "type": "c",
          "definition": "CHECK (last_price IS NULL OR last_price > 0::numeric)"
        },
        {
          "name": "market_tickers_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE CASCADE"
        },
        {
          "name": "market_tickers_market_id_key",
          "type": "u",
          "definition": "UNIQUE (market_id)"
        },
        {
          "name": "market_tickers_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "market_trade_buckets_1s",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "int8",
          "name": "id",
          "type": "bigint",
          "default": null,
          "identity": "ALWAYS",
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "bucket_start",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "open_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "high_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "low_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "close_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "total_base_volume",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "total_quote_volume",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_buy_base_volume",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_sell_base_volume",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_buy_quote_volume",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_sell_quote_volume",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 13,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "agg_trade_count",
          "type": "integer",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "taker_buy_count",
          "type": "integer",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 15,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "taker_sell_count",
          "type": "integer",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 16,
          "generated": null
        },
        {
          "udt": "text",
          "name": "first_agg_trade_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 17,
          "generated": null
        },
        {
          "udt": "text",
          "name": "last_agg_trade_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 18,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "first_trade_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 19,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_trade_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 20,
          "generated": null
        },
        {
          "udt": "text",
          "name": "capture_mode",
          "type": "text",
          "default": "'websocket_continuous'::text",
          "identity": null,
          "nullable": false,
          "position": 21,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "ingested_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 22,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_trade_buckets_1s_market_time",
          "definition": "CREATE INDEX idx_trade_buckets_1s_market_time ON public.market_trade_buckets_1s USING btree (market_id, bucket_start DESC)"
        },
        {
          "name": "idx_trade_buckets_1s_time",
          "definition": "CREATE INDEX idx_trade_buckets_1s_time ON public.market_trade_buckets_1s USING btree (bucket_start DESC)"
        },
        {
          "name": "market_trade_buckets_1s_pkey",
          "definition": "CREATE UNIQUE INDEX market_trade_buckets_1s_pkey ON public.market_trade_buckets_1s USING btree (id)"
        },
        {
          "name": "uq_market_trade_buckets_1s",
          "definition": "CREATE UNIQUE INDEX uq_market_trade_buckets_1s ON public.market_trade_buckets_1s USING btree (market_id, bucket_start)"
        }
      ],
      "policies": [
        {
          "name": "Public can read one-second trade buckets",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "market_trade_buckets_1s_agg_trade_count_check",
          "type": "c",
          "definition": "CHECK (agg_trade_count >= 0)"
        },
        {
          "name": "market_trade_buckets_1s_capture_mode_check",
          "type": "c",
          "definition": "CHECK (capture_mode = ANY (ARRAY['websocket_continuous'::text, 'rest_backfill'::text, 'mixed'::text]))"
        },
        {
          "name": "market_trade_buckets_1s_close_price_check",
          "type": "c",
          "definition": "CHECK (close_price > 0::numeric)"
        },
        {
          "name": "market_trade_buckets_1s_high_price_check",
          "type": "c",
          "definition": "CHECK (high_price > 0::numeric)"
        },
        {
          "name": "market_trade_buckets_1s_low_price_check",
          "type": "c",
          "definition": "CHECK (low_price > 0::numeric)"
        },
        {
          "name": "market_trade_buckets_1s_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE CASCADE"
        },
        {
          "name": "market_trade_buckets_1s_open_price_check",
          "type": "c",
          "definition": "CHECK (open_price > 0::numeric)"
        },
        {
          "name": "market_trade_buckets_1s_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "market_trade_buckets_1s_taker_buy_base_volume_check",
          "type": "c",
          "definition": "CHECK (taker_buy_base_volume >= 0::numeric)"
        },
        {
          "name": "market_trade_buckets_1s_taker_buy_count_check",
          "type": "c",
          "definition": "CHECK (taker_buy_count >= 0)"
        },
        {
          "name": "market_trade_buckets_1s_taker_buy_quote_volume_check",
          "type": "c",
          "definition": "CHECK (taker_buy_quote_volume >= 0::numeric)"
        },
        {
          "name": "market_trade_buckets_1s_taker_sell_base_volume_check",
          "type": "c",
          "definition": "CHECK (taker_sell_base_volume >= 0::numeric)"
        },
        {
          "name": "market_trade_buckets_1s_taker_sell_count_check",
          "type": "c",
          "definition": "CHECK (taker_sell_count >= 0)"
        },
        {
          "name": "market_trade_buckets_1s_taker_sell_quote_volume_check",
          "type": "c",
          "definition": "CHECK (taker_sell_quote_volume >= 0::numeric)"
        },
        {
          "name": "market_trade_buckets_1s_total_base_volume_check",
          "type": "c",
          "definition": "CHECK (total_base_volume >= 0::numeric)"
        },
        {
          "name": "market_trade_buckets_1s_total_quote_volume_check",
          "type": "c",
          "definition": "CHECK (total_quote_volume >= 0::numeric)"
        },
        {
          "name": "uq_market_trade_buckets_1s",
          "type": "u",
          "definition": "UNIQUE (market_id, bucket_start)"
        },
        {
          "name": "valid_trade_bucket_ohlc",
          "type": "c",
          "definition": "CHECK (high_price >= GREATEST(open_price, close_price, low_price) AND low_price <= LEAST(open_price, close_price, high_price))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "market_trade_cursors",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "text",
          "name": "collector_code",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "cursor_value",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_trade_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_success_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_error_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "last_error",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "details",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_market_trade_cursors_success",
          "definition": "CREATE INDEX idx_market_trade_cursors_success ON public.market_trade_cursors USING btree (last_success_at DESC)"
        },
        {
          "name": "market_trade_cursors_pkey",
          "definition": "CREATE UNIQUE INDEX market_trade_cursors_pkey ON public.market_trade_cursors USING btree (collector_code, market_id)"
        }
      ],
      "policies": [],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "market_trade_cursors_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE CASCADE"
        },
        {
          "name": "market_trade_cursors_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (collector_code, market_id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "market_trade_events",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "int8",
          "name": "id",
          "type": "bigint",
          "default": null,
          "identity": "ALWAYS",
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "exchange_trade_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "trade_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "base_quantity",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "quote_quantity",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "aggressor_side",
          "type": "text",
          "default": "'unknown'::text",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_buyer_maker",
          "type": "boolean",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_aggregated",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        },
        {
          "udt": "text",
          "name": "capture_mode",
          "type": "text",
          "default": "'rest_sampled'::text",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "source_event_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "raw_payload",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 13,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "ingested_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_market_trade_events_ingested",
          "definition": "CREATE INDEX idx_market_trade_events_ingested ON public.market_trade_events USING btree (ingested_at DESC)"
        },
        {
          "name": "idx_market_trade_events_market_side_time",
          "definition": "CREATE INDEX idx_market_trade_events_market_side_time ON public.market_trade_events USING btree (market_id, aggressor_side, trade_time DESC)"
        },
        {
          "name": "idx_market_trade_events_market_time",
          "definition": "CREATE INDEX idx_market_trade_events_market_time ON public.market_trade_events USING btree (market_id, trade_time DESC)"
        },
        {
          "name": "idx_market_trade_events_time",
          "definition": "CREATE INDEX idx_market_trade_events_time ON public.market_trade_events USING btree (trade_time DESC)"
        },
        {
          "name": "market_trade_events_pkey",
          "definition": "CREATE UNIQUE INDEX market_trade_events_pkey ON public.market_trade_events USING btree (id)"
        },
        {
          "name": "uq_market_trade_events_exchange_trade",
          "definition": "CREATE UNIQUE INDEX uq_market_trade_events_exchange_trade ON public.market_trade_events USING btree (market_id, exchange_trade_id)"
        }
      ],
      "policies": [
        {
          "name": "Public can read market trade events",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "market_trade_events_aggressor_side_check",
          "type": "c",
          "definition": "CHECK (aggressor_side = ANY (ARRAY['buy'::text, 'sell'::text, 'unknown'::text]))"
        },
        {
          "name": "market_trade_events_base_quantity_check",
          "type": "c",
          "definition": "CHECK (base_quantity > 0::numeric)"
        },
        {
          "name": "market_trade_events_capture_mode_check",
          "type": "c",
          "definition": "CHECK (capture_mode = ANY (ARRAY['rest_sampled'::text, 'websocket_continuous'::text, 'historical_backfill'::text]))"
        },
        {
          "name": "market_trade_events_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE CASCADE"
        },
        {
          "name": "market_trade_events_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "market_trade_events_price_check",
          "type": "c",
          "definition": "CHECK (price > 0::numeric)"
        },
        {
          "name": "market_trade_events_quote_quantity_check",
          "type": "c",
          "definition": "CHECK (quote_quantity >= 0::numeric)"
        },
        {
          "name": "uq_market_trade_events_exchange_trade",
          "type": "u",
          "definition": "UNIQUE (market_id, exchange_trade_id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "model_versions",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "model_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "version_label",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "model_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'experimental'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "metrics",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "artifact_reference",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "model_versions_pkey",
          "definition": "CREATE UNIQUE INDEX model_versions_pkey ON public.model_versions USING btree (id)"
        },
        {
          "name": "model_versions_user_id_model_name_version_label_key",
          "definition": "CREATE UNIQUE INDEX model_versions_user_id_model_name_version_label_key ON public.model_versions USING btree (user_id, model_name, version_label)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own model versions",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "model_versions_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "model_versions_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['experimental'::text, 'testing'::text, 'approved'::text, 'retired'::text]))"
        },
        {
          "name": "model_versions_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "model_versions_user_id_model_name_version_label_key",
          "type": "u",
          "definition": "UNIQUE (user_id, model_name, version_label)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "news_articles",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "source",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "external_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "title",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "summary",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "content_hash",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "published_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "fetched_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "language",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "_text",
          "name": "categories",
          "type": "ARRAY",
          "default": "'{}'::text[]",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "text",
          "name": "sentiment_label",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "sentiment_score",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "credibility_score",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "raw_metadata",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 15,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_news_published",
          "definition": "CREATE INDEX idx_news_published ON public.news_articles USING btree (published_at DESC)"
        },
        {
          "name": "idx_news_source_fetched",
          "definition": "CREATE INDEX idx_news_source_fetched ON public.news_articles USING btree (source, fetched_at DESC)"
        },
        {
          "name": "news_articles_content_hash_key",
          "definition": "CREATE UNIQUE INDEX news_articles_content_hash_key ON public.news_articles USING btree (content_hash)"
        },
        {
          "name": "news_articles_pkey",
          "definition": "CREATE UNIQUE INDEX news_articles_pkey ON public.news_articles USING btree (id)"
        },
        {
          "name": "news_articles_source_external_id_key",
          "definition": "CREATE UNIQUE INDEX news_articles_source_external_id_key ON public.news_articles USING btree (source, external_id)"
        }
      ],
      "policies": [
        {
          "name": "Public can read news",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "news_articles_content_hash_key",
          "type": "u",
          "definition": "UNIQUE (content_hash)"
        },
        {
          "name": "news_articles_credibility_score_check",
          "type": "c",
          "definition": "CHECK (credibility_score IS NULL OR credibility_score >= 0::numeric AND credibility_score <= 1::numeric)"
        },
        {
          "name": "news_articles_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "news_articles_sentiment_label_check",
          "type": "c",
          "definition": "CHECK (sentiment_label IS NULL OR (sentiment_label = ANY (ARRAY['positive'::text, 'negative'::text, 'neutral'::text, 'mixed'::text, 'unknown'::text])))"
        },
        {
          "name": "news_articles_sentiment_score_check",
          "type": "c",
          "definition": "CHECK (sentiment_score IS NULL OR sentiment_score >= '-1'::integer::numeric AND sentiment_score <= 1::numeric)"
        },
        {
          "name": "news_articles_source_external_id_key",
          "type": "u",
          "definition": "UNIQUE (source, external_id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "news_asset_links",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "news_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "asset_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "relevance_score",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "link_reason",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "news_asset_links_pkey",
          "definition": "CREATE UNIQUE INDEX news_asset_links_pkey ON public.news_asset_links USING btree (news_id, asset_id)"
        }
      ],
      "policies": [
        {
          "name": "Public can read news asset links",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "news_asset_links_asset_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE"
        },
        {
          "name": "news_asset_links_news_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (news_id) REFERENCES news_articles(id) ON DELETE CASCADE"
        },
        {
          "name": "news_asset_links_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (news_id, asset_id)"
        },
        {
          "name": "news_asset_links_relevance_score_check",
          "type": "c",
          "definition": "CHECK (relevance_score IS NULL OR relevance_score >= 0::numeric AND relevance_score <= 1::numeric)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_agent_creation_requests",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "template_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "requested_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "requested_department",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "reason",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'pending'::text",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "created_worker_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_agent_creation_requests_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_agent_creation_requests_pkey ON public.nexus_agent_creation_requests USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "agent_requests_insert_own",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "(auth.uid() = user_id)"
        },
        {
          "name": "agent_requests_read_own",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_agent_creation_requests_created_worker_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (created_worker_id) REFERENCES nexus_ai_workers(id)"
        },
        {
          "name": "nexus_agent_creation_requests_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_agent_creation_requests_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text]))"
        },
        {
          "name": "nexus_agent_creation_requests_template_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (template_id) REFERENCES nexus_agent_templates(id)"
        },
        {
          "name": "nexus_agent_creation_requests_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_agent_memory",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "agent_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "memory_type",
          "type": "text",
          "default": "'general'::text",
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "content",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_memory_agent",
          "definition": "CREATE INDEX idx_nexus_memory_agent ON public.nexus_agent_memory USING btree (agent_id)"
        },
        {
          "name": "nexus_agent_memory_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_agent_memory_pkey ON public.nexus_agent_memory USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own memory",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_agent_memory_agent_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (agent_id) REFERENCES nexus_agents(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_agent_memory_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_agent_memory_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_agent_templates",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "template_key",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "template_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "department",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "description",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "default_permissions",
          "type": "jsonb",
          "default": "'[]'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "requires_admin_approval",
          "type": "boolean",
          "default": "true",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_agent_templates_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_agent_templates_pkey ON public.nexus_agent_templates USING btree (id)"
        },
        {
          "name": "nexus_agent_templates_template_key_key",
          "definition": "CREATE UNIQUE INDEX nexus_agent_templates_template_key_key ON public.nexus_agent_templates USING btree (template_key)"
        }
      ],
      "policies": [
        {
          "name": "agent_templates_read",
          "roles": [
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_agent_templates_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_agent_templates_template_key_key",
          "type": "u",
          "definition": "UNIQUE (template_key)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_agent_worker_map",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": "auth.uid()",
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "agent_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "worker_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "department_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_agent_worker_map_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_agent_worker_map_pkey ON public.nexus_agent_worker_map USING btree (id)"
        },
        {
          "name": "nexus_agent_worker_map_user_id_agent_id_worker_id_key",
          "definition": "CREATE UNIQUE INDEX nexus_agent_worker_map_user_id_agent_id_worker_id_key ON public.nexus_agent_worker_map USING btree (user_id, agent_id, worker_id)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own worker mappings",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_agent_worker_map_agent_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (agent_id) REFERENCES nexus_agents(id)"
        },
        {
          "name": "nexus_agent_worker_map_department_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (department_id) REFERENCES nexus_departments(id)"
        },
        {
          "name": "nexus_agent_worker_map_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_agent_worker_map_user_id_agent_id_worker_id_key",
          "type": "u",
          "definition": "UNIQUE (user_id, agent_id, worker_id)"
        },
        {
          "name": "nexus_agent_worker_map_worker_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (worker_id) REFERENCES nexus_ai_workers(id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_agents",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "role",
          "type": "text",
          "default": "'general'::text",
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "skills",
          "type": "jsonb",
          "default": "'[]'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "instructions",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'idle'::text",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "config",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "parent_agent_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "agent_level",
          "type": "integer",
          "default": "3",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "department_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "text",
          "name": "agent_type",
          "type": "text",
          "default": "'worker'::text",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_agents_department",
          "definition": "CREATE INDEX idx_nexus_agents_department ON public.nexus_agents USING btree (department_id)"
        },
        {
          "name": "idx_nexus_agents_parent",
          "definition": "CREATE INDEX idx_nexus_agents_parent ON public.nexus_agents USING btree (parent_agent_id)"
        },
        {
          "name": "idx_nexus_agents_user",
          "definition": "CREATE INDEX idx_nexus_agents_user ON public.nexus_agents USING btree (user_id)"
        },
        {
          "name": "nexus_agents_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_agents_pkey ON public.nexus_agents USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own agents",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_agents_agent_type_check",
          "type": "c",
          "definition": "CHECK (agent_type = ANY (ARRAY['main'::text, 'boss'::text, 'mini_boss'::text, 'worker'::text]))"
        },
        {
          "name": "nexus_agents_department_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (department_id) REFERENCES nexus_departments(id) ON DELETE SET NULL"
        },
        {
          "name": "nexus_agents_parent_agent_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (parent_agent_id) REFERENCES nexus_agents(id) ON DELETE SET NULL"
        },
        {
          "name": "nexus_agents_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_agents_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['idle'::text, 'queued'::text, 'running'::text, 'paused'::text, 'error'::text]))"
        },
        {
          "name": "nexus_agents_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_ai_models",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "model_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "provider",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "source_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "model_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "license",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "free_api_available",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "api_endpoint",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "benchmark_score",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "reliability_score",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "text",
          "name": "security_status",
          "type": "text",
          "default": "'pending'::text",
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "text",
          "name": "discovery_status",
          "type": "text",
          "default": "'discovered'::text",
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_checked_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 15,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_ai_models_model_name_provider_key",
          "definition": "CREATE UNIQUE INDEX nexus_ai_models_model_name_provider_key ON public.nexus_ai_models USING btree (model_name, provider)"
        },
        {
          "name": "nexus_ai_models_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_ai_models_pkey ON public.nexus_ai_models USING btree (id)"
        },
        {
          "name": "nexus_ai_models_status_idx",
          "definition": "CREATE INDEX nexus_ai_models_status_idx ON public.nexus_ai_models USING btree (discovery_status)"
        }
      ],
      "policies": [],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_ai_models_model_name_provider_key",
          "type": "u",
          "definition": "UNIQUE (model_name, provider)"
        },
        {
          "name": "nexus_ai_models_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_ai_tasks",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "worker_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "task_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "task_title",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "task_description",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "priority",
          "type": "integer",
          "default": "5",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'pending'::text",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "input_data",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "result_data",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "error_message",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "started_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "completed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": "auth.uid()",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "parent_task_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 15,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "assigned_by_agent_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 16,
          "generated": null
        },
        {
          "udt": "text",
          "name": "review_status",
          "type": "text",
          "default": "'not_reviewed'::text",
          "identity": null,
          "nullable": true,
          "position": 17,
          "generated": null
        },
        {
          "udt": "text",
          "name": "review_notes",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 18,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "reviewed_by_agent_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 19,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "reviewed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 20,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "attempt_count",
          "type": "integer",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 21,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "max_attempts",
          "type": "integer",
          "default": "3",
          "identity": null,
          "nullable": false,
          "position": 22,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "next_retry_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 23,
          "generated": null
        },
        {
          "udt": "text",
          "name": "lease_owner",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 24,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "lease_expires_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 25,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "heartbeat_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 26,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_error_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 27,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_tasks_assigned_by",
          "definition": "CREATE INDEX idx_nexus_tasks_assigned_by ON public.nexus_ai_tasks USING btree (assigned_by_agent_id)"
        },
        {
          "name": "idx_nexus_tasks_parent",
          "definition": "CREATE INDEX idx_nexus_tasks_parent ON public.nexus_ai_tasks USING btree (parent_task_id)"
        },
        {
          "name": "idx_nexus_tasks_review_status",
          "definition": "CREATE INDEX idx_nexus_tasks_review_status ON public.nexus_ai_tasks USING btree (user_id, review_status)"
        },
        {
          "name": "nexus_ai_tasks_expired_leases_v7_idx",
          "definition": "CREATE INDEX nexus_ai_tasks_expired_leases_v7_idx ON public.nexus_ai_tasks USING btree (lease_expires_at) WHERE ((status = 'in_progress'::text) AND (lease_expires_at IS NOT NULL))"
        },
        {
          "name": "nexus_ai_tasks_one_active_task_per_worker_uidx",
          "definition": "CREATE UNIQUE INDEX nexus_ai_tasks_one_active_task_per_worker_uidx ON public.nexus_ai_tasks USING btree (worker_id) WHERE ((status = 'in_progress'::text) AND (worker_id IS NOT NULL))"
        },
        {
          "name": "nexus_ai_tasks_pending_queue_v7_idx",
          "definition": "CREATE INDEX nexus_ai_tasks_pending_queue_v7_idx ON public.nexus_ai_tasks USING btree (priority, created_at) WHERE (status = 'pending'::text)"
        },
        {
          "name": "nexus_ai_tasks_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_ai_tasks_pkey ON public.nexus_ai_tasks USING btree (id)"
        },
        {
          "name": "nexus_ai_tasks_status_idx",
          "definition": "CREATE INDEX nexus_ai_tasks_status_idx ON public.nexus_ai_tasks USING btree (status, priority, created_at)"
        },
        {
          "name": "nexus_ai_tasks_worker_status_v7_idx",
          "definition": "CREATE INDEX nexus_ai_tasks_worker_status_v7_idx ON public.nexus_ai_tasks USING btree (worker_id, status) WHERE (worker_id IS NOT NULL)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own AI tasks",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_ai_tasks_assigned_by_agent_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (assigned_by_agent_id) REFERENCES nexus_agents(id)"
        },
        {
          "name": "nexus_ai_tasks_attempt_count_check",
          "type": "c",
          "definition": "CHECK (attempt_count >= 0)"
        },
        {
          "name": "nexus_ai_tasks_max_attempts_check",
          "type": "c",
          "definition": "CHECK (max_attempts >= 1 AND max_attempts <= 10)"
        },
        {
          "name": "nexus_ai_tasks_parent_task_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (parent_task_id) REFERENCES nexus_ai_tasks(id)"
        },
        {
          "name": "nexus_ai_tasks_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_ai_tasks_reviewed_by_agent_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (reviewed_by_agent_id) REFERENCES nexus_agents(id)"
        },
        {
          "name": "nexus_ai_tasks_worker_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (worker_id) REFERENCES nexus_ai_workers(id) ON DELETE SET NULL"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_ai_worker_logs",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "worker_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "task_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "log_level",
          "type": "text",
          "default": "'info'::text",
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "message",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "details",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": "auth.uid()",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_ai_worker_logs_created_idx",
          "definition": "CREATE INDEX nexus_ai_worker_logs_created_idx ON public.nexus_ai_worker_logs USING btree (created_at DESC)"
        },
        {
          "name": "nexus_ai_worker_logs_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_ai_worker_logs_pkey ON public.nexus_ai_worker_logs USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users create own AI worker logs",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "((auth.uid() = user_id) AND (EXISTS ( SELECT 1\n   FROM nexus_ai_tasks t\n  WHERE ((t.id = nexus_ai_worker_logs.task_id) AND (t.user_id = auth.uid())))))"
        },
        {
          "name": "Users read own AI worker logs",
          "roles": [
            "authenticated"
          ],
          "using": "((auth.uid() = user_id) AND (EXISTS ( SELECT 1\n   FROM nexus_ai_tasks t\n  WHERE ((t.id = nexus_ai_worker_logs.task_id) AND (t.user_id = auth.uid())))))",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_ai_worker_logs_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_ai_worker_logs_task_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (task_id) REFERENCES nexus_ai_tasks(id) ON DELETE SET NULL"
        },
        {
          "name": "nexus_ai_worker_logs_worker_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (worker_id) REFERENCES nexus_ai_workers(id) ON DELETE SET NULL"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_ai_workers",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "worker_key",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "worker_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "department",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "description",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'inactive'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "parent_worker_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_ai_workers_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_ai_workers_pkey ON public.nexus_ai_workers USING btree (id)"
        },
        {
          "name": "nexus_ai_workers_worker_key_key",
          "definition": "CREATE UNIQUE INDEX nexus_ai_workers_worker_key_key ON public.nexus_ai_workers USING btree (worker_key)"
        }
      ],
      "policies": [
        {
          "name": "workers_read_authenticated",
          "roles": [
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_ai_workers_parent_worker_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (parent_worker_id) REFERENCES nexus_ai_workers(id)"
        },
        {
          "name": "nexus_ai_workers_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_ai_workers_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['inactive'::text, 'active'::text, 'paused'::text, 'disabled'::text]))"
        },
        {
          "name": "nexus_ai_workers_worker_key_key",
          "type": "u",
          "definition": "UNIQUE (worker_key)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_airdrop_alerts",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "campaign_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "alert_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "title",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "message",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_read",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_airdrop_alerts",
          "definition": "CREATE INDEX idx_nexus_airdrop_alerts ON public.nexus_airdrop_alerts USING btree (user_id, created_at DESC)"
        },
        {
          "name": "nexus_airdrop_alerts_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_airdrop_alerts_pkey ON public.nexus_airdrop_alerts USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "user_alerts_read_own",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_airdrop_alerts_campaign_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (campaign_id) REFERENCES nexus_airdrop_campaigns(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_airdrop_alerts_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_airdrop_alerts_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_airdrop_campaigns",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "project_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "blockchain",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "project_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "campaign_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "campaign_type",
          "type": "text",
          "default": "'airdrop'::text",
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "reward_description",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "eligibility_rules",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "source_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "risk_status",
          "type": "text",
          "default": "'unreviewed'::text",
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "text",
          "name": "campaign_status",
          "type": "text",
          "default": "'discovered'::text",
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "discovered_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_airdrop_campaign_risk",
          "definition": "CREATE INDEX idx_nexus_airdrop_campaign_risk ON public.nexus_airdrop_campaigns USING btree (risk_status)"
        },
        {
          "name": "idx_nexus_airdrop_campaign_status",
          "definition": "CREATE INDEX idx_nexus_airdrop_campaign_status ON public.nexus_airdrop_campaigns USING btree (campaign_status)"
        },
        {
          "name": "nexus_airdrop_campaigns_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_airdrop_campaigns_pkey ON public.nexus_airdrop_campaigns USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "airdrop_campaigns_read",
          "roles": [
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_airdrop_campaigns_campaign_status_check",
          "type": "c",
          "definition": "CHECK (campaign_status = ANY (ARRAY['discovered'::text, 'active'::text, 'ended'::text, 'claimable'::text, 'rejected'::text]))"
        },
        {
          "name": "nexus_airdrop_campaigns_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_airdrop_campaigns_risk_status_check",
          "type": "c",
          "definition": "CHECK (risk_status = ANY (ARRAY['unreviewed'::text, 'low'::text, 'medium'::text, 'high'::text, 'scam'::text]))"
        },
        {
          "name": "nexus_airdrop_campaigns_source_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (source_id) REFERENCES nexus_airdrop_sources(id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_airdrop_sources",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "source_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "source_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "source_type",
          "type": "text",
          "default": "'website'::text",
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "trust_status",
          "type": "text",
          "default": "'unverified'::text",
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_airdrop_sources_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_airdrop_sources_pkey ON public.nexus_airdrop_sources USING btree (id)"
        },
        {
          "name": "nexus_airdrop_sources_source_url_key",
          "definition": "CREATE UNIQUE INDEX nexus_airdrop_sources_source_url_key ON public.nexus_airdrop_sources USING btree (source_url)"
        }
      ],
      "policies": [
        {
          "name": "airdrop_sources_read",
          "roles": [
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_airdrop_sources_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_airdrop_sources_source_url_key",
          "type": "u",
          "definition": "UNIQUE (source_url)"
        },
        {
          "name": "nexus_airdrop_sources_trust_status_check",
          "type": "c",
          "definition": "CHECK (trust_status = ANY (ARRAY['unverified'::text, 'verified'::text, 'suspicious'::text, 'blocked'::text]))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_airdrop_tasks",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "campaign_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "task_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "task_description",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "task_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "requires_wallet",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "requires_transaction",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "requires_human_action",
          "type": "boolean",
          "default": "true",
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "task_status",
          "type": "text",
          "default": "'pending'::text",
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_airdrop_tasks_campaign",
          "definition": "CREATE INDEX idx_nexus_airdrop_tasks_campaign ON public.nexus_airdrop_tasks USING btree (campaign_id)"
        },
        {
          "name": "nexus_airdrop_tasks_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_airdrop_tasks_pkey ON public.nexus_airdrop_tasks USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "airdrop_tasks_read",
          "roles": [
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_airdrop_tasks_campaign_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (campaign_id) REFERENCES nexus_airdrop_campaigns(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_airdrop_tasks_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_airdrop_tasks_task_status_check",
          "type": "c",
          "definition": "CHECK (task_status = ANY (ARRAY['pending'::text, 'verified'::text, 'disabled'::text]))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_approvals",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "agent_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "task_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "action_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "action_details",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'pending'::text",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "reviewed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_approvals_user",
          "definition": "CREATE INDEX idx_nexus_approvals_user ON public.nexus_approvals USING btree (user_id, status)"
        },
        {
          "name": "nexus_approvals_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_approvals_pkey ON public.nexus_approvals USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own approvals",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_approvals_agent_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (agent_id) REFERENCES nexus_agents(id) ON DELETE SET NULL"
        },
        {
          "name": "nexus_approvals_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_approvals_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text]))"
        },
        {
          "name": "nexus_approvals_task_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (task_id) REFERENCES nexus_tasks(id) ON DELETE SET NULL"
        },
        {
          "name": "nexus_approvals_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_core",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "core_name",
          "type": "text",
          "default": "'NEXUS CORE'::text",
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "system_instructions",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'active'::text",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "config",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_core_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_core_pkey ON public.nexus_core USING btree (id)"
        },
        {
          "name": "nexus_core_user_id_key",
          "definition": "CREATE UNIQUE INDEX nexus_core_user_id_key ON public.nexus_core USING btree (user_id)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own core",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_core_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_core_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['active'::text, 'paused'::text]))"
        },
        {
          "name": "nexus_core_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_core_user_id_key",
          "type": "u",
          "definition": "UNIQUE (user_id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_departments",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "description",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "boss_agent_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'active'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "config",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_departments_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_departments_pkey ON public.nexus_departments USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own departments",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_departments_boss_agent_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (boss_agent_id) REFERENCES nexus_agents(id) ON DELETE SET NULL"
        },
        {
          "name": "nexus_departments_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_departments_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['active'::text, 'paused'::text]))"
        },
        {
          "name": "nexus_departments_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_security_audit_logs",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "worker_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "action",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "details",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_security_audit_logs_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_security_audit_logs_pkey ON public.nexus_security_audit_logs USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "audit_read_own",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_security_audit_logs_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_security_audit_logs_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL"
        },
        {
          "name": "nexus_security_audit_logs_worker_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (worker_id) REFERENCES nexus_ai_workers(id) ON DELETE SET NULL"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_task_logs",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "task_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "agent_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "event_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "message",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "details",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_logs_task",
          "definition": "CREATE INDEX idx_nexus_logs_task ON public.nexus_task_logs USING btree (task_id)"
        },
        {
          "name": "idx_nexus_logs_user",
          "definition": "CREATE INDEX idx_nexus_logs_user ON public.nexus_task_logs USING btree (user_id)"
        },
        {
          "name": "nexus_task_logs_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_task_logs_pkey ON public.nexus_task_logs USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users insert own logs",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "(auth.uid() = user_id)"
        },
        {
          "name": "Users read own logs",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_task_logs_agent_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (agent_id) REFERENCES nexus_agents(id) ON DELETE SET NULL"
        },
        {
          "name": "nexus_task_logs_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_task_logs_task_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (task_id) REFERENCES nexus_tasks(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_task_logs_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_tasks",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "agent_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "title",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "description",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "task_type",
          "type": "text",
          "default": "'general'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'pending'::text",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "input_data",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "result",
          "type": "jsonb",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "error_message",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "completed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_tasks_agent",
          "definition": "CREATE INDEX idx_nexus_tasks_agent ON public.nexus_tasks USING btree (agent_id)"
        },
        {
          "name": "idx_nexus_tasks_user_status",
          "definition": "CREATE INDEX idx_nexus_tasks_user_status ON public.nexus_tasks USING btree (user_id, status)"
        },
        {
          "name": "nexus_tasks_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_tasks_pkey ON public.nexus_tasks USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own tasks",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_tasks_agent_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (agent_id) REFERENCES nexus_agents(id) ON DELETE SET NULL"
        },
        {
          "name": "nexus_tasks_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_tasks_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['pending'::text, 'queued'::text, 'running'::text, 'completed'::text, 'failed'::text, 'cancelled'::text]))"
        },
        {
          "name": "nexus_tasks_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_transaction_approvals",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "wallet_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "campaign_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "chain_id",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "transaction_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "recipient_address",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "token_address",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "amount",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "transaction_data_hash",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "text",
          "name": "risk_level",
          "type": "text",
          "default": "'unreviewed'::text",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'pending'::text",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "reviewed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "expires_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 15,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_tx_created",
          "definition": "CREATE INDEX idx_nexus_tx_created ON public.nexus_transaction_approvals USING btree (created_at DESC)"
        },
        {
          "name": "idx_nexus_tx_user_status",
          "definition": "CREATE INDEX idx_nexus_tx_user_status ON public.nexus_transaction_approvals USING btree (user_id, status)"
        },
        {
          "name": "nexus_transaction_approvals_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_transaction_approvals_pkey ON public.nexus_transaction_approvals USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "transaction_insert_own",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "((auth.uid() = user_id) AND (EXISTS ( SELECT 1\n   FROM nexus_wallet_connections w\n  WHERE ((w.id = nexus_transaction_approvals.wallet_id) AND (w.user_id = auth.uid())))))"
        },
        {
          "name": "transaction_read_own",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_transaction_approvals_campaign_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (campaign_id) REFERENCES nexus_airdrop_campaigns(id)"
        },
        {
          "name": "nexus_transaction_approvals_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_transaction_approvals_risk_level_check",
          "type": "c",
          "definition": "CHECK (risk_level = ANY (ARRAY['unreviewed'::text, 'low'::text, 'medium'::text, 'high'::text, 'blocked'::text]))"
        },
        {
          "name": "nexus_transaction_approvals_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text, 'expired'::text, 'executed'::text]))"
        },
        {
          "name": "nexus_transaction_approvals_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_transaction_approvals_wallet_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (wallet_id) REFERENCES nexus_wallet_connections(id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_user_campaigns",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "campaign_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "participation_status",
          "type": "text",
          "default": "'interested'::text",
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "joined_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_user_campaigns",
          "definition": "CREATE INDEX idx_nexus_user_campaigns ON public.nexus_user_campaigns USING btree (user_id, participation_status)"
        },
        {
          "name": "nexus_user_campaigns_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_user_campaigns_pkey ON public.nexus_user_campaigns USING btree (id)"
        },
        {
          "name": "nexus_user_campaigns_user_id_campaign_id_key",
          "definition": "CREATE UNIQUE INDEX nexus_user_campaigns_user_id_campaign_id_key ON public.nexus_user_campaigns USING btree (user_id, campaign_id)"
        }
      ],
      "policies": [
        {
          "name": "user_campaigns_insert_own",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "(auth.uid() = user_id)"
        },
        {
          "name": "user_campaigns_read_own",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_user_campaigns_campaign_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (campaign_id) REFERENCES nexus_airdrop_campaigns(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_user_campaigns_participation_status_check",
          "type": "c",
          "definition": "CHECK (participation_status = ANY (ARRAY['interested'::text, 'joined'::text, 'completed'::text, 'claimed'::text, 'abandoned'::text]))"
        },
        {
          "name": "nexus_user_campaigns_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_user_campaigns_user_id_campaign_id_key",
          "type": "u",
          "definition": "UNIQUE (user_id, campaign_id)"
        },
        {
          "name": "nexus_user_campaigns_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_user_task_progress",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "task_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "progress_status",
          "type": "text",
          "default": "'pending'::text",
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "evidence_url",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "submitted_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "verified_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_nexus_user_task_progress",
          "definition": "CREATE INDEX idx_nexus_user_task_progress ON public.nexus_user_task_progress USING btree (user_id, progress_status)"
        },
        {
          "name": "nexus_user_task_progress_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_user_task_progress_pkey ON public.nexus_user_task_progress USING btree (id)"
        },
        {
          "name": "nexus_user_task_progress_user_id_task_id_key",
          "definition": "CREATE UNIQUE INDEX nexus_user_task_progress_user_id_task_id_key ON public.nexus_user_task_progress USING btree (user_id, task_id)"
        }
      ],
      "policies": [
        {
          "name": "user_task_progress_insert_own",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "(auth.uid() = user_id)"
        },
        {
          "name": "user_task_progress_read_own",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_user_task_progress_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_user_task_progress_progress_status_check",
          "type": "c",
          "definition": "CHECK (progress_status = ANY (ARRAY['pending'::text, 'in_progress'::text, 'submitted'::text, 'verified'::text, 'rejected'::text]))"
        },
        {
          "name": "nexus_user_task_progress_task_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (task_id) REFERENCES nexus_airdrop_tasks(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_user_task_progress_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_user_task_progress_user_id_task_id_key",
          "type": "u",
          "definition": "UNIQUE (user_id, task_id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_wallet_connections",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "wallet_address",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "chain",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "wallet_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_primary",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_wallet_connections_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_wallet_connections_pkey ON public.nexus_wallet_connections USING btree (id)"
        },
        {
          "name": "nexus_wallet_connections_user_id_wallet_address_chain_key",
          "definition": "CREATE UNIQUE INDEX nexus_wallet_connections_user_id_wallet_address_chain_key ON public.nexus_wallet_connections USING btree (user_id, wallet_address, chain)"
        }
      ],
      "policies": [
        {
          "name": "wallet_delete_own",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "DELETE",
          "with_check": null
        },
        {
          "name": "wallet_insert_own",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "(auth.uid() = user_id)"
        },
        {
          "name": "wallet_select_own",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "SELECT",
          "with_check": null
        },
        {
          "name": "wallet_update_own",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "UPDATE",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_wallet_connections_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_wallet_connections_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_wallet_connections_user_id_wallet_address_chain_key",
          "type": "u",
          "definition": "UNIQUE (user_id, wallet_address, chain)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "nexus_worker_permissions",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "worker_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "permission",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "requires_approval",
          "type": "boolean",
          "default": "true",
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "nexus_worker_permissions_pkey",
          "definition": "CREATE UNIQUE INDEX nexus_worker_permissions_pkey ON public.nexus_worker_permissions USING btree (id)"
        },
        {
          "name": "nexus_worker_permissions_worker_id_permission_key",
          "definition": "CREATE UNIQUE INDEX nexus_worker_permissions_worker_id_permission_key ON public.nexus_worker_permissions USING btree (worker_id, permission)"
        }
      ],
      "policies": [
        {
          "name": "permissions_read_authenticated",
          "roles": [
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "nexus_worker_permissions_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "nexus_worker_permissions_worker_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (worker_id) REFERENCES nexus_ai_workers(id) ON DELETE CASCADE"
        },
        {
          "name": "nexus_worker_permissions_worker_id_permission_key",
          "type": "u",
          "definition": "UNIQUE (worker_id, permission)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "orderbook_snapshots",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "int8",
          "name": "id",
          "type": "bigint",
          "default": null,
          "identity": "ALWAYS",
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "best_bid",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "best_ask",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "spread",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "bids",
          "type": "jsonb",
          "default": "'[]'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "asks",
          "type": "jsonb",
          "default": "'[]'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "snapshot_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "ingested_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_orderbook_market_time",
          "definition": "CREATE INDEX idx_orderbook_market_time ON public.orderbook_snapshots USING btree (market_id, snapshot_time DESC)"
        },
        {
          "name": "orderbook_snapshots_pkey",
          "definition": "CREATE UNIQUE INDEX orderbook_snapshots_pkey ON public.orderbook_snapshots USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Public can read orderbook snapshots",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "orderbook_snapshots_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE CASCADE"
        },
        {
          "name": "orderbook_snapshots_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "paper_accounts",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "account_name",
          "type": "text",
          "default": "'NEXUS Demo Account'::text",
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "currency",
          "type": "text",
          "default": "'USD'::text",
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "initial_balance",
          "type": "numeric",
          "default": "10000",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "cash_balance",
          "type": "numeric",
          "default": "10000",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "realized_pnl",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'active'::text",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "risk_settings",
          "type": "jsonb",
          "default": "'{\"leverage\": 1, \"max_exposure_pct\": 50, \"max_daily_loss_pct\": 2, \"max_open_positions\": 5, \"risk_per_trade_pct\": 0.5}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "paper_accounts_id_user_id_unique",
          "definition": "CREATE UNIQUE INDEX paper_accounts_id_user_id_unique ON public.paper_accounts USING btree (id, user_id)"
        },
        {
          "name": "paper_accounts_one_open_demo_per_user",
          "definition": "CREATE UNIQUE INDEX paper_accounts_one_open_demo_per_user ON public.paper_accounts USING btree (user_id) WHERE (status <> 'closed'::text)"
        },
        {
          "name": "paper_accounts_pkey",
          "definition": "CREATE UNIQUE INDEX paper_accounts_pkey ON public.paper_accounts USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users can create own paper accounts",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "((( SELECT auth.uid() AS uid) = user_id) AND (initial_balance = (10000)::numeric) AND (cash_balance = (10000)::numeric) AND (currency = 'USD'::text) AND (status = 'active'::text))"
        },
        {
          "name": "Users can lock own paper accounts",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "UPDATE",
          "with_check": "(( SELECT auth.uid() AS uid) = user_id)"
        },
        {
          "name": "Users can read own paper accounts",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [
        {
          "name": "trg_paper_accounts_updated_at",
          "event": "UPDATE",
          "timing": "BEFORE",
          "condition": null,
          "statement": "EXECUTE FUNCTION nexus_set_updated_at()",
          "orientation": "ROW"
        }
      ],
      "rls_forced": false,
      "constraints": [
        {
          "name": "paper_accounts_currency_check",
          "type": "c",
          "definition": "CHECK (currency = 'USD'::text)"
        },
        {
          "name": "paper_accounts_initial_balance_check",
          "type": "c",
          "definition": "CHECK (initial_balance = 10000::numeric)"
        },
        {
          "name": "paper_accounts_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "paper_accounts_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['active'::text, 'paused'::text, 'closed'::text]))"
        },
        {
          "name": "paper_accounts_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "paper_bot_events",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "int8",
          "name": "id",
          "type": "bigint",
          "default": null,
          "identity": "ALWAYS",
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "setting_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "account_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "candle_id",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "candle_open_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "signal",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "action",
          "type": "text",
          "default": "'none'::text",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "reason",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "snapshot",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_paper_bot_events_account_time",
          "definition": "CREATE INDEX idx_paper_bot_events_account_time ON public.paper_bot_events USING btree (account_id, created_at DESC)"
        },
        {
          "name": "paper_bot_events_once_per_candle",
          "definition": "CREATE UNIQUE INDEX paper_bot_events_once_per_candle ON public.paper_bot_events USING btree (setting_id, candle_open_time)"
        },
        {
          "name": "paper_bot_events_pkey",
          "definition": "CREATE UNIQUE INDEX paper_bot_events_pkey ON public.paper_bot_events USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own paper bot events",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "paper_bot_events_account_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (account_id) REFERENCES paper_accounts(id) ON DELETE CASCADE"
        },
        {
          "name": "paper_bot_events_action_check",
          "type": "c",
          "definition": "CHECK (action = ANY (ARRAY['none'::text, 'opened'::text, 'closed'::text, 'blocked'::text, 'duplicate'::text]))"
        },
        {
          "name": "paper_bot_events_candle_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (candle_id) REFERENCES market_candles(id) ON DELETE RESTRICT"
        },
        {
          "name": "paper_bot_events_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE RESTRICT"
        },
        {
          "name": "paper_bot_events_once_per_candle",
          "type": "u",
          "definition": "UNIQUE (setting_id, candle_open_time)"
        },
        {
          "name": "paper_bot_events_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "paper_bot_events_setting_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (setting_id) REFERENCES paper_bot_settings(id) ON DELETE CASCADE"
        },
        {
          "name": "paper_bot_events_signal_check",
          "type": "c",
          "definition": "CHECK (signal = ANY (ARRAY['HOLD'::text, 'ENTRY_LONG'::text, 'EXIT_LONG'::text]))"
        },
        {
          "name": "paper_bot_events_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "paper_bot_settings",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "account_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "timeframe",
          "type": "text",
          "default": "'1m'::text",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "strategy_code",
          "type": "text",
          "default": "'ema_9_21_rsi_v1'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "enabled",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "user_paused",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'paused'::text",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_processed_open_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_heartbeat_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_success_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "text",
          "name": "last_error",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "date",
          "name": "daily_pnl_date",
          "type": "date",
          "default": "(timezone('utc'::text, now()))::date",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "daily_realized_pnl",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 15,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 16,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 17,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_paper_bot_settings_enabled",
          "definition": "CREATE INDEX idx_paper_bot_settings_enabled ON public.paper_bot_settings USING btree (enabled, status) WHERE (enabled = true)"
        },
        {
          "name": "idx_paper_bot_settings_market",
          "definition": "CREATE INDEX idx_paper_bot_settings_market ON public.paper_bot_settings USING btree (market_id, timeframe)"
        },
        {
          "name": "paper_bot_settings_account_id_key",
          "definition": "CREATE UNIQUE INDEX paper_bot_settings_account_id_key ON public.paper_bot_settings USING btree (account_id)"
        },
        {
          "name": "paper_bot_settings_pkey",
          "definition": "CREATE UNIQUE INDEX paper_bot_settings_pkey ON public.paper_bot_settings USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users can create own paper bot settings",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1\n   FROM paper_accounts a\n  WHERE ((a.id = paper_bot_settings.account_id) AND (a.user_id = ( SELECT auth.uid() AS uid)) AND (a.status = 'active'::text)))) AND (EXISTS ( SELECT 1\n   FROM (exchange_markets m\n     JOIN exchanges e ON ((e.id = m.exchange_id)))\n  WHERE ((m.id = paper_bot_settings.market_id) AND (e.code = 'binance'::text) AND (m.market_type = 'spot'::text) AND (m.is_active = true) AND (e.is_enabled = true) AND (e.supports_spot = true)))))"
        },
        {
          "name": "Users can read own paper bot settings",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        },
        {
          "name": "Users can update own paper bot settings",
          "roles": [
            "authenticated"
          ],
          "using": "((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1\n   FROM paper_accounts a\n  WHERE ((a.id = paper_bot_settings.account_id) AND (a.user_id = ( SELECT auth.uid() AS uid)) AND (a.status = 'active'::text)))))",
          "command": "UPDATE",
          "with_check": "((( SELECT auth.uid() AS uid) = user_id) AND (EXISTS ( SELECT 1\n   FROM paper_accounts a\n  WHERE ((a.id = paper_bot_settings.account_id) AND (a.user_id = ( SELECT auth.uid() AS uid)) AND (a.status = 'active'::text)))) AND (EXISTS ( SELECT 1\n   FROM (exchange_markets m\n     JOIN exchanges e ON ((e.id = m.exchange_id)))\n  WHERE ((m.id = paper_bot_settings.market_id) AND (e.code = 'binance'::text) AND (m.market_type = 'spot'::text) AND (m.is_active = true) AND (e.is_enabled = true) AND (e.supports_spot = true)))))"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "paper_bot_settings_account_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (account_id) REFERENCES paper_accounts(id) ON DELETE CASCADE"
        },
        {
          "name": "paper_bot_settings_account_id_key",
          "type": "u",
          "definition": "UNIQUE (account_id)"
        },
        {
          "name": "paper_bot_settings_account_owner_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (account_id, user_id) REFERENCES paper_accounts(id, user_id) ON DELETE CASCADE"
        },
        {
          "name": "paper_bot_settings_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE RESTRICT"
        },
        {
          "name": "paper_bot_settings_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "paper_bot_settings_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['paused'::text, 'enabled'::text, 'degraded'::text, 'error'::text]))"
        },
        {
          "name": "paper_bot_settings_strategy_code_check",
          "type": "c",
          "definition": "CHECK (strategy_code = 'ema_9_21_rsi_v1'::text)"
        },
        {
          "name": "paper_bot_settings_timeframe_check",
          "type": "c",
          "definition": "CHECK (timeframe = '1m'::text)"
        },
        {
          "name": "paper_bot_settings_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "paper_fills",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "account_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "order_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "position_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "fill_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "fill_quantity",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "fee_amount",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "slippage_amount",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "filled_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_paper_fills_account_time",
          "definition": "CREATE INDEX idx_paper_fills_account_time ON public.paper_fills USING btree (account_id, filled_at DESC)"
        },
        {
          "name": "paper_fills_pkey",
          "definition": "CREATE UNIQUE INDEX paper_fills_pkey ON public.paper_fills USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own paper fills",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "paper_fills_account_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (account_id) REFERENCES paper_accounts(id) ON DELETE CASCADE"
        },
        {
          "name": "paper_fills_fill_price_check",
          "type": "c",
          "definition": "CHECK (fill_price > 0::numeric)"
        },
        {
          "name": "paper_fills_fill_quantity_check",
          "type": "c",
          "definition": "CHECK (fill_quantity > 0::numeric)"
        },
        {
          "name": "paper_fills_order_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (order_id) REFERENCES paper_orders(id) ON DELETE CASCADE"
        },
        {
          "name": "paper_fills_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "paper_fills_position_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (position_id) REFERENCES paper_positions(id) ON DELETE SET NULL"
        },
        {
          "name": "paper_fills_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "paper_orders",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "account_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "strategy_version_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "client_order_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "execution_mode",
          "type": "text",
          "default": "'paper'::text",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "side",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "order_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "time_in_force",
          "type": "text",
          "default": "'GTC'::text",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "quantity",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "limit_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "stop_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'new'::text",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "average_fill_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 15,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "filled_quantity",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 16,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "fees_paid",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 17,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "slippage_paid",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 18,
          "generated": null
        },
        {
          "udt": "text",
          "name": "decision_reason",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 19,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "decision_snapshot",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 20,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "submitted_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 21,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 22,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_paper_orders_account_time",
          "definition": "CREATE INDEX idx_paper_orders_account_time ON public.paper_orders USING btree (account_id, submitted_at DESC)"
        },
        {
          "name": "paper_orders_account_id_client_order_id_key",
          "definition": "CREATE UNIQUE INDEX paper_orders_account_id_client_order_id_key ON public.paper_orders USING btree (account_id, client_order_id)"
        },
        {
          "name": "paper_orders_pkey",
          "definition": "CREATE UNIQUE INDEX paper_orders_pkey ON public.paper_orders USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own paper orders",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [
        {
          "name": "trg_paper_orders_updated_at",
          "event": "UPDATE",
          "timing": "BEFORE",
          "condition": null,
          "statement": "EXECUTE FUNCTION nexus_set_updated_at()",
          "orientation": "ROW"
        }
      ],
      "rls_forced": false,
      "constraints": [
        {
          "name": "paper_orders_account_id_client_order_id_key",
          "type": "u",
          "definition": "UNIQUE (account_id, client_order_id)"
        },
        {
          "name": "paper_orders_account_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (account_id) REFERENCES paper_accounts(id) ON DELETE CASCADE"
        },
        {
          "name": "paper_orders_execution_mode_check",
          "type": "c",
          "definition": "CHECK (execution_mode = 'paper'::text)"
        },
        {
          "name": "paper_orders_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE RESTRICT"
        },
        {
          "name": "paper_orders_order_type_check",
          "type": "c",
          "definition": "CHECK (order_type = ANY (ARRAY['market'::text, 'limit'::text, 'stop_market'::text, 'stop_limit'::text]))"
        },
        {
          "name": "paper_orders_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "paper_orders_quantity_check",
          "type": "c",
          "definition": "CHECK (quantity > 0::numeric)"
        },
        {
          "name": "paper_orders_side_check",
          "type": "c",
          "definition": "CHECK (side = ANY (ARRAY['buy'::text, 'sell'::text]))"
        },
        {
          "name": "paper_orders_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['new'::text, 'partially_filled'::text, 'filled'::text, 'cancelled'::text, 'rejected'::text, 'expired'::text]))"
        },
        {
          "name": "paper_orders_strategy_version_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (strategy_version_id) REFERENCES strategy_versions(id) ON DELETE SET NULL"
        },
        {
          "name": "paper_orders_time_in_force_check",
          "type": "c",
          "definition": "CHECK (time_in_force = ANY (ARRAY['GTC'::text, 'IOC'::text, 'FOK'::text]))"
        },
        {
          "name": "paper_orders_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "paper_positions",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "account_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "strategy_version_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "side",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "quantity",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "average_entry_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "mark_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "stop_loss",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "take_profit",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "realized_pnl",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "unrealized_pnl",
          "type": "numeric",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 13,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'open'::text",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "opened_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 15,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "closed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 16,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_paper_positions_account_status",
          "definition": "CREATE INDEX idx_paper_positions_account_status ON public.paper_positions USING btree (account_id, status)"
        },
        {
          "name": "paper_positions_pkey",
          "definition": "CREATE UNIQUE INDEX paper_positions_pkey ON public.paper_positions USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own paper positions",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "paper_positions_account_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (account_id) REFERENCES paper_accounts(id) ON DELETE CASCADE"
        },
        {
          "name": "paper_positions_average_entry_price_check",
          "type": "c",
          "definition": "CHECK (average_entry_price > 0::numeric)"
        },
        {
          "name": "paper_positions_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (market_id) REFERENCES exchange_markets(id) ON DELETE RESTRICT"
        },
        {
          "name": "paper_positions_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "paper_positions_quantity_check",
          "type": "c",
          "definition": "CHECK (quantity >= 0::numeric)"
        },
        {
          "name": "paper_positions_side_check",
          "type": "c",
          "definition": "CHECK (side = ANY (ARRAY['long'::text, 'short'::text]))"
        },
        {
          "name": "paper_positions_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['open'::text, 'closed'::text]))"
        },
        {
          "name": "paper_positions_strategy_version_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (strategy_version_id) REFERENCES strategy_versions(id) ON DELETE SET NULL"
        },
        {
          "name": "paper_positions_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "paper_runner_status",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "text",
          "name": "id",
          "type": "text",
          "default": "'global'::text",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "status",
          "type": "text",
          "default": "'not_started'::text",
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_heartbeat_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_success_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "last_error",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "bots_seen",
          "type": "integer",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "candles_processed",
          "type": "integer",
          "default": "0",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "paper_runner_status_pkey",
          "definition": "CREATE UNIQUE INDEX paper_runner_status_pkey ON public.paper_runner_status USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Authenticated users can read paper runner health",
          "roles": [
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "paper_runner_status_id_check",
          "type": "c",
          "definition": "CHECK (id = 'global'::text)"
        },
        {
          "name": "paper_runner_status_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "paper_runner_status_status_check",
          "type": "c",
          "definition": "CHECK (status = ANY (ARRAY['not_started'::text, 'healthy'::text, 'degraded'::text, 'error'::text]))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "pattern_matches",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "current_market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "timeframe",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "current_open_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "historical_open_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "pattern_type",
          "type": "text",
          "default": "'multi_candle'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "similarity_score",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "forward_horizon",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "forward_return_pct",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "text",
          "name": "forward_outcome",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "match_features",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_pattern_current",
          "definition": "CREATE INDEX idx_pattern_current ON public.pattern_matches USING btree (current_market_id, timeframe, current_open_time DESC)"
        },
        {
          "name": "pattern_matches_current_market_id_timeframe_current_open_ti_key",
          "definition": "CREATE UNIQUE INDEX pattern_matches_current_market_id_timeframe_current_open_ti_key ON public.pattern_matches USING btree (current_market_id, timeframe, current_open_time, historical_open_time, forward_horizon)"
        },
        {
          "name": "pattern_matches_pkey",
          "definition": "CREATE UNIQUE INDEX pattern_matches_pkey ON public.pattern_matches USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Public can read pattern matches",
          "roles": [
            "anon",
            "authenticated"
          ],
          "using": "true",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "pattern_matches_current_market_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (current_market_id) REFERENCES exchange_markets(id) ON DELETE CASCADE"
        },
        {
          "name": "pattern_matches_current_market_id_timeframe_current_open_ti_key",
          "type": "u",
          "definition": "UNIQUE (current_market_id, timeframe, current_open_time, historical_open_time, forward_horizon)"
        },
        {
          "name": "pattern_matches_forward_outcome_check",
          "type": "c",
          "definition": "CHECK (forward_outcome IS NULL OR (forward_outcome = ANY (ARRAY['up'::text, 'down'::text, 'sideways'::text, 'unknown'::text])))"
        },
        {
          "name": "pattern_matches_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "pattern_matches_similarity_score_check",
          "type": "c",
          "definition": "CHECK (similarity_score >= 0::numeric AND similarity_score <= 1::numeric)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "profiles",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "email",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "display_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "wallet_address",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "profiles_pkey",
          "definition": "CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users can insert own profile",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "(auth.uid() = id)"
        },
        {
          "name": "Users can update own profile",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = id)",
          "command": "UPDATE",
          "with_check": "(auth.uid() = id)"
        },
        {
          "name": "Users can view own profile",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "profiles_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "profiles_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "risk_events",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "account_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "event_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "severity",
          "type": "text",
          "default": "'info'::text",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "message",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "details",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_risk_events_account_time",
          "definition": "CREATE INDEX idx_risk_events_account_time ON public.risk_events USING btree (account_id, created_at DESC)"
        },
        {
          "name": "risk_events_pkey",
          "definition": "CREATE UNIQUE INDEX risk_events_pkey ON public.risk_events USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own risk events",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "risk_events_account_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (account_id) REFERENCES paper_accounts(id) ON DELETE CASCADE"
        },
        {
          "name": "risk_events_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "risk_events_severity_check",
          "type": "c",
          "definition": "CHECK (severity = ANY (ARRAY['info'::text, 'warning'::text, 'critical'::text]))"
        },
        {
          "name": "risk_events_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "strategies",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "description",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "strategy_type",
          "type": "text",
          "default": "'custom'::text",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "config",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_enabled",
          "type": "boolean",
          "default": "false",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "strategies_pkey",
          "definition": "CREATE UNIQUE INDEX strategies_pkey ON public.strategies USING btree (id)"
        }
      ],
      "policies": [
        {
          "name": "Users can create own strategies",
          "roles": [
            "authenticated"
          ],
          "using": null,
          "command": "INSERT",
          "with_check": "(( SELECT auth.uid() AS uid) = user_id)"
        },
        {
          "name": "Users can delete own strategies",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "DELETE",
          "with_check": null
        },
        {
          "name": "Users can read own strategies",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        },
        {
          "name": "Users can update own strategies",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "UPDATE",
          "with_check": "(( SELECT auth.uid() AS uid) = user_id)"
        }
      ],
      "triggers": [
        {
          "name": "trg_strategies_updated_at",
          "event": "UPDATE",
          "timing": "BEFORE",
          "condition": null,
          "statement": "EXECUTE FUNCTION nexus_set_updated_at()",
          "orientation": "ROW"
        }
      ],
      "rls_forced": false,
      "constraints": [
        {
          "name": "strategies_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "strategies_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "strategy_versions",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "strategy_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "version_number",
          "type": "integer",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 4,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "config",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "code_hash",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "validation_status",
          "type": "text",
          "default": "'draft'::text",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "metrics",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_strategy_versions_strategy",
          "definition": "CREATE INDEX idx_strategy_versions_strategy ON public.strategy_versions USING btree (strategy_id, version_number DESC)"
        },
        {
          "name": "strategy_versions_pkey",
          "definition": "CREATE UNIQUE INDEX strategy_versions_pkey ON public.strategy_versions USING btree (id)"
        },
        {
          "name": "strategy_versions_strategy_id_version_number_key",
          "definition": "CREATE UNIQUE INDEX strategy_versions_strategy_id_version_number_key ON public.strategy_versions USING btree (strategy_id, version_number)"
        }
      ],
      "policies": [
        {
          "name": "Users can read own strategy versions",
          "roles": [
            "authenticated"
          ],
          "using": "(( SELECT auth.uid() AS uid) = user_id)",
          "command": "SELECT",
          "with_check": null
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "strategy_versions_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "strategy_versions_strategy_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (strategy_id) REFERENCES strategies(id) ON DELETE CASCADE"
        },
        {
          "name": "strategy_versions_strategy_id_version_number_key",
          "type": "u",
          "definition": "UNIQUE (strategy_id, version_number)"
        },
        {
          "name": "strategy_versions_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "strategy_versions_validation_status_check",
          "type": "c",
          "definition": "CHECK (validation_status = ANY (ARRAY['draft'::text, 'testing'::text, 'passed'::text, 'rejected'::text, 'approved_for_paper'::text, 'archived'::text]))"
        },
        {
          "name": "strategy_versions_version_number_check",
          "type": "c",
          "definition": "CHECK (version_number > 0)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "user_airdrop_campaigns",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "campaign_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "selected_wallet_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "participation_status",
          "type": "text",
          "default": "'watching'::text",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "eligibility_score",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "eligibility_evidence",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "estimated_net_value_usd",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "user_notes",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "started_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "completed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_checked_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 13,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_user_airdrop_campaigns_user_status",
          "definition": "CREATE INDEX idx_user_airdrop_campaigns_user_status ON public.user_airdrop_campaigns USING btree (user_id, participation_status)"
        },
        {
          "name": "user_airdrop_campaigns_pkey",
          "definition": "CREATE UNIQUE INDEX user_airdrop_campaigns_pkey ON public.user_airdrop_campaigns USING btree (id)"
        },
        {
          "name": "user_airdrop_campaigns_user_id_campaign_id_key",
          "definition": "CREATE UNIQUE INDEX user_airdrop_campaigns_user_id_campaign_id_key ON public.user_airdrop_campaigns USING btree (user_id, campaign_id)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own airdrop campaigns",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "user_airdrop_campaigns_campaign_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (campaign_id) REFERENCES airdrop_campaigns(id) ON DELETE CASCADE"
        },
        {
          "name": "user_airdrop_campaigns_participation_status_check",
          "type": "c",
          "definition": "CHECK (participation_status = ANY (ARRAY['watching'::text, 'eligibility_check'::text, 'eligible'::text, 'ineligible'::text, 'in_progress'::text, 'awaiting_approval'::text, 'submitted'::text, 'completed'::text, 'claimable'::text, 'claimed'::text, 'expired'::text, 'abandoned'::text]))"
        },
        {
          "name": "user_airdrop_campaigns_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "user_airdrop_campaigns_selected_wallet_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (selected_wallet_id) REFERENCES user_wallets(id) ON DELETE SET NULL"
        },
        {
          "name": "user_airdrop_campaigns_user_id_campaign_id_key",
          "type": "u",
          "definition": "UNIQUE (user_id, campaign_id)"
        },
        {
          "name": "user_airdrop_campaigns_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "user_airdrop_task_progress",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "task_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "wallet_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "progress_status",
          "type": "text",
          "default": "'not_started'::text",
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "automation_mode",
          "type": "text",
          "default": "'manual'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "evidence",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "jsonb",
          "name": "verification_result",
          "type": "jsonb",
          "default": "'{}'::jsonb",
          "identity": null,
          "nullable": false,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "last_error",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "started_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "completed_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_checked_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 13,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 14,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_user_airdrop_progress_user_status",
          "definition": "CREATE INDEX idx_user_airdrop_progress_user_status ON public.user_airdrop_task_progress USING btree (user_id, progress_status)"
        },
        {
          "name": "user_airdrop_task_progress_pkey",
          "definition": "CREATE UNIQUE INDEX user_airdrop_task_progress_pkey ON public.user_airdrop_task_progress USING btree (id)"
        },
        {
          "name": "user_airdrop_task_progress_user_id_task_id_key",
          "definition": "CREATE UNIQUE INDEX user_airdrop_task_progress_user_id_task_id_key ON public.user_airdrop_task_progress USING btree (user_id, task_id)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own task progress",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "user_airdrop_task_progress_automation_mode_check",
          "type": "c",
          "definition": "CHECK (automation_mode = ANY (ARRAY['read_only'::text, 'official_api_allowed'::text, 'user_oauth_approval'::text, 'wallet_approval_required'::text, 'manual'::text, 'unsupported'::text]))"
        },
        {
          "name": "user_airdrop_task_progress_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "user_airdrop_task_progress_progress_status_check",
          "type": "c",
          "definition": "CHECK (progress_status = ANY (ARRAY['not_started'::text, 'ready'::text, 'awaiting_approval'::text, 'in_progress'::text, 'submitted'::text, 'verified'::text, 'failed'::text, 'skipped'::text, 'expired'::text]))"
        },
        {
          "name": "user_airdrop_task_progress_task_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (task_id) REFERENCES airdrop_tasks(id) ON DELETE CASCADE"
        },
        {
          "name": "user_airdrop_task_progress_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "user_airdrop_task_progress_user_id_task_id_key",
          "type": "u",
          "definition": "UNIQUE (user_id, task_id)"
        },
        {
          "name": "user_airdrop_task_progress_wallet_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (wallet_id) REFERENCES user_wallets(id) ON DELETE SET NULL"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "user_platform_accounts",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "platform_code",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "external_user_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "handle",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "connection_status",
          "type": "text",
          "default": "'not_connected'::text",
          "identity": null,
          "nullable": false,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "oauth_scope_summary",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "token_secret_ref",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "connected_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_checked_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 12,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "user_platform_accounts_pkey",
          "definition": "CREATE UNIQUE INDEX user_platform_accounts_pkey ON public.user_platform_accounts USING btree (id)"
        },
        {
          "name": "user_platform_accounts_user_id_platform_code_external_user__key",
          "definition": "CREATE UNIQUE INDEX user_platform_accounts_user_id_platform_code_external_user__key ON public.user_platform_accounts USING btree (user_id, platform_code, external_user_id)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own platform accounts",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "user_platform_accounts_connection_status_check",
          "type": "c",
          "definition": "CHECK (connection_status = ANY (ARRAY['not_connected'::text, 'connected'::text, 'expired'::text, 'revoked'::text, 'needs_reauth'::text]))"
        },
        {
          "name": "user_platform_accounts_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "user_platform_accounts_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "user_platform_accounts_user_id_platform_code_external_user__key",
          "type": "u",
          "definition": "UNIQUE (user_id, platform_code, external_user_id)"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "user_wallets",
      "type": "BASE TABLE",
      "columns": [
        {
          "udt": "uuid",
          "name": "id",
          "type": "uuid",
          "default": "gen_random_uuid()",
          "identity": null,
          "nullable": false,
          "position": 1,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "user_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "chain_family",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "chain_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "address",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": false,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "wallet_label",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "verification_method",
          "type": "text",
          "default": "'unverified'::text",
          "identity": null,
          "nullable": false,
          "position": 7,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "verified_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_watch_only",
          "type": "boolean",
          "default": "true",
          "identity": null,
          "nullable": false,
          "position": 9,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "created_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 10,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "updated_at",
          "type": "timestamp with time zone",
          "default": "now()",
          "identity": null,
          "nullable": false,
          "position": 11,
          "generated": null
        }
      ],
      "indexes": [
        {
          "name": "idx_user_wallets_user",
          "definition": "CREATE INDEX idx_user_wallets_user ON public.user_wallets USING btree (user_id)"
        },
        {
          "name": "user_wallets_pkey",
          "definition": "CREATE UNIQUE INDEX user_wallets_pkey ON public.user_wallets USING btree (id)"
        },
        {
          "name": "user_wallets_user_id_chain_family_chain_id_address_key",
          "definition": "CREATE UNIQUE INDEX user_wallets_user_id_chain_family_chain_id_address_key ON public.user_wallets USING btree (user_id, chain_family, chain_id, address)"
        }
      ],
      "policies": [
        {
          "name": "Users manage own wallets",
          "roles": [
            "authenticated"
          ],
          "using": "(auth.uid() = user_id)",
          "command": "ALL",
          "with_check": "(auth.uid() = user_id)"
        }
      ],
      "triggers": [],
      "rls_forced": false,
      "constraints": [
        {
          "name": "user_wallets_pkey",
          "type": "p",
          "definition": "PRIMARY KEY (id)"
        },
        {
          "name": "user_wallets_user_id_chain_family_chain_id_address_key",
          "type": "u",
          "definition": "UNIQUE (user_id, chain_family, chain_id, address)"
        },
        {
          "name": "user_wallets_user_id_fkey",
          "type": "f",
          "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE"
        },
        {
          "name": "user_wallets_verification_method_check",
          "type": "c",
          "definition": "CHECK (verification_method = ANY (ARRAY['unverified'::text, 'signed_message'::text, 'wallet_provider'::text]))"
        }
      ],
      "rls_enabled": true
    },
    {
      "name": "v_nexus_cross_exchange_price_summary",
      "type": "VIEW",
      "columns": [
        {
          "udt": "text",
          "name": "canonical_base_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "quote_comparison_group",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "_text",
          "name": "quote_symbols_included",
          "type": "ARRAY",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "market_count",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "exchange_count",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "lowest_approx_usd_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "lowest_price_exchange",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "highest_approx_usd_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "highest_price_exchange",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "average_approx_usd_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "indicative_cross_exchange_spread_pct",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "newest_snapshot_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "oldest_snapshot_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "fresh_market_count",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "delayed_market_count",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 15,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "stale_market_count",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 16,
          "generated": null
        }
      ],
      "indexes": [],
      "policies": [],
      "triggers": [],
      "rls_forced": false,
      "constraints": [],
      "rls_enabled": false
    },
    {
      "name": "v_nexus_exchange_market_coverage",
      "type": "VIEW",
      "columns": [
        {
          "udt": "text",
          "name": "exchange_code",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "exchange_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "bool",
          "name": "is_enabled",
          "type": "boolean",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "active_markets",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "markets_with_tickers",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "fresh_ticker_markets",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "latest_ticker_ingested_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "stored_1m_candle_rows",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "latest_1m_candle_ingested_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        }
      ],
      "indexes": [],
      "policies": [],
      "triggers": [],
      "rls_forced": false,
      "constraints": [],
      "rls_enabled": false
    },
    {
      "name": "v_nexus_exchange_ticker_feed",
      "type": "VIEW",
      "columns": [
        {
          "udt": "text",
          "name": "exchange_code",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "exchange_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "market_type",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "market_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "raw_base_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "text",
          "name": "canonical_base_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "text",
          "name": "quote_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "text",
          "name": "quote_comparison_group",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "last_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "approximate_usd_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "text",
          "name": "approximate_usd_method",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "bid_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "ask_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "bid_ask_spread",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 15,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "spread_pct",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 16,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "base_volume_24h",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 17,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "quote_volume_24h",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 18,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "change_percent_24h",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 19,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "high_24h",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 20,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "low_24h",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 21,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "event_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 22,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "ingested_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 23,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "data_age_seconds",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 24,
          "generated": null
        },
        {
          "udt": "text",
          "name": "freshness_status",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 25,
          "generated": null
        }
      ],
      "indexes": [],
      "policies": [],
      "triggers": [],
      "rls_forced": false,
      "constraints": [],
      "rls_enabled": false
    },
    {
      "name": "v_nexus_orderflow_1m",
      "type": "VIEW",
      "columns": [
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "exchange_code",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "exchange_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "market_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "base_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "quote_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "bucket_start",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "total_base_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "total_quote_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_buy_base_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_sell_base_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_buy_quote_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_sell_quote_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "net_delta_quote",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "rolling_7d_cvd_quote",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 15,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "trade_imbalance_pct",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 16,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "trade_count",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 17,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "taker_buy_count",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 18,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "taker_sell_count",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 19,
          "generated": null
        },
        {
          "udt": "int8",
          "name": "unknown_side_count",
          "type": "bigint",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 20,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "vwap",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 21,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "low_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 22,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "high_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 23,
          "generated": null
        },
        {
          "udt": "_text",
          "name": "capture_modes",
          "type": "ARRAY",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 24,
          "generated": null
        },
        {
          "udt": "text",
          "name": "capture_quality",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 25,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_trade_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 26,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "latest_ingested_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 27,
          "generated": null
        }
      ],
      "indexes": [],
      "policies": [],
      "triggers": [],
      "rls_forced": false,
      "constraints": [],
      "rls_enabled": false
    },
    {
      "name": "v_nexus_orderflow_1s_ws",
      "type": "VIEW",
      "columns": [
        {
          "udt": "uuid",
          "name": "market_id",
          "type": "uuid",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 1,
          "generated": null
        },
        {
          "udt": "text",
          "name": "exchange_code",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 2,
          "generated": null
        },
        {
          "udt": "text",
          "name": "exchange_name",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 3,
          "generated": null
        },
        {
          "udt": "text",
          "name": "market_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 4,
          "generated": null
        },
        {
          "udt": "text",
          "name": "base_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 5,
          "generated": null
        },
        {
          "udt": "text",
          "name": "quote_symbol",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 6,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "bucket_start",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 7,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "open_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 8,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "high_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 9,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "low_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 10,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "close_price",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 11,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "total_base_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 12,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "total_quote_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 13,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_buy_base_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 14,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_sell_base_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 15,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_buy_quote_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 16,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "taker_sell_quote_volume",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 17,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "net_delta_quote",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 18,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "trade_imbalance_pct",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 19,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "rolling_24h_cvd_quote",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 20,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "agg_trade_count",
          "type": "integer",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 21,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "taker_buy_count",
          "type": "integer",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 22,
          "generated": null
        },
        {
          "udt": "int4",
          "name": "taker_sell_count",
          "type": "integer",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 23,
          "generated": null
        },
        {
          "udt": "numeric",
          "name": "vwap",
          "type": "numeric",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 24,
          "generated": null
        },
        {
          "udt": "text",
          "name": "first_agg_trade_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 25,
          "generated": null
        },
        {
          "udt": "text",
          "name": "last_agg_trade_id",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 26,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "first_trade_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 27,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "last_trade_time",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 28,
          "generated": null
        },
        {
          "udt": "text",
          "name": "capture_mode",
          "type": "text",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 29,
          "generated": null
        },
        {
          "udt": "timestamptz",
          "name": "ingested_at",
          "type": "timestamp with time zone",
          "default": null,
          "identity": null,
          "nullable": true,
          "position": 30,
          "generated": null
        }
      ],
      "indexes": [],
      "policies": [],
      "triggers": [],
      "rls_forced": false,
      "constraints": [],
      "rls_enabled": false
    }
  ],
  "project_ref": "wqhtyceefghgubfagcym",
  "snapshot_at": "2026-12-03T11:19:26.819029+00:00",
  "table_grants": [
    {
      "grantee": "authenticated",
      "table_name": "ai_experiments",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_experiments",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_experiments",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_experiments",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_experiments",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_experiments",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_experiments",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_experiments",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_experiments",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_experiments",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_experiments",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_experiments",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_experiments",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_experiments",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_experiments",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "ai_research",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_research",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_research",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_research",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_research",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_research",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_research",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "ai_research",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_research",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_research",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_research",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_research",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_research",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_research",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "ai_research",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_discovery_runs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_research_reports",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_research_reports",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_research_reports",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_research_reports",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_research_reports",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_research_reports",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_research_reports",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_research_reports",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_task_execution_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "airdrop_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "asset_symbol_aliases",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "assets",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "assets",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "assets",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "assets",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "assets",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "assets",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "assets",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "assets",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "assets",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "assets",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "assets",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "assets",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "assets",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "assets",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "assets",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "assets",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "audit_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "audit_logs",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "audit_logs",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "audit_logs",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "audit_logs",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "audit_logs",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "audit_logs",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "audit_logs",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "audit_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "audit_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "audit_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "audit_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "audit_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "audit_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "audit_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "backtest_runs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "backtest_runs",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "backtest_runs",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "backtest_runs",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "backtest_runs",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "backtest_runs",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "backtest_runs",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "backtest_runs",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "backtest_runs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "backtest_runs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "backtest_runs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "backtest_runs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "backtest_runs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "backtest_runs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "backtest_runs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "data_source_status",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "data_source_status",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "data_source_status",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "data_source_status",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "data_source_status",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "data_source_status",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "data_source_status",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "data_source_status",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "data_source_status",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "data_source_status",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "data_source_status",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "data_source_status",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "data_source_status",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "data_source_status",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "exchange_markets",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "exchange_markets",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "exchange_markets",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "exchange_markets",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "exchange_markets",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "exchange_markets",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "exchange_markets",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "exchange_markets",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "exchange_markets",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "exchange_markets",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "exchange_markets",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "exchange_markets",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "exchange_markets",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "exchange_markets",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "exchange_markets",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "exchange_markets",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "exchanges",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "exchanges",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "exchanges",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "exchanges",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "exchanges",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "exchanges",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "exchanges",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "exchanges",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "exchanges",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "exchanges",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "exchanges",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "exchanges",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "exchanges",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "exchanges",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "exchanges",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "exchanges",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "market_candles",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "market_candles",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_candles",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_candles",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_candles",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "market_candles",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_candles",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "market_candles",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_candles",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_candles",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_candles",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "market_candles",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "market_candles",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "market_candles",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "market_candles",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_candles",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "market_tickers",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "market_tickers",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_tickers",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_tickers",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_tickers",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "market_tickers",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_tickers",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "market_tickers",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_tickers",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_tickers",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_tickers",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "market_tickers",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "market_tickers",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "market_tickers",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "market_tickers",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_tickers",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_buckets_1s",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_cursors",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_cursors",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_cursors",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_cursors",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_cursors",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_cursors",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_cursors",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_cursors",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_cursors",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_cursors",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_cursors",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_cursors",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_cursors",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_cursors",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "market_trade_events",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "market_trade_events",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_events",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_events",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_events",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_events",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_events",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_events",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "market_trade_events",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_events",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_events",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_events",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_events",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_events",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_events",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "market_trade_events",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "model_versions",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "model_versions",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "model_versions",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "model_versions",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "model_versions",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "model_versions",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "model_versions",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "model_versions",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "model_versions",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "model_versions",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "model_versions",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "model_versions",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "model_versions",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "model_versions",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "model_versions",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "news_articles",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "news_articles",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "news_articles",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "news_articles",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "news_articles",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "news_articles",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "news_articles",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "news_articles",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "news_articles",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "news_articles",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "news_articles",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "news_articles",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "news_articles",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "news_articles",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "news_articles",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "news_articles",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "news_asset_links",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "news_asset_links",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "news_asset_links",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "news_asset_links",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "news_asset_links",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "news_asset_links",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "news_asset_links",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "news_asset_links",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "news_asset_links",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "news_asset_links",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "news_asset_links",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "news_asset_links",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "news_asset_links",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "news_asset_links",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "news_asset_links",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "news_asset_links",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_creation_requests",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_memory",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_memory",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_memory",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_memory",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_memory",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_memory",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_memory",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_memory",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_templates",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_templates",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_templates",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_templates",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_templates",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_templates",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_templates",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_templates",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agent_worker_map",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agents",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agents",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agents",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agents",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agents",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agents",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_agents",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_agents",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_models",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_models",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_models",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_models",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_models",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_models",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_models",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_models",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_worker_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_workers",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_workers",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_workers",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_workers",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_workers",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_workers",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_ai_workers",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_ai_workers",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_alerts",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_sources",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_airdrop_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_approvals",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_approvals",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_approvals",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_approvals",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_approvals",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_approvals",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_approvals",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_approvals",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_core",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_core",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_core",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_core",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_core",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_core",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_core",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_core",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_departments",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_departments",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_departments",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_departments",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_departments",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_departments",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_departments",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_departments",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_security_audit_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_task_logs",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_task_logs",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_task_logs",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_task_logs",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_task_logs",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_task_logs",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_task_logs",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_task_logs",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_tasks",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_tasks",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_tasks",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_tasks",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_tasks",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_tasks",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_tasks",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_tasks",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_transaction_approvals",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_user_task_progress",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_wallet_connections",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "nexus_worker_permissions",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "orderbook_snapshots",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "orderbook_snapshots",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "orderbook_snapshots",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "orderbook_snapshots",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "orderbook_snapshots",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "orderbook_snapshots",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "orderbook_snapshots",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "orderbook_snapshots",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "orderbook_snapshots",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "orderbook_snapshots",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "orderbook_snapshots",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "orderbook_snapshots",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "orderbook_snapshots",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "orderbook_snapshots",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "orderbook_snapshots",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "orderbook_snapshots",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "paper_accounts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "paper_accounts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_accounts",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_accounts",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_accounts",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_accounts",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_accounts",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_accounts",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_accounts",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_accounts",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_accounts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_accounts",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_accounts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_accounts",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_accounts",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_accounts",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "paper_bot_events",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_events",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_events",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_events",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_events",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_events",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_events",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_events",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_events",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_events",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_events",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_events",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_events",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_events",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_events",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "paper_bot_settings",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "paper_bot_settings",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_settings",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_settings",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_settings",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_settings",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_settings",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_settings",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_bot_settings",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_settings",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_settings",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_settings",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_settings",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_settings",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_settings",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_bot_settings",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "paper_fills",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_fills",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_fills",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_fills",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_fills",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_fills",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_fills",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_fills",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_fills",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_fills",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_fills",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_fills",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_fills",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_fills",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_fills",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "paper_orders",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_orders",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_orders",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_orders",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_orders",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_orders",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_orders",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_orders",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_orders",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_orders",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_orders",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_orders",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_orders",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_orders",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_orders",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "paper_positions",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_positions",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_positions",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_positions",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_positions",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_positions",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_positions",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_positions",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_positions",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_positions",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_positions",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_positions",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_positions",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_positions",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_positions",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "paper_runner_status",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_runner_status",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_runner_status",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_runner_status",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_runner_status",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_runner_status",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_runner_status",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "paper_runner_status",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_runner_status",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_runner_status",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_runner_status",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_runner_status",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_runner_status",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_runner_status",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "paper_runner_status",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "pattern_matches",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "pattern_matches",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "pattern_matches",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "pattern_matches",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "pattern_matches",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "pattern_matches",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "pattern_matches",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "pattern_matches",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "pattern_matches",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "pattern_matches",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "pattern_matches",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "pattern_matches",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "pattern_matches",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "pattern_matches",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "pattern_matches",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "pattern_matches",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "profiles",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "profiles",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "profiles",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "profiles",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "profiles",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "profiles",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "profiles",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "profiles",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "risk_events",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "risk_events",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "risk_events",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "risk_events",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "risk_events",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "risk_events",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "risk_events",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "risk_events",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "risk_events",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "risk_events",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "risk_events",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "risk_events",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "risk_events",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "risk_events",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "risk_events",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "strategies",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "strategies",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "strategies",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "strategies",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "strategies",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "strategies",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "strategies",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "strategies",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "strategy_versions",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "strategy_versions",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "strategy_versions",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "strategy_versions",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "strategy_versions",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "strategy_versions",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "strategy_versions",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "strategy_versions",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "strategy_versions",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "strategy_versions",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "strategy_versions",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "strategy_versions",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "strategy_versions",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "strategy_versions",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "strategy_versions",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_campaigns",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_airdrop_task_progress",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_platform_accounts",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_platform_accounts",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "user_platform_accounts",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "user_platform_accounts",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "user_platform_accounts",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "user_platform_accounts",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_platform_accounts",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_platform_accounts",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_wallets",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_wallets",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "user_wallets",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "user_wallets",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "user_wallets",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "user_wallets",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "user_wallets",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "user_wallets",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_cross_exchange_price_summary",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_market_coverage",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_exchange_ticker_feed",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1m",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "anon",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "authenticated",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "YES",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "YES",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "YES",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "YES",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "YES",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "YES",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "postgres",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "YES",
      "privilege_type": "UPDATE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "DELETE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "INSERT"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "REFERENCES"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "SELECT"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "TRIGGER"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "TRUNCATE"
    },
    {
      "grantee": "service_role",
      "table_name": "v_nexus_orderflow_1s_ws",
      "is_grantable": "NO",
      "privilege_type": "UPDATE"
    }
  ]
}
```
