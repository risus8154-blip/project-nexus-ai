# NEXUS Security and Production Rollback Runbook

Last reviewed: 2026-12-04

## Free automated checks

### Full Git history secret scan

The `NEXUS Full Git History Secret Scan` workflow uses the open-source Gitleaks container at a fixed release version. It checks out complete history (`fetch-depth: 0`) and scans all locally available Git refs (`--log-opts=--all`). It runs for pull requests and pushes to `main`, on manual dispatch, and weekly.

The scanner redacts secret values from its output and fails the workflow when it finds a credential-like value. A clean workflow result means no findings were detected by that scan configuration in the fetched refs; it is not a guarantee that every possible secret type or unreachable/deleted Git object was scanned.

When a real secret is reported:

1. Revoke or rotate it with the issuing provider immediately. Treat any credential committed to this public repository as exposed.
2. Replace it with a server-side secret or managed binding; never move service-role keys or private tokens into browser code.
3. Review the finding and affected history before deciding whether history rewriting is appropriate. Rewriting public history cannot remove copies already cloned, cached, or forked.
4. Rerun the scan after remediation. Do not add ignore entries merely to make the workflow green.

### Production endpoint monitoring

The `NEXUS Production Monitor` workflow checks the public HTTPS endpoint every 30 minutes. It requires a successful HTTP response, HTML content, and the expected NEXUS app marker. On a failed scheduled/manual/push check it creates one deduplicated GitHub issue and comments on that issue on subsequent failures. When the endpoint recovers, the workflow closes the open monitor issue.

This is an availability check of the public page, not a signed-in test of Supabase Auth, user cloud-sync, or private API actions. The Playwright desktop/mobile browser smoke test remains a separate scheduled workflow.

## Manual signed-in validation

The following checks require a real account session and must be completed by signing in through the NEXUS website:

- Sign in with the test user's own email and complete the OTP verification.
- Save a harmless test preference and verify it is still present after a page reload and a fresh session.
- Use two separately owned test accounts to verify that neither account can read or modify the other's private rows.
- Run the authenticated `Review licensed SDK code` action and verify its response in the signed-in browser.
- Do not share passwords, OTPs, access tokens, service-role keys, or browser session cookies in GitHub issues or chat.

## Supabase Auth leaked-password setting

Supabase's current documentation says leaked-password protection is available on the Pro plan and above. The Supabase Security Advisor currently reports it disabled for this project. It cannot be enabled through a SQL migration or by adding a repository workflow. Do not attempt to bypass the plan gate. Revisit the Auth password-security setting only if the project is upgraded and an authorized owner can change the project Auth configuration.

## GitHub branch protection

The repository must have an enforced branch ruleset for `main` that requires a pull request and passing checks, blocks force pushes and deletion, and requires the CI checks used by this project. The GitHub connection available to this automation can read normal repository metadata and create source changes, but its administration API permission is not available for creating repository rulesets. A repository owner must apply the ruleset in GitHub Settings > Rules > Rulesets. The GitHub Free plan supports rulesets for public repositories.

## Cloudflare Workers production rollback

This repository's public site is served from the Cloudflare Worker. A rollback must target a known-good production deployment, not an arbitrary commit or preview.

1. Open Cloudflare Dashboard > Workers & Pages > `project-nexus-ai` > Deployments.
2. Identify the last known-good production deployment and confirm its version and deployment details.
3. Use the deployment action menu and choose Rollback for that version.
4. Recheck the public website with the production monitor and desktop/mobile browser smoke workflow.
5. Revert the faulty source commit in GitHub so a later Git-connected deployment does not reintroduce the defect.
6. Check storage/database compatibility: a Worker rollback does not roll back connected resources or database changes.

No live rollback drill is performed against production because intentionally replacing the currently serving version would introduce avoidable user-facing risk. A rollback is considered operationally verified only after the owner has exercised the dashboard rollback flow or an isolated staging drill.

## Evidence and audit links

- Live desktop/mobile Playwright run: https://github.com/risus8154-blip/project-nexus-ai/actions/runs/47257543674
- Screenshots artifact: `nexus-live-browser-screenshots` (7-day GitHub Actions retention)
- Supabase Security Advisor: https://supabase.com/dashboard/project/wqhtyceefghgubfagcym/database/security-advisor
- Supabase Auth password settings: https://supabase.com/dashboard/project/wqhtyceefghgubfagcym/auth/providers
- GitHub Rulesets: https://github.com/risus8154-blip/project-nexus-ai/settings/rules


## First full-history scan triage (2026-12-04)

The first Gitleaks run completed a full-history pass over 805 commits and approximately 6.20 MB. It reported 17 candidate matches and correctly returned a failing status rather than silently passing:

- Six historical `index.html` findings were identified as Supabase `sb_publishable_` key values. Supabase defines publishable keys as client-side keys; they are not service-role secrets, but they still rely on correct RLS and database permissions.
- Eleven findings came from an old `supabase-client.js` file in commit history. The file is a large captured HTML/page-source export and is no longer present on the current `main` tree. One finding is another publishable key; the remaining high-entropy HTML matches need review. The captured page state also includes `authStatus: logged_in` and an `accessToken` property; its issuer and validity could not be verified, so it must be treated as potentially compromised.
- The old export contains an `accessToken` property with a token-like value. Its issuer and current validity could not be established from the available evidence. A separate Gitleaks JWT-rule match in that export did not decode as a standard JWT header/payload. Neither item is being allowlisted.
- No secret values are copied into this document or workflow output; Gitleaks uses full redaction.

**Current status: security triage required; not a clean scan.** Before allowing the workflow to pass, the repository owner should identify the origin of the old `accessToken`, revoke it if it belongs to an active service/session, and then decide whether the obsolete captured HTML should be removed from public Git history. History rewriting is destructive and cannot invalidate copies already cloned or forked. Any allowlist must be narrow and fingerprint-specific; do not ignore the whole file or directory.

 
### Narrow allowlist policy

`.gitleaks.toml` extends Gitleaks' bundled default rules and allows only values matching the documented `sb_publishable_...` prefix to be ignored for the `generic-api-key` rule. Supabase documents publishable keys as intentionally public client keys, provided RLS and least-privilege policies are configured. This does not allowlist `sb_secret_`, legacy `service_role` JWTs, generic tokens, access tokens, or the old HTML export path.


### Follow-up scan after the narrow public-key allowlist (2026-12-04)

The updated configuration was exercised on the latest PR revision. Gitleaks scanned 809 commits and approximately the same repository history and still failed with 10 findings, all in the same historical `supabase-client.js` page-source export at commit `3952f573db29d5ed36b0e13f407c1dc9a5d613cf`: nine `generic-api-key` candidates on lines 302, 305 and 309, plus one `jwt`-rule candidate on line 309. The public publishable-key matches are now excluded by the narrow prefix rule; no path or commit is skipped. The `accessToken` page-state field remains unverified and potentially sensitive. This is an expected fail-closed result, not a scanner setup failure and not a clean scan.

## Guarded history-cleanup workflow

After the issuer has invalidated the potential session/credential, a repository owner can run `NEXUS Sensitive Git History Cleanup` from GitHub Actions. It requires two separate inputs set to `YES`: confirmation that the credential was revoked/invalidated and confirmation that every available branch/tag ref may be rewritten. It removes only the obsolete root-level `supabase-client.js` captured page from all fetched branches and tags, force-updates those refs, and runs Gitleaks again before reporting success.

The repository currently has 77 branches and 15 open pull requests. The history rewrite changes commit hashes throughout those branch histories and means every open PR must be re-reviewed. The workflow does not and cannot rewrite GitHub's read-only `refs/pull/*`, remove copies from forks/clones, or purge cached commit pages. Review the workflow output for `First Changed Commit(s)` and contact GitHub Support for cache/reference cleanup if the credential provider confirms sensitive data was involved. Do not run this workflow before revocation; do not treat a successful push alone as proof that every public copy was erased.

### Revoke a suspected ChatGPT browser session

The historical file resembles captured signed-in web-page state, but its token issuer could not be verified. As a precaution, review ChatGPT's **Settings → Security and login → Active sessions** and choose **Log out all sessions → Log out of all devices** if the token may have come from ChatGPT. OpenAI says this logs out all active sessions and may take up to 30 minutes for other devices. Review Security history for unfamiliar activity. If the token came from another provider, revoke it with that provider instead. This action must be performed by the account owner; no session token is read or used by NEXUS.

