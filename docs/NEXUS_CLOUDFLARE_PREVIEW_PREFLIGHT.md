# NEXUS AI — Temporary Cloudflare Worker Source Recovery Preview

## Purpose

This short-lived branch enables the branch Preview URL so the project owner can use the existing authenticated NEXUS Cloudflare monitoring page to download the deployed Worker source. It does not deploy or replace the production Worker.

## Preview configuration

- Worker name: `project-nexus-ai`
- Static asset directory: repository root
- Public assets: `index.html` only
- Required Wrangler Preview block: `previews: {}`
- Branch Preview URL: temporarily enabled with `preview_urls: true`; this PR targets `main` only to generate the isolated source-recovery Preview and must not be merged
- Production Worker: unchanged

## Source recovery protection

The Preview URL is publicly reachable, like the existing NEXUS website. The source-download operation is separately protected by:
1. A valid signed-in Supabase user session.
2. A one-time recovery code supplied privately to the project owner.
3. A hard-coded allow-list to download only the existing `project-nexus-ai` Worker.
4. A read-only Cloudflare API GET request to the Worker script content endpoint.

The browser downloads a text file; the code is not rendered into the page or sent to third parties. Never enter a Cloudflare API token, Supabase secret, JWT, or wallet key in the recovery-code field.

The app currently talks to the production Supabase project. This branch Preview therefore uses the same public app/backend environment as the production page. Normal Auth and database RLS still apply. The temporary source-recovery action adds no data writes.

## Validation

1. GitHub baseline and secret-scan checks must pass.
2. The dedicated preflight validator must pass.
3. Wrangler `deploy --dry-run` must pass.
4. Cloudflare Workers Builds must produce a successful branch Preview build.
5. The signed-in owner downloads the original Worker source file and attaches it to the project conversation for inspection.

## Production safety boundary

This branch is a temporary recovery tool only. Do not merge it into production. It does not deploy or modify the existing Worker. After the source file is recovered, the temporary source-download route and Preview branch will be disabled/closed.

The static-assets-only configuration remains unsuitable as a production replacement until the recovered Worker source, routes, bindings, and behavior are reviewed and incorporated.

## Rollback

Close this draft PR without merging, disable the temporary source-download action by restoring the original read-only Edge Function version, and keep the production Worker unchanged.
