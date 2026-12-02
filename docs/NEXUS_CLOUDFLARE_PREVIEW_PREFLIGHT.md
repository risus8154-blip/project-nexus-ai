# NEXUS AI — Cloudflare Static Preview Preflight

## Purpose

This branch adds a static-assets-only candidate configuration to resolve the missing Wrangler `previews` block error without inventing a Worker JavaScript entry point.

## Candidate deployment model

- Worker name: `project-nexus-ai`
- Static asset directory: repository root
- Published asset allow-list: `index.html` only
- Worker JavaScript entry point: none (static-assets-only configuration)
- Compatibility date: `2026-12-02`
- Observability: enabled
- Wrangler Previews: explicitly configured with an empty `previews` block
- Public Preview host: explicitly disabled with `preview_urls: false`

The `.assetsignore` allow-list prevents repository source, documentation, configuration, scripts, and other files from being uploaded as public assets.

## Production-backend isolation requirement

The inspected `index.html` contains a hard-coded production Supabase project URL and a publishable client key. Its auth/data calls go directly to that project. A publicly reachable branch Preview would therefore connect to production Auth and database resources unless the frontend is switched to a staging backend.

For that reason, the Preview host is explicitly disabled. Do not enable `preview_urls` until a staging Supabase project or another verified access-restricted test design is configured. The publishable client key is not a service-role secret, but user data remains protected by Auth and database RLS; a separate test backend is still the correct way to validate Preview behavior.

## Wrangler Preview configuration

Cloudflare Workers Previews require a `previews` block in Wrangler configuration. An empty block is valid when no preview-specific variables or bindings are configured. This addresses the exact missing-`previews` configuration error. It does not by itself prove end-to-end website behavior.

## Mandatory checks

1. GitHub baseline and secret-scan checks must pass.
2. The dedicated preflight validator must pass.
3. Wrangler `deploy --dry-run` must pass without deploying.
4. Cloudflare Workers Builds may create a branch Preview, but no public Preview URL should be enabled until backend isolation is ready.
5. Do not merge or deploy this static-assets-only candidate until the existing production Worker's source, routes, bindings, and behavior are accounted for.

## Production safety boundary

This PR is not authorization to replace or deploy the production Worker. If the existing Worker contains custom request routing, bindings, middleware, or other server-side behavior not represented in this repository, the static-assets-only candidate must not replace it.

No API tokens, secrets, wallet material, or customer data are added.

## Rollback

Close this draft PR without merging. The production Worker is unaffected by this branch. Remove any branch Preview through Cloudflare's Preview controls if one was created.
