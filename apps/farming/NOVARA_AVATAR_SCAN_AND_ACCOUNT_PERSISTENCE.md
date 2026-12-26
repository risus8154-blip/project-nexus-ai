# NOVARA Avatar Scan and Account Persistence — Implementation Contract

Status: engineering plan for the next implementation slice. This document does not claim that scanning or cloud persistence is already implemented.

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
- Add authenticated GET and PUT routes (proposed: /api/player/avatar). Enforce request size limits, per-user rate limits, strict schema validation, versioning and no-store responses.
- Store one current avatar document per player in a dedicated database table with a unique player foreign key, created_at and updated_at. Preserve existing player rows and balances.
- Use the existing verified session and database access patterns. Do not expose Supabase service credentials to the client.
- Use atomic upsert scoped to the authenticated player. A client must never be able to read or overwrite another player's avatar.
- Validate numeric fields and clamp ranges server-side; validate colours and hairstyle against fixed allow-lists; reject unknown keys.
- Add idempotent save semantics or optimistic version checks to avoid older devices silently overwriting newer edits.
- Add delete/reset support that restores the default avatar without deleting the player account.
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

## Current prototype boundary
The existing character creator captures a temporary local reference photo and offers manual sliders/palettes. It saves the editable appearance to this device's localStorage and renders a procedural Three.js avatar. It is not a face scan, not cloud-saved, and not yet a production-ready realistic avatar.
