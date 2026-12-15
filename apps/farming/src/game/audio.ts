import { Howl, Howler } from "howler";

export type FarmSound = "plant" | "water" | "harvest";
const assetBase = import.meta.env.BASE_URL + "assets/audio/";
const sounds: Record<FarmSound, Howl> = {
  plant: new Howl({ src: [assetBase + "plant.wav"], volume: 0.24, preload: true }),
  water: new Howl({ src: [assetBase + "water.wav"], volume: 0.22, preload: true }),
  harvest: new Howl({ src: [assetBase + "harvest.wav"], volume: 0.28, preload: true })
};

/** Resume browser audio from a real player gesture (required by many mobile browsers). */
export function unlockFarmAudio(): void {
  if (typeof window === "undefined") return;
  const context = Howler.ctx;
  if (context && context.state === "suspended") void context.resume().catch(() => undefined);
}

/** Play only after the requested farming action has succeeded. */
export function playFarmSfx(sound: FarmSound | "seed"): void {
  if (typeof window === "undefined") return;
  try { sounds[sound === "seed" ? "plant" : sound].play(); }
  catch { /* Audio restrictions must never block farming gameplay. */ }
}
