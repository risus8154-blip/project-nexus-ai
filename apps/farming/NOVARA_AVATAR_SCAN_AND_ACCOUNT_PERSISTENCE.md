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
1. Implemented on the feature branch with @mediapipe/tasks-vision 0.10.21 pinned exactly. The build copies the WASM runtime and downloads a checksum-pinned model into same-origin public assets; no runtime CDN/model URL is used. Artifact-level WASM notices remain a public-distribution gate.
2. Load the model only after explicit camera-assisted setup. Lazy-load it and dispose the detector when the flow closes.
3. Use a single front-facing face result. If no face or multiple faces are detected, show a clear instruction and do not guess.
4. Implemented: derive coarse, non-identifying proportions for editable face width, jaw, eye spacing/scale, nose and mouth sliders. No face embedding is generated or retained.
5. The fitted result updates editable sliders and the player can manually adjust before saving. It never overwrites account data until the player presses Save.
6. Body height/build, skin tone, hair, facial hair, clothing, armour and accessories remain manual. Skin tone and sensitive traits are never inferred from the camera.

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

## Required tests before public release
- Browser smoke verifies the local model and WASM assets are served from the app origin and blocks third-party requests during startup. The camera inference path still requires real Android-device tests for permission denied, unsupported browser, model load failure, no face, multiple faces, low light and a successful single-face estimate.
- Confirm camera tracks stop in every exit/error path.
- Assert no photo, frame, landmark or embedding is written to storage, logs, analytics, or network requests.
- API tests: unauthenticated rejection, malformed/oversized payload rejection, allow-list enforcement, player A cannot access player B, atomic upsert, version conflict, delete/reset, rate limiting.
- Regression: existing wallet, Mining, farming, Telegram authentication, player records and production configuration remain unchanged.
- Test on a real Android handset, not only an emulated viewport, before calling the camera path accepted.

## Delivery order
A. Package/model are pinned and self-hosted on the feature branch; artifact-level WASM notices remain to be completed before public release.
B. Local inference and camera-consent lifecycle are implemented. Browser CI verifies same-origin model asset availability and external-request blocking; real camera inference remains a device acceptance test.
C. Versioned avatar SQL/API and account load/save/reset are implemented on the feature branch.
D. The detailed editor is connected to the procedural 3D avatar and account save.
E. Run build, unit, security, migration replay, browser scan, staging E2E and physical Android checks.


## Face-landmarker dependency review (2026-12-26)
- Google's Face Landmarker supports browser image/video input and outputs 3D facial landmarks, blendshape scores and transformation matrices; the official Web setup supports self-hosting the matching WASM runtime. This is technically suitable for an approximate editable avatar setup, not a photorealistic identity clone.
- The feature pins @mediapipe/tasks-vision 0.10.21 (Apache-2.0) rather than newer 1.x SDK versions associated with external usage metrics. The selected version is self-hosted; no CDN or Google model URL is referenced by runtime code. This still requires the browser's no-third-party-network test to pass before public rollout.
- An older 0.10.21 release has a maintainer statement that the Web SDK did not yet include telemetry, but its exact WASM distribution still has an open request for release-specific third-party notices/SBOM. The exact model bundle's metadata/license provenance also needs a verified artifact-level record before redistribution.
- Decision: a pinned local-only implementation is now on the feature branch. The model build script verifies SHA-256 before copying it into the app; the exact SDK version is pinned. Artifact-level third-party notices for the compiled WASM are still under review (MediaPipe issue #6424), so production/public distribution must wait for a completed notice review and successful network-isolation CI.

## Current prototype boundary
The character creator now offers detailed face, body, hair, facial-hair, outfit, armour and accessory controls. An optional single-frame 478-point face-landmark fit runs from same-origin WASM/model assets; it adjusts sliders only and does not create a photorealistic scanned head. The camera frame and landmarks remain transient in browser memory. The procedural 3D avatar uses the selected parameters. Account persistence and model loading still require CI, Staging migration verification and physical Android testing.
