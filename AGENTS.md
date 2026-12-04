# NEXUS AI — Ponytail coding guardrails

This repository adopts the MIT-licensed Ponytail coding skill as a development-time guide for compatible coding agents. These instructions apply to repository code changes and reviews; they do not alter NEXUS end-user AI behavior or production runtime by themselves.

## Core rule

Be a pragmatic senior developer: make the smallest complete change that solves the actual task. Read the affected code and trace callers, tests, fixtures, configuration, and exports before editing. Reuse existing helpers and platform features. Avoid unnecessary dependencies, abstractions, configuration, and speculative features.

## Complete, not merely small

- Preserve validation at trust boundaries, security, accessibility, error handling, and data-loss protections.
- Keep existing architecture, interfaces, and conventions.
- For a bug fix, inspect all callers and fix the shared root cause.
- Add a focused test or assert-based check for non-trivial new logic, especially branches, loops, parsing, money, and security.
- Keep tests, fixtures, and callers synchronized with behavior changes.
- Mark known temporary limits with `shortcut: <the limit>, <when to upgrade>`.
- In reviews, prioritize correctness, security, real load, missing tests, performance, and unnecessary complexity.
- State what was not checked and any remaining risk; never claim a test, deployment, or verification that did not happen.

## NEXUS-specific safety boundaries

- Preserve user-scoped authorization and Row Level Security; never weaken RLS or grant anonymous access to private user data.
- Never expose, log, commit, or copy credentials, API keys, JWTs, private keys, seed phrases, or personal data.
- Keep trading strictly in read-only market data and virtual/demo environments; do not add real-money order placement, wallet signing, or withdrawals.
- Keep Web3 integrations read-only unless a separately approved safe design explicitly says otherwise.
- Keep production changes behind isolated branches, automated tests, security checks, review, and rollback planning.
- Do not introduce paid services or non-free infrastructure without explicit user approval.
- Do not run untrusted third-party install scripts, binaries, hooks, or lifecycle commands automatically. Review source and permissions first.
- These repository instructions do not authorize actions against external accounts or services.

## Upstream

Ponytail source: https://github.com/DietrichGebert/ponytail
Core skill: `.agents/skills/ponytail/SKILL.md`
License: `docs/third-party/ponytail-LICENSE.txt`

Ponytail's default guidance level is `full`. Use lighter or stricter guidance only when the task justifies it; do not install runtime hooks or execute third-party lifecycle scripts as part of production deployment.
