# NOVARA autonomous development setup

## What this setup does
- Codex Cloud is the coding agent: it can inspect the connected repository, edit code, run tests and prepare commits or pull requests in an isolated cloud workspace. Tasks can continue while the phone is offline.
- GitHub Actions is the repeatable quality gate: this repository workflow runs policy/security regression checks and Farming World build/unit tests when manually dispatched, and twice daily after it is merged into the default branch.
- GitHub Actions does **not** independently write game features or replace Codex. It verifies the repository. Codex must be started from the Codex app with a task; it is not an always-on infinite worker.
- Every Codex task should work on an isolated branch and submit a reviewable PR. Production, player data and NOVARA balances remain protected by the approval gates in the root `AGENTS.md`.

## Phone setup for Codex Cloud
1. Open the ChatGPT app and open **Codex** from the app's tools/navigation area, or visit https://chatgpt.com/codex in the mobile browser.
2. Connect the GitHub account that can access `risus8154-blip/project-nexus-ai`, if prompted.
3. Start a **Cloud** task. If a prepared environment is unavailable, use the default cloud environment and ask Codex to clone the repository.
4. Select the existing repository/branch `feature/novara-full-3d-world` (or the latest approved NOVARA development branch). Do not create a replacement repository.
5. Ask Codex to read `AGENTS.md` and this guide before changing files. Let it install dependencies and verify the install/build/test commands.
6. Review the diff and test report in the phone app. Ask Codex to fix failures in the same task. Keep changes in a PR; do not approve merge or production deploy automatically.

Reusable cloud environments can be created and published from ChatGPT web/desktop, then selected for later mobile tasks. If the mobile task picker offers only the default environment, the repository can still be cloned into that cloud task.

## Copy/paste task for Codex
```text
Work in the existing repository risus8154-blip/project-nexus-ai. Read AGENTS.md and docs/NOVARA_AUTONOMOUS_DEVELOPMENT.md first. Continue the existing NOVARA project; do not rebuild or replace it. Inspect open PRs and current branch state before editing. Pick the highest-priority safe unfinished task from the existing NOVARA roadmap, implement it in a new isolated feature branch, add focused tests, run the relevant security/policy checks, unit tests, Farming World build/tests and browser/staging tests when appropriate. Fix genuine failures without weakening tests. Preserve existing player records, Mining, wallet, Telegram auth, farming economy and all approved rules. Use only disposable staging data. Do not use production secrets. Do not merge, deploy to production, run production migrations/SQL, delete or modify live player data, or change live NOVARA balances. Open/update a PR with exact changes, test evidence, risks and remaining work. If blocked by credentials, costs or an approval gate, document the blocker and continue with independent safe work.
```

## GitHub Actions
Open the repository Actions tab and select **NOVARA Autonomous Quality Loop**. Use **Run workflow** to run it manually on a selected branch. Once this PR is reviewed and merged by the owner, the twice-daily schedule runs from the default branch. The workflow is read-only and has no deployment or database credentials.
