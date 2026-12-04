# NEXUS Licensed SDK Review Onboarding

## Current enablement

Only `splinterlands-readonly` is enabled. Its review is limited to the pinned MIT-licensed
third-party SDK snapshot and the exact source file in
`supabase/functions/nexus-game-strategy/sdk-review-registry.ts`. The review is static,
read-only, and does not execute source code. No other game is enabled by this framework.

## Adding another game safely

A new profile must not be enabled merely because a repository is public or labels itself
MIT. Before a profile can be added to the enabled registry:

1. Confirm the repository is the correct upstream project and identify the game adapter
   it belongs to. Record the upstream repository and intended game slug.
2. Verify the complete license text and package metadata at immutable Git blob IDs.
   The package name and declared license must match the reviewed project.
3. Select the smallest necessary source-file set. Pin each file to an immutable Git blob
   SHA; never accept user-supplied repository URLs, branch names, tags, or arbitrary paths
   at runtime.
4. Review each selected file for network access, authentication, secrets, wallet/key
   handling, signing, transactions, storage of credentials, gameplay automation, and
   other side-effect surfaces. Reject the profile if any such surface is present.
5. Add focused positive and negative tests, including changed blob IDs, changed license,
   path traversal, oversized content, and disallowed code patterns.
6. Keep the new profile disabled until license/source review and CI pass. Enable only in a
   separate reviewed change with traceable evidence.
7. Confirm the new game’s publisher terms independently. An SDK license does not grant
   permission to automate gameplay, access private APIs, or bypass anti-cheat controls.

## Separation of permissions

SDK review is an information-analysis capability only. It does not create or imply
permissions for account linking, gameplay, farming, battles, reward claims, trading,
wallet operations, or transactions. Existing read-only game adapter policies remain
separate and fail closed.

## Registry contract

The registry is an explicit allowlist. Unknown game slugs fail closed. The onboarding
validator checks slug/repository syntax, MIT-only status, immutable 40-character Git blob
pins, a maximum of five unique source files, and safe `src/` paths. These structural
checks are necessary but not sufficient: human license and source-safety review is still
required before enabling a profile.
