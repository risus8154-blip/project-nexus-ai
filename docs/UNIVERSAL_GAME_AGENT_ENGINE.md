# Universal Game Agent Engine

## Goal

Give NEXUS one cloud-first control plane that discovers games, evaluates publisher rules, selects a verified per-game adapter, onboards compatible accounts where officially supported, and runs permitted game tasks without repetitive user prompts.

This is a staged architecture, not a claim that every game can be automated. A game is not eligible for gameplay automation until its current official rules and supported integration surface have been verified.

## Autonomy contract

- Routine discovery, public research, policy refresh, read-only monitoring, scheduling, retries, progress summaries, and safe adapter health checks run automatically.
- Account creation and sign-in use only publisher-supported flows (official OAuth, documented API, or documented account linking). No scripted form submission where prohibited, no fake identities, no disposable-account abuse, and no bypass of email/phone/MFA/CAPTCHA/KYC.
- Gameplay actions are enabled only when the publisher explicitly permits the specific automation method and the adapter has evidence for the exact game mode and action.
- No anti-cheat, bot-detection, rate-limit, regional, age, or access-control evasion.
- No wallet signing, private-key/seed handling, token transfers, purchases, paid upgrades, reward claims that move value, or other financial actions in the unattended runner.
- If policy evidence is missing, stale, contradictory, or revoked, fail closed: pause gameplay and retain only safe public monitoring.
- Do not ask the user for routine preferences repeatedly. When a required user-owned credential or legally required identity verification cannot be delegated to an official provider flow, pause that one integration and explain the exact blocker. Never invent credentials or impersonate the user.

## System components

1. **Discovery collector** — gathers candidate titles from public sources; deduplicates by canonical official URL and publisher identity; marks every candidate as unverified.
2. **Policy/evidence registry** — stores publisher terms URL, relevant clauses, retrieval timestamp, content hash, permitted modes/actions, regional constraints, evidence confidence, and review expiry. Search snippets alone never grant gameplay permission.
3. **Game manifest registry** — identifies official domains, documented APIs, OAuth issuer/client metadata, adapter version, data minimization rules, and supported actions.
4. **Adapter certification** — runs deterministic contract tests, domain/path allowlist checks, redirect rejection, timeout/response caps, schema validation, and negative tests for forbidden actions.
5. **Identity broker** — uses official OAuth/authorization-code flows with PKCE where available. Tokens stay server-side in an encrypted secret store; no browser localStorage, chat, logs, or game task payloads. MFA and identity challenges remain with the user/provider.
6. **Task planner and queue** — schedules bounded tasks with leases, idempotency keys, per-game quotas, retry backoff, cancellation, and dead-letter handling.
7. **Execution workers** — run isolated, least-privilege adapters. A worker receives only the scopes and capabilities declared by the certified manifest.
8. **Progress store and dashboard** — records minimal snapshots, task history, adapter/policy state, and evidence timestamps with strict per-user row isolation.
9. **Safety monitor** — continuously checks policy expiry, provider changes, unusual response patterns, and adapter health; immediately disables unsafe capabilities on uncertainty.

## Capability model

Each manifest declares capabilities independently:
- `discover_public`
- `read_public_profile`
- `read_account_status`
- `official_oauth_link`
- `create_account_official_flow`
- `play_mode:<mode>`
- `claim_nonfinancial_in_game_item` (disabled by default; requires separate policy review)
- `financial_or_wallet_action` (never enabled in unattended workers)

A capability is effective only if all checks pass: publisher evidence is current, the exact mode/action is covered, official integration exists, adapter certification passes, account scope is present, and global safety policy allows it. A manifest declaration alone is not proof of permission.

## Task lifecycle

`discovered -> policy_review -> adapter_validation -> eligible -> queued -> leased -> running -> succeeded/ retry_wait/ paused/ blocked/ dead_letter`

Policy expiry, revoked OAuth, account challenge, publisher prohibition, or unexpected behavior moves gameplay tasks to `paused` or `blocked`. Read-only public tasks may continue if independently permitted.

## Rollout stages

- **Stage 0 — foundation:** schemas/contracts, policy rules, adapter interface, threat model, audit events.
- **Stage 1 — discovery + policy:** automatic candidate intake, canonicalization, terms evidence, expiry and fail-closed decisions.
- **Stage 2 — safe integrations:** read-only adapters and official OAuth linking; no gameplay execution.
- **Stage 3 — permitted gameplay:** one game/mode at a time, only with explicit publisher permission, isolated test account/sandbox, contract tests, rate budgets, kill switch, and review evidence.
- **Stage 4 — scale:** multi-game scheduling, per-tenant quotas, monitoring, rollback, and periodic re-certification.

## Initial adapter posture

The existing Splinterlands adapter remains read-only public balance monitoring. It is not upgraded to account creation or gameplay automation. Its published terms and mode-specific restrictions must be checked before any future capability change.

## Acceptance criteria

- Unknown games remain unverified and cannot receive gameplay tasks.
- Stale/missing policy evidence denies gameplay by default.
- User A cannot read or mutate User B's game manifests, tokens, preferences, or tasks.
- OAuth tokens and credentials never appear in browser storage, logs, chat, or task results.
- Workers cannot call arbitrary hosts or arbitrary API paths.
- Every task has a bounded runtime, retry budget, audit record, and kill-switch path.
- A prohibited action is rejected by both the API and database/worker boundary, not only hidden in the UI.
- Production rollout requires passing CI, security review, and a verified smoke test.

## Deployment status

This document defines the target architecture only. It does not imply that universal signup, sign-in, or gameplay automation is implemented or deployed.


## Production foundation update (2026-12-04)

- Deployed `nexus-game-account-link` Edge Function v2 with PKCE S256, one-time expiring state, exact redirect/domain allowlists, authenticated NEXUS sessions, AES-GCM encrypted server-side verifier/token storage, provider list/status/disconnect routes, and a fail-closed provider configuration contract.
- No publisher provider configuration or encryption key has been installed. There are no linked game accounts and no live external OAuth handshake. Generic account creation is not implemented; registration requires a publisher-documented registration API and a separately reviewed adapter.
- Added owner-scoped account-link rows, server-only token/transaction tables, per-user/game/global pause controls, bounded event/progress history, and safe pause release to the production database.
- The 5-minute runner now checks all pause scopes immediately before every adapter request, releases paused leases without consuming retries, and records task lifecycle events.
- The deployed worker still executes only the existing Splinterlands public-balance `read_status` adapter. No game actions, battles, reward claims or transactions are executed. The universal adapter runtime is an authorization/selection gate; it is not a blanket bot or a substitute for game-specific certification.
- A publisher-permission check found Splinterlands automation prohibited in several standard modes. Its gameplay adapter remains disabled until current exact-mode official permission is established.

## Remaining production gates

1. Set provider client registration metadata and the 32-byte encryption secret through Supabase function secrets; never place credentials in source control or chat.
2. Verify one publisher-approved game OAuth handshake and user disconnect/revocation with a dedicated test account.
3. Add one adapter at a time, backed by current official terms/API evidence and an isolated test account or publisher sandbox.
4. Perform real sandbox action tests and production validation only for the exact game modes/actions explicitly allowed by the publisher.
