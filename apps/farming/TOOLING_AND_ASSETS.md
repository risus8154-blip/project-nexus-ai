# NOVARA Farming — reviewed game repositories

This document records the seven GitHub projects reviewed for the Farming quality upgrade.

| Project | NOVARA use | Decision |
|---|---|---|
| [Sunflower Land](https://github.com/sunflower-land/sunflower-land) | High-level farming progression and player-experience reference only | **Reference only.** The repository currently has no reuse licence; no code, art, maps, branding or exact UI is copied. |
| [Phaser 3 Rex Plugins](https://github.com/rexrainbow/phaser3-rex-notes) | Scene UI plugin for polished in-canvas labels and future dialogs/scroll panels | **Integrated.** Phaser 3 package `phaser3-rex-plugins` is pinned in the Farming package. |
| [LDtk](https://github.com/deepnight/ldtk) | World/map authoring workflow and JSON entity import adapter | **Integrated as a map pipeline.** LDtk is an external editor; the current map is retained until a reviewed export is added. |
| [Kenney assets](https://github.com/kenneyNL/kenney) | CC0 pixel-art farm tile | **Integrated.** One Tiny Farm tile is bundled and used as a subtle ground texture. |
| [PathFinding.js](https://github.com/qiao/PathFinding.js) | A* route for a roaming farm courier NPC | **Integrated.** Client-side navigation only; never controls economy or rewards. |
| [Howler.js](https://github.com/goldfire/howler.js) | Browser-safe planting, watering and harvesting sounds | **Integrated.** Original short NOVARA WAV effects are bundled locally. |
| [Colyseus](https://github.com/colyseus/colyseus) | Future authoritative room/matchmaking option | **Deferred.** It requires a separately hosted Node.js room server; no extra server/hosting cost is introduced into the current Cloudflare Worker architecture. |

## Integration guardrails

- Keep the existing Phaser 3 / React / TypeScript game and current Farming features intact.
- New graphics/audio are presentation-only. Authoritative game state remains on the existing NOVARA Worker and Supabase Staging backend.
- Do not copy third-party game code or art unless its licence explicitly allows the intended use.
- Keep Mining and Production out of this Farming-only quality branch.
