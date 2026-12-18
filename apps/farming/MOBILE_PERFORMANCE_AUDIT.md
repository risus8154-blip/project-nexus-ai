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
