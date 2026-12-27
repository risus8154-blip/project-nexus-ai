# NOVARA Unreal Android starter

This folder is an isolated native Unreal Engine C++ starter inside the existing NOVARA repository. It does not replace the current web/Three.js prototype, Telegram authentication, Worker APIs, Supabase data, Mining or wallet systems.

## Project location

Open `apps/unreal/NOVARA/NOVARA.uproject` with an installed Unreal Engine 5 version that supports Android development.

The starter currently includes:
- Unreal project descriptor and game/editor build targets.
- C++ runtime module and game mode.
- Third-person character with spring-arm camera, camera lag, movement, turning and jump bindings.
- Keyboard/gamepad input mappings and Unreal's default mobile virtual joystick interface.
- Android ARM64 landscape package settings.
- Unreal-generated folders excluded from Git.

## Important status

This is a source scaffold, not a verified Android build. The repository automation environment does not have the Unreal Engine toolchain, Android SDK/NDK or a physical Android device attached. No APK/AAB, successful Unreal compile, FPS result or device compatibility claim is being made.

Before packaging:
1. Install a compatible Unreal Engine 5 release and its Android platform components using Epic's supported setup flow.
2. Install/configure the Android SDK and NDK versions required by that exact Unreal release.
3. Generate IDE project files if requested by Unreal, open the project and compile the Editor target.
4. Open the project, create/save a Havenstead test map, set it as the default map, and verify the character can possess and move.
5. Package ARM64 Development first; install and profile on a physical Android device.
6. Confirm the Play Store target API requirement at release time and update `TargetSDKVersion` to the value supported by the selected Unreal release. The current value is a development placeholder, not a release certification.

## Controls in the starter

- W/A/S/D or left gamepad stick: movement.
- Mouse/gamepad right stick: camera.
- Space or gamepad bottom face button: jump.
- Android: default Unreal virtual joystick interface; verify touch bindings on device.

The initial character is a gameplay foundation only. It has no final NOVARA mesh, animation blueprint, combat, inventory, network replication or account sign-in yet. A first Mira NPC actor is now included: it exposes authored dialogue/story data and broadcasts a Blueprint event when interacted with. A Blueprint widget can bind to that event to display the dialogue.

## Security and integration boundary

Do not put Supabase service-role keys, Telegram bot tokens, Cloudflare secrets or any server credentials in the Unreal client. The client will receive only short-lived player sessions and public gameplay state. Inventory, NOVARA balances, rewards, trades, NPC stock and quest completion remain server-authoritative.

The first online milestone must use a test/staging environment and a minimal authenticated read-only profile request before adding any player-state mutation. Mira's current interaction only broadcasts dialogue presentation data and does not change inventory, currency, quest state, or player records. Do not migrate player records or balances as part of this starter.

## Next implementation milestones

1. Build and launch the empty Havenstead test map on Android.
2. Add a placeholder third-person mannequin and camera tuning.
3. Place `ANOVARAMiraNPC` in the Havenstead test map, author her topic responses in the Details panel, and bind `OnDialogueRequested` to a dialogue widget. The current actor is local presentation scaffolding only; connect it to a server-authenticated, read-only dialogue/profile endpoint before using persistent player story state.
4. Add a two-client test session with server-authoritative movement/interaction.
5. Only then add economy actions, with idempotent server validation and dedicated tests.

## Phone-first repository workflow

This source scaffold can be reviewed and changed through GitHub on a phone, but compiling Unreal C++ and packaging Android requires a supported desktop or remote build machine. Keep changes in this feature branch until CI/device validation and review are complete.
