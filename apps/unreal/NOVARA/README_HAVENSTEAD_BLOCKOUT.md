# Havenstead first playable greybox

This is a first-pass scale-and-navigation blockout, not final art.

## Add it to a test level
1. Open the NOVARA Unreal project in a compatible Unreal Engine 5 installation.
2. Create a new empty level named `L_Havenstead_Blockout`.
3. Place one `NOVARAHavensteadBlockout` actor at world origin (0,0,0).
4. Place a `PlayerStart` near (0, -900, 180), facing toward the village.
5. Set this level as the editor startup map for local testing; do not change production routing.
6. Press Play and check that the character can walk around the island, village square, cabin, grove and shore rocks.
7. Check collision, camera clipping and touch controls on a physical Android device before treating this as playable on mobile.

## What this validates
- A navigable island footprint and rough points of interest.
- Third-person camera framing and movement scale.
- A low-complexity baseline before authored materials, skeletal meshes, foliage, animation and lighting.

## Known limitations
- Uses Unreal Engine basic primitive meshes and default material only.
- The cabin is a silhouette, not an enterable interior.
- No landscape sculpting, foliage system, water simulation, NPCs, quests, networking or economy actions.
- The blockout actor spawns mesh actors at runtime; remove the actor before changing maps or levels where this test geometry is not wanted.
- No Unreal compile, editor launch, Android package or device test has been run in this repository environment.
