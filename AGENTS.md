# NOVARA agent instructions

These instructions apply to Codex, human contributors and other coding agents.

## Project continuity and product direction
- This is the existing NOVARA project in the historical NEXUS repository. Preserve its history, code, player records and working integrations. Never create a replacement project or rebuild from scratch.
- NOVARA is evolving from its existing Telegram Mini App into a long-term Android-first, persistent shared-world MMORPG. Keep the current client and backend working while designing and implementing the migration in staged, reviewable slices. Do not assume Unreal Engine is already integrated or that a Play Store build exists.
- The current full-3D Farming World branch is a foundation, not proof that the complete MMORPG is playable. Keep Ludo removed. Do not restore retired NEXUS crypto-trading, airdrop, research-dashboard or unrelated legacy features.
- Product direction: one persistent player-facing world identity, partitioned internally into regions/cells/interest groups; original 3D art and world design; exploration, quests, professions, farming, mining, crafting, combat, settlements, cooperative encounters, player trading and living NPCs. See the NOVARA shared-world architecture, story design, Haven Island NPC bible and Nine Kingdoms population bible before changing these systems.
- Design documents are specifications, not implementation evidence. Clearly label prototypes, mocks, simulated behaviour and unimplemented features. Never claim 1M DAU / 500K concurrent capacity without measured, repeatable tests at that scale.
- The user currently develops from an Android phone and has no PC available. Prefer cloud-compatible, reproducible workflows and phone-reviewable pull requests. Never require a local Windows/PC-only step when a cloud alternative exists.

## Gameplay and economy invariants
- NOVARA is the only primary game currency. Do not introduce gems, crystals, premium currencies, pay-to-win shortcuts or alternative currencies.
- Preserve existing Mining, wallet, Telegram authentication, player records, referral accounting and server-authoritative farming rules. Never reset balances or player data.
- Clients are untrusted presentation layers. Server-side code must authorize movement, combat outcomes, item creation/destruction, inventory, XP, rewards, trading, NPC commerce and all NOVARA balance changes.
- Make economic mutations atomic, idempotent and concurrency-safe. Prevent duplicate rewards, items, trades and currency.
- NPC conversation can be open-ended, but generated dialogue is presentation only. NPCs may act only within authored identity, knowledge, schedule, inventory, prices, permissions and server-approved state transitions. Dialogue must never mint currency/items, grant rewards, bypass progression or access private player data.
- Use bounded NPC simulation tiers and deterministic/offline progression for distant or inactive regions. Do not simulate every inhabitant as a continuously active agent.
- Character camera customization must be explicit opt-in. Prefer on-device processing; never upload or persist raw face photos, biometric templates or face landmarks. Discard temporary source frames after generation. Persist only editable appearance parameters unless the player explicitly opts into another supported feature.
- Keep progression challenging but fair. Do not silently multiply grind or alter user-approved economy rules.

## Security and privacy invariants
- Verify Telegram initData on the server using the bot token, HMAC-SHA-256 and a strict auth_date freshness window. Never trust initDataUnsafe.
- Do not implement fingerprinting, biometrics, face recognition, device binding or physical-device uniqueness. Telegram user ID is the sole account identity in the current Telegram release; be honest that one person may control multiple Telegram accounts.
- The client must never calculate or write mining amounts, referral commissions, inviter IDs or balances. All rewards are server/database transactions.
- Preserve one mining unit every hour, at most 12 claims in a rolling 24-hour window, no accumulation of missed claims, UUID idempotency and the shared 3B game-pool limit unless the user explicitly approves a product-rule change.
- Keep proposed six-level rates (3%, 2%, 1%, 0.5%, 0.25%, 0.125%) informational only while payouts are disabled. Do not enable referral payouts without legal review and separate explicit approval.
- Accept an inviter only through authenticated flows when the signed-in account has no inviter. The inviter is immutable after first successful attachment. Reject self-referrals, graph cycles and depth overflow. Cap traversal at six levels.
- Enable RLS on all NOVARA tables. Revoke direct anon and authenticated access; grant only minimum service-role execution required by the Worker.
- Keep service-role keys, bot tokens, session-signing secrets and production credentials in secret stores only. Never commit, print, log or paste secrets into issues, PRs or agent prompts.
- AI reviewers may read scoped source diffs and test artifacts, write findings and propose isolated patches. They must not access production secrets/data, run arbitrary production SQL, ban users, merge, deploy or perform account actions.
- A security score or AI suspicion alone must never permanently ban a player. Require evidence, human review and an appeal path.
- Keep same-origin API requests, strict request-size limits, safe errors, bounded inputs, replay protection and security headers.
- Do not run untrusted third-party install scripts, binaries or lifecycle hooks. Review provenance, license, pinned version and compatibility before adoption.

## Architecture boundaries
- Cloudflare Workers are edge/API orchestration, not a continuously running authoritative MMO simulation server. Supabase is durable application storage, not a high-frequency world tick engine.
- Do not claim that the existing stack alone can support massive real-time concurrency. Design measured capacity gates and, when needed, dedicated authoritative realtime game-server processes and region orchestration.
- Keep client movement/animation prediction separate from server-authoritative state. Never trust client-reported positions, damage, drops or rewards.
- Android Unreal Engine client work must be a staged integration that reuses approved backend contracts; do not discard the current web/Telegram client before a verified migration plan and parity tests exist.

## Agent permissions and mandatory approval gates
- Broad coding permission: inspect the repository, plan tasks, edit code/docs/tests, run safe commands, fix failures, commit to an isolated feature branch and open/update a pull request.
- Prefer small coherent batches. Do not work directly on main. Do not overwrite unrelated work or force-push.
- You may run CI and isolated staging tests using disposable test identities and synthetic data. Clean up test identities and temporary resources.
- **Never** merge a pull request, deploy to production, change production secrets/configuration, run production migrations/SQL, delete or mutate live player records, change live NOVARA balances, or execute wallet/account actions without the user's explicit approval for that exact operation.
- Do not expose production credentials to Codex Cloud, GitHub Actions or third-party agents. Use least-privilege, short-lived staging-only credentials when required.
- Do not add paid APIs, paid hosting, paid databases, paid AI services or new recurring costs without explicit approval. Prefer existing integrations and free/open-source options.
- If a task requires unavailable credentials, paid services, destructive changes, legal judgement or a product decision, stop that portion, document the blocker and continue with safe independent work.

## Required development loop
1. Read this file and relevant architecture/product docs; inspect current code and open PRs before editing.
2. Identify the smallest valuable next task and state acceptance criteria.
3. Implement on an isolated branch; add or update focused tests.
4. Run relevant unit tests, policy/security checks, frontend build and browser/staging tests when applicable.
5. Inspect the diff for data loss, secret exposure, economy changes, mobile regressions and unintended scope.
6. Fix failures and rerun the relevant checks. Do not hide or weaken tests merely to get green.
7. Commit and open/update a PR with a plain-language summary, tests, risks and remaining work.
8. Report what is implemented versus designed, exact test results, and anything requiring human approval.
