import * as THREE from "three";

type LandmarkSet = { groups: THREE.Group[]; dispose: () => void };

/** Original, low-poly-but-surface-detailed architecture for the NOVARA island. */
export function addNovaraLandmarks(scene: THREE.Scene, lowPower: boolean): LandmarkSet {
  const groups: THREE.Group[] = [];
  const material = (color: string, roughness = 0.82, metalness = 0) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const timber = material("#68432e");
  const timberLight = material("#a8794e");
  const plaster = material("#f0d9ad");
  const roof = material("#934d3e");
  const roofLight = material("#b96650");
  const glass = new THREE.MeshPhysicalMaterial({ color: "#9bd7dc", roughness: 0.16, metalness: 0.04, transparent: true, opacity: 0.48, transmission: 0.18 });
  const stone = material("#9b927f");
  const leaf = material("#5d914d");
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
  const vent = addBox(greenhouse, 1.1, .1, .35, timberLight, 0, 3.08, 0); vent.rotation.z = -.12;

  // Timber barn with stone footings, board siding, loft doors and roof shingles.
  const barn = new THREE.Group(); barn.position.set(-5.0, 1.03, -3.8); barn.rotation.y = -.12; scene.add(barn); groups.push(barn);
  addBox(barn, 3.35, .24, 2.8, stone, 0, .12, 0);
  addBox(barn, 3.05, 2.25, 2.45, material("#a65e43"), 0, 1.28, 0);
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

  // Small path lanterns and stone edging make the landmarks read as one place.
  for (const [x, z] of [[3.4, -3.2], [-3.4, -3.2], [0, 4.7], [0, -6.2]] as number[][]) {
    const lamp = new THREE.Group(); lamp.position.set(x, 1.03, z); scene.add(lamp); groups.push(lamp);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(.055, .075, 1.05, 8), timber); post.position.y = .52; lamp.add(post);
    const glow = new THREE.Mesh(new THREE.BoxGeometry(.3, .36, .3), new THREE.MeshStandardMaterial({ color: "#ffe7a5", emissive: "#f6b94e", emissiveIntensity: .75, roughness: .22 }));
    glow.position.y = 1.13; lamp.add(glow);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(.25, .24, 4), timber); cap.position.y = 1.43; cap.rotation.y = Math.PI / 4; lamp.add(cap);
  }

  return { groups, dispose: () => {
    for (const group of groups) {
      scene.remove(group);
      group.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach((entry) => entry.dispose());
        }
      });
    }
  } };
}
