import * as THREE from "three";

export type NovaraAvatarLook = {
  faceWidth: number; jaw: number; eyeScale: number; nose: number;
  bodyHeight: number; bodyBuild: number;
  skin: string; hair: string;
  hairStyle: "short" | "long" | "curly";
};

export const DEFAULT_AVATAR_LOOK: NovaraAvatarLook = {
  faceWidth: 50, jaw: 48, eyeScale: 50, nose: 50,
  bodyHeight: 50, bodyBuild: 50,
  skin: "#b97855", hair: "#493027", hairStyle: "short",
};

const clamp = (value: unknown, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? THREE.MathUtils.clamp(value, 0, 100) : fallback;

export function sanitizeAvatarLook(value: unknown): NovaraAvatarLook {
  if (!value || typeof value !== "object") return { ...DEFAULT_AVATAR_LOOK };
  const raw = value as Partial<NovaraAvatarLook>;
  const skinPalette = ["#f0c7a4", "#dba47d", "#b97855", "#87543f", "#633d32"];
  const hairPalette = ["#211b19", "#493027", "#795039", "#b28a54", "#d5c5a1"];
  return {
    faceWidth: clamp(raw.faceWidth, 50), jaw: clamp(raw.jaw, 48),
    eyeScale: clamp(raw.eyeScale, 50), nose: clamp(raw.nose, 50),
    bodyHeight: clamp(raw.bodyHeight, 50), bodyBuild: clamp(raw.bodyBuild, 50),
    skin: skinPalette.includes(raw.skin || "") ? raw.skin! : DEFAULT_AVATAR_LOOK.skin,
    hair: hairPalette.includes(raw.hair || "") ? raw.hair! : DEFAULT_AVATAR_LOOK.hair,
    hairStyle: raw.hairStyle === "long" || raw.hairStyle === "curly" ? raw.hairStyle : "short",
  };
}

/** Creates a local procedural 3D explorer. Online identity/appearance must be server-validated later. */
export function createNovaraAvatar(input?: unknown): THREE.Group {
  const look = sanitizeAvatarLook(input);
  const group = new THREE.Group();
  group.name = "NOVARA player avatar";
  const skin = new THREE.MeshStandardMaterial({ color: look.skin, roughness: .82 });
  const hair = new THREE.MeshStandardMaterial({ color: look.hair, roughness: .9 });
  const cloth = new THREE.MeshStandardMaterial({ color: "#355c78", roughness: .88 });
  const leather = new THREE.MeshStandardMaterial({ color: "#5b4030", roughness: .92 });
  const boots = new THREE.MeshStandardMaterial({ color: "#302c2a", roughness: .96 });
  const eye = new THREE.MeshStandardMaterial({ color: "#33251f", roughness: .4 });
  const faceX = .82 + look.faceWidth / 280;
  const build = .82 + look.bodyBuild / 260;
  const height = .86 + look.bodyHeight / 350;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(.28 * build, .62 * height, 4, 10), cloth);
  torso.position.y = 1.02 * height; torso.castShadow = true; group.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.23, 24, 18), skin);
  head.scale.set(faceX, 1, .94); head.position.y = 1.66 * height; head.castShadow = true; group.add(head);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(.17, 20, 14), skin);
  jaw.scale.set(faceX * (.78 + look.jaw / 250), .72, .88);
  jaw.position.set(0, 1.54 * height, -.005); group.add(jaw);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(.052 + look.nose / 2400, 12, 10), skin);
  nose.scale.set(.72, 1.2, .75); nose.position.set(0, 1.64 * height, -.215); group.add(nose);
  for (const side of [-1, 1]) {
    const eyeMesh = new THREE.Mesh(new THREE.SphereGeometry(.035 + look.eyeScale / 5000, 12, 10), eye);
    eyeMesh.scale.set(1.12, .78, .5); eyeMesh.position.set(side * .085 * faceX, 1.69 * height, -.198); group.add(eyeMesh);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(.052, 10, 8), skin);
    ear.scale.set(.65, 1.25, .55); ear.position.set(side * .222 * faceX, 1.63 * height, 0); group.add(ear);
    const leg = new THREE.Mesh(new THREE.CapsuleGeometry(.095 * build, .38 * height, 3, 7), leather);
    leg.position.set(side * .13 * build, .36 * height, 0); leg.castShadow = true; group.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(.19 * build, .12, .32), boots);
    boot.position.set(side * .13 * build, .08, -.055); boot.castShadow = true; group.add(boot);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.075 * build, .34 * height, 3, 7), skin);
    arm.position.set(side * .34 * build, 1.02 * height, 0); arm.rotation.z = side * -.12; group.add(arm);
  }
  const cap = new THREE.Mesh(new THREE.SphereGeometry(.235, 20, 14, 0, Math.PI * 2, 0, Math.PI * (look.hairStyle === "curly" ? .72 : .52)), hair);
  cap.position.y = 1.75 * height; cap.castShadow = true; group.add(cap);
  if (look.hairStyle === "long") {
    for (const side of [-1, 1]) {
      const lock = new THREE.Mesh(new THREE.CapsuleGeometry(.075, .48 * height, 4, 8), hair);
      lock.position.set(side * .19, 1.48 * height, .005); group.add(lock);
    }
  } else if (look.hairStyle === "curly") {
    for (let i = 0; i < 7; i++) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(.075, 10, 8), hair);
      const angle = i * Math.PI * 2 / 7;
      curl.position.set(Math.cos(angle) * .16, 1.82 * height, Math.sin(angle) * .12);
      group.add(curl);
    }
  }
  const marker = new THREE.Mesh(new THREE.RingGeometry(.34, .43, 28), new THREE.MeshBasicMaterial({ color: "#d9f3ff", transparent: true, opacity: .8, side: THREE.DoubleSide }));
  marker.rotation.x = -Math.PI / 2; marker.position.y = .025; group.add(marker);
  group.userData.avatarLook = look;
  return group;
}
