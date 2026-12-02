# NEXUS AI — Cloudflare Static Preview Preflight

## Purpose

This branch adds a **preview-only candidate configuration** to investigate the current Cloudflare Workers Builds failure. The repository currently contains a self-contained `index.html` and no Wrangler configuration, package manifest, or Worker source entry point.

## Candidate deployment model

- Worker name: `project-nexus-ai`
- Static asset directory: repository root
- Published asset allow-list: `index.html` only
- Worker JavaScript entry point: none (static-assets-only configuration)
- Compatibility date: `2026-12-02`
- Observability: enabled
- Wrangler Previews: explicitly enabled with an empty `previews` block, because this static-only candidate has no preview-specific bindings
- Preview URL host: explicitly disabled with `preview_urls: false` until a staging Supabase backend or an access-restricted test environment is configured

The `.assetsignore` allow-list prevents repository source, documentation, configuration, scripts, and other files from being uploaded as public assets. The page currently makes its application/backend requests directly to Supabase and external APIs; it does not reference a same-origin Worker API route in the inspected HTML.

## Wrangler Preview configuration

Cloudflare Workers Previews require a `previews` block in the Wrangler configuration. This candidate uses an empty block (`"previews": {}`) because no preview-specific runtime bindings or variables have been defined. The validator enforces the presence of this block. This resolves the specific missing-`previews` configuration error; it does not prove that the Cloudflare Workers Builds preview command succeeds end-to-end.

## Mandatory preview checks

1. Cloudflare Workers Builds must report a successful PR preview build.
2. Open the preview URL and verify the page loads without a blank screen or 404.
3. Verify OTP sign-in, Supabase profile/data access, AI Engine request, and read-only Cloudflare inventory from the preview.
4. Confirm the production Worker URL and its active deployment remain unchanged during preview testing.
5. Confirm the preview contains only the intended `index.html` asset.

## Production safety boundary

This PR is **not authorization to deploy to production**. Do not merge this PR or change the production Worker until the preview has been tested and the current production Worker behavior/source has been accounted for. If the existing Worker contains custom request routing, bindings, middleware, or other server-side behavior not represented in the repository, this static-assets-only candidate must not replace it.

No API tokens, secrets, account identifiers, wallet material, or customer data are added.

## Rollback

Close this draft PR without merging. A PR preview deployment does not authorize changing the production Worker. If Cloudflare created a preview version, remove it through the preview/deployment controls after testing.
