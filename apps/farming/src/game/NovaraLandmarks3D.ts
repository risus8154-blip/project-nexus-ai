import * as THREE from "three";

type LandmarkSet = { groups: THREE.Group[]; dispose: () => void };

/** Original, low-poly-but-surface-detailed architecture for the NOVARA island. */
export function addNovaraLandmarks(scene: THREE.Scene, lowPower: boolean): LandmarkSet {
  const groups: THREE.Group[] = [];
  const material = (color: string, roughness = 0.82, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  // Locally generated tiling maps keep the glasshouse, barn and market crisp at close zoom.
  const makeTexture = (base: string, variation: number, grain: number) => {
    const size = lowPower ? 256 : 512, color = new THREE.Color(base), data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const hash = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
      const noise = (hash - Math.floor(hash) - .5) * variation;
      const grainLine = Math.sin((x * .17 + Math.sin(y * .04) * 4) * grain) * variation * .2;
      const shade = 1 + noise + grainLine;
      data[i] = Math.min(255, Math.max(0, Math.round(color.r * shade * 255)));
      data[i + 1] = Math.min(255, Math.max(0, Math.round(color.g * shade * 255)));
      data[i + 2] = Math.min(255, Math.max(0, Math.round(color.b * shade * 255)));
      data[i + 3] = 255;
    }
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(2, 2);
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  };
  const woodTexture = makeTexture("#68432e", .15, 1.1);
  const barnTexture = makeTexture("#a65e43", .13, 1.35);
  const roofTexture = makeTexture("#934d3e", .12, 1.65);
  const textured = (texture: THREE.Texture, roughness: number, bumpScale: number) =>
    new THREE.MeshStandardMaterial({ color: "#ffffff", map: texture, bumpMap: texture, bumpScale, roughness });
  const timber = textured(woodTexture, .94, .04);
  const timberLight = material("#a8794e");
  const roof = textured(roofTexture, .9, .03);
  const roofLight = material("#b96650");
  const glass = new THREE.MeshPhysicalMaterial({ color: "#9bd7dc", roughness: 0.16, metalness: 0.04, transparent: true, opacity: 0.48, transmission: 0.18 });
  const stone = material("#9b927f");
  const foliageTexture = makeTexture("#5d914d", .22, .85);
  const ivyLightTexture = makeTexture("#78a85c", .18, .9);
  const leaf = textured(foliageTexture, .88, .025);
  const flower = material("#e6a85b");
  const addBox = (parent: THREE.Group, w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, bevel = false) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true;
    if (bevel) mesh.geometry = new THREE.BoxGeometry(w, h, d, 2, 2, 2);
    parent.add(mesh); return mesh;
  };
  const addRoof = (parent: THREE.Group, width: number, depth: number, y: number, z = 0) => {
    const ridge = addBox(parent, .16, .16, depth + .25, timber, 0, y + .68, z);
    ridge.rotation.z = 0;
    for (const side of [-1, 1]) {
      const panel = addBox(parent, width * .58, .13, depth + .34, roof, side * width * .27, y + .38, z);
      panel.rotation.z = side * -.48;
      const fascia = addBox(parent, .12, .2, depth + .42, roofLight, side * width * .53, y + .16, z);
      fascia.rotation.z = side * -.48;
      for (let row = 0; row < (lowPower ? 3 : 5); row++) {
        const tile = addBox(parent, width * .48, .045, .13, roofLight, side * width * .27, y + .28 + row * .105, z - depth * .43 + row * depth * .215);
        tile.rotation.z = side * -.48;
      }
    }
    return ridge;
  };

  // Glasshouse: framed glazing, ridge vent, foundation and visible planting benches.
  const greenhouse = new THREE.Group(); greenhouse.position.set(5.1, 1.03, -3.9); scene.add(greenhouse); groups.push(greenhouse);
  addBox(greenhouse, 3.05, .28, 2.55, stone, 0, .14, 0);
  addBox(greenhouse, 2.8, 1.8, .08, glass, 0, 1.15, 1.12);
  addBox(greenhouse, 2.8, 1.8, .08, glass, 0, 1.15, -1.12);
  for (const x of [-1.38, 0, 1.38]) {
    addBox(greenhouse, .095, 2.02, .12, timberLight, x, 1.15, 1.15);
    addBox(greenhouse, .095, 2.02, .12, timberLight, x, 1.15, -1.15);
    addBox(greenhouse, .08, 1.95, 2.25, timberLight, x, 1.15, 0);
  }
  for (const y of [.62, 1.55]) {
    addBox(greenhouse, 2.85, .075, .09, timberLight, 0, y, 1.2);
    addBox(greenhouse, 2.85, .075, .09, timberLight, 0, y, -1.2);
  }
  const gable = new THREE.Mesh(new THREE.ConeGeometry(2.05, 1.18, 4), roof);
  gable.rotation.y = Math.PI / 4; gable.position.y = 2.55; gable.scale.set(1, 1, .68); greenhouse.add(gable);
  addBox(greenhouse, 3.18, .12, .14, timber, 0, 2.02, 0);
  for (let i = 0; i < 4; i++) {
    const bench = addBox(greenhouse, .48, .12, 1.55, timber, -0.92 + i * .62, .7, 0);
    bench.position.y = .68;
    for (let p = 0; p < 4; p++) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(.09, .07, .16, 8), material("#b96d4d"));
      pot.position.set(-1.02 + i * .62, .82, -.52 + p * .34); greenhouse.add(pot);
      const sprout = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), leaf);
      sprout.scale.set(.7, 1.5, .7); sprout.position.set(-1.02 + i * .62, .98, -.52 + p * .34); greenhouse.add(sprout);
    }
  }
  addBox(greenhouse, 1.1, .1, .35, timberLight, 0, 3.08, 0).rotation.z = -.12;
  // Close-view greenhouse glazing, roof ribs and leafy bench planters.
  for (const z of [-.78, -.26, .26, .78]) {
    const roofPane = new THREE.Mesh(new THREE.BoxGeometry(1.02, .035, .44), glass);
    roofPane.position.set(0, 2.72 + Math.abs(z) * .34, z); roofPane.rotation.x = z < 0 ? -.48 : .48; greenhouse.add(roofPane);
  }
  for (const x of [-1.18, -.6, 0, .6, 1.18]) {
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(.025, .025, 2.75, 7), timberLight);
    rib.position.set(x, 2.05, 0); rib.rotation.z = x * .12; greenhouse.add(rib);
  }
  for (let i = 0; i < (lowPower ? 5 : 10); i++) {
    const vine = new THREE.Group(); vine.position.set(-1.12 + (i % 5) * .55, .9, i < 5 ? -.72 : .72); greenhouse.add(vine);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.018, .025, .42, 7), leaf);
    stem.position.y = .2; vine.add(stem);
    for (const side of [-1, 1]) {
      const blade = new THREE.Mesh(new THREE.SphereGeometry(.095, 10, 8), i % 2 ? leaf : material("#83ad5d"));
      blade.scale.set(.5, 1.45, .3); blade.position.set(side * .1, .29, 0); blade.rotation.z = side * .65; vine.add(blade);
    }
  }

  // Timber barn with stone footings, board siding, loft doors and roof shingles.
  const barn = new THREE.Group(); barn.position.set(-5.0, 1.03, -3.8); barn.rotation.y = -.12; scene.add(barn); groups.push(barn);
  addBox(barn, 3.35, .24, 2.8, stone, 0, .12, 0);
  addBox(barn, 3.05, 2.25, 2.45, textured(barnTexture, .93, .035), 0, 1.28, 0);
  for (let x = -1.35; x <= 1.36; x += .34) {
    addBox(barn, .045, 2.05, .045, timberLight, x, 1.28, 1.25);
    addBox(barn, .045, 2.05, .045, timberLight, x, 1.28, -1.25);
  }
  for (const x of [-1.5, 1.5]) for (const z of [-1.2, 1.2]) addBox(barn, .18, 2.4, .18, timber, x, 1.25, z);
  // Recessed, warmly lit barn interior with split doors and stacked hay bales.
  addBox(barn, 1.48, 1.82, .055, material("#34291f"), 0, 1.08, 1.255);
  addBox(barn, .62, 1.65, .11, timber, -.39, 1.08, 1.34);
  addBox(barn, .62, 1.65, .11, timber, .39, 1.08, 1.34);
  for (const x of [-.39, .39]) {
    addBox(barn, .055, 1.5, .14, timberLight, x, 1.08, 1.41);
    const hinge = new THREE.Mesh(new THREE.SphereGeometry(.055, 10, 8), material("#d8b66c", .35, .5));
    hinge.position.set(x * 1.65, 1.08, 1.42); barn.add(hinge);
  }
  const hayMat=material("#c5a45d");
  for(let bale=0;bale<3;bale++){
    const hay=new THREE.Mesh(new THREE.BoxGeometry(.48,.34,.42),hayMat);
    hay.position.set(-.45+(bale%2)*.48,.38+Math.floor(bale/2)*.34,.82);
    hay.rotation.y=(bale%2)*.12;hay.castShadow=true;barn.add(hay);
    for(let strand=0;strand<3;strand++){
      const twine=new THREE.Mesh(new THREE.BoxGeometry(.5,.018,.44),material("#8d7448"));
      twine.position.set(hay.position.x,hay.position.y-.08+strand*.08,hay.position.z+.01);barn.add(twine);
    }
  }
  const barnLamp=new THREE.Mesh(new THREE.SphereGeometry(.12,12,10),new THREE.MeshBasicMaterial({color:"#ffd18a"}));
  barnLamp.position.set(0,1.85,.95);barn.add(barnLamp);
  addRoof(barn, 3.5, 3.0, 2.55);
  addBox(barn, .72, .56, .1, timber, 0, 2.42, 1.27);
  for (const x of [-.22, .22]) addBox(barn, .055, .42, .13, timberLight, x, 2.42, 1.34);

  // Open-air market stall: striped awning, counter, baskets and produce.
  const market = new THREE.Group(); market.position.set(0, 1.03, 6.0); scene.add(market); groups.push(market);
  addBox(market, 2.75, .18, 1.35, timber, 0, .72, 0);
  for (const x of [-1.18, 1.18]) for (const z of [-.48, .48]) addBox(market, .12, 2.25, .12, timberLight, x, 1.13, z);
  addBox(market, 2.82, .13, 1.45, timber, 0, 2.28, 0);
  const awning = addBox(market, 3.05, .12, 1.65, material("#f0d8b0"), 0, 2.38, 0);
  awning.rotation.x = -.08;
  for (let i = 0; i < 7; i++) {
    const stripe = addBox(market, .19, .14, 1.68, i % 2 ? roofLight : material("#f5e7ca"), -1.35 + i * .45, 2.4, 0);
    stripe.rotation.x = -.08;
  }
  addBox(market, 2.35, .52, .62, timberLight, 0, 1.1, .36);
  for (let i = 0; i < 5; i++) {
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(.23, .18, .22, 12), material("#b98750"));
    basket.position.set(-.9 + i * .45, 1.48, .25); market.add(basket);
    for (let j = 0; j < 4; j++) {
      const produce = new THREE.Mesh(new THREE.SphereGeometry(.105, 12, 10), [material("#d96b48"), material("#e8b64f"), material("#78a65b")][(i + j) % 3]);
      produce.position.set(-.98 + i * .45 + (j % 2) * .1, 1.66 + Math.floor(j / 2) * .08, .2 + (j % 2) * .12);
      produce.castShadow = true; market.add(produce);
    }
  }
  const sign = addBox(market, 1.35, .38, .1, material("#f2d6a1"), 0, 2.03, .72);
  sign.rotation.x = -.08;
  for (const x of [-1.28, 1.28]) {
    addBox(market, .42, .3, .42, timber, x, .22, -.65);
    for (let p = 0; p < 3; p++) {
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 8), flower);
      bloom.position.set(x + (p - 1) * .12, .55, -.65); market.add(bloom);
    }
  }

  // Orchard boundary: a handcrafted timber fence with joinery, iron pegs and climbing ivy.
  // This is decorative world geometry only; it never blocks movement or changes farming rules.
  const orchardFence = new THREE.Group(); orchardFence.position.set(7.25, 1.03, -0.35); orchardFence.rotation.y = -0.08; scene.add(orchardFence); groups.push(orchardFence);
  const fenceWood = material("#795337"), fenceEdge = material("#b58a5e"), iron = material("#5c6460", .38, .62);
  const fencePosts = lowPower ? 5 : 7;
  const fenceLength = 3.9;
  for (let i = 0; i < fencePosts; i++) {
    const z = -fenceLength / 2 + i * fenceLength / (fencePosts - 1);
    const post = addBox(orchardFence, .19, 1.38, .19, fenceWood, 0, .69, z, true);
    post.rotation.x = (i % 2 ? 1 : -1) * .025;
    addBox(orchardFence, .25, .12, .25, fenceEdge, 0, 1.4, z, true);
    for (const y of [.58, 1.08]) {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .035, 10), iron);
      peg.rotation.x = Math.PI / 2; peg.position.set(.105, y, z); orchardFence.add(peg);
    }
  }
  for (const y of [.48, .98]) {
    const rail = addBox(orchardFence, .13, .16, fenceLength + .12, fenceEdge, 0, y, 0, true);
    rail.position.x = -.005;
  }
  const ivyMat = textured(foliageTexture, .9, .022), ivyLight = textured(ivyLightTexture, .88, .02);
  const ivyCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.12, .18, -1.8), new THREE.Vector3(-.17, .55, -1.35),
    new THREE.Vector3(-.13, .4, -.72), new THREE.Vector3(-.16, .9, -.18),
    new THREE.Vector3(-.12, .64, .45), new THREE.Vector3(-.16, 1.15, 1.05),
    new THREE.Vector3(-.1, .86, 1.75)
  ]);
  const ivyStem = new THREE.Mesh(new THREE.TubeGeometry(ivyCurve, 36, .025, 6, false), ivyMat);
  orchardFence.add(ivyStem);
  const ivyLeaves = lowPower ? 9 : 18;
  for (let i = 0; i < ivyLeaves; i++) {
    const t = (i + .5) / ivyLeaves, point = ivyCurve.getPoint(t);
    const leafMesh = new THREE.Mesh(new THREE.SphereGeometry(.105, 10, 8), i % 3 ? ivyMat : ivyLight);
    leafMesh.position.copy(point);
    leafMesh.position.x += (i % 2 ? .12 : -.12);
    leafMesh.scale.set(.62, 1.35, .28);
    leafMesh.rotation.z = (i % 2 ? 1 : -1) * .58;
    orchardFence.add(leafMesh);
  }
  // A small stone-edged herb bed anchors the fence and adds close-up leaf silhouettes.
  const herbBed = new THREE.Group(); herbBed.position.set(-.52, .08, 1.85); orchardFence.add(herbBed);
  const bedSoil = new THREE.Mesh(new THREE.BoxGeometry(.82, .16, .62), material("#76563a"));
  bedSoil.position.y = .13; bedSoil.castShadow = true; herbBed.add(bedSoil);
  for (let edge = 0; edge < 4; edge++) {
    const stoneEdge = new THREE.Mesh(new THREE.BoxGeometry(edge < 2 ? .9 : .12, .12, edge < 2 ? .12 : .66), stone);
    stoneEdge.position.set(0, .19, edge === 0 ? -.34 : edge === 1 ? .34 : 0);
    if (edge >= 2) stoneEdge.position.x = edge === 2 ? -.45 : .45;
    herbBed.add(stoneEdge);
  }
  for (let i = 0; i < 5; i++) {
    const x = -.3 + i * .15, z = (i % 2 ? .08 : -.08);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.018, .026, .34 + (i % 3) * .07, 7), ivyMat);
    stem.position.set(x, .42, z); stem.rotation.z = (i - 2) * .09; herbBed.add(stem);
    for (const side of [-1, 1]) {
      const leafMesh = new THREE.Mesh(new THREE.SphereGeometry(.095, 10, 8), i % 2 ? ivyLight : leaf);
      leafMesh.position.set(x + side * .09, .43 + (i % 3) * .035, z + side * .035);
      leafMesh.scale.set(.52, 1.35, .32); leafMesh.rotation.z = side * .7; herbBed.add(leafMesh);
    }
  }

  // Small path lanterns and stone edging make the landmarks read as one place.
  for (const [x, z] of [[3.4, -3.2], [-3.4, -3.2], [0, 4.7], [0, -6.2]] as number[][]) {
    const lamp = new THREE.Group(); lamp.position.set(x, 1.03, z); scene.add(lamp); groups.push(lamp);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.055, .075, 1.05, 8), timber); post.position.y = .52; lamp.add(post);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(.3, .36, .3), new THREE.MeshStandardMaterial({ color: "#ffe7a5", emissive: "#f6b94e", emissiveIntensity: .75, roughness: .22 }));
    glow.position.y = 1.13; lamp.add(glow);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.25, .24, 4), timber); cap.position.y = 1.43; cap.rotation.y = Math.PI / 4; lamp.add(cap);
  }

  return { groups, dispose: () => {
    const disposed = new Set<THREE.Texture>();
    for (const group of groups) {
      scene.remove(group);
      group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((entry) => {
            const texturedEntry = entry as THREE.MeshStandardMaterial;
            for (const texture of [texturedEntry.map, texturedEntry.bumpMap, texturedEntry.normalMap, texturedEntry.roughnessMap, texturedEntry.metalnessMap, texturedEntry.aoMap]) {
              if (texture && !disposed.has(texture)) { disposed.add(texture); texture.dispose(); }
            }
            entry.dispose();
          });
        }
      });
    }
  } };
}
