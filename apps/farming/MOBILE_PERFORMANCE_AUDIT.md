# NOVARA Farming Mobile Performance and Loading Audit

## Verified in source

- Phaser, Rex UI and FarmScene are dynamically imported after the React page lifecycle begins; the initial React entry does not statically import the game engine.
- Phaser uses a 560×520 pixel-art world with FIT scaling, centered in the available canvas container, antialiasing disabled and rounded pixels enabled.
- The Phaser render loop sleeps when the document is hidden and wakes when it becomes visible, reducing background WebView work.
- The app reads `prefers-reduced-motion` and forwards the setting into FarmScene. CSS also disables motion for reduced-motion users.
- CSS includes 760px, 440px and 360px responsive breakpoints, touch-safe controls (44px minimum button height), and pixelated canvas rendering.
- FarmScene builds small local canvas terrain textures when SVG terrain assets fail to load.

## Verification limits

These are code-level safeguards, not device benchmark results. The CI browser smoke runs in desktop/mobile emulation and does not establish real Telegram WebView FPS, cold-start time, memory use, thermal behavior, or low-end Android performance. No real-device performance numbers are claimed.

Before visual/performance sign-off, capture:
- cold and warm load time on a low-end Android Telegram WebView;
- FPS and long-frame counts while the scene is idle, moving and animating;
- memory after repeated tab hide/show cycles;
- image/texture network failures and offline fallback behavior;
- screenshots at 320px, 360px, 393px and tablet widths.

Do not remove scene detail or animations based only on source length; profile actual device behavior first.


## Automated screenshot review — 2026-12-18

The latest CI browser-smoke artifact was visually inspected at the Pixel 7 mobile viewport and desktop viewport. The mobile capture was 1,082px wide and showed the world canvas fitting inside the content frame, the seed picker wrapping into compact columns, and the lower game systems stacking vertically. No obvious horizontal overflow was visible in the inspected mobile sections.

The review also caught an unrelated, unconfirmed "$100,000 USD Prize Pool" promotion at the top of the Farming page. That banner and its eligibility/payment copy have now been removed, along with the normal sign-in request to the public-IP championship eligibility endpoint. A regression test prevents that cash-prize copy from returning.

This remains an automated emulation screenshot review, not a physical Android/Telegram WebView performance benchmark. The full page is long and requires vertical scrolling; actual device FPS, cold-start latency, memory and thermal performance remain unmeasured.

## Mobile GPU budget update — 2026-12-27

- Three.js quality selection now treats the browser's Save-Data preference as a low-power signal, alongside reported CPU cores and device memory.
- The WebGL drawing-buffer pixel ratio is capped at the actual device pixel ratio (never artificially raised). The low-power profile is capped at 1.25× and the standard profile at 2×.
- A source regression test checks both the Save-Data signal and the non-upscaling pixel-ratio cap.
- This is a conservative GPU fill-rate safeguard, not a measured FPS improvement claim. Physical Android/iQOO 13 testing, frame-time capture, GPU memory and thermal checks are still required.
