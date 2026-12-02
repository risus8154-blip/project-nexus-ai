# NEXUS AI and Platform Modules — Implementation Matrix

**Date:** 2026-12-02  
**Branch:** `nexus/auto-start-paper-and-ai-modules-2026-12-02`  
**Status:** Implementation roadmap; not a claim that every module is operational.

## Status key

- **Implemented in this branch:** code change included, pending review and runtime verification.
- **Existing / partial:** some related foundation exists, but not the complete capability.
- **Specified:** requirements and acceptance criteria are documented; implementation remains.
- **Not enabled:** intentionally disabled until safety, security, and validation gates pass.

## 1. Paper bot automatic start

**Implemented in this branch:** the browser-local paper bot now attempts to start once after the first successful market-candle load in each new page session.

- Uses the existing EMA 9/21 + RSI rule, ATR stop, simulated fees/slippage, one-position limit, and daily loss stop.
- It remains virtual-only; no exchange order API is called.
- The user can still press Pause for the current page session.
- It only runs while the website tab/browser session remains open. Closing the tab, device sleep, browser suspension, network loss, or exchange feed interruption can stop processing.
- This is not a server-side always-on worker and does not run when the website is closed.
- A daily loss stop can pause the bot. Auto-start does not bypass that risk guardrail.
- The first start happens only after candles load successfully. If the market-data request fails, the bot stays stopped until candles load on a later successful request.

## 2. AI research and signal modules

| Requested capability | Status | Implementation requirement |
|---|---|---|
| Anomaly detection | Specified | Data-quality and price/volume anomaly detectors with false-positive tests |
| Volatility forecasting | Specified | Baseline models, walk-forward evaluation, calibration and error bands |
| Trend continuation research | Specified | Multi-timeframe trend context, historical replay and evidence |
| Reversal probability research | Specified | Calibrated probability model; no unvalidated probability claims |
| Scenario generation | Specified | Bull/base/bear scenarios with assumptions and invalidation conditions |
| Explainable AI signals | Specified | Signal, inputs, evidence, counter-evidence, model/version and uncertainty |
| Evidence-backed analysis | Specified | Timestamped source/candle references and provenance |
| AI strategy builder | Specified | Typed strategy DSL, sandbox validation and risk constraints |
| AI trading assistant | Specified | Read-only explanation first; no autonomous live orders |
| AI research agent | Specified | Bounded research tasks, citations, tool permissions and trace IDs |
| Model comparison | Specified | Same dataset/split/metric comparison; avoid leakage |
| Model performance monitoring | Specified | Versioned metrics, latency, cost, accuracy and drift dashboard |
| Prediction error tracking | Specified | Forecast-vs-outcome records by horizon, asset and regime |
| Drift detection | Specified | Input, concept and performance drift checks with alert thresholds |
| Human feedback learning | Specified | Feedback capture, review queue, evaluation set updates; no direct unreviewed production training |

## 3. Integrations and architecture

| Requested capability | Status | Implementation requirement |
|---|---|---|
| Exchange API integrations | Existing / partial | Public Binance market data exists; private APIs remain separate and disabled |
| Data-provider integrations | Existing / partial | Binance public data and RSS feeds exist; provider adapters and source health needed |
| Plugin architecture | Specified | Versioned plugin contracts, allowlists, permissions, isolation and lifecycle |
| Modular agent architecture | Existing / partial | Worker/agent foundations exist; complete registry, typed contracts and bounded execution needed |
| AI model integration | Existing / partial | Provider/model routing exists in backend; evaluate availability, privacy and cost |
| Model selection | Existing / partial | Model discovery/routing foundations; task-specific evaluation and policy needed |
| Model fallback | Existing / partial | Provider fallback exists in some backend paths; retry budgets and circuit breakers needed |
| Agent task scheduling | Existing / partial | Queue/worker foundations exist; schedules and verified end-to-end operation need audit |
| Agent activity logs | Existing / partial | Worker logs exist; unified trace and user-visible activity feed needed |

## 4. Reliability, quality and security

| Requested capability | Status | Implementation requirement |
|---|---|---|
| Automated error detection | Specified | Structured error taxonomy, alerts, deduplication and runbooks |
| Automatic test execution | Existing / partial | CI checks exist; add unit/integration/security/performance test suites |
| Data-quality validation | Specified | Schema, timestamp, gap, duplicate, outlier and freshness checks |
| API health monitoring | Existing / partial | Basic provider health; standardized uptime/latency/error dashboard |
| Rate-limit management | Specified | Per-provider quotas, token buckets, backoff and budget enforcement |
| Retry and recovery system | Existing / partial | Queue retries exist; idempotency, dead-letter queue and replay tests needed |
| Secure secret storage | Existing / partial | Supabase secrets are used; least privilege, rotation, redaction and audit review required |
| API permission restrictions | Specified | Read-only scopes by default; no withdrawal/trading permissions in research keys |
| Role-based access control | Existing / partial | RLS and auth foundations exist; role matrix and negative permission tests needed |
| Audit logs | Existing / partial | Some event/worker logs exist; tamper-resistant unified audit trail needed |
| Dependency vulnerability scanning | Existing / partial | Dependabot/security workflow foundations; ensure alerts and remediation gates |
| Code security scanning | Existing / partial | Secret scanning/security workflow foundations; add SAST and policy checks |
| Database backup | Specified | Backup schedule, retention, restore drills and recovery-point objectives |
| Recovery and rollback | Existing / partial | PR/versioning foundations; tested app/DB rollback and recovery runbooks needed |
| Deployment validation | Existing / partial | CI/preview checks exist; production gates and post-deploy smoke tests needed |
| System health dashboard | Specified | Worker, DB, queue, provider, frontend and scheduler health |
| Usage and cost monitoring | Specified | Per-provider/model/agent budgets, spend alerts and hard caps |
| Data-source status monitoring | Existing / partial | Some source status foundations; freshness and failure alerting needed |
| Human approval controls | Existing / partial | Approval preference exists in project design; enforce per-action permission gates |

## 5. Required implementation order

1. **P0 — safety and paper reliability:** auto-start behavior, pause/kill switch, stale-feed detection, risk-stop tests, session-state disclosure, duplicate-order protection.
2. **P1 — data and evidence:** data-quality validation, source health, timestamped evidence, anomaly detection, trend/reversal research baselines.
3. **P2 — AI evaluation:** scenario generation, explainable signals, prediction tracking, model comparison, drift monitoring, human feedback review.
4. **P3 — agent and plugin platform:** bounded modular workers, task scheduling, typed plugin contracts, activity traces, model routing/fallback and quotas.
5. **P4 — security and operations:** RBAC, secrets review/rotation, audit, dependency/code scanning, backup/restore drills, health and cost dashboards.
6. **P5 — external integration gates:** additional providers and exchanges, beginning with read-only market data. Private exchange keys and live trading require separate explicit approval and least-privilege controls.

## 6. Acceptance gates

A module cannot be marked operational merely because a UI card or agent definition exists. Each module must have:
- A working implementation and versioned contract.
- Unit and integration tests.
- Permission and failure-mode tests.
- Data provenance and freshness checks.
- Measured latency, resource use and provider cost where applicable.
- Monitoring and rollback/recovery procedure.
- User-visible status distinguishing operational, degraded, unavailable and planned.

## 7. Explicit safety boundary

This work concerns **paper trading and market research**. It does not enable real-money trading, withdrawals, wallet signing, or private exchange order placement. Any such capability must be a separate user-approved project after security review, legal review, paper-performance validation, and strict risk controls.

## 8. Change report

**Before:** the paper bot was not automatically started when a new page session opened. The requested AI, provider, agent, security and operations modules were not all present as complete tested features.

**After:** the browser-local paper bot attempts to start once after market candles load in each new page session. This matrix records the remaining modules and their actual status without presenting planned items as completed.

**Why:** reduce manual steps while keeping virtual trading distinct from live execution and making the full expansion measurable.

**Expected impact:** a simpler paper-bot startup experience and a clear implementation sequence for the larger platform.

**Risk tier:** low-to-moderate; browser-local simulated trading only. The bot can create virtual trades automatically while the page is open.

**Tests:** source-level replacement checks only; browser runtime and end-to-end paper trade tests remain required before merge.

**Deployment:** not deployed; pull request only.

**Rollback:** revert the auto-start code commit or close the PR. No production resources were changed.
