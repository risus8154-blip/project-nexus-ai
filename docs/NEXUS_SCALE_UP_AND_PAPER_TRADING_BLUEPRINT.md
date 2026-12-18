# NEXUS Scale-Up and Paper-Trading Engineering Blueprint

**Status:** Proposal / planning baseline only  
**Date:** 2026-12-02  
**Production impact:** None  
**Database changes:** None  
**Live trading:** Not enabled  
**Paper trading:** Existing browser-local demo bot remains user-started and unchanged

## 1. Executive decision

NEXUS should be expanded as a measured, modular market-intelligence and simulation platform. Do not create thousands of always-running LLM sessions or promise one crore hand-written algorithms. Define reusable capability specifications, deterministic detectors, test cases, and bounded specialist worker roles. Run workers on demand or through a bounded queue, with quotas, timeouts, cost limits, provenance, and audit logs.

The ambition is:
- 1,000+ specialist agent definitions/worker roles over time.
- A capability catalogue that can describe 10,000 to 10,000,000+ parameterized capability variants.
- A paper-trading service with deterministic accounting and reproducible simulation.
- A measured throughput target of 10,000 simulated order events per second, only if load tests on the actual deployment environment prove it.
- No live-money execution in this programme until a separate security, legal, risk, and user-approval gate is passed.

These are engineering targets, not claims that the current system already supports them.

## 2. Verified current website baseline

The current `index.html` contains:
- Binance public REST market data and a Binance kline WebSocket for one selected market/timeframe.
- Up to 500 historical candles loaded in the browser; the in-memory candle array is capped at 600.
- A small candle detector for Doji-like, Hammer-like, Shooting-star-like, Bullish Engulfing, and Bearish Engulfing.
- A five-candle historical-vector similarity search with a six-candle forward outcome, returning up to 20 nearest historical matches. Similarity/outcome percentages are not calibrated forecast probabilities.
- RSI 14, EMA 20, EMA 50, MACD 12/26/9, ATR 14, and a simple EMA trend readout.
- A local browser paper bot using EMA 9/21 crossover plus RSI filter, ATR-based stop distance, a 2:1 target, fee/slippage assumptions, one open position, and a daily realized-loss stop.
- The bot starts only after a user clicks Start; it evaluates on closed candle events. It is not a server-side continuous execution service.
- Paper account state is browser-local. It is not a durable, multi-user, server-authoritative ledger.
- The current order-flow page reads an existing Supabase view and is read-only.
- The backtesting area does not yet provide a validated full historical backtesting engine.

## 3. Capability catalogue architecture

Use a hierarchical catalogue rather than hand-writing millions of near-duplicate features.

Each capability record should include:
- Stable capability ID and version.
- Domain, category, parent capability, and tags.
- Plain-language definition and intended use.
- Input data requirements, market types, exchanges, and supported timeframes.
- Detector/calculation implementation reference.
- Parameter schema and safe parameter bounds.
- Output schema, evidence references, and uncertainty fields.
- Unit, integration, replay, and regression test references.
- Status: proposed, specified, implemented, tested, validated, deprecated.
- Runtime, memory, API, and estimated cost requirements.
- Data provenance, freshness, licensing/redistribution constraints.
- Known failure modes and limitations.

One detector can generate many valid parameter/timeframe/market configurations. Count these as variants, not as independently implemented algorithms. Never inflate the implemented-feature count with untested combinations.

## 4. Specialist agent system

Build agent definitions as bounded workers, not 1,000 concurrent LLM processes.

Initial domains:
1. Candlestick recognition and context validation.
2. Classical chart formations.
3. Trend, swing structure, support/resistance.
4. Indicators and divergence.
5. Fibonacci, Elliott Wave, and harmonic research.
6. Volume profile and order flow.
7. Order-book/liquidity analysis.
8. SMC/ICT-style structure labels.
9. Multi-timeframe confluence.
10. Market scanning and ranking.
11. News/event extraction and source verification.
12. Crypto/on-chain metrics.
13. Strategy research and backtesting.
14. Risk and portfolio analytics.
15. Data quality and anomaly monitoring.
16. Model evaluation, drift, and calibration.
17. Paper execution and reconciliation.
18. Security, policy, and audit.

Every worker must have a typed input/output contract, explicit permissions, bounded runtime, rate limits, retry policy, idempotency key, trace ID, and evaluation suite. Use deterministic code for repeatable calculations; use LLMs for interpretation, synthesis, and research where justified. A supervisor should merge findings and surface conflicts instead of allowing agents to issue unreviewed orders.

## 5. Paper-trading service — required design

Replace the browser-only bot incrementally with a server-authoritative simulation service:
- Separate users, portfolios, strategies, orders, fills, positions, balances, fees, and audit events.
- Append-only order/fill ledger with idempotent event processing.
- Deterministic matching and fill rules; explicitly model spread, slippage, latency, partial fills, funding, and fees where applicable.
- Market-data timestamps and sequence handling; reject stale, duplicate, or out-of-order events.
- Per-user risk limits, max notional, max open orders/positions, daily loss cap, and kill switch.
- Strategy version and configuration snapshot attached to every simulated order.
- Replay mode so the same market-data sequence produces the same simulated result.
- Reconciliation checks: ledger balances equal derived balances; fills map to orders; no negative or impossible positions.
- User-visible SIMULATED / PAPER label on every order, position, and report.
- No exchange order endpoint, withdrawal, wallet signing, or real-money key in the paper execution path.

The current browser-local demo bot should remain clearly labelled as a limited local simulation until the server-side engine passes tests. Do not silently migrate or overwrite existing user paper history.

## 6. Throughput target: 10,000 events/second

Clarify the metric before claiming success:
- Market-data events processed/sec.
- Strategy evaluations/sec.
- Simulated order requests/sec.
- Accepted simulated orders/sec.
- Fill/ledger events committed/sec.

These are different measurements. A system can process 10,000 market events/sec without safely accepting 10,000 orders/sec.

Performance plan:
1. Build a repeatable load generator with synthetic and recorded market events.
2. Benchmark the current service and database separately.
3. Partition work by market/user/strategy with bounded queues and backpressure.
4. Batch non-critical analytics writes; keep order/ledger correctness transactional.
5. Use idempotent consumers and replay-safe processing.
6. Measure p50/p95/p99 latency, error rate, queue lag, duplicate rate, DB saturation, memory, and cost.
7. Test burst and sustained load, failure recovery, and hot partitions.
8. Publish throughput only with the exact hardware/runtime, test duration, payload size, concurrency, and error rate.

Do not run a 10,000 orders/sec stress test against production. Use an isolated staging environment and a cost-capped test.

## 7. Validation gates

A feature is not "implemented" until it has:
- Deterministic unit tests and edge-case coverage.
- Historical replay tests with no look-ahead bias.
- Out-of-sample and walk-forward evaluation where predictive claims are made.
- Fees, spread, slippage, and realistic execution assumptions.
- Benchmark comparison and false-positive analysis.
- Calibration and drift monitoring for probability/confidence outputs.
- Security review and permission tests for any state-changing operation.

A historical pattern match rate is not a guaranteed win rate. Never describe AI outputs as certainty or promise future price moves.

## 8. Delivery phases

### Phase 0 — inventory and safety baseline
- Keep current production untouched.
- Inventory existing UI, functions, tables, policies, cron jobs, providers, and data feeds.
- Recover and verify the deployed Cloudflare Worker source before any Worker replacement.
- Establish baseline tests and cost ceilings.

### Phase 1 — catalogue and detector foundations
- Create a versioned capability schema and registry.
- Implement candle and classical chart detectors with context, confidence, and test fixtures.
- Add data quality and timeframe alignment.
- Add scanner results with evidence and explicit "not a forecast" language.

### Phase 2 — backtesting and paper ledger
- Build deterministic historical replay and backtesting.
- Add server-side paper order/position/ledger service.
- Migrate only through explicit, reversible, user-approved migration.
- Add per-user isolation, RLS tests, risk controls, and kill switch.

### Phase 3 — specialist workers
- Add bounded worker queue, registry, permissions, retries, heartbeats, and evaluation.
- Start with a small validated set of specialist roles; expand based on measured utility.
- Use model routing/fallback without sending secrets or unnecessary user data to providers.

### Phase 4 — performance and scale
- Add load test environment and benchmarks.
- Optimize queue, data ingestion, storage, and matching.
- Pursue 10,000 events/sec only after correctness and cost gates pass.
- Do not equate this target with 10,000 real trades/sec.

### Phase 5 — external integrations and optional live execution
- Add licensed/reliable data providers and exchange integrations as separately approved modules.
- Keep API keys server-side with least privilege.
- Live execution remains disabled by default and requires explicit separate approval, legal review, security review, paper performance evidence, and hard risk limits.

## 9. Non-goals and prohibitions

- No claim that 1 crore capabilities or 1,000 agents are already operational.
- No uncontrolled recursive self-modification or direct production self-deployment.
- No live-money trading, withdrawal, wallet signing, or exchange API order placement as part of this paper-trading task.
- No production DB schema changes or function deployment in this planning PR.
- No production stress testing.
- No paid service or infrastructure upgrade without cost disclosure and approval.

## 10. Acceptance criteria for first implementation milestone

The first code milestone should be considered complete only when:
1. Capability registry schema and versioning are reviewed.
2. At least one detector from each initial core domain has fixtures and passing tests.
3. Paper order lifecycle works end-to-end in isolated staging.
4. Duplicate events cannot create duplicate fills.
5. Ledger reconciliation and per-user isolation tests pass.
6. Kill switch and daily loss limits are tested.
7. Load-test report records throughput and p50/p95/p99 latency.
8. No production deployment occurs until source recovery, review, and explicit approval.

## 11. Change report

**Before:** Browser-local paper bot, one selected symbol/timeframe, small indicator/pattern set, and no verified server-side 10,000-event/sec engine.

**After this PR:** A documented, phased architecture and measurable acceptance criteria. No runtime code or production behavior changes.

**Why:** Establish an honest, testable engineering path before adding a large number of agents or enabling simulated order automation at scale.

**Expected impact:** Reduces false capability claims, prevents unsafe live execution, and gives the project a measurable route toward a scalable research and paper-trading platform.

**Risk tier:** Documentation-only / low.

**Tests:** Manual review of current `index.html` implementation; no code tests applicable.

**Deployment:** Not deployed; draft PR only.

**Rollback:** Close this PR. No production rollback is needed because no production resources were changed.
