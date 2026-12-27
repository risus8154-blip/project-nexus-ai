# NOVARA Unreal Android starter

This folder is an isolated native Unreal Engine C++ starter inside the existing NOVARA repository. It does not replace the current web/Three.js prototype, Telegram authentication, Worker APIs, Supabase data, Mining or wallet systems.

## Project location

Open `apps/unreal/NOVARA/NOVARA.uproject` with an installed Unreal Engine 5 version that supports Android development.

## Current native-client source

- Unreal project descriptor, game/editor targets and C++ runtime module.
- Third-person character with spring-arm camera, camera lag, movement, turning and jump bindings.
- Keyboard/gamepad input mappings and Unreal's default mobile virtual joystick interface.
- Android ARM64 landscape package settings.
- **Havenstead environment blockout:** a walkable island ground plane, surrounding ocean plane, low rocky landmarks, instanced tree clusters and a small inn-like hub. The GameMode spawns this blockout automatically when a test world starts.
- Environment props use Unreal's built-in basic meshes and instanced components as temporary placeholders. Replace them with authored NOVARA assets, collision meshes, foliage and optimized LODs after the first device build.

## Important status

This is source code, not a verified Android build. The repository automation environment does not have Unreal Engine, Android SDK/NDK or a physical Android device attached. No APK/AAB, successful Unreal compile, FPS result or device compatibility claim is being made.

Before packaging:
1. Install a compatible Unreal Engine 5 release and its Android platform components using Epic's supported setup flow.
2. Install/configure the Android SDK and NDK versions required by that exact Unreal release.
3. Generate IDE project files if requested by Unreal, open the project and compile the Editor target.
4. Create/save a Havenstead test map, assign `ANOVARAGameMode` as its GameMode, and verify the generated island and third-person pawn.
5. Package ARM64 Development first; install and profile on a physical Android device.
6. Confirm the Play Store target API requirement at release time and update `TargetSDKVersion` to the value supported by the selected Unreal release. The current value is a development placeholder, not a release certification.

## Starter controls

- W/A/S/D or left gamepad stick: movement.
- Mouse/gamepad right stick: camera.
- Space or gamepad bottom face button: jump.
- Android: default Unreal virtual joystick interface; verify touch bindings on device.

The initial character is a gameplay foundation only. It has no final NOVARA mesh, animation blueprint, combat, inventory, quests, NPCs, network replication or account sign-in yet.

## Security and integration boundary

Do not put Supabase service-role keys, Telegram bot tokens, Cloudflare secrets or any server credentials in the Unreal client. The client will receive only short-lived player sessions and public gameplay state. Inventory, NOVARA balances, rewards, trades, NPC stock and quest completion remain server-authoritative.

The first online milestone must use a test/staging environment and a minimal authenticated read-only profile request before adding any player-state mutation. Do not migrate player records or balances as part of this starter.

## Next milestones

1. Compile and launch the Havenstead blockout on Android.
2. Replace the placeholder pawn with the approved NOVARA character and animation set.
3. Add one interactable NPC using a server-authenticated, read-only dialogue/profile endpoint.
4. Add a two-client test session with server-authoritative movement/interaction.
5. Only then add economy actions, with idempotent server validation and dedicated tests.

## Phone-first repository workflow

This source can be reviewed and changed through GitHub on a phone, but compiling Unreal C++ and packaging Android requires a supported desktop or remote build machine. Keep changes in this feature branch until CI/device validation and review are complete.
