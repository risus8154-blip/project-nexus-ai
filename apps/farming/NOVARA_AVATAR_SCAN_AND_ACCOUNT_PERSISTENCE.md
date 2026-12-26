# NOVARA Avatar Scan and Account Persistence — Implementation Contract

Status: feature-branch implementation. Detailed v2 avatar customization, local face-landmark fitting and account-bound appearance persistence are implemented; they await CI and Staging migration verification. The result is an approximate avatar fit, not an identity clone.

## User-facing promise
Players may either:
1. Build an avatar manually with every supported appearance control; or
2. Explicitly opt in to a front-camera assisted setup, review the locally generated suggestions, and adjust everything manually.

The camera is optional. Manual creation must remain fully usable when permission is denied, the device has no camera, or on-device inference cannot load.

## Privacy and consent requirements
- Request camera permission only after the player taps the camera action and sees a short explanation.
- No camera access on page load.
- Process frames on the device only. Do not upload raw frames, captured photos, face embeddings, biometric templates, or landmark arrays.
- Do not store the reference photo in localStorage, IndexedDB, analytics, logs, crash reports, or server requests.
- Provide a clear retake/delete action. Stop every MediaStream track on capture, close, error, route change, and unmount.
- No face recognition, identity verification, age/gender/ethnicity inference, or identity matching.
- Face landmarks are transient geometry measurements only; discard them after deriving the player's editable avatar parameters.
- Explain that camera-derived proportions are approximate and never lock the player out of manual editing.

## On-device scan pipeline
1. Use a maintained, locally bundled/open-source face-landmark model that runs in the browser/device (candidate: MediaPipe Tasks Vision Face Landmarker). Before adding it, pin an exact package version and model asset, verify its license and redistribution terms, and ensure the model can be self-hosted from the NOVARA app rather than fetched from a third-party runtime CDN.
2. Load the model only after explicit camera-assisted setup. Lazy-load it and dispose the detector when the flow closes.
3. Use a single front-facing face result. If no face or multiple faces are detected, show a clear instruction and do not guess.
4. Derive only coarse, non-identifying proportions for the editable controls (face width, jaw width, eye spacing/scale, nose width). Do not generate or retain a face embedding.
5. Show a before/after preview and require the player to press Apply. Never silently overwrite manual settings.
6. Keep body height/build, skin tone, hair, clothing and other non-face choices manual. Do not infer skin tone or sensitive traits from the camera.

## Avatar account persistence contract
- The game client sends only a versioned, allow-listed appearance document; never send image/video/landmark data.
- The API derives player identity exclusively from the existing verified NOVARA session. Never accept a client-supplied player ID or Telegram ID.
- Implemented on the feature branch: authenticated POST /api/player/avatar actions get/save/reset. Identity comes only from the verified NOVARA session; request body is bounded by the Worker JSON limit, actions and appearance keys are strict, and responses are no-store.
- Implemented as a forward-only SQL change: one avatar row per novara_players.telegram_user_id, with optimistic version, created_at and updated_at. The migration has not yet been applied to Staging or Production.
- Use the existing verified session and database access patterns. Do not expose Supabase service credentials to the client.
- Implemented with service-role-only security-definer RPCs, active verified-account checks, per-player transaction lock, atomic versioned upsert and reset. Direct table grants remain revoked.
- Validate numeric fields and clamp ranges server-side; validate colours and hairstyle against fixed allow-lists; reject unknown keys.
- Add idempotent save semantics or optimistic version checks to avoid older devices silently overwriting newer edits.
- Reset action writes the default appearance and increments the version; it does not delete the player account.
- Do not tie avatar appearance to wallet, Mining, NOVARA balance, referrals, or farming progression.

## Required tests before enabling
- Camera permission denied, unavailable camera, unsupported browser, model download/load failure, no face, multiple faces, low light, and successful single-face estimate.
- Confirm camera tracks stop in every exit/error path.
- Assert no photo, frame, landmark or embedding is written to storage, logs, analytics, or network requests.
- API tests: unauthenticated rejection, malformed/oversized payload rejection, allow-list enforcement, player A cannot access player B, atomic upsert, version conflict, delete/reset, rate limiting.
- Regression: existing wallet, Mining, farming, Telegram authentication, player records and production configuration remain unchanged.
- Test on a real Android handset, not only an emulated viewport, before calling the camera path accepted.

## Delivery order
A. Verify the face-landmarker package/model version, license, browser compatibility, model size and offline/self-hosting approach.
B. Implement and test local inference + consent/privacy lifecycle.
C. Add the database migration and authenticated avatar API after confirming the actual player primary key and existing SQL conventions.
D. Connect creator load/save to the API, retaining local draft fallback only where safe.
E. Run build, unit, security, staging E2E and physical Android checks.


## Face-landmarker dependency review (2026-12-26)
- Google's Face Landmarker supports browser image/video input and outputs 3D facial landmarks, blendshape scores and transformation matrices; the official Web setup supports self-hosting the matching WASM runtime. This is technically suitable for an approximate editable avatar setup, not a photorealistic identity clone.
- The feature pins @mediapipe/tasks-vision 0.10.21 (Apache-2.0) rather than newer 1.x SDK versions associated with external usage metrics. The selected version is self-hosted; no CDN or Google model URL is referenced by runtime code. This still requires the browser's no-third-party-network test to pass before public rollout.
- An older 0.10.21 release has a maintainer statement that the Web SDK did not yet include telemetry, but its exact WASM distribution still has an open request for release-specific third-party notices/SBOM. The exact model bundle's metadata/license provenance also needs a verified artifact-level record before redistribution.
- Decision: a pinned local-only implementation is now on the feature branch. The model build script verifies SHA-256 before copying it into the app; the exact SDK version is pinned. Artifact-level third-party notices for the compiled WASM are still under review (MediaPipe issue #6424), so production/public distribution must wait for a completed notice review and successful network-isolation CI.

## Current prototype boundary
The existing character creator captures a temporary local reference photo and offers manual sliders/palettes. It now sends only the allow-listed appearance parameters to the account API and renders a procedural Three.js avatar. It is not a face scan and is not yet a production-ready realistic avatar. Account persistence remains pending CI and Staging migration verification.
