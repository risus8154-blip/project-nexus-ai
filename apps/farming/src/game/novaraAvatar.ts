import * as THREE from "three";

export type NovaraAvatarLook = {
  schemaVersion: 2;
  faceWidth: number; jaw: number; eyeScale: number; eyeSpacing: number; eyeShape: number; browShape: number;
  nose: number; noseWidth: number; mouthWidth: number; lipFullness: number; earSize: number;
  bodyHeight: number; bodyBuild: number; shoulderWidth: number; torsoLength: number; legLength: number;
  skin: string; hair: string; hairStyle: "short" | "long" | "curly" | "braided" | "bun";
  browStyle: "soft" | "straight" | "arched" | "thick";
  facialHair: "none" | "stubble" | "beard";
  outfitStyle: "traveler" | "guard" | "royal";
  outfitColor: string;
  accessory: "none" | "scarf" | "cape" | "shoulder-guard";
};

export const DEFAULT_AVATAR_LOOK: NovaraAvatarLook = {
  schemaVersion: 2,
  faceWidth: 50, jaw: 48, eyeScale: 50, eyeSpacing: 50, eyeShape: 50, browShape: 50,
  nose: 50, noseWidth: 50, mouthWidth: 50, lipFullness: 50, earSize: 50,
  bodyHeight: 50, bodyBuild: 50, shoulderWidth: 50, torsoLength: 50, legLength: 50,
  skin: "#b97855", hair: "#493027", hairStyle: "short",
  browStyle: "soft", facialHair: "none", outfitStyle: "traveler",
  outfitColor: "#355c78", accessory: "none",
};

const SKIN_PALETTE = ["#f0c7a4", "#dba47d", "#b97855", "#87543f", "#633d32"];
const HAIR_PALETTE = ["#211b19", "#493027", "#795039", "#b28a54", "#d5c5a1"];
const OUTFIT_PALETTE = ["#355c78", "#3f6b4f", "#8b4b36", "#6d4c8d", "#b08a45", "#343b48"];
const clamp = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? THREE.MathUtils.clamp(Math.round(value), 0, 100) : fallback;
const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === "string" && allowed.includes(value as T) ? value as T : fallback;

export function sanitizeAvatarLook(value: unknown): NovaraAvatarLook {
  const raw = value && typeof value === "object" ? value as Partial<NovaraAvatarLook> : {};
  return {
    schemaVersion: 2,
    faceWidth: clamp(raw.faceWidth, 50), jaw: clamp(raw.jaw, 48),
    eyeScale: clamp(raw.eyeScale, 50), eyeSpacing: clamp(raw.eyeSpacing, 50),
    eyeShape: clamp(raw.eyeShape, 50), browShape: clamp(raw.browShape, 50),
    nose: clamp(raw.nose, 50), noseWidth: clamp(raw.noseWidth, 50),
    mouthWidth: clamp(raw.mouthWidth, 50), lipFullness: clamp(raw.lipFullness, 50),
    earSize: clamp(raw.earSize, 50), bodyHeight: clamp(raw.bodyHeight, 50),
    bodyBuild: clamp(raw.bodyBuild, 50), shoulderWidth: clamp(raw.shoulderWidth, 50),
    torsoLength: clamp(raw.torsoLength, 50), legLength: clamp(raw.legLength, 50),
    skin: pick(raw.skin, SKIN_PALETTE, DEFAULT_AVATAR_LOOK.skin),
    hair: pick(raw.hair, HAIR_PALETTE, DEFAULT_AVATAR_LOOK.hair),
    hairStyle: pick(raw.hairStyle, ["short", "long", "curly", "braided", "bun"] as const, "short"),
    browStyle: pick(raw.browStyle, ["soft", "straight", "arched", "thick"] as const, "soft"),
    facialHair: pick(raw.facialHair, ["none", "stubble", "beard"] as const, "none"),
    outfitStyle: pick(raw.outfitStyle, ["traveler", "guard", "royal"] as const, "traveler"),
    outfitColor: pick(raw.outfitColor, OUTFIT_PALETTE, DEFAULT_AVATAR_LOOK.outfitColor),
    accessory: pick(raw.accessory, ["none", "scarf", "cape", "shoulder-guard"] as const, "none"),
  };
}

export type FaceLandmark = { x: number; y: number; z?: number };
const distance = (points: FaceLandmark[], a: number, b: number) =>
  Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y);
const toSlider = (value: number, min: number, max: number) =>
  Math.round(THREE.MathUtils.clamp((value - min) / (max - min), 0, 1) * 100);

/** Converts a local 478-point face mesh into editable proportions; it never stores the source image. */
export function fitAvatarLookFromLandmarks(input: unknown): Partial<NovaraAvatarLook> | null {
  if (!Array.isArray(input) || input.length < 455) return null;
  const points = input as FaceLandmark[];
  if (points.some(point => !point || !Number.isFinite(point.x) || !Number.isFinite(point.y))) return null;
  const faceHeight = distance(points, 10, 152);
  const faceWidth = distance(points, 234, 454);
  const jawWidth = distance(points, 172, 397);
  const leftEyeWidth = distance(points, 33, 133);
  const rightEyeWidth = distance(points, 362, 263);
  const leftEyeHeight = distance(points, 159, 145);
  const rightEyeHeight = distance(points, 386, 374);
  if (faceHeight < .08 || faceWidth < .08 || leftEyeWidth < .005 || rightEyeWidth < .005) return null;
  const eyeCenterLeft = (points[33].x + points[133].x) / 2;
  const eyeCenterRight = (points[362].x + points[263].x) / 2;
  return {
    faceWidth: toSlider(faceWidth / faceHeight, .68, .98),
    jaw: toSlider(jawWidth / faceWidth, .48, .94),
    eyeScale: toSlider(((leftEyeHeight / leftEyeWidth) + (rightEyeHeight / rightEyeWidth)) / 2, .12, .42),
    eyeSpacing: toSlider(Math.abs(eyeCenterRight - eyeCenterLeft) / faceWidth, .34, .62),
    nose: toSlider(distance(points, 168, 1) / faceHeight, .035, .17),
    noseWidth: toSlider(distance(points, 129, 358) / faceWidth, .12, .34),
    mouthWidth: toSlider(distance(points, 61, 291) / faceWidth, .25, .62),
    lipFullness: toSlider(distance(points, 13, 14) / faceHeight, .006, .055),
  };
}

/** Builds the local procedural 3D explorer. This is an editable likeness approximation, not a scanned head mesh. */
export function createNovaraAvatar(input?: unknown): THREE.Group {
  const look = sanitizeAvatarLook(input);
  const group = new THREE.Group();
  group.name = "NOVARA player avatar";
  const skin = new THREE.MeshStandardMaterial({ color: look.skin, roughness: .82 });
  const hair = new THREE.MeshStandardMaterial({ color: look.hair, roughness: .9 });
  const cloth = new THREE.MeshStandardMaterial({ color: look.outfitColor, roughness: .88 });
  const leather = new THREE.MeshStandardMaterial({ color: "#5b4030", roughness: .92 });
  const boots = new THREE.MeshStandardMaterial({ color: "#302c2a", roughness: .96 });
  const eye = new THREE.MeshStandardMaterial({ color: "#33251f", roughness: .4 });
  const trim = new THREE.MeshStandardMaterial({ color: look.outfitStyle === "royal" ? "#d5b66b" : "#9ca9a9", metalness: .52, roughness: .48 });
  const faceX = .82 + look.faceWidth / 280;
  const build = .82 + look.bodyBuild / 260;
  const height = .86 + look.bodyHeight / 350;
  const shoulder = .78 + look.shoulderWidth / 210;
  const torsoLength = .82 + look.torsoLength / 260;
  const legLength = .78 + look.legLength / 230;
  const headY = (1.62 + .04 * torsoLength) * height;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.28 * build * shoulder, .62 * torsoLength * height, 4, 10), cloth);
  torso.position.y = .98 * height * torsoLength; torso.castShadow = true; group.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.23, 24, 18), skin);
  head.scale.set(faceX, 1, .94); head.position.y = headY; head.castShadow = true; group.add(head);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(.17, 20, 14), skin);
  jaw.scale.set(faceX * (.72 + look.jaw / 230), .72, .88);
  jaw.position.set(0, headY - .12 * height, -.005); group.add(jaw);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.052 + look.nose / 2400, 12, 10), skin);
  nose.scale.set(.55 + look.noseWidth / 110, 1.05 + look.nose / 220, .78);
  nose.position.set(0, headY - .015 * height, -.215); group.add(nose);
  const eyeSpacing = .72 + look.eyeSpacing / 180;
  for (const side of [-1, 1]) {
    const eyeMesh = new THREE.Mesh(new THREE.SphereGeometry(.035 + look.eyeScale / 5000, 12, 10), eye);
    eyeMesh.scale.set(1.12 + look.eyeShape / 180, .55 + look.eyeShape / 190, .5);
    eyeMesh.position.set(side * .085 * faceX * eyeSpacing, headY + .025 * height, -.198); group.add(eyeMesh);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(.012 + (look.browStyle === "thick" ? .009 : 0), .075 + look.browShape / 1500, 3, 6), hair);
    brow.position.set(side * .085 * faceX * eyeSpacing, headY + .085 * height, -.19);
    brow.rotation.z = side * (look.browStyle === "arched" ? -.14 : look.browStyle === "straight" ? 0 : -.06);
    group.add(brow);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(.052 * (.7 + look.earSize / 170), 10, 8), skin);
    ear.scale.set(.65, 1.25, .55); ear.position.set(side * .222 * faceX, headY - .025 * height, 0); group.add(ear);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.095 * build, .38 * height * legLength, 3, 7), leather);
    leg.position.set(side * .13 * build, .34 * height * legLength, 0); leg.castShadow = true; group.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(.19 * build, .12, .32), boots);
    boot.position.set(side * .13 * build, .08, -.055); boot.castShadow = true; group.add(boot);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.075 * build, .34 * height, 3, 7), skin);
    arm.position.set(side * .34 * build * shoulder, .98 * height, 0); arm.rotation.z = side * -.12; group.add(arm);
    if (look.outfitStyle === "guard" || look.accessory === "shoulder-guard") {
      const guard = new THREE.Mesh(new THREE.SphereGeometry(.13, 12, 10), trim);
      guard.scale.set(1.2, .55, .9); guard.position.set(side * .32 * shoulder, 1.26 * height, 0); group.add(guard);
    }
  }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.235, 20, 14, 0, Math.PI * 2, 0, Math.PI * (look.hairStyle === "curly" ? .72 : .52)), hair);
  cap.position.y = headY + .09 * height; cap.castShadow = true; group.add(cap);
  if (look.hairStyle === "long" || look.hairStyle === "braided") {
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(look.hairStyle === "braided" ? .055 : .075, .48 * height, 4, 8), hair);
      lock.position.set(side * .19, headY - .17 * height, .005); group.add(lock);
      if (look.hairStyle === "braided") {
        for (let bead = 0; bead < 3; bead++) {
          const braid = new THREE.Mesh(new THREE.SphereGeometry(.055, 8, 8), hair);
          braid.position.set(side * (.19 + (bead % 2 ? .018 : -.018)), headY - (.05 + bead * .12) * height, -.005);
          group.add(braid);
        }
      }
    }
  } else if (look.hairStyle === "curly") {
    for (let i = 0; i < 7; i++) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(.075, 10, 8), hair);
      const angle = i * Math.PI * 2 / 7;
      curl.position.set(Math.cos(angle) * .16, headY + .16 * height, Math.sin(angle) * .12);
      group.add(curl);
    }
  } else if (look.hairStyle === "bun") {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(.105, 14, 12), hair);
    bun.position.set(0, headY + .22 * height, .16); group.add(bun);
  }
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(.018 + look.lipFullness / 5000, 12, 8), new THREE.MeshStandardMaterial({ color: "#8b4c45", roughness: .65 }));
  mouth.scale.set(.65 + look.mouthWidth / 90, .55 + look.lipFullness / 95, .45);
  mouth.position.set(0, headY - .105 * height, -.205); group.add(mouth);
  if (look.facialHair !== "none") {
    const beard = new THREE.Mesh(new THREE.SphereGeometry(.09, 14, 10), hair);
    beard.scale.set(1.1, look.facialHair === "beard" ? 1.15 : .45, .55);
    beard.position.set(0, headY - .17 * height, -.17); group.add(beard);
  }
  if (look.accessory === "cape" || look.outfitStyle === "royal") {
    const cape = new THREE.Mesh(new THREE.BoxGeometry(.42 * shoulder, .72 * torsoLength, .035), new THREE.MeshStandardMaterial({ color: "#633f58", roughness: .95, side: THREE.DoubleSide }));
    cape.position.set(0, .88 * height, .19); cape.rotation.x = -.08; group.add(cape);
  }
  if (look.accessory === "scarf") {
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(.15, .035, 8, 20), trim);
    scarf.position.set(0, 1.36 * height, -.015); scarf.rotation.x = Math.PI / 2; group.add(scarf);
  }
  if (look.outfitStyle === "royal") {
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(.17, .018, 6, 24), trim);
    circlet.position.set(0, headY + .14 * height, -.01); circlet.rotation.x = Math.PI / 2; group.add(circlet);
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(.34, .43, 28), new THREE.MeshBasicMaterial({ color: "#d9f3ff", transparent: true, opacity: .8, side: THREE.DoubleSide }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = .025; group.add(marker);
  group.userData.avatarLook = look;
  return group;
}
