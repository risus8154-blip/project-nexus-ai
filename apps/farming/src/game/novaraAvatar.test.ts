import { describe, expect, it } from "vitest";
import { DEFAULT_AVATAR_LOOK, fitAvatarLookFromLandmarks, sanitizeAvatarLook } from "./novaraAvatar";

describe("NOVARA avatar appearance", () => {
  it("returns a safe default for missing or malformed appearance", () => {
    expect(sanitizeAvatarLook(null)).toEqual(DEFAULT_AVATAR_LOOK);
    expect(sanitizeAvatarLook({ faceWidth: Number.NaN }).faceWidth).toBe(50);
  });

  it("clamps proportions and only accepts approved palettes and styles", () => {
    const look = sanitizeAvatarLook({
      faceWidth: 900, jaw: -20, eyeScale: 55, nose: 40,
      bodyHeight: 120, bodyBuild: 22,
      skin: "#ffffff", hair: "#000000", hairStyle: "unknown",
    });
    expect(look.faceWidth).toBe(100);
    expect(look.jaw).toBe(0);
    expect(look.bodyHeight).toBe(100);
    expect(look.skin).toBe(DEFAULT_AVATAR_LOOK.skin);
    expect(look.hair).toBe(DEFAULT_AVATAR_LOOK.hair);
    expect(look.hairStyle).toBe("short");
  });

  it("keeps all new appearance choices inside the allow-listed v2 schema", () => {
    const look = sanitizeAvatarLook({ ...DEFAULT_AVATAR_LOOK, eyeSpacing: 72, browStyle: "arched", hairStyle: "braided", outfitStyle: "guard", accessory: "cape", outfitColor: "#3f6b4f" });
    expect(look.schemaVersion).toBe(2);
    expect(look.eyeSpacing).toBe(72);
    expect(look.browStyle).toBe("arched");
    expect(look.hairStyle).toBe("braided");
    expect(look.outfitStyle).toBe("guard");
    expect(look.accessory).toBe("cape");
  });

  it("fits editable proportions from a local 478-point face mesh", () => {
    const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
    const set = (index: number, x: number, y: number) => { points[index] = { x, y, z: 0 }; };
    set(10,.5,.1); set(152,.5,.9); set(234,.1,.5); set(454,.9,.5); set(172,.2,.72); set(397,.8,.72);
    set(33,.3,.4); set(133,.42,.4); set(362,.58,.4); set(263,.7,.4);
    set(159,.36,.38); set(145,.36,.42); set(386,.64,.38); set(374,.64,.42);
    set(168,.5,.45); set(1,.5,.55); set(129,.43,.55); set(358,.57,.55);
    set(61,.36,.68); set(291,.64,.68); set(13,.5,.67); set(14,.5,.7);
    const fitted = fitAvatarLookFromLandmarks(points);
    expect(fitted).not.toBeNull();
    expect(fitted?.faceWidth).toBeGreaterThanOrEqual(0);
    expect(fitted?.faceWidth).toBeLessThanOrEqual(100);
    expect(fitted?.mouthWidth).toBeGreaterThanOrEqual(0);
  });

  it("rejects incomplete or non-finite face meshes", () => {
    expect(fitAvatarLookFromLandmarks([])).toBeNull();
    const points = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }));
    points[10] = { x: Number.NaN, y: 0.1 };
    expect(fitAvatarLookFromLandmarks(points)).toBeNull();
  });

  it("preserves valid user-selected appearance", () => {
    const look = sanitizeAvatarLook({
      ...DEFAULT_AVATAR_LOOK, faceWidth: 72, skin: "#dba47d", hair: "#795039", hairStyle: "long",
    });
    expect(look.faceWidth).toBe(72);
    expect(look.skin).toBe("#dba47d");
    expect(look.hairStyle).toBe("long");
  });
});
