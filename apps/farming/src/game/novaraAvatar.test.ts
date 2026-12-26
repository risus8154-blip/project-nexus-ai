import { describe, expect, it } from "vitest";
import { DEFAULT_AVATAR_LOOK, sanitizeAvatarLook } from "./novaraAvatar";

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

  it("preserves valid user-selected appearance", () => {
    const look = sanitizeAvatarLook({
      ...DEFAULT_AVATAR_LOOK, faceWidth: 72, skin: "#dba47d", hair: "#795039", hairStyle: "long",
    });
    expect(look.faceWidth).toBe(72);
    expect(look.skin).toBe("#dba47d");
    expect(look.hairStyle).toBe("long");
  });
});
