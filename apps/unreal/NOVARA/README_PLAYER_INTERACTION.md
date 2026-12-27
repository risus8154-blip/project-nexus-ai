# NOVARA player controls and interaction foundation

## Included
- Existing third-person camera, spring arm, camera lag and character movement remain in place.
- Keyboard/gamepad movement and jump bindings remain available.
- A camera-forward visibility trace runs when the player presses the Interact action (E by default).
- Any Actor implementing `NOVARAInteractable` can receive the interaction event.
- `TryInteract()` is BlueprintCallable so a mobile HUD button can call the same interaction entry point.

## Add the interaction action
The project input config maps `Interact` to E and Gamepad Face Button Left. For mobile, add a visible touch button to the in-game HUD and bind its pressed event to the possessed NOVARA character's `TryInteract` function. The default virtual joystick does not automatically create an interaction button.

## Create a test target
1. Create a Blueprint Actor.
2. Add `NOVARAInteractable` to its implemented interfaces.
3. Implement the `Interact` event with a harmless local test response (for example, show a short on-screen message).
4. Ensure the target has collision that blocks the Visibility trace.
5. Place it within the configured interaction distance (default 350 Unreal units).
6. Test with keyboard/gamepad, then with a real Android touch HUD.

## Security boundary
This is only a local interaction dispatch. It must not directly award items, NOVARA, XP, quest completion or change player records. Any economy, inventory, NPC trade or persistent progression action must call a server-authorized API and be validated server-side with idempotency and permission checks.

## Validation status
Source scaffold only. Unreal compilation, Blueprint setup, Android touch HUD wiring, device behavior and networked interaction are not verified in this environment.
