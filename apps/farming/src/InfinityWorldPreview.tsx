import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { getFarmingWorldLayout, saveFarmingWorldLayout, type FarmWorldLayout } from "./game/auth";
import type { PlotState } from "./game/crops";
import type { AnimalYardState, AnimalType } from "./AnimalYard";
import { stepPlayerMovement } from "./game/playerMovement";
import { HAVEN_NPCS, getNpcTopic, isNpcInInteractionRange, type HavenNpcProfile } from "./game/havenNpc";
import { getNpcSchedule, stepNpcTowards } from "./game/havenNpcSchedule";
import { CameraAvatarCreator } from "./CameraAvatarCreator";
import { createNovaraAvatar, sanitizeAvatarLook } from "./game/novaraAvatar";
import { getPlayerAvatar } from "./game/auth";

type Props = { sessionToken?: string; plots: PlotState[]; selectedPlot: number; animals: AnimalYardState | null; onPlotSelect: (index: number) => void; onOpenTools: () => void };

export function InfinityWorldPreview({ sessionToken = "", plots, selectedPlot, animals, onPlotSelect, onOpenTools }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const movementKeysRef = useRef<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [interactionMessage, setInteractionMessage] = useState("");
  const [npcDialogue, setNpcDialogue] = useState<{ npc: HavenNpcProfile; response: string } | null>(null);
  const [avatarCreatorOpen, setAvatarCreatorOpen] = useState(false);
  const [selectedPropLabel, setSelectedPropLabel] = useState("");
  const selectedObjectRef = useRef<THREE.Group | null>(null);
  const savePlacementsRef = useRef<(() => void) | null>(null);
  const plotMeshesRef = useRef<THREE.Group[]>([]);
  const plotsRef = useRef(plots); plotsRef.current = plots;
  const selectedPlotRef = useRef(selectedPlot); selectedPlotRef.current = selectedPlot;
  const onPlotSelectRef = useRef(onPlotSelect); onPlotSelectRef.current = onPlotSelect;
  const onOpenToolsRef = useRef(onOpenTools); onOpenToolsRef.current = onOpenTools;
  const animalModelsRef = useRef<Array<{group:THREE.Group;type:AnimalType;baby:boolean}>>([]);
  const cameraControlsRef = useRef<{zoom:(delta:number)=>void;reset:()=>void;focus:(x:number,z:number,distance:number)=>void}|null>(null);
  useEffect(() => {
    if (!sessionToken) return;
    let active = true;
    getPlayerAvatar(sessionToken).then(remote => {
      if (!active || remote.version <= 0) return;
      const safe = sanitizeAvatarLook(remote.appearance);
      try { window.localStorage.setItem("novara.player.avatar.v1", JSON.stringify(safe)); } catch { /* Cloud copy remains authoritative. */ }
      window.dispatchEvent(new CustomEvent("novara-avatar-updated", { detail: safe }));
    }).catch(() => {
      // Keep the last locally cached avatar visible during temporary account-sync outages.
    });
    return () => { active = false; };
  }, [sessionToken]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const device = navigator as Navigator & { deviceMemory?: number };
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const lowPower = (navigator.hardwareConcurrency || 4) <= 4 || (device.deviceMemory ?? 8) <= 4 || connection?.saveData === true;
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    let renderer: THREE.WebGLRenderer;
    let disposeLandmarks: (() => void) | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: !lowPower, alpha: false, powerPreference: "low-power" });
    } catch {
      setError("3D graphics are unavailable in this browser. Return to the farm to continue playing.");
      return;
    }
    // Keep the WebGL drawing buffer sharp on high-DPI phones without an unbounded GPU cost.
    const devicePixelRatio = window.devicePixelRatio || 1;
    // Never upscale a low-resolution display buffer: on mobile this can waste GPU fill-rate without adding real detail.
    renderer.setPixelRatio(Math.min(devicePixelRatio, lowPower ? 1.25 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.display = "block";
    renderer.domElement.tabIndex = 0;
    renderer.domElement.setAttribute("role","group");
    renderer.domElement.setAttribute("aria-label","Interactive 3D farm world with sixteen garden plots, animals and movable objects");
    renderer.domElement.setAttribute("aria-describedby","farm-keyboard-help");
    renderer.domElement.setAttribute("aria-keyshortcuts","ArrowLeft ArrowRight ArrowUp ArrowDown Enter Space Home + -");
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#a9d9e8");
    scene.fog = new THREE.Fog("#a9d9e8", 46, 105);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 140);
    camera.position.set(17, 15, 21);
    // Balanced sky/fill lighting keeps shaded animal faces and building details readable.
    const hemi = new THREE.HemisphereLight("#e9f7ff", "#687d4d", 2.1);
    scene.add(hemi);
    const fillLight = new THREE.DirectionalLight("#d8edff", lowPower ? 0.28 : 0.42);
    fillLight.position.set(12, 9, -14);
    scene.add(fillLight);
    const sun = new THREE.DirectionalLight("#fff0cf", 3.1);
    sun.position.set(-9, 18, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.set(lowPower ? 512 : 2048, lowPower ? 512 : 2048);
    sun.shadow.camera.left = -16; sun.shadow.camera.right = 16;
    sun.shadow.camera.top = 16; sun.shadow.camera.bottom = -16;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 55;
    sun.shadow.camera.updateProjectionMatrix();
    sun.shadow.bias = -0.00018;
    sun.shadow.normalBias = 0.035;
    sun.shadow.radius = lowPower ? 2 : 3;
    scene.add(sun);
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 24, 18),
      new THREE.MeshStandardMaterial({ color: "#e8f0ff", emissive: "#9fb8e8", emissiveIntensity: 1.25, roughness: 0.9 })
    );
    scene.add(moon);
    const starPositions: number[] = [];
    for (let i = 0; i < 90; i++) {
      const a = i * 2.399, y = 5.5 + (i % 9) * 0.62, r = 24 + (i % 5) * 2.1;
      starPositions.push(Math.cos(a) * r, y, Math.sin(a) * r);
    }
    const starGeometry = new THREE.BufferGeometry();
    starGeometry.setAttribute("position", new THREE.Float32BufferAttribute(starPositions, 3));
    const stars = new THREE.Points(starGeometry, new THREE.PointsMaterial({ color: "#fff4cf", size: 0.16, transparent: true, opacity: 0 }));
    scene.add(stars);
    const daySky = new THREE.Color("#a9d9e8"), nightSky = new THREE.Color("#172747");
    const dayFog = new THREE.Color("#a9d9e8"), nightFog = new THREE.Color("#263858");
    const skyColor = new THREE.Color(), fogColor = new THREE.Color();
    const mat = (color: string, roughness = 0.86) => new THREE.MeshStandardMaterial({ color, roughness });
    // Deterministic, tileable 512px PBR detail maps keep wood and plaster crisp at close zoom.
    // The maps are generated locally, so the world does not depend on remote texture services.
    const makeSurfaceTexture = (base: string, variation: number, grain: number) => {
      const size = 512, baseColor = new THREE.Color(base), pixels = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const index = (y * size + x) * 4;
        const hash = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
        const noise = (hash - Math.floor(hash) - .5) * variation;
        const striation = Math.sin((x * .19 + Math.sin(y * .035) * 5) * grain) * variation * .22;
        const fleck = Math.sin(x * .73 + y * 1.17) * Math.cos(y * .41 - x * .23) * variation * .08;
        const factor = 1 + noise + striation + fleck;
        pixels[index] = Math.min(255, Math.max(0, Math.round(baseColor.r * factor * 255)));
        pixels[index + 1] = Math.min(255, Math.max(0, Math.round(baseColor.g * factor * 255)));
        pixels[index + 2] = Math.min(255, Math.max(0, Math.round(baseColor.b * factor * 255)));
        pixels[index + 3] = 255;
      }
      const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(2, 2);
      texture.anisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), lowPower ? 4 : 8);
      texture.generateMipmaps = true;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      return texture;
    };
    const barkTexture = makeSurfaceTexture("#80563a", .16, 1.15);
    const plasterTexture = makeSurfaceTexture("#f2d9a7", .075, .42);
    const roofTexture = makeSurfaceTexture("#a95e48", .13, 1.7);
    const cowCoatTexture = makeSurfaceTexture("#fff5e4", .035, .8);
    const fleeceTexture = makeSurfaceTexture("#f5eee0", .055, 1.25);
    const featherTexture = makeSurfaceTexture("#fff8e9", .045, 1.45);
    const rabbitFurTexture = makeSurfaceTexture("#d9c6ae", .06, .95);
    const texturedMaterial = (texture: THREE.Texture, roughness: number, bumpScale: number) =>
      new THREE.MeshStandardMaterial({ color: "#ffffff", map: texture, bumpMap: texture, bumpScale, roughness });
    const eyeGloss = new THREE.MeshPhysicalMaterial({color:"#241d1a",roughness:.16,clearcoat:.9,clearcoatRoughness:.1});
    const oceanMat = new THREE.MeshStandardMaterial({ color: "#4fa9bd", roughness: 0.28, metalness: 0.12 });
    const oceanSegments = lowPower ? 40 : 72;
    const oceanGeometry = new THREE.PlaneGeometry(180, 180, oceanSegments, oceanSegments);
    const oceanBase = Float32Array.from(oceanGeometry.attributes.position.array as ArrayLike<number>);
    const ocean = new THREE.Mesh(oceanGeometry, oceanMat);
    ocean.rotation.x = -Math.PI / 2; ocean.position.y = -1.35; scene.add(ocean);
    // Soft expanding surface rings add readable water movement without expensive shader passes.
    const waterRipples:{mesh:THREE.Mesh;phase:number;material:THREE.MeshBasicMaterial}[]=[];
    const rippleCount=lowPower?3:6;
    for(let rippleIndex=0;rippleIndex<rippleCount;rippleIndex++){
      const rippleMaterial=new THREE.MeshBasicMaterial({color:"#d7f3e9",transparent:true,opacity:.24,depthWrite:false,side:THREE.DoubleSide});
      const ripple=new THREE.Mesh(new THREE.TorusGeometry(.42,.012,5,lowPower?20:32),rippleMaterial);
      const angle=rippleIndex*2.399;
      ripple.rotation.x=-Math.PI/2;
      ripple.position.set(Math.cos(angle)*(12.2+(rippleIndex%2)*1.2),-1.29,Math.sin(angle)*(9.5+(rippleIndex%3)*1.1));
      scene.add(ripple);waterRipples.push({mesh:ripple,phase:rippleIndex/rippleCount,material:rippleMaterial});
    }
    const island = new THREE.Mesh(new THREE.CylinderGeometry(10.4, 11.2, 1.9, 64, 1), mat("#8b7654"));
    island.position.y = -0.25; island.scale.z = 0.78; island.receiveShadow = true; scene.add(island);
    const meadow = new THREE.Mesh(new THREE.CylinderGeometry(10.1, 10.1, 0.42, 64), mat("#91bd69"));
    meadow.position.y = 0.82; meadow.scale.z = 0.78; meadow.receiveShadow = true; scene.add(meadow);
    // Layered shoreline transition: a pale sand lip and individually shaped stones
    // give the island a readable silhouette when the camera moves close.
    const shoreFoam = new THREE.Mesh(
      new THREE.TorusGeometry(10.55, 0.12, 8, lowPower ? 72 : 112),
      new THREE.MeshStandardMaterial({ color: "#d7e8d0", roughness: 0.94, transparent: true, opacity: 0.82 })
    );
    shoreFoam.rotation.x = -Math.PI / 2; shoreFoam.position.y = -0.88; shoreFoam.scale.set(1, 0.78, 1); scene.add(shoreFoam);
    const sandLip = new THREE.Mesh(
      new THREE.TorusGeometry(10.28, 0.22, 8, lowPower ? 64 : 96),
      mat("#c8ad7d", 0.98)
    );
    sandLip.rotation.x = -Math.PI / 2; sandLip.position.y = -0.73; sandLip.scale.set(1, 0.78, 1); scene.add(sandLip);
    // A darker wet-sand band and broken foamlets create a more natural waterline.
    const wetSand = new THREE.Mesh(
      new THREE.TorusGeometry(10.43, 0.075, 6, lowPower ? 64 : 96),
      new THREE.MeshStandardMaterial({ color: "#8f9a78", roughness: 0.42, metalness: 0.04 })
    );
    wetSand.rotation.x = -Math.PI / 2; wetSand.position.y = -0.805; wetSand.scale.set(1, 0.78, 1); scene.add(wetSand);
    const foamFragments:{mesh:THREE.Mesh;phase:number;material:THREE.MeshBasicMaterial}[]=[];
    const foamFragmentCount=lowPower?8:16;
    for(let foamIndex=0;foamIndex<foamFragmentCount;foamIndex++){
      const angle=foamIndex/foamFragmentCount*Math.PI*2;
      const arcMaterial=new THREE.MeshBasicMaterial({color:"#eff8e9",transparent:true,opacity:.46,depthWrite:false});
      const arc=new THREE.Mesh(new THREE.TorusGeometry(.42,.035,5,12,Math.PI*(.22+(foamIndex%3)*.035)),arcMaterial);
      arc.rotation.x=-Math.PI/2;arc.rotation.z=angle;
      arc.position.set(Math.cos(angle)*10.53,-.855,Math.sin(angle)*10.53*.78);
      arc.scale.set(1,.78,1);scene.add(arc);
      foamFragments.push({mesh:arc,phase:foamIndex/foamFragmentCount,material:arcMaterial});
    }
    const shoreStoneMats = [mat("#9b927b", 0.96), mat("#b8aa8d", 0.98), mat("#777b6a", 0.92)];
    const shoreStoneCount = lowPower ? 18 : 36;
    for (let i = 0; i < shoreStoneCount; i++) {
      const angle = i * Math.PI * (3 - Math.sqrt(5));
      const radius = 10.05 + (i % 3) * 0.16;
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.16 + (i % 4) * 0.035, 0),
        shoreStoneMats[i % shoreStoneMats.length]
      );
      stone.position.set(Math.cos(angle) * radius, -0.72 + (i % 2) * 0.045, Math.sin(angle) * radius * 0.78);
      stone.rotation.set(i * 0.31, angle, i * 0.17);
      stone.scale.set(1.35, 0.62, 0.92); stone.castShadow = true; stone.receiveShadow = true; scene.add(stone);
    }
    const path = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.05, 64), mat("#d6bd88"));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 1.045, 0); path.scale.set(1.1, 0.75, 1); scene.add(path);
    const trunkMat=texturedMaterial(barkTexture,.94,.045), leafMats=[mat("#4f8b50"),mat("#6ca75a"),mat("#8bbd68")];
    const windTrees:THREE.Group[]=[];
    const addTree=(x:number,z:number,s=1)=>{
      const treeGroup=new THREE.Group();treeGroup.position.set(x,0,z);scene.add(treeGroup);windTrees.push(treeGroup);
      const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16*s,.24*s,1.5*s,8),trunkMat);
      trunk.position.y=1.65*s; trunk.castShadow=true; treeGroup.add(trunk);
      // Bark ridges and angled limbs give the trunk a natural silhouette at close zoom.
      for(let ridge=0;ridge<7;ridge++){
        const angle=ridge*Math.PI*2/7;
        const bark=new THREE.Mesh(new THREE.CylinderGeometry(.018*s,.026*s,1.05*s,5),mat("#a0714c"));
        bark.position.set(Math.cos(angle)*.145*s,1.65*s,Math.sin(angle)*.145*s);
        bark.rotation.z=Math.cos(angle)*.12; bark.castShadow=true; treeGroup.add(bark);
      }
      for(let limb=0;limb<4;limb++){
        const angle=limb*Math.PI/2+.35;
        const branch=new THREE.Mesh(new THREE.CylinderGeometry(.055*s,.11*s,.92*s,7),trunkMat);
        branch.position.set(Math.cos(angle)*.43*s,2.15*s,Math.sin(angle)*.43*s);
        branch.rotation.z=Math.cos(angle)*-.62; branch.rotation.x=Math.sin(angle)*.62;
        branch.castShadow=true; treeGroup.add(branch);
      }
      // Forked secondary limbs, bark knots and leaf sprays improve the tree silhouette at close zoom.
      for(let limb=0;limb<6;limb++){
        const angle=limb*Math.PI/3+.18;
        const start=new THREE.Vector3(Math.cos(angle)*.22*s,1.95*s,Math.sin(angle)*.2*s);
        const end=new THREE.Vector3(Math.cos(angle)*(.82+(limb%2)*.12)*s,(2.55+(limb%3)*.16)*s,Math.sin(angle)*(.68+(limb%2)*.1)*s);
        const direction=new THREE.Vector3().subVectors(end,start);
        const fork=new THREE.Mesh(new THREE.CylinderGeometry(.025*s,.055*s,direction.length(),7),trunkMat);
        fork.position.copy(start).add(end).multiplyScalar(.5);
        fork.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),direction.normalize());
        fork.castShadow=true;treeGroup.add(fork);
        const twig=new THREE.Mesh(new THREE.CylinderGeometry(.012*s,.027*s,.42*s,6),trunkMat);
        twig.position.copy(end).add(new THREE.Vector3(Math.cos(angle)*.13*s,.16*s,Math.sin(angle)*.13*s));
        twig.rotation.z=-Math.cos(angle)*.48;twig.rotation.x=Math.sin(angle)*.48;treeGroup.add(twig);
      }
      for(let knot=0;knot<4;knot++){
        const angle=knot*Math.PI/2+.4;
        const barkKnot=new THREE.Mesh(new THREE.SphereGeometry(.055*s,10,8),mat("#67452f"));
        barkKnot.position.set(Math.cos(angle)*.19*s,1.35*s+(knot%2)*.42*s,Math.sin(angle)*.19*s);
        barkKnot.scale.set(.72,1.25,.62);treeGroup.add(barkKnot);
      }
      for(let i=0;i<5;i++){
        const crown=new THREE.Mesh(new THREE.IcosahedronGeometry((.68-i*.035)*s,2),leafMats[i%3]);
        const angle=i*Math.PI*2/5;
        crown.position.set(Math.cos(angle)*.42*s,2.55*s+(i%2)*.38*s,Math.sin(angle)*.34*s);
        crown.scale.set(1.08,.92,1); crown.castShadow=true; crown.receiveShadow=true; treeGroup.add(crown);
      }
      // Individually modeled leaf blades add a crisp botanical edge over the rounded canopy.
      const canopyLeafCount=lowPower?10:22;
      for(let leafIndex=0;leafIndex<canopyLeafCount;leafIndex++){
        const angle=leafIndex*2.399;
        const leaf=new THREE.Mesh(new THREE.SphereGeometry(.22*s,12,9),leafMats[leafIndex%leafMats.length]);
        leaf.scale.set(.48,1.55,.24);
        leaf.position.set(Math.cos(angle)*(.48+(leafIndex%3)*.12)*s,2.62*s+(leafIndex%5)*.13*s,Math.sin(angle)*(.4+(leafIndex%2)*.12)*s);
        leaf.rotation.set(Math.sin(angle)*.5,angle,-.35+Math.cos(angle)*.45);
        leaf.castShadow=true;treeGroup.add(leaf);
        if(!lowPower && leafIndex%2===0){
          const vein=new THREE.Mesh(new THREE.CylinderGeometry(.006*s,.009*s,.24*s,5),mat("#b1ca78"));
          vein.position.copy(leaf.position).add(new THREE.Vector3(0,.015*s,.012*s));
          vein.rotation.copy(leaf.rotation);treeGroup.add(vein);
        }
      }
      if(!lowPower){
        const fruitMat=mat("#d96e4e");
        for(let fruitIndex=0;fruitIndex<5;fruitIndex++){
          const angle=fruitIndex*Math.PI*2/5;
          const fruit=new THREE.Mesh(new THREE.SphereGeometry(.095*s,10,8),fruitMat);
          fruit.position.set(Math.cos(angle)*.68*s,2.35*s+(fruitIndex%2)*.25*s,Math.sin(angle)*.55*s);
          fruit.castShadow=true; treeGroup.add(fruit);
        }
      }
    };
    [[-6,-3,1.1],[-7,2,.9],[6,-5,1.05],[7,1,.9],[4,6,.8],[-4,6,.85]].forEach(([x,z,s])=>addTree(x,z,s));
    const bushProps:THREE.Group[]=[];
    const addBush=(x:number,z:number,s=1)=>{
      const bush=new THREE.Group();bush.position.set(x,1.02,z);scene.add(bush);bushProps.push(bush);
      for(let i=0;i<5;i++){const leaf=new THREE.Mesh(new THREE.SphereGeometry(.32*s,12,10),leafMats[i%3]);leaf.position.set((i-2)*.25*s,(i%2)*.12*s,Math.sin(i*2)*.12*s);leaf.scale.set(1,.8,1);leaf.castShadow=true;bush.add(leaf);}
    };
    [[-5,1,.9],[5,-1,.8],[-2,6,.75],[6,4,.7]].forEach(([x,z,s])=>addBush(x,z,s));
    const rockMat=mat("#9b9b88");
    const rockProps:THREE.Group[]=[];
    for(let i=0;i<9;i++){const a=i*2.4,r=8.2+(i%3)*.35;const rockGroup=new THREE.Group();rockGroup.position.set(Math.cos(a)*r,1.03,Math.sin(a)*r*.75);scene.add(rockGroup);rockProps.push(rockGroup);const rock=new THREE.Mesh(new THREE.DodecahedronGeometry(.28+(i%3)*.08,0),rockMat);rock.scale.set(1,.62,.8);rock.rotation.set(i*.3,i*.7,i*.2);rock.castShadow=true;rockGroup.add(rock);}
    const houseGroup=new THREE.Group(); houseGroup.position.set(-2.4,1.05,-2.1); scene.add(houseGroup);
    const house=new THREE.Mesh(new THREE.BoxGeometry(3.2,2.2,2.7),texturedMaterial(plasterTexture,.91,.018)); house.position.y=1.1; house.castShadow=true; houseGroup.add(house);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(2.35,1.55,4),texturedMaterial(roofTexture,.88,.035)); roof.rotation.y=Math.PI/4; roof.position.y=2.85; roof.scale.set(1,1,0.9); roof.castShadow=true; houseGroup.add(roof);
    const door=new THREE.Mesh(new THREE.BoxGeometry(.62,1.25,.08),mat("#76503a")); door.position.set(.2,.62,1.39); houseGroup.add(door);
    const porchStep=new THREE.Mesh(new THREE.BoxGeometry(1.05,.16,.48),mat("#b7a184"));porchStep.position.set(.2,.08,1.66);porchStep.receiveShadow=true;houseGroup.add(porchStep);
    const warmInterior=new THREE.Mesh(new THREE.PlaneGeometry(.48,.92),new THREE.MeshBasicMaterial({color:"#ffc978"}));warmInterior.position.set(.2,.66,1.345);houseGroup.add(warmInterior);
    const doorPanel=new THREE.Mesh(new THREE.BoxGeometry(.62,1.25,.045),mat("#76503a"));doorPanel.position.set(.2,.62,1.435);doorPanel.rotation.y=-.22;houseGroup.add(doorPanel);
    const doorInset=new THREE.Mesh(new THREE.BoxGeometry(.34,.48,.018),mat("#966746"));doorInset.position.set(.2,.78,1.465);doorInset.rotation.y=-.22;houseGroup.add(doorInset);
    const windowMat=new THREE.MeshStandardMaterial({color:"#9ed7e4",roughness:.2,metalness:.1,emissive:"#31505a",emissiveIntensity:.12});
    for(const x of [-.95,1.05]){
      const frame=new THREE.Mesh(new THREE.BoxGeometry(.68,.68,.1),mat("#fff0cb"));frame.position.set(x,1.35,1.39);houseGroup.add(frame);
      const w=new THREE.Mesh(new THREE.BoxGeometry(.53,.53,.075),windowMat);w.position.set(x,1.35,1.45);houseGroup.add(w);
      for(const offset of [-.025,.025]){
        const mullion=new THREE.Mesh(new THREE.BoxGeometry(.045,.56,.035),mat("#fff0cb"));mullion.position.set(x+offset,1.35,1.49);houseGroup.add(mullion);
      }
      const crossbar=new THREE.Mesh(new THREE.BoxGeometry(.58,.045,.035),mat("#fff0cb"));crossbar.position.set(x,1.35,1.49);houseGroup.add(crossbar);
    }
    const interiorShelf=new THREE.Mesh(new THREE.BoxGeometry(.9,.09,.22),mat("#80563a"));interiorShelf.position.set(-.9,1.02,.92);houseGroup.add(interiorShelf);
    const interiorLamp=new THREE.Mesh(new THREE.SphereGeometry(.12,12,10),new THREE.MeshBasicMaterial({color:"#ffd58b"}));interiorLamp.position.set(-.9,1.38,.96);houseGroup.add(interiorLamp);
    const chimney=new THREE.Mesh(new THREE.BoxGeometry(.42,1.05,.48),mat("#b86f58"));chimney.position.set(-.85,3.05,-.55);chimney.castShadow=true;houseGroup.add(chimney);
    const doorKnob=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),mat("#e7bd62",.32));doorKnob.position.set(.42,.63,1.45);houseGroup.add(doorKnob);
    // Close-up farmhouse craftsmanship: stone plinth, layered roof seams, shutters and porch joinery.
    const foundationMat=mat("#a99b82"), shutterMat=mat("#6e9274");
    for(const z of [-1.18,1.18]){
      const plinth=new THREE.Mesh(new THREE.BoxGeometry(3.12,.24,.16),foundationMat);
      plinth.position.set(0,.13,z);plinth.castShadow=true;houseGroup.add(plinth);
      for(let x=-1.35;x<=1.36;x+=.42){
        const stoneBlock=new THREE.Mesh(new THREE.BoxGeometry(.34,.18,.19),mat(x%2?"#b8aa90":"#948a78"));
        stoneBlock.position.set(x,.14,z);houseGroup.add(stoneBlock);
      }
    }
    for(const x of [-.95,1.05]){
      for(const side of [-1,1]){
        const shutter=new THREE.Mesh(new THREE.BoxGeometry(.13,.61,.075),shutterMat);
        shutter.position.set(x+side*.39,1.35,1.5);houseGroup.add(shutter);
        for(let slat=0;slat<4;slat++){
          const seam=new THREE.Mesh(new THREE.BoxGeometry(.12,.025,.085),mat("#a9c29a"));
          seam.position.set(x+side*.39,1.12+slat*.15,1.55);houseGroup.add(seam);
        }
      }
      const sill=new THREE.Mesh(new THREE.BoxGeometry(.84,.09,.2),mat("#fff0cb"));
      sill.position.set(x, .99,1.48);houseGroup.add(sill);
    }
    for(let row=0;row<3;row++){
      for(let tile=0;tile<7;tile++){
        const roofTile=new THREE.Mesh(new THREE.BoxGeometry(.38,.045,.32),mat(row%2?"#bd7258":"#a95e48"));
        roofTile.position.set(-1.14+tile*.38,3.13+row*.16,-.8+row*.48);
        roofTile.rotation.z=-.18;roofTile.castShadow=true;houseGroup.add(roofTile);
      }
    }
    for(const x of [-.52,.92]){
      const porchPost=new THREE.Mesh(new THREE.CylinderGeometry(.075,.095,1.78,10),mat("#8b6546"));
      porchPost.position.set(x,.9,1.92);porchPost.castShadow=true;houseGroup.add(porchPost);
      const postCap=new THREE.Mesh(new THREE.BoxGeometry(.24,.12,.24),mat("#d7b98d"));
      postCap.position.set(x,1.83,1.92);houseGroup.add(postCap);
    }
    const porchBeam=new THREE.Mesh(new THREE.BoxGeometry(1.75,.14,.18),mat("#8b6546"));
    porchBeam.position.set(.2,1.82,1.92);houseGroup.add(porchBeam);
    const chimneyCap=new THREE.Mesh(new THREE.BoxGeometry(.56,.12,.58),mat("#8c5748"));
    chimneyCap.position.set(-.85,3.61,-.55);houseGroup.add(chimneyCap);
    for(let brick=0;brick<5;brick++){
      const seam=new THREE.Mesh(new THREE.BoxGeometry(.43,.025,.49),mat("#d59b7e"));
      seam.position.set(-.85,2.72+brick*.16,-.55);houseGroup.add(seam);
    }
    // Load detailed architecture as its own async chunk so the base 3D scene can
    // initialize immediately and the browser can fetch landmark geometry in parallel.
    void import("./game/NovaraLandmarks3D").then(({addNovaraLandmarks})=>{
      if(disposed)return;
      const landmarks=addNovaraLandmarks(scene,lowPower);
      disposeLandmarks=landmarks.dispose;
    }).catch(()=>{
      // Landmark art is an enhancement; the playable island remains available if it fails.
    });
    const makeAnimal=(x:number,z:number,scale=1)=>{
      const group=new THREE.Group();group.position.set(x,1.08,z);group.scale.setScalar(scale);scene.add(group);
      const white=texturedMaterial(cowCoatTexture,.94,.018), dark=mat("#4c4038"), pink=mat("#eaa4a0");
      const body=new THREE.Mesh(new THREE.SphereGeometry(.78,24,18),white);body.scale.set(1.15,.78,.72);body.position.y=.78;body.castShadow=true;group.add(body);
      // Distinctive dairy-cow markings are attached to the body surface.
      const patchMat=mat("#51463f");
      for(const [px,py,pz,sx,sy] of [[-.34,.98,-.49,.29,.31],[.36,.86,-.49,.23,.27],[-.18,.98,.49,.25,.3],[.43,.82,.49,.2,.24]] as number[][]){
        const patch=new THREE.Mesh(new THREE.SphereGeometry(1,14,10),patchMat);
        patch.position.set(px,py,pz);patch.scale.set(sx,sy,.075);group.add(patch);
      }
      const head=new THREE.Mesh(new THREE.SphereGeometry(.48,24,18),white);head.position.set(.65,1.12,.05);head.castShadow=true;group.add(head);
      const legs:THREE.Mesh[]=[],eyes:THREE.Mesh[]=[],ears:THREE.Mesh[]=[];
      const forehead=new THREE.Mesh(new THREE.SphereGeometry(.18,14,10),patchMat);forehead.position.set(.72,1.42,.04);forehead.scale.set(1,.7,.8);group.add(forehead);
      for(const side of [-1,1]){
        const ear=new THREE.Mesh(new THREE.SphereGeometry(.2,14,10),white);ear.scale.set(1.45,.38,.7);ear.position.set(.56,1.34,side*.43);ear.rotation.x=side*.18;group.add(ear);ears.push(ear);
        const innerEar=new THREE.Mesh(new THREE.SphereGeometry(.105,12,8),pink);innerEar.scale.set(1.35,.28,.55);innerEar.position.set(.57,1.355,side*.475);group.add(innerEar);
        const hornBase=new THREE.Mesh(new THREE.SphereGeometry(.115,12,9),mat("#d7c6a4"));hornBase.scale.set(.8,.55,.8);hornBase.position.set(.45,1.52,side*.25);group.add(hornBase);
        const horn=new THREE.Mesh(new THREE.ConeGeometry(.09,.34,12),mat("#e6d8b9"));horn.position.set(.45,1.66,side*.25);horn.rotation.z=-.22;horn.rotation.x=side*.28;horn.castShadow=true;group.add(horn);
        const eyeRim=new THREE.Mesh(new THREE.SphereGeometry(.088,12,9),dark);eyeRim.scale.set(1,.78,.48);eyeRim.position.set(.86,1.24,side*.325);group.add(eyeRim);
        const eye=new THREE.Mesh(new THREE.SphereGeometry(.061,14,10),eyeGloss);eye.position.set(.875,1.245,side*.36);group.add(eye);eyes.push(eye);
        const brow=new THREE.Mesh(new THREE.SphereGeometry(.105,12,8),white);brow.scale.set(1.3,.34,.55);brow.position.set(.84,1.33,side*.34);group.add(brow);
        const glint=new THREE.Mesh(new THREE.SphereGeometry(.018,8,6),mat("#ffffff"));glint.position.set(.88,1.265,side*.39);group.add(glint);
      }
      const blaze=new THREE.Mesh(new THREE.SphereGeometry(.12,12,9),mat("#fffdf4"));blaze.scale.set(.42,1.55,.3);blaze.position.set(.98,1.28,.08);group.add(blaze);
      const muzzle=new THREE.Mesh(new THREE.SphereGeometry(.24,20,16),pink);muzzle.scale.set(1,.72,.85);muzzle.position.set(1.03,.99,.1);muzzle.castShadow=true;group.add(muzzle);
      const muzzleHighlight=new THREE.Mesh(new THREE.SphereGeometry(.13,12,9),mat("#f7c0b8"));muzzleHighlight.scale.set(1,.22,.65);muzzleHighlight.position.set(1.11,1.115,.1);group.add(muzzleHighlight);
      for(const side of [-1,1]){const nostril=new THREE.Mesh(new THREE.SphereGeometry(.035,8,6),dark);nostril.position.set(1.18,1.03,side*.12);group.add(nostril);}
      const lowerJaw=new THREE.Mesh(new THREE.SphereGeometry(.16,14,10),pink);lowerJaw.scale.set(1,.32,.78);lowerJaw.position.set(1.02,.84,.1);group.add(lowerJaw);
      const mouthCurve=new THREE.CatmullRomCurve3([new THREE.Vector3(1.205,.91,-.13),new THREE.Vector3(1.245,.875,-.04),new THREE.Vector3(1.245,.875,.04),new THREE.Vector3(1.205,.91,.13)]);
      const mouth=new THREE.Mesh(new THREE.TubeGeometry(mouthCurve,12,.012,6,false),dark);group.add(mouth);
      for(const [dx,dz] of [[-.42,-.28],[.45,-.28],[-.42,.28],[.45,.28]]){
        const leg=new THREE.Mesh(new THREE.CylinderGeometry(.09,.11,.48,10),white);leg.position.set(dx,.27,dz);group.add(leg);legs.push(leg);
        const hoof=new THREE.Mesh(new THREE.CylinderGeometry(.105,.12,.12,10),dark);hoof.position.set(dx,.045,dz);group.add(hoof);
        // Split rounded toe lobes and a narrow cleft make each hoof legible at close zoom.
        for(const toeSide of [-1,1]){
          const toe=new THREE.Mesh(new THREE.SphereGeometry(.075,10,8),dark);
          toe.scale.set(1,.62,.72);toe.position.set(dx+.035,.038,dz+toeSide*.052);toe.castShadow=true;group.add(toe);
        }
        const hoofCleft=new THREE.Mesh(new THREE.BoxGeometry(.012,.052,.012),mat("#292b29"));
        hoofCleft.position.set(dx+.105,.045,dz);group.add(hoofCleft);
        const coronet=new THREE.Mesh(new THREE.TorusGeometry(.105,.018,6,12),mat("#b9a58d"));
        coronet.rotation.x=Math.PI/2;coronet.position.set(dx,.105,dz);group.add(coronet);
      }
      const udder=new THREE.Mesh(new THREE.SphereGeometry(.2,14,10),pink);udder.scale.set(1,.72,1);udder.position.set(-.05,.31,0);group.add(udder);
      for(const side of [-1,1])for(const offset of [-.08,.08]){const teat=new THREE.Mesh(new THREE.CylinderGeometry(.025,.03,.13,8),pink);teat.position.set(-.05+offset,.19,side*.09);group.add(teat);}
      const tail=new THREE.Mesh(new THREE.CylinderGeometry(.035,.055,.62,8),dark);
      tail.position.set(-.92,.92,0);tail.rotation.z=-.38;group.add(tail);
      const tuft=new THREE.Mesh(new THREE.SphereGeometry(.12,10,8),dark);tuft.position.set(-1.2,.62,0);tuft.scale.set(.8,1.4,.8);group.add(tuft);
      // Fine cow details: horn roots, eyelid rims, a forehead blaze, muzzle highlight and hoof coronets.
      group.userData.legs=legs;group.userData.eyes=eyes;group.userData.ears=ears;group.userData.head=head;group.userData.tail=tail;
      return group;
    };
    const cow=makeAnimal(2.7,2.3);
    const calf=makeAnimal(4.45,-1.45,.58);
    cow.userData.animalName="Cow"; calf.userData.animalName="Calf";
    calf.rotation.y=-.35;
    // Original procedural chicken and rabbit prototypes for the living-world scene.
    const chicken=new THREE.Group();chicken.position.set(-4.2,1.08,2.8);scene.add(chicken);
    const feather=texturedMaterial(featherTexture,.92,.012), beakMat=mat("#e8a34b"), combMat=mat("#c94e45");
    const chickBody=new THREE.Mesh(new THREE.SphereGeometry(.43,18,14),feather);chickBody.scale.set(1.1,.9,.86);chickBody.position.y=.48;chickBody.castShadow=true;chicken.add(chickBody);
    const chickHead=new THREE.Mesh(new THREE.SphereGeometry(.25,16,12),feather);chickHead.position.set(.28,.82,0);chicken.add(chickHead);
    const chickBeak=new THREE.Mesh(new THREE.ConeGeometry(.105,.24,5),beakMat);chickBeak.rotation.z=-Math.PI/2;chickBeak.position.set(.53,.78,.02);chicken.add(chickBeak);
    // Close-up poultry details: a lower mandible, nostrils, scalloped comb and paired wattles.
    const lowerBeak=new THREE.Mesh(new THREE.SphereGeometry(.075,10,8),mat("#d58b37"));
    lowerBeak.scale.set(1.25,.42,.78);lowerBeak.position.set(.49,.695,.02);chicken.add(lowerBeak);
    for(const side of [-1,1]){
      const nostril=new THREE.Mesh(new THREE.SphereGeometry(.012,7,6),mat("#80552f"));
      nostril.position.set(.57,.817,side*.047);chicken.add(nostril);
      const wattle=new THREE.Mesh(new THREE.SphereGeometry(.065,10,8),combMat);
      wattle.scale.set(.58,1.25,.62);wattle.position.set(.43,.64,side*.085);chicken.add(wattle);
    }
    const chickComb=new THREE.Mesh(new THREE.SphereGeometry(.12,10,8),combMat);chickComb.scale.set(.7,1.3,.65);chickComb.position.set(.25,1.08,0);chicken.add(chickComb);
    for(let lobe=0;lobe<3;lobe++){
      const combLobe=new THREE.Mesh(new THREE.SphereGeometry(.075,9,7),combMat);
      combLobe.scale.set(.82,1.2,.78);combLobe.position.set(.18+lobe*.075,1.145-(lobe===1?.012:0),0);chicken.add(combLobe);
    }
    const chickEyes:THREE.Mesh[]=[];
    for(const side of [-1,1]){
      const eyeSocket=new THREE.Mesh(new THREE.SphereGeometry(.064,10,8),mat("#b7a18a"));
      eyeSocket.scale.set(1,.9,.52);eyeSocket.position.set(.375,.87,side*.18);chicken.add(eyeSocket);
      const eye=new THREE.Mesh(new THREE.SphereGeometry(.045,12,10),eyeGloss);
      eye.position.set(.39,.875,side*.205);chicken.add(eye);chickEyes.push(eye);
      const glint=new THREE.Mesh(new THREE.SphereGeometry(.013,7,6),mat("#ffffff"));
      glint.position.set(.405,.892,side*.235);chicken.add(glint);
    }
    const tailFeathers=new THREE.Group();tailFeathers.position.set(-.4,.62,0);chicken.add(tailFeathers);
    for(let i=0;i<3;i++){const featherTip=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),feather);featherTip.scale.set(.65,1.8,.6);featherTip.position.set(-.1-i*.07,.15,(i-1)*.13);featherTip.rotation.z=-.65;tailFeathers.add(featherTip);}
    const chickWings:THREE.Mesh[]=[];
    const wingFeatherMat=mat("#eee4d2");
    for(const side of [-1,1]){
      const wing=new THREE.Mesh(new THREE.SphereGeometry(.23,12,10),mat("#eadfc9"));wing.scale.set(.5,.8,1);wing.position.set(-.02,.53,side*.32);chicken.add(wing);chickWings.push(wing);
      // Individually layered flight feathers follow each wing's curved outer edge.
      const featherCount=lowPower?3:5;
      for(let featherIndex=0;featherIndex<featherCount;featherIndex++){
        const flightFeather=new THREE.Mesh(new THREE.SphereGeometry(.075,9,7),wingFeatherMat);
        flightFeather.scale.set(.62,1.55,.48);
        flightFeather.position.set(-.13+featherIndex*.055,.43+featherIndex*.035,side*(.37+featherIndex*.012));
        flightFeather.rotation.z=-.35+featherIndex*.12;chicken.add(flightFeather);
      }
    }
    // Small breast plumage adds a soft layered transition beneath the beak.
    for(let featherIndex=0;featherIndex<(lowPower?3:6);featherIndex++){
      const breastFeather=new THREE.Mesh(new THREE.SphereGeometry(.065,8,7),feather);
      breastFeather.scale.set(.72,1.25,.5);
      breastFeather.position.set(.34-featherIndex*.035,.55-(featherIndex%2)*.075,(featherIndex%3-1)*.105);
      breastFeather.rotation.z=-.2;chicken.add(breastFeather);
    }
    const chickLegs:THREE.Mesh[]=[];
    for(const side of [-1,1]){
      const leg=new THREE.Mesh(new THREE.CylinderGeometry(.035,.045,.32,7),beakMat);
      leg.position.set(.08,.16,side*.14);chicken.add(leg);chickLegs.push(leg);
      const foot=new THREE.Group();foot.position.set(.18,.025,side*.14);chicken.add(foot);
      const footPad=new THREE.Mesh(new THREE.SphereGeometry(.095,10,8),beakMat);
      footPad.scale.set(1.35,.28,.72);foot.add(footPad);
      for(let toe=0;toe<3;toe++){
        const toeMesh=new THREE.Mesh(new THREE.CylinderGeometry(.022,.032,.19,7),beakMat);
        toeMesh.rotation.z=Math.PI/2-.16;toeMesh.rotation.y=(toe-1)*.3;
        toeMesh.position.set(.085,.002,(toe-1)*.075);foot.add(toeMesh);
        const claw=new THREE.Mesh(new THREE.ConeGeometry(.018,.055,6),mat("#d8c6a2"));
        claw.rotation.z=-Math.PI/2;claw.position.set(.18,.002,(toe-1)*.075);foot.add(claw);
      }
      const rearToe=new THREE.Mesh(new THREE.CylinderGeometry(.018,.027,.12,6),beakMat);
      rearToe.rotation.z=-Math.PI/2;rearToe.position.set(-.08,.002,side*.025);foot.add(rearToe);
    }
    chicken.userData.legs=chickLegs;chicken.userData.wings=chickWings;chicken.userData.eyes=chickEyes;chicken.userData.tailFeathers=tailFeathers;chicken.userData.animalName="Chicken";
    const rabbit=new THREE.Group();rabbit.position.set(-1.4,1.08,4.5);scene.add(rabbit);
    const rabbitFur=texturedMaterial(rabbitFurTexture,.95,.016), innerEar=mat("#e9a7a1");
    const rabbitBody=new THREE.Mesh(new THREE.SphereGeometry(.48,18,14),rabbitFur);rabbitBody.scale.set(1.25,.86,.82);rabbitBody.position.y=.48;rabbitBody.castShadow=true;rabbit.add(rabbitBody);
    const rabbitHead=new THREE.Mesh(new THREE.SphereGeometry(.32,18,14),rabbitFur);rabbitHead.position.set(.38,.83,0);rabbit.add(rabbitHead);
    const ears:THREE.Group[]=[];
    for(const side of [-1,1]){const earGroup=new THREE.Group();earGroup.position.set(.32,.99,side*.16);rabbit.add(earGroup);const ear=new THREE.Mesh(new THREE.SphereGeometry(.13,12,10),rabbitFur);ear.scale.set(.72,2.25,.55);ear.position.y=.3;earGroup.add(ear);const inner=new THREE.Mesh(new THREE.SphereGeometry(.075,10,8),innerEar);inner.scale.set(.7,2,.35);inner.position.set(0,.31,.09);earGroup.add(inner);ears.push(earGroup);}
    const rabbitTail=new THREE.Mesh(new THREE.SphereGeometry(.17,12,10),mat("#f8eee2"));rabbitTail.position.set(-.58,.53,0);rabbit.add(rabbitTail);
    // Soft paw pads and toe shapes give the rabbit a readable grounded silhouette.
    const rabbitPawMat=mat("#c8ad98"),rabbitPadMat=mat("#8f7066");
    for(const [px,pz] of [[-.38,-.25],[-.38,.25],[.42,-.25],[.42,.25]]){
      const paw=new THREE.Mesh(new THREE.SphereGeometry(.17,12,9),rabbitPawMat);
      paw.scale.set(1.2,.48,.9);paw.position.set(px,.12,pz);rabbit.add(paw);
      for(let toe=0;toe<3;toe++){
        const toePad=new THREE.Mesh(new THREE.SphereGeometry(.045,8,6),rabbitPadMat);
        toePad.scale.set(1,.55,.8);toePad.position.set(px+.1,.105,pz+(toe-1)*.075);rabbit.add(toePad);
      }
    }
    const rabbitMouth=new THREE.Mesh(new THREE.TorusGeometry(.055,.009,5,12,Math.PI),rabbitPadMat);
    rabbitMouth.position.set(.68,.7,.025);rabbitMouth.rotation.y=Math.PI/2;rabbit.add(rabbitMouth);
    // Sheep model: layered fleece tufts, shaped muzzle, ears and articulated legs.
    const sheep=new THREE.Group();sheep.position.set(5.2,1.08,1.45);scene.add(sheep);
    const fleeceMat=texturedMaterial(fleeceTexture,.96,.022),faceMat=mat("#6d5148"),innerEarMat=mat("#c98f88"),hoofMat=mat("#51423a");
    const sheepBody=new THREE.Mesh(new THREE.SphereGeometry(.72,28,20),fleeceMat);sheepBody.scale.set(1.25,.92,.86);sheepBody.position.y=.68;sheepBody.castShadow=true;sheep.add(sheepBody);
    for(let tuft=0;tuft<18;tuft++){
      const angle=tuft*2.399,ring=.58+(tuft%3)*.035;
      const wool=new THREE.Mesh(new THREE.SphereGeometry(.22+(tuft%4)*.018,12,10),fleeceMat);
      wool.position.set(Math.cos(angle)*ring,.72+Math.sin(tuft*1.7)*.38,Math.sin(angle)*.43);
      wool.scale.set(1,.92,.86);wool.castShadow=true;sheep.add(wool);
    }
    // Fine layered fleece curls break up the smooth silhouette at close camera distance.
    const fleeceCurls=lowPower?12:24;
    for(let curl=0;curl<fleeceCurls;curl++){
      const angle=curl*2.399,band=curl%3;
      const curlMesh=new THREE.Mesh(new THREE.SphereGeometry(.082+(curl%4)*.009,10,8),fleeceMat);
      curlMesh.position.set(Math.cos(angle)*(.73+band*.018),.7+Math.sin(curl*1.37)*.39,Math.sin(angle)*.53);
      curlMesh.scale.set(1,.88,.82);curlMesh.castShadow=true;sheep.add(curlMesh);
    }
    const sheepHead=new THREE.Mesh(new THREE.SphereGeometry(.34,20,16),faceMat);sheepHead.position.set(.72,.98,.02);sheepHead.castShadow=true;sheep.add(sheepHead);
    const sheepMuzzle=new THREE.Mesh(new THREE.SphereGeometry(.19,16,12),innerEarMat);sheepMuzzle.scale.set(1,.72,.85);sheepMuzzle.position.set(.94,.83,.04);sheep.add(sheepMuzzle);
    const sheepNoseMat=mat("#493b3a");
    for(const side of [-1,1]){
      const nostril=new THREE.Mesh(new THREE.SphereGeometry(.025,8,6),sheepNoseMat);
      nostril.position.set(1.095,.87,.04+side*.075);nostril.scale.set(.7,1,.65);sheep.add(nostril);
    }
    const sheepSmileCurve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(1.105,.78,-.07),new THREE.Vector3(1.13,.755,.0),new THREE.Vector3(1.105,.78,.07)
    ]);
    sheep.add(new THREE.Mesh(new THREE.TubeGeometry(sheepSmileCurve,8,.008,5,false),sheepNoseMat));
    const sheepEars:THREE.Mesh[]=[] , sheepEyes:THREE.Mesh[]=[];
    for(const side of [-1,1]){
      const ear=new THREE.Mesh(new THREE.SphereGeometry(.15,12,9),faceMat);ear.scale.set(1.7,.42,.65);ear.position.set(.55,1.08,side*.29);ear.rotation.x=side*.25;sheep.add(ear);sheepEars.push(ear);
      const inner=new THREE.Mesh(new THREE.SphereGeometry(.09,10,8),innerEarMat);inner.scale.set(1.4,.35,.5);inner.position.set(.57,1.1,side*.34);sheep.add(inner);
      const eye=new THREE.Mesh(new THREE.SphereGeometry(.045,10,8),eyeGloss);eye.position.set(.89,1.04,side*.24);sheep.add(eye);sheepEyes.push(eye);
    }
    // Cloven hooves, fetlock wool and subtle knee transitions improve the sheep silhouette.
    const sheepLegs:THREE.Mesh[]=[];
    for(const [dx,dz] of [[-.42,-.27],[.42,-.27],[-.42,.27],[.42,.27]]){
      const leg=new THREE.Mesh(new THREE.CylinderGeometry(.075,.09,.43,9),faceMat);leg.position.set(dx,.25,dz);sheep.add(leg);sheepLegs.push(leg);
      const fetlock=new THREE.Mesh(new THREE.SphereGeometry(.105,10,8),fleeceMat);
      fetlock.scale.set(1,.8,1);fetlock.position.set(dx,.12,dz);sheep.add(fetlock);
      const hoof=new THREE.Mesh(new THREE.CylinderGeometry(.09,.1,.09,8),hoofMat);hoof.position.set(dx,.035,dz);sheep.add(hoof);
      for(const toeSide of [-1,1]){
        const toe=new THREE.Mesh(new THREE.SphereGeometry(.06,9,7),hoofMat);
        toe.scale.set(1,.7,.72);toe.position.set(dx,.032,dz+toeSide*.045);sheep.add(toe);
      }
      const cleft=new THREE.Mesh(new THREE.BoxGeometry(.012,.045,.012),mat("#292522"));
      cleft.position.set(dx+.085,.04,dz);sheep.add(cleft);
    }
    // Small brow ridges and cheek tufts frame the sheep's glossy eyes and muzzle.
    for(const side of [-1,1]){
      const brow=new THREE.Mesh(new THREE.SphereGeometry(.085,10,8),faceMat);
      brow.scale.set(1.2,.42,.65);brow.position.set(.88,1.105,side*.235);sheep.add(brow);
      const cheek=new THREE.Mesh(new THREE.SphereGeometry(.115,10,8),fleeceMat);
      cheek.scale.set(.9,.8,.72);cheek.position.set(.73,.82,side*.255);sheep.add(cheek);
    }
    sheep.userData.legs=sheepLegs;sheep.userData.eyes=sheepEyes;sheep.userData.ears=sheepEars;sheep.userData.head=sheepHead;sheep.userData.animalName="Sheep";
    sheep.userData.animalType="sheep";
    cow.userData.animalType="cow";calf.userData.animalType="cow";cow.userData.baby=false;calf.userData.baby=true;
    chicken.userData.animalType="chicken";chicken.userData.baby=false;
    sheep.userData.baby=false;
    animalModelsRef.current=[
      {group:cow,type:"cow",baby:false},{group:calf,type:"cow",baby:true},
      {group:chicken,type:"chicken",baby:false},{group:sheep,type:"sheep",baby:false}
    ];
    const rabbitEyes:THREE.Mesh[]=[];
    for(const side of [-1,1]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.05,10,8),eyeGloss);eye.position.set(.53,.9,side*.25);rabbit.add(eye);rabbitEyes.push(eye);}
    const rabbitNose=new THREE.Mesh(new THREE.SphereGeometry(.07,10,8),mat("#d98f91"));rabbitNose.position.set(.67,.77,.02);rabbit.add(rabbitNose);
    // Fine curved whiskers, cheek pads and eye catchlights improve the rabbit face at close zoom.
    const rabbitWhiskerMat=mat("#9e8d7b");
    for(const side of [-1,1]){
      const cheek=new THREE.Mesh(new THREE.SphereGeometry(.105,10,8),mat("#e8b6ad"));
      cheek.scale.set(.55,.42,.7);cheek.position.set(.57,.72,side*.205);rabbit.add(cheek);
      const glint=new THREE.Mesh(new THREE.SphereGeometry(.016,8,6),mat("#ffffff"));
      glint.position.set(.55,.92,side*.285);rabbit.add(glint);
      for(let i=0;i<3;i++){
        const start=new THREE.Vector3(.61,.72-i*.025,side*.19);
        const curve=new THREE.CatmullRomCurve3([start,new THREE.Vector3(.76,.73-i*.04,side*.31),new THREE.Vector3(.9,.71-i*.07,side*(.43+i*.025))]);
        rabbit.add(new THREE.Mesh(new THREE.TubeGeometry(curve,10,.0055,5,false),rabbitWhiskerMat));
      }
    }
    const rabbitPhiltrum=new THREE.Mesh(new THREE.BoxGeometry(.012,.055,.012),rabbitPadMat);
    rabbitPhiltrum.position.set(.69,.72,.025);rabbit.add(rabbitPhiltrum);
    rabbit.userData.ears=ears;rabbit.userData.head=rabbitHead;rabbit.userData.eyes=rabbitEyes;rabbit.userData.tail=rabbitTail;rabbit.userData.animalName="Rabbit";
    // In-world food props: decorative feed stations; tapping an animal triggers a short feeding response.
    const feedProps:THREE.Group[]=[];
    const makeFeedStation=(x:number,z:number,kind:"hay"|"grain")=>{
      const station=new THREE.Group();station.position.set(x,1.08,z);scene.add(station);feedProps.push(station);
      const wood=mat("#8b6241"),woodLight=mat("#b78658"),food=mat(kind==="hay"?"#c9a34f":"#d8bd78");
      const trough=new THREE.Mesh(new THREE.BoxGeometry(kind==="hay"?1.15:.78,.22,.58),wood);trough.position.y=.18;station.add(trough);
      const rim=new THREE.Mesh(new THREE.BoxGeometry(kind==="hay"?1.22:.84,.08,.64),woodLight);rim.position.y=.32;station.add(rim);
      for(const side of [-1,1]){const leg=new THREE.Mesh(new THREE.BoxGeometry(.1,.38,.1),wood);leg.position.set(side*.43,0,0);station.add(leg);}
      if(kind==="hay"){
        for(let i=0;i<5;i++){const straw=new THREE.Mesh(new THREE.BoxGeometry(.16,.12,.12),food);straw.position.set((i-2)*.16,.38,Math.sin(i*2)*.08);straw.rotation.z=(i%2?-.18:.18);station.add(straw);}
      }else{
        for(let i=0;i<9;i++){const grain=new THREE.Mesh(new THREE.SphereGeometry(.045,7,6),food);grain.position.set(Math.sin(i*2.4)*.25,.39,Math.cos(i*2.4)*.16);station.add(grain);}
      }
      return station;
    };
    makeFeedStation(3.55,2.55,"hay");
    makeFeedStation(-4.2,3.75,"grain");
    makeFeedStation(-1.4,5.35,"grain");
    const cropBed=new THREE.Group();cropBed.position.set(1.3,1.04,-5.3);scene.add(cropBed);
    const soil= new THREE.Mesh(new THREE.BoxGeometry(3.7,.12,2.3),mat("#79583f"));soil.position.y=.05;cropBed.add(soil);
    const cropPlants:THREE.Group[]=[];
    for(let row=0;row<3;row++)for(let col=0;col<5;col++){
      const x=-1.35+col*.66,z=-.72+row*.7;
      const plant=new THREE.Group();plant.position.set(x,0,z);cropBed.add(plant);cropPlants.push(plant);
      const stem=new THREE.Mesh(new THREE.CylinderGeometry(.035,.05,.48+(col%2)*.12,7),mat("#4e8b4c"));stem.position.y=.38;plant.add(stem);
      const leaf=new THREE.Mesh(new THREE.SphereGeometry(.2,10,8),mat("#72a94e"));leaf.scale.set(1,.45,1.8);leaf.position.set(-.13,.4,0);leaf.rotation.z=-.45;plant.add(leaf);
      const secondLeaf=new THREE.Mesh(new THREE.SphereGeometry(.17,10,8),mat("#83b95b"));secondLeaf.scale.set(1,.42,1.6);secondLeaf.position.set(.13,.34,.02);secondLeaf.rotation.z=.5;plant.add(secondLeaf);
      const cropType=(row+col)%4;
      const fruitColors=["#e8a34e","#d95f48","#a8bd55","#8c72b2"];
      const fruitRadius=cropType===1 ? .13 : .16;
      const fruit=new THREE.Mesh(new THREE.SphereGeometry(fruitRadius,16,12),mat(fruitColors[cropType],.48));
      fruit.position.set(0,.62,.1);fruit.castShadow=true;plant.add(fruit);
      if(cropType===0||cropType===1){
        const fruitPair=new THREE.Mesh(new THREE.SphereGeometry(.105,12,10),mat(fruitColors[cropType],.48));
        fruitPair.position.set(.15,.55,-.08);plant.add(fruitPair);
      }
      // Close-zoom crop craftsmanship: raised leaf veins, petioles and a botanical fruit calyx.
      if(!lowPower){
        const veinMat=mat("#b4cf78");
        for(const [side,leafY,leafZ] of [[-1,.4,0],[1,.34,.02]] as [number,number,number][]){
          const veinCurve=new THREE.CatmullRomCurve3([
            new THREE.Vector3(side*.13,leafY,leafZ),
            new THREE.Vector3(side*.18,leafY+.035,leafZ+.12),
            new THREE.Vector3(side*.22,leafY+.015,leafZ+.25)
          ]);
          plant.add(new THREE.Mesh(new THREE.TubeGeometry(veinCurve,8,.009,5,false),veinMat));
          for(let branch=0;branch<2;branch++){
            const branchCurve=new THREE.CatmullRomCurve3([
              new THREE.Vector3(side*(.16+branch*.025),leafY+.025,leafZ+.08+branch*.08),
              new THREE.Vector3(side*(.22+branch*.02),leafY+.045,leafZ+.13+branch*.08),
              new THREE.Vector3(side*(.25+branch*.02),leafY+.025,leafZ+.18+branch*.08)
            ]);
            plant.add(new THREE.Mesh(new THREE.TubeGeometry(branchCurve,5,.0045,4,false),veinMat));
          }
        }
        const fruitStem=new THREE.Mesh(new THREE.CylinderGeometry(.018,.024,.12,7),mat("#765239"));
        fruitStem.position.set(0,.76,.1);fruitStem.rotation.z=-.18;plant.add(fruitStem);
        const calyx=new THREE.Group();calyx.position.set(0,.69,.1);
        for(let petal=0;petal<5;petal++){
          const sepal=new THREE.Mesh(new THREE.ConeGeometry(.035,.11,5),mat("#477c3e"));
          const angle=petal*Math.PI*2/5;sepal.position.set(Math.cos(angle)*.055,.015,Math.sin(angle)*.055);
          sepal.rotation.z=Math.cos(angle)*.8;sepal.rotation.x=Math.sin(angle)*.8;calyx.add(sepal);
        }
        plant.add(calyx);
      }
      for(let clod=0;clod<3;clod++){
        const crumb=new THREE.Mesh(new THREE.DodecahedronGeometry(.035+(clod%2)*.012,0),mat("#6f5039"));
        crumb.position.set(Math.sin(clod*2.1)*.13,.075,Math.cos(clod*2.1)*.1);crumb.scale.set(1,.5,.8);plant.add(crumb);
      }
      const mulch=new THREE.Mesh(new THREE.SphereGeometry(.18,8,6),mat("#9a7651"));
      mulch.scale.set(1,.12,.7);mulch.position.y=.08;plant.add(mulch);
    }
    // Sixteen selectable 3D growing beds replace the legacy 2D plot grid.
    const plotTargets:THREE.Group[]=[];
    const plotSoilMat=mat("#765039");
    const plotEdgeMat=mat("#b88b58");
    const cropLeafMat=mat("#4f984b");
    const cropFruitMats=["#e7a34d","#c8a64a","#a8b85b","#cf7655"].map(color=>mat(color));
    for(let index=0;index<16;index++){
      const row=Math.floor(index/4),col=index%4;
      const plot=new THREE.Group();
      plot.position.set(1.3-1.48+col*.98,1.08,-5.3-.86+row*.58);
      plot.userData.plotIndex=index;
      const soilMesh=new THREE.Mesh(new THREE.BoxGeometry(.88,.13,.49),plotSoilMat.clone());
      soilMesh.position.y=.07;soilMesh.receiveShadow=true;soilMesh.castShadow=true;plot.add(soilMesh);
      const edge=new THREE.Mesh(new THREE.BoxGeometry(.94,.055,.55),plotEdgeMat);
      edge.position.y=.025;plot.add(edge);
      const cropVisual=new THREE.Group();cropVisual.position.y=.13;plot.add(cropVisual);
      for(let plantIndex=0;plantIndex<3;plantIndex++){
        const plant=new THREE.Group();plant.position.set((plantIndex-1)*.22,0,(plantIndex%2?-.07:.07));cropVisual.add(plant);
        const stem=new THREE.Mesh(new THREE.CylinderGeometry(.025,.04,.25+(plantIndex%2)*.08,8),cropLeafMat);
        stem.position.y=.15;plant.add(stem);
        for(let side=-1;side<=1;side+=2){
          const leaf=new THREE.Mesh(new THREE.SphereGeometry(.11,12,9),cropLeafMat);
          leaf.scale.set(1.35,.38,.72);leaf.position.set(side*.09,.17,side*.035);leaf.rotation.z=side*.45;plant.add(leaf);
          if(!lowPower){
            const leafVein=new THREE.Mesh(new THREE.CylinderGeometry(.004,.006,.17,5),mat("#b6d17c"));
            leafVein.position.set(side*.105,.19,side*.04);leafVein.rotation.z=side*.45;plant.add(leafVein);
          }
        }
        const fruit=new THREE.Mesh(new THREE.SphereGeometry(.085,14,10),cropFruitMats[(index+plantIndex)%cropFruitMats.length]);
        fruit.position.set(0,.32,.015);fruit.castShadow=true;plant.add(fruit);
        if(!lowPower){
          const stem=new THREE.Mesh(new THREE.CylinderGeometry(.009,.012,.075,6),mat("#765239"));
          stem.position.set(0,.405,.015);stem.rotation.z=-.16;plant.add(stem);
          const crown=new THREE.Group();crown.position.set(0,.37,.015);
          for(let sepal=0;sepal<4;sepal++){
            const blade=new THREE.Mesh(new THREE.ConeGeometry(.018,.055,5),mat("#477c3e"));
            const a=sepal*Math.PI/2;blade.position.set(Math.cos(a)*.025,.005,Math.sin(a)*.025);
            blade.rotation.z=Math.cos(a)*.8;blade.rotation.x=Math.sin(a)*.8;crown.add(blade);
          }
          plant.add(crown);
        }
      }
      cropVisual.visible=!!plotsRef.current[index]?.cropId;
      plot.userData.cropVisual=cropVisual;
      plot.userData.soilMaterial=soilMesh.material;
      plotTargets.push(plot);scene.add(plot);
    }
    plotMeshesRef.current=plotTargets;
    const flowerGroups:THREE.Group[]=[];
    const flowerMat=mat("#f4cf68"), petalMat=mat("#fff0b8"), flowerStemMat=mat("#4d8b4d");
    const flowerCount=lowPower?14:24;
    for(let i=0;i<flowerCount;i++){
      const a=i*2.399, r=4.2+(i%4)*.72, x=Math.cos(a)*r,z=Math.sin(a)*r*.76;
      const flowerGroup=new THREE.Group();flowerGroup.position.set(x,1.03,z);scene.add(flowerGroup);flowerGroups.push(flowerGroup);
      const stem=new THREE.Mesh(new THREE.CylinderGeometry(.025,.035,.42,6),flowerStemMat);stem.position.y=.22;flowerGroup.add(stem);
      const bloomGroup=new THREE.Group();bloomGroup.position.y=.46;flowerGroup.add(bloomGroup);
      const center=new THREE.Mesh(new THREE.SphereGeometry(.105,10,8),flowerMat);center.castShadow=true;bloomGroup.add(center);
      for(let petal=0;petal<5;petal++){
        const angle=petal*Math.PI*2/5;
        const petalMesh=new THREE.Mesh(new THREE.SphereGeometry(.085,9,7),petalMat);
        petalMesh.scale.set(.78,1.12,.62);
        petalMesh.position.set(Math.cos(angle)*.105,Math.sin(angle)*.105,0);
        petalMesh.rotation.z=angle-Math.PI/2;
        bloomGroup.add(petalMesh);
      }
    }
    const cloudMat=new THREE.MeshStandardMaterial({color:"#f7fbf7",roughness:1});
    const clouds:THREE.Group[]=[];
    for(let i=0;i<4;i++){
      const cloud=new THREE.Group();cloud.position.set(-13+i*8,8.5+(i%2)*1.2,-9-i*3);scene.add(cloud);clouds.push(cloud);
      for(let p=0;p<4;p++){const puff=new THREE.Mesh(new THREE.SphereGeometry(.8+(p%2)*.22,12,10),cloudMat);puff.position.set((p-1.5)*.68,(p%2)*.22,0);puff.scale.set(1,.65,.8);cloud.add(puff);}
    }
    const clock=new THREE.Clock();
    const sunsetColor = new THREE.Color("#f5a875");
    let frame=0, disposed=false, animationRunning=true, dragging=false, lastX=0, lastY=0, azimuth=.68, elevation=.58, distance=27;
    // Prefer the authored, original glTF cottage; retain procedural geometry as a resilient fallback.
    const farmhouseLoader = new GLTFLoader();
    farmhouseLoader.load(`${import.meta.env.BASE_URL}assets/novara/novara-farmhouse.glb`, (gltf) => {
      if (disposed) {
        gltf.scene.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.geometry.dispose();
            const list = Array.isArray(node.material) ? node.material : [node.material];
            list.forEach((material) => material.dispose());
          }
        });
        return;
      }
      gltf.scene.name = "NOVARA authored farmhouse GLB";
      gltf.scene.position.set(0, 0, 0);
      gltf.scene.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          node.frustumCulled = true;
        }
      });
      // Keep the authored model under the movable farmhouse root so saved layout,
      // pointer selection and rotation continue to operate on the same world object.
      const proceduralFallback = [...houseGroup.children];
      houseGroup.add(gltf.scene);
      proceduralFallback.forEach((node) => { node.visible = false; });
      renderer.domElement.dataset.novaraFarmhouseAsset = "glb";
    }, undefined, () => {
      // If the asset cannot load, keep the complete procedural cottage visible.
      if (!disposed) houseGroup.visible = true;
    });
    let layoutInteractionStarted=false;
    let cloudSaveQueue:Promise<void>=Promise.resolve();
    const activePointers=new Map<number,{x:number;y:number}>();
    let pinchStart=0,pinchDistance=27;
    let pointerStartX=0,pointerStartY=0;
    const raycaster=new THREE.Raycaster();
    const movableProps:[THREE.Group,string][]=[...windTrees.map((item,index)=>[item,`Tree ${index+1}`] as [THREE.Group,string]),...bushProps.map((item,index)=>[item,`Bush ${index+1}`] as [THREE.Group,string]),...rockProps.map((item,index)=>[item,`Rock ${index+1}`] as [THREE.Group,string]),...flowerGroups.map((item,index)=>[item,`Flower ${index+1}`] as [THREE.Group,string]),[houseGroup,"Farmhouse"],...feedProps.map((item,index)=>[item,`Feed station ${index+1}`] as [THREE.Group,string]),[cropBed,"Crop bed"]];
    const movableTargets=movableProps.map(([group])=>group);
    const placementStorageKey="novara.infinity.preview.placements.v1";
    type SavedPlacement={x:number;z:number;rotationY:number};
    const readSavedPlacements=():Record<string,SavedPlacement>=>{
      try{
        const raw=window.localStorage.getItem(placementStorageKey);
        if(!raw)return {};
        const parsed=JSON.parse(raw) as Record<string,Partial<SavedPlacement>>;
        if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))return {};
        const valid:Record<string,SavedPlacement>={};
        for(const [name,value] of Object.entries(parsed)){
          if(typeof value?.x==="number"&&Number.isFinite(value.x)&&typeof value?.z==="number"&&Number.isFinite(value.z)&&typeof value?.rotationY==="number"&&Number.isFinite(value.rotationY)){
            valid[name]={x:THREE.MathUtils.clamp(value.x,-8.2,8.2),z:THREE.MathUtils.clamp(value.z,-6.2,6.2),rotationY:value.rotationY};
          }
        }
        return valid;
      }catch{return {};}
    };
    const savedPlacements=readSavedPlacements();
    movableProps.forEach(([group,label])=>{
      const saved=savedPlacements[label];
      if(!saved)return;
      group.position.x=saved.x;group.position.z=saved.z;
      group.userData.userRotationY=saved.rotationY;group.rotation.y=saved.rotationY;
    });
    const savePlacements=()=>{
      const snapshot:Record<string,SavedPlacement>={};
      movableProps.forEach(([group,label])=>{
        snapshot[label]={x:group.position.x,z:group.position.z,rotationY:THREE.MathUtils.euclideanModulo(group.userData.userRotationY||0,Math.PI*2)};
      });
      try{
        window.localStorage.setItem(placementStorageKey,JSON.stringify(snapshot));
      }catch{
        setInteractionMessage("Could not save this layout on this device.");
      }
      if(sessionToken){
        const cloudSnapshot=snapshot as FarmWorldLayout;
        cloudSaveQueue=cloudSaveQueue.then(()=>saveFarmingWorldLayout(sessionToken,cloudSnapshot)).then(()=>{
          if(!disposed)setInteractionMessage("Farm layout synced to your Telegram account.");
        }).catch(()=>{
          if(!disposed)setInteractionMessage("Cloud sync unavailable; layout remains saved on this device.");
        });
      }
    };
    savePlacementsRef.current=savePlacements;
    if(sessionToken){
      getFarmingWorldLayout(sessionToken).then(remoteLayout=>{
        if(disposed||layoutInteractionStarted)return;
        if(Object.keys(remoteLayout).length){
          movableProps.forEach(([group,label])=>{
            const saved=remoteLayout[label];
            if(!saved||typeof saved.x!=="number"||typeof saved.z!=="number"||typeof saved.rotationY!=="number")return;
            group.position.x=THREE.MathUtils.clamp(saved.x,-8.2,8.2);
            group.position.z=THREE.MathUtils.clamp(saved.z,-6.2,6.2);
            group.userData.userRotationY=THREE.MathUtils.euclideanModulo(saved.rotationY,Math.PI*2);
            group.rotation.y=group.userData.userRotationY;
          });
          try{window.localStorage.setItem(placementStorageKey,JSON.stringify(remoteLayout));}catch{/* Cloud copy remains authoritative. */}
          setInteractionMessage("Farm layout restored from your Telegram account.");
        }else{
          savePlacements();
        }
      }).catch(()=>{
        if(!disposed)setInteractionMessage("Cloud sync unavailable; using this device's saved layout.");
      });
    }
    const groundPlane=new THREE.Plane(new THREE.Vector3(0,1,0),-1.08);
    const dragPoint=new THREE.Vector3();
    const dragOffset=new THREE.Vector3();
    let movingProp:THREE.Group|null=null;
    const selectedRing=new THREE.Mesh(new THREE.RingGeometry(.72,.88,40),new THREE.MeshBasicMaterial({color:"#ffe08a",side:THREE.DoubleSide,transparent:true,opacity:.9}));
    selectedRing.rotation.x=-Math.PI/2;selectedRing.position.y=1.09;selectedRing.visible=false;scene.add(selectedRing);
    const screenRay=(e:PointerEvent)=>{const rect=renderer.domElement.getBoundingClientRect();const pointer=new THREE.Vector2(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);raycaster.setFromCamera(pointer,camera);};
    const animalTargets=[cow,calf,chicken,sheep,rabbit];
    // First authored Haven resident: Mira. This is a local visual prototype; no server NPC simulation is implied.
    const mira = new THREE.Group();
    mira.name = "NOVARA NPC · mira";
    mira.position.set(HAVEN_NPCS[0].position.x, 1.08, HAVEN_NPCS[0].position.z);
    const miraCoat = new THREE.MeshStandardMaterial({ color: "#527b72", roughness: .9 });
    const miraCloth = new THREE.MeshStandardMaterial({ color: "#d8bd91", roughness: .94 });
    const miraSkin = new THREE.MeshStandardMaterial({ color: "#d9a47e", roughness: .82 });
    const miraHair = new THREE.MeshStandardMaterial({ color: "#49352d", roughness: .96 });
    const miraBody = new THREE.Mesh(new THREE.CapsuleGeometry(.25, .58, 4, 8), miraCoat);
    miraBody.position.y = .83; miraBody.castShadow = true; mira.add(miraBody);
    const miraApron = new THREE.Mesh(new THREE.BoxGeometry(.31, .48, .045), miraCloth);
    miraApron.position.set(0, .78, .245); mira.add(miraApron);
    const miraHead = new THREE.Mesh(new THREE.SphereGeometry(.22, 16, 12), miraSkin);
    miraHead.position.y = 1.42; miraHead.castShadow = true; mira.add(miraHead);
    const miraHairCap = new THREE.Mesh(new THREE.SphereGeometry(.235, 14, 10, 0, Math.PI * 2, 0, Math.PI * .62), miraHair);
    miraHairCap.position.y = 1.51; mira.add(miraHairCap);
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.065, .3, 3, 6), miraSkin);
      arm.position.set(side * .3, .88, .015); arm.rotation.z = side * -.16; mira.add(arm);
    }
    const miraMarker = new THREE.Mesh(new THREE.TorusGeometry(.36, .035, 7, 28), new THREE.MeshBasicMaterial({ color: "#f4d78d", transparent: true, opacity: .9 }));
    miraMarker.position.y = 1.92; mira.add(miraMarker);
    mira.userData.marker = miraMarker;
    scene.add(mira);
    // Tovan is the second authored Haven resident. His commission is narrative-only:
    // client dialogue cannot grant inventory, NOVARA, XP or quest completion.
    const tovan = new THREE.Group();
    tovan.name = "NOVARA NPC · tovan";
    tovan.userData.npcId = "tovan";
    tovan.position.set(4.7, 1.08, -3.7);
    const tovanCoat = new THREE.MeshStandardMaterial({ color: "#76513d", roughness: .94 });
    const tovanApron = new THREE.MeshStandardMaterial({ color: "#3f4647", roughness: .96 });
    const tovanSkin = new THREE.MeshStandardMaterial({ color: "#c98e68", roughness: .86 });
    const tovanHair = new THREE.MeshStandardMaterial({ color: "#3a302b", roughness: .98 });
    const tovanBeard = new THREE.MeshStandardMaterial({ color: "#594239", roughness: .98 });
    const tovanBody = new THREE.Mesh(new THREE.CapsuleGeometry(.28, .62, 4, 8), tovanCoat);
    tovanBody.position.y = .84; tovanBody.castShadow = true; tovan.add(tovanBody);
    const tovanApronMesh = new THREE.Mesh(new THREE.BoxGeometry(.38, .58, .055), tovanApron);
    tovanApronMesh.position.set(0, .78, .26); tovan.add(tovanApronMesh);
    const tovanHead = new THREE.Mesh(new THREE.SphereGeometry(.235, 16, 12), tovanSkin);
    tovanHead.position.y = 1.43; tovanHead.castShadow = true; tovan.add(tovanHead);
    const tovanHairCap = new THREE.Mesh(new THREE.SphereGeometry(.25, 14, 10, 0, Math.PI * 2, 0, Math.PI * .58), tovanHair);
    tovanHairCap.position.y = 1.53; tovan.add(tovanHairCap);
    const beard = new THREE.Mesh(new THREE.SphereGeometry(.19, 14, 10), tovanBeard);
    beard.scale.set(.9, 1.15, .82); beard.position.set(0, 1.27, .12); tovan.add(beard);
    const tovanArms: THREE.Mesh[] = [];
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(.07, .34, 3, 6), tovanSkin);
      arm.position.set(side * .34, .91, .015); arm.rotation.z = side * -.2; tovan.add(arm); tovanArms.push(arm);
    }
    const hammerHandle = new THREE.Mesh(new THREE.CylinderGeometry(.035, .045, .62, 8), mat("#795239"));
    hammerHandle.position.set(.43, 1.12, .23); hammerHandle.rotation.z = -.62; tovan.add(hammerHandle);
    const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(.34, .14, .16), mat("#6b7478", .58));
    hammerHead.position.set(.62, 1.38, .23); hammerHead.rotation.z = -.62; hammerHead.castShadow = true; tovan.add(hammerHead);
    const tovanMarker = new THREE.Mesh(new THREE.TorusGeometry(.36, .035, 7, 28), new THREE.MeshBasicMaterial({ color: "#f0a36c", transparent: true, opacity: .92 }));
    tovanMarker.position.y = 1.94; tovan.add(tovanMarker);
    const anvil = new THREE.Group(); anvil.position.set(5.55, 1.08, -3.65);
    const anvilBase = new THREE.Mesh(new THREE.CylinderGeometry(.28, .34, .28, 8), mat("#55463b"));
    anvilBase.position.y = .14; anvil.add(anvilBase);
    const anvilBody = new THREE.Mesh(new THREE.BoxGeometry(.62, .2, .34), mat("#59656a", .55));
    anvilBody.position.y = .38; anvilBody.castShadow = true; anvil.add(anvilBody);
    const anvilHorn = new THREE.Mesh(new THREE.ConeGeometry(.12, .38, 8), mat("#68767a", .5));
    anvilHorn.rotation.z = -Math.PI / 2; anvilHorn.position.set(.46, .39, 0); anvil.add(anvilHorn);
    const forgeGlow = new THREE.PointLight("#ff8b45", lowPower ? 1.2 : 2.2, 4.5);
    forgeGlow.position.set(5.95, 1.85, -4.7); scene.add(forgeGlow);
    const forge = new THREE.Group(); forge.position.set(5.95, 1.08, -4.7);
    const forgeBase = new THREE.Mesh(new THREE.BoxGeometry(1.05, .72, .82), mat("#655447"));
    forgeBase.position.y = .36; forge.add(forgeBase);
    const forgeOpening = new THREE.Mesh(new THREE.BoxGeometry(.56, .32, .035), new THREE.MeshBasicMaterial({ color: "#ff8a3d" }));
    forgeOpening.position.set(0, .38, .425); forge.add(forgeOpening);
    const forgeChimney = new THREE.Mesh(new THREE.CylinderGeometry(.16, .2, 1.1, 8), mat("#74665a"));
    forgeChimney.position.set(.25, 1.05, -.12); forge.add(forgeChimney);
    scene.add(anvil, forge, tovan);
    const npcTargets = [mira, tovan];
    // Local procedural 3D avatar; appearance is currently saved on this device only.
    const readAvatarLook = () => {
      try { const raw = window.localStorage.getItem("novara.player.avatar.v1"); return raw ? JSON.parse(raw) : undefined; }
      catch { return undefined; }
    };
    let playerAvatar = createNovaraAvatar(readAvatarLook());
    playerAvatar.name = "NOVARA local exploration avatar";
    playerAvatar.position.set(0, 1.04, 5.2); scene.add(playerAvatar);
    const onAvatarUpdated = (event: Event) => {
      const nextLook = (event as CustomEvent).detail;
      const nextAvatar = createNovaraAvatar(nextLook);
      nextAvatar.position.copy(playerAvatar.position);
      nextAvatar.rotation.copy(playerAvatar.rotation);
      nextAvatar.name = "NOVARA local exploration avatar";
      scene.remove(playerAvatar);
      playerAvatar.traverse(object => {
        if (object instanceof THREE.Mesh) {
          object.geometry.dispose();
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          materials.forEach(material => material.dispose());
        }
      });
      playerAvatar = nextAvatar;
      scene.add(playerAvatar);
    };
    window.addEventListener("novara-avatar-updated", onAvatarUpdated);
    const animalFeedUntil=(animal:THREE.Group)=>{animal.userData.feedUntil=clock.getElapsedTime()+4.5;};
    const target=new THREE.Vector3(0,1,0);
    const updateCamera=()=>{camera.position.set(target.x+Math.sin(azimuth)*Math.cos(elevation)*distance,target.y+Math.sin(elevation)*distance,target.z+Math.cos(azimuth)*Math.cos(elevation)*distance);camera.lookAt(target);};
    let previousPlayerTime = 0;
    updateCamera();
    cameraControlsRef.current={
      zoom:(delta)=>{distance=THREE.MathUtils.clamp(distance+delta,8.5,46);updateCamera();},
      reset:()=>{azimuth=.68;elevation=.58;distance=27;target.set(0,1,0);updateCamera();},
      focus:(x,z,nextDistance)=>{target.set(x,1,z);distance=THREE.MathUtils.clamp(nextDistance,8.5,46);updateCamera();}
    };
    const resize=()=>{if(!host)return;const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);};
    const down=(e:PointerEvent)=>{
      layoutInteractionStarted=true;
      activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      renderer.domElement.setPointerCapture(e.pointerId);
      if(activePointers.size===1){dragging=true;lastX=e.clientX;lastY=e.clientY;pointerStartX=e.clientX;pointerStartY=e.clientY;
        screenRay(e);const propHit=raycaster.intersectObjects(movableTargets,true)[0];movingProp=null;
        if(propHit){let root:THREE.Object3D|null=propHit.object;while(root&&!movableTargets.includes(root as THREE.Group))root=root.parent;
          if(root){movingProp=root as THREE.Group;selectedObjectRef.current=movingProp;const entry=movableProps.find(([group])=>group===movingProp);setSelectedPropLabel(entry?.[1]||"Farm object");
            if(raycaster.ray.intersectPlane(groundPlane,dragPoint))dragOffset.set(movingProp.position.x-dragPoint.x,0,movingProp.position.z-dragPoint.z);
            selectedRing.visible=true;selectedRing.position.set(movingProp.position.x,1.09,movingProp.position.z);
          }
        }
      }
      if(activePointers.size===2){
        const pts=[...activePointers.values()];
        pinchStart=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);
        pinchDistance=distance;dragging=false;
      }
    };
    const move=(e:PointerEvent)=>{
      if(!activePointers.has(e.pointerId))return;
      activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(activePointers.size>=2){
        const pts=[...activePointers.values()];
        const span=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);
        if(pinchStart>0)distance=THREE.MathUtils.clamp(pinchDistance*pinchStart/Math.max(1,span),8.5,46);
        updateCamera();return;
      }
      if(!dragging)return;
      if(movingProp){screenRay(e);if(raycaster.ray.intersectPlane(groundPlane,dragPoint)){
        const x=THREE.MathUtils.clamp(dragPoint.x+dragOffset.x,-8.2,8.2),z=THREE.MathUtils.clamp(dragPoint.z+dragOffset.z,-6.2,6.2);
        movingProp.position.x=x;movingProp.position.z=z;selectedRing.position.set(x,1.09,z);
      }return;}
      azimuth-=(e.clientX-lastX)*.006;elevation=Math.max(.18,Math.min(1.15,elevation+(e.clientY-lastY)*.004));lastX=e.clientX;lastY=e.clientY;updateCamera();
    };
    const up=(e:PointerEvent)=>{
      const wasTap=activePointers.size===1&&Math.hypot(e.clientX-pointerStartX,e.clientY-pointerStartY)<7;
      if(wasTap){
        screenRay(e);
        const npcHit=movingProp?null:raycaster.intersectObjects(npcTargets,true)[0];
        if(npcHit){
          let npcRoot:THREE.Object3D|null=npcHit.object;
          while(npcRoot&&!npcTargets.includes(npcRoot as THREE.Group))npcRoot=npcRoot.parent;
          if(npcRoot){
            const npcId = String(npcRoot.userData.npcId || "mira");
            const profile = HAVEN_NPCS.find(item => item.id === npcId);
            const npcPosition = npcRoot as THREE.Group;
            if(profile && isNpcInInteractionRange({x:playerAvatar.position.x,z:playerAvatar.position.z},{x:npcPosition.position.x,z:npcPosition.position.z})){
              setNpcDialogue({npc:profile,response:profile.greeting});
              setInteractionMessage(profile.name+" · "+profile.role);
            }else if(profile){
              setInteractionMessage(profile.name+" is too far away. Move closer to talk.");
              window.setTimeout(()=>setInteractionMessage(""),1500);
            }
          }
        }
        const plotHit=movingProp?null:raycaster.intersectObjects(plotTargets,true)[0];
        if(plotHit){
          let plotRoot:THREE.Object3D|null=plotHit.object;
          while(plotRoot&&!plotTargets.includes(plotRoot as THREE.Group))plotRoot=plotRoot.parent;
          if(plotRoot){const index=Number(plotRoot.userData.plotIndex);onPlotSelectRef.current(index);setInteractionMessage("Garden plot "+(index+1)+" selected.");window.setTimeout(()=>setInteractionMessage(""),1200);}
        }
        const hit=movingProp?null:raycaster.intersectObjects(animalTargets,true)[0];
        if(hit){
          let animal:THREE.Object3D|null=hit.object;
          while(animal&&!animalTargets.includes(animal as THREE.Group))animal=animal.parent;
          if(animal){
            animalFeedUntil(animal as THREE.Group);
            onOpenToolsRef.current();
            setInteractionMessage(animal.userData.animalName+" selected · animal care panel opened.");
            window.setTimeout(()=>setInteractionMessage(""),1900);
          }
        }
      }
      if(movingProp)savePlacements();
      activePointers.delete(e.pointerId);movingProp=null;if(activePointers.size<2)pinchStart=0;dragging=activePointers.size===1;if(dragging){const p=[...activePointers.values()][0];lastX=p.x;lastY=p.y;}
    };
    const wheel=(e:WheelEvent)=>{distance=Math.max(8.5,Math.min(46,distance+e.deltaY*.018));updateCamera();};
    const keydown=(e:KeyboardEvent)=>{
      const movementKey = e.key.toLowerCase();
      if (["w", "a", "s", "d"].includes(movementKey)) { e.preventDefault(); movementKeysRef.current.add(movementKey); return; }
      if(e.key==="ArrowLeft"){e.preventDefault();azimuth-=.08;updateCamera();}
      else if(e.key==="ArrowRight"){e.preventDefault();azimuth+=.08;updateCamera();}
      else if(e.key==="ArrowUp"){e.preventDefault();elevation=Math.min(1.15,elevation+.05);updateCamera();}
      else if(e.key==="ArrowDown"){e.preventDefault();elevation=Math.max(.18,elevation-.05);updateCamera();}
      else if(e.key==="+"||e.key==="="){e.preventDefault();distance=THREE.MathUtils.clamp(distance-1.5,8.5,46);updateCamera();}
      else if(e.key==="-"){e.preventDefault();distance=THREE.MathUtils.clamp(distance+1.5,8.5,46);updateCamera();}
      else if(e.key==="Home"){e.preventDefault();azimuth=.68;elevation=.58;distance=27;target.set(0,1,0);updateCamera();}
      else if(e.key==="Enter"||e.key===" "){e.preventDefault();onOpenToolsRef.current();setInteractionMessage("Farm management opened.");}
    };
    const keyup=(e:KeyboardEvent)=>{movementKeysRef.current.delete(e.key.toLowerCase());};
    const clearMovement=()=>movementKeysRef.current.clear();
    renderer.domElement.addEventListener("keydown",keydown);
    renderer.domElement.addEventListener("keyup",keyup);
    window.addEventListener("blur",clearMovement);
    renderer.domElement.addEventListener("pointerdown",down);renderer.domElement.addEventListener("pointermove",move);renderer.domElement.addEventListener("pointerup",up);renderer.domElement.addEventListener("pointercancel",up);renderer.domElement.addEventListener("wheel",wheel,{passive:true});
    const observer=new ResizeObserver(resize);observer.observe(host);resize();
    let lastRenderAt=0;
    const animate=(now=0)=>{if(disposed||document.hidden){animationRunning=false;return;}animationRunning=true;frame=requestAnimationFrame(animate);
      // Cap low-power devices at 30 rendered frames per second to protect touch responsiveness and battery.
      if(lowPower&&now-lastRenderAt<1000/30)return;
      lastRenderAt=now;
      const t=prefersReducedMotion?0:clock.getElapsedTime();
      const playerDelta = Math.min(Math.max(t - previousPlayerTime, 0), .05);
      previousPlayerTime = t;
      const move = stepPlayerMovement(
        { x: playerAvatar.position.x, z: playerAvatar.position.z, yaw: playerAvatar.rotation.y },
        { forward: movementKeysRef.current.has("w"), backward: movementKeysRef.current.has("s"), left: movementKeysRef.current.has("a"), right: movementKeysRef.current.has("d") },
        playerDelta, azimuth,
      );
      playerAvatar.position.x = move.x; playerAvatar.position.z = move.z;
      if (move.moving) playerAvatar.rotation.y = move.yaw;
      target.x = move.x; target.z = move.z; updateCamera();
      const miraSchedule = getNpcSchedule("mira",t);
      const miraStep = stepNpcTowards({x:mira.position.x,z:mira.position.z},miraSchedule,playerDelta);
      mira.position.x = miraStep.x; mira.position.z = miraStep.z;
      mira.position.y = 1.08 + Math.sin(t * .9) * .018;
      if(miraStep.moving) mira.rotation.y = Math.atan2(miraSchedule.x-mira.position.x,miraSchedule.z-mira.position.z);
      miraHead.rotation.z = Math.sin(t * .55) * .025;
      miraMarker.rotation.y = t * .35;
      const tovanSchedule = getNpcSchedule("tovan",t);
      const tovanStep = stepNpcTowards({x:tovan.position.x,z:tovan.position.z},tovanSchedule,playerDelta,.58);
      tovan.position.x = tovanStep.x; tovan.position.z = tovanStep.z;
      tovan.position.y = 1.08 + Math.sin(t * .82 + .6) * .014;
      if(tovanStep.moving) tovan.rotation.y = Math.atan2(tovanSchedule.x-tovan.position.x,tovanSchedule.z-tovan.position.z);
      tovanHead.rotation.z = Math.sin(t * .42) * .018;
      tovanArms[0].rotation.z = -.2 + Math.sin(t * 2.4) * .16;
      hammerHandle.rotation.z = -.62 + Math.sin(t * 2.4) * .12;
      hammerHead.rotation.z = -.62 + Math.sin(t * 2.4) * .12;
      tovanMarker.rotation.y = -t * .3;
      forgeGlow.intensity = (lowPower ? 1.2 : 2.2) + Math.sin(t * 5.5) * .25;
      // A slow, visual-only 3-minute day/night cycle; it never changes crop or reward rules.
      const cycle=(t/180)%1, daylight=Math.max(0,Math.sin(cycle*Math.PI*2-Math.PI/2));
      const sunHeight=Math.sin(cycle*Math.PI*2-Math.PI/2);
      sun.position.set(Math.cos(cycle*Math.PI*2)*18,Math.max(-3,sunHeight*24),Math.sin(cycle*Math.PI*2)*14);
      sun.intensity=.18+daylight*2.95;
      sun.color.set("#fff0cf").lerp(sunsetColor,Math.max(0,1-daylight)*.52);
      hemi.intensity=.62+daylight*1.48;
      fillLight.intensity=(lowPower?.18:.28)+daylight*(lowPower?.16:.22);
      skyColor.copy(nightSky).lerp(daySky,Math.min(1,Math.max(0,(daylight-.04)/.72)));
      fogColor.copy(nightFog).lerp(dayFog,Math.min(1,Math.max(0,(daylight-.04)/.72)));
      scene.background=skyColor; (scene.fog as THREE.Fog).color.copy(fogColor);
      const night=1-Math.min(1,Math.max(0,(daylight-.02)/.42));
      moon.position.set(-Math.cos(cycle*Math.PI*2)*24,Math.max(2,Math.sin(cycle*Math.PI*2)*22),-Math.sin(cycle*Math.PI*2)*18);
      moon.visible=night>.12; stars.material.opacity=night*.92;
      oceanMat.color.setHSL(.53,.42,.5+Math.sin(t*.35)*.025);
      waterRipples.forEach(({mesh,phase,material})=>{
        const pulse=(t*.22+phase)%1;
        const size=.72+pulse*1.35;
        mesh.scale.set(size,size,size);
        material.opacity=(1-pulse)*.2;
      });
      foamFragments.forEach(({mesh,phase,material})=>{
        const shimmer=.5+.5*Math.sin(t*1.15+phase*Math.PI*2);
        material.opacity=.24+shimmer*.28;
        mesh.position.y=-.855+Math.sin(t*.8+phase*6.28)*.012;
      });
      const positions=oceanGeometry.attributes.position;
      for(let i=0;i<positions.count;i++){const x=oceanBase[i*3],y=oceanBase[i*3+1];positions.setZ(i,Math.sin(x*.105+t*.72)*.075+Math.cos(y*.12+t*.58)*.055);}
      positions.needsUpdate=true;oceanGeometry.computeVertexNormals();
      cow.position.y=1.08+Math.sin(t*2)*.035;calf.position.y=1.08+Math.sin(t*2.6+1.2)*.025;
      // Sheep idle/graze cycle: gentle body bob, alternating hoof sway and curious head movement.
      sheep.position.x=5.2+Math.sin(t*.29+.7)*.16;sheep.position.z=1.45+Math.cos(t*.25+.7)*.12;
      sheep.position.y=1.08+Math.sin(t*1.8+.6)*.028;
      sheep.rotation.y=Math.sin(t*.38+.8)*.1;
      (sheep.userData.legs as THREE.Mesh[]).forEach((leg,index)=>{leg.rotation.x=Math.sin(t*2.5+index*Math.PI)*.1;});
      (sheep.userData.head as THREE.Mesh).rotation.z=Math.sin(t*.72+.4)*.045+Math.max(0,Math.sin(t*.36))* .075;
      (sheep.userData.ears as THREE.Mesh[]).forEach((ear,index)=>{ear.rotation.z=Math.sin(t*1.35+index*Math.PI)*.08;});
      const sheepBlink=(Math.sin(t*.37+2.1)>.997)? .12:1;
      (sheep.userData.eyes as THREE.Mesh[]).forEach(eye=>{eye.scale.y=sheepBlink;});
      const rabbitBlink=(Math.sin(t*.31+1.2)>.997)? .12:1;
      rabbitEyes.forEach(eye=>{eye.scale.y=rabbitBlink;});
      const chickenBlink=(Math.sin(t*.43+2.8)>.997)? .12:1;
      chickEyes.forEach(eye=>{eye.scale.y=chickenBlink;});
      calf.rotation.y=-.35+Math.sin(t*.7)*.12;
      // Lightweight procedural idle motion: alternating leg sway, curious head dips and tail flicks.
      chicken.position.x=-4.2+Math.sin(t*.42)*.24;chicken.position.z=2.8+Math.cos(t*.36)*.18;
      chicken.rotation.y=Math.sin(t*.55)*.16;
      const chickenFeeding=t<(chicken.userData.feedUntil||0);
      if(chickenFeeding){chicken.rotation.y+=Math.sin(t*9)*.12;}
      chicken.position.y=1.08+Math.abs(Math.sin(t*2.1))*.035+(chickenFeeding?Math.abs(Math.sin(t*8))*.045:0);
      (chicken.userData.legs as THREE.Mesh[]).forEach((leg,index)=>{leg.rotation.x=Math.sin(t*3.2+index*Math.PI)*.18;});
      (chicken.userData.wings as THREE.Mesh[]).forEach((wing,index)=>{wing.rotation.x=Math.sin(t*2.1+index)*.12;});
       (chicken.userData.tailFeathers as THREE.Group).rotation.z=Math.sin(t*1.35+.6)*.12;
      rabbit.position.x=-1.4+Math.sin(t*.31+1)*.2;rabbit.position.z=4.5+Math.cos(t*.28)*.16;
      const rabbitFeeding=t<(rabbit.userData.feedUntil||0);
      rabbit.position.y=1.08+Math.max(0,Math.sin(t*1.45+1))*.07+(rabbitFeeding?Math.abs(Math.sin(t*8))*.08:0);
      rabbit.rotation.y=Math.sin(t*.4+1)*.12+(rabbitFeeding?Math.sin(t*7)*.1:0);
      (rabbit.userData.ears as THREE.Group[]).forEach((ear,index)=>{ear.rotation.z=Math.sin(t*1.5+index)*.09;});
      (rabbit.userData.head as THREE.Mesh).rotation.z=Math.sin(t*.8)*.035;
       (rabbit.userData.tail as THREE.Mesh).scale.setScalar(.92+Math.max(0,Math.sin(t*2.2))*.14);
       (rabbit.userData.tail as THREE.Mesh).rotation.z=Math.sin(t*1.7)*.16;
      for(const [animal,phase,speed] of [[cow,0,1.65],[calf,1.1,2.05]] as [THREE.Group,number,number][]){
        const legs=animal.userData.legs as THREE.Mesh[];
        legs.forEach((leg,index)=>{leg.rotation.x=Math.sin(t*speed+phase+index*Math.PI)*.12;});
        const head=animal.userData.head as THREE.Mesh;
        const grazing=Math.max(0,Math.sin(t*.42+phase*.7));
        const feeding=t<(animal.userData.feedUntil||0);
        head.rotation.z=Math.sin(t*.9+phase)*.045+grazing*.12+(feeding?Math.abs(Math.sin(t*7+phase))*.18:0);
        head.rotation.x=Math.sin(t*.52+phase)*.025+grazing*.08+(feeding?Math.abs(Math.sin(t*7+phase))*.16:0);
        const tail=animal.userData.tail as THREE.Mesh;
        tail.rotation.x=Math.sin(t*2.3+phase)*.24;
        tail.rotation.z=-.38+Math.sin(t*1.4+phase)*.18;
        (animal.userData.ears as THREE.Mesh[]).forEach((ear,index)=>{ear.rotation.x=(index===0?-1:1)*.18+Math.sin(t*1.7+phase+index)*.09;});
        const blink=Math.sin(t*.29+phase+1.7)>.997?.12:1;
        (animal.userData.eyes as THREE.Mesh[]).forEach(eye=>{eye.scale.y=blink;});
      }
      windTrees.forEach((tree,i)=>{tree.rotation.z=Math.sin(t*.65+i*1.7)*.018;});
      clouds.forEach((cloud,i)=>{cloud.position.x=-13+i*8+((t*(.12+i*.012))%30);if(cloud.position.x>18)cloud.position.x=-16;});
      feedProps.forEach((station,i)=>{station.rotation.y=(station.userData.userRotationY||0)+Math.sin(t*.55+i)*.012;});
      cropBed.rotation.z=Math.sin(t*.9)*.006;
      cropPlants.forEach((plant,i)=>{plant.rotation.z=Math.sin(t*1.25+i*.72)*.035;plant.rotation.x=Math.cos(t*1.05+i*.61)*.018;});
      flowerGroups.forEach((flower,i)=>{flower.rotation.z=Math.sin(t*1.1+i*.83)*.055;flower.rotation.x=Math.cos(t*.9+i*.67)*.025;});
      renderer.render(scene,camera);};
    const onVisibilityChange=()=>{
      if(document.hidden){cancelAnimationFrame(frame);animationRunning=false;return;}
      clock.start();
      if(!animationRunning&&!disposed){animationRunning=true;frame=requestAnimationFrame(animate);}
    };
    const onContextLost=(event:Event)=>{
      event.preventDefault();cancelAnimationFrame(frame);animationRunning=false;
      setError("3D graphics paused after a browser graphics reset. Trying to restore the world…");
    };
    const onContextRestored=()=>{
      setError("");
      if(!document.hidden&&!disposed){clock.start();animationRunning=true;frame=requestAnimationFrame(animate);}
    };
    document.addEventListener("visibilitychange",onVisibilityChange);
    renderer.domElement.addEventListener("webglcontextlost",onContextLost);
    renderer.domElement.addEventListener("webglcontextrestored",onContextRestored);
    animate();
    return ()=>{disposed=true;window.removeEventListener("novara-avatar-updated",onAvatarUpdated);disposeLandmarks?.();disposeLandmarks=null;cameraControlsRef.current=null;plotMeshesRef.current=[];animalModelsRef.current=[];savePlacementsRef.current=null;cancelAnimationFrame(frame);document.removeEventListener("visibilitychange",onVisibilityChange);renderer.domElement.removeEventListener("webglcontextlost",onContextLost);renderer.domElement.removeEventListener("webglcontextrestored",onContextRestored);observer.disconnect();renderer.domElement.removeEventListener("keydown",keydown);renderer.domElement.removeEventListener("keyup",keyup);window.removeEventListener("blur",clearMovement);movementKeysRef.current.clear();renderer.domElement.removeEventListener("pointerdown",down);renderer.domElement.removeEventListener("pointermove",move);renderer.domElement.removeEventListener("pointerup",up);renderer.domElement.removeEventListener("pointercancel",up);renderer.domElement.removeEventListener("wheel",wheel);activePointers.clear();const disposedTextures=new Set<THREE.Texture>();scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();const materials=Array.isArray(o.material)?o.material:[o.material];materials.forEach(m=>{const textured=m as THREE.MeshStandardMaterial;for(const texture of [textured.map,textured.bumpMap,textured.normalMap,textured.roughnessMap,textured.metalnessMap,textured.aoMap])if(texture&&!disposedTextures.has(texture)){disposedTextures.add(texture);texture.dispose();}m.dispose();});}});renderer.dispose();renderer.domElement.remove();};
  },[]);
  useEffect(()=>{
    const records=animals?.animals||[];
    animalModelsRef.current.forEach(({group,type,baby})=>{
      group.visible=records.some(record=>record.type===type&&(baby?!record.mature:record.mature));
    });
  },[animals]);
  useEffect(()=>{
    plotMeshesRef.current.forEach((plot,index)=>{
      const state=plots[index];
      const cropVisual=plot.userData.cropVisual as THREE.Group|undefined;
      if(cropVisual)cropVisual.visible=!!state?.cropId;
      const soil=plot.userData.soilMaterial as THREE.MeshStandardMaterial|undefined;
      if(soil){
        const selected=index===selectedPlot;
        soil.emissive.set(selected?"#463017":state?.watered?"#163c54":"#000000");
        soil.emissiveIntensity=selected?0.22:state?.watered?0.12:0;
      }
    });
  },[plots,selectedPlot]);
  return <div className="infinity-preview infinity-preview--primary" role="region" aria-label="NOVARA interactive 3D farm world">
    <div className="infinity-preview__canvas" ref={hostRef}/>
    <span className="sr-only" id="farm-keyboard-help">Use W A S D or the on-screen direction pad to move your local explorer, drag to orbit, pinch or wheel to zoom, use arrow keys to orbit and adjust the camera, plus and minus to zoom, Home to reset, Enter or Space to open farm management, tap Mira or Tovan when nearby to talk, or tap a plot to select it.</span>
    <div className="infinity-preview__top"><div><b>NOVARA · 3D FARM WORLD</b><small>Move with W A S D or direction pad · Drag to orbit · Pinch to zoom · Approach Mira or Tovan and tap to talk · Tap plots and animals to interact</small></div><button type="button" onClick={()=>setAvatarCreatorOpen(true)} style={{border:"1px solid rgba(255,255,255,.55)",borderRadius:9,padding:"8px 11px",background:"#345b4b",color:"#fff",fontWeight:700}}>Create Character</button></div>
    <div style={{position:"absolute",left:14,bottom:112,zIndex:5,display:"grid",gridTemplateColumns:"repeat(3,42px)",gridTemplateRows:"repeat(2,42px)",gap:5,touchAction:"none"}} role="group" aria-label="Explorer movement controls">
      <span />
      <button type="button" aria-label="Move forward" onPointerDown={e=>{e.preventDefault();movementKeysRef.current.add("w");}} onPointerUp={()=>movementKeysRef.current.delete("w")} onPointerCancel={()=>movementKeysRef.current.delete("w")} onPointerLeave={()=>movementKeysRef.current.delete("w")} style={{borderRadius:10,background:"rgba(25,49,42,.82)",color:"#fff",border:"1px solid rgba(255,255,255,.45)",fontSize:20}}>↑</button>
      <span />
      <button type="button" aria-label="Move left" onPointerDown={e=>{e.preventDefault();movementKeysRef.current.add("a");}} onPointerUp={()=>movementKeysRef.current.delete("a")} onPointerCancel={()=>movementKeysRef.current.delete("a")} onPointerLeave={()=>movementKeysRef.current.delete("a")} style={{borderRadius:10,background:"rgba(25,49,42,.82)",color:"#fff",border:"1px solid rgba(255,255,255,.45)",fontSize:20}}>←</button>
      <button type="button" aria-label="Move backward" onPointerDown={e=>{e.preventDefault();movementKeysRef.current.add("s");}} onPointerUp={()=>movementKeysRef.current.delete("s")} onPointerCancel={()=>movementKeysRef.current.delete("s")} onPointerLeave={()=>movementKeysRef.current.delete("s")} style={{borderRadius:10,background:"rgba(25,49,42,.82)",color:"#fff",border:"1px solid rgba(255,255,255,.45)",fontSize:20}}>↓</button>
      <button type="button" aria-label="Move right" onPointerDown={e=>{e.preventDefault();movementKeysRef.current.add("d");}} onPointerUp={()=>movementKeysRef.current.delete("d")} onPointerCancel={()=>movementKeysRef.current.delete("d")} onPointerLeave={()=>movementKeysRef.current.delete("d")} style={{borderRadius:10,background:"rgba(25,49,42,.82)",color:"#fff",border:"1px solid rgba(255,255,255,.45)",fontSize:20}}>→</button>
    </div>
    <div className="infinity-preview__controls" role="group" aria-label="3D world camera controls"><button type="button" aria-label="Zoom out" onClick={()=>cameraControlsRef.current?.zoom(2)}>−</button><button type="button" aria-label="Reset camera" onClick={()=>cameraControlsRef.current?.reset()}>Fit</button><button type="button" aria-label="Zoom in" onClick={()=>cameraControlsRef.current?.zoom(-2)}>+</button><button type="button" onClick={()=>cameraControlsRef.current?.focus(1.3,-5.3,22)}>Garden</button><button type="button" onClick={()=>cameraControlsRef.current?.focus(2.7,2.3,21)}>Animals</button><button type="button" onClick={()=>cameraControlsRef.current?.focus(-2.4,-2.1,20)}>Home</button></div>
    <div className="infinity-preview__label" style={{top:"auto",bottom:"58px",display:"flex",alignItems:"center",gap:"8px"}}><span>{selectedPropLabel||"Select a garden plot, tree, animal, farmhouse or decoration"}</span><button type="button" disabled={!selectedPropLabel} onClick={()=>{if(selectedObjectRef.current){const object=selectedObjectRef.current;object.userData.userRotationY=(object.userData.userRotationY||0)+Math.PI/4;object.rotation.y=object.userData.userRotationY;savePlacementsRef.current?.();}}} style={{border:"1px solid rgba(255,255,255,.5)",borderRadius:"8px",padding:"7px 10px",background:"#344d35",color:"#fff",opacity:selectedPropLabel?1:.5}}>Rotate 45°</button></div>
    {avatarCreatorOpen&&<CameraAvatarCreator onClose={()=>setAvatarCreatorOpen(false)} sessionToken={sessionToken}/>}
    {error&&<div className="infinity-preview__error" role="alert">{error}</div>}
    {interactionMessage&&<div className="infinity-preview__label" role="status">{interactionMessage}</div>}
    {npcDialogue&&<section role="dialog" aria-modal="false" aria-label={"Talk to "+npcDialogue.npc.name} style={{position:"absolute",left:"50%",bottom:150,transform:"translateX(-50%)",zIndex:8,width:"min(440px,calc(100% - 28px))",padding:16,borderRadius:16,background:"rgba(28,39,34,.96)",border:"1px solid rgba(255,255,255,.28)",color:"#fff",boxShadow:"0 12px 36px rgba(0,0,0,.35)"}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}><div><b>{npcDialogue.npc.name}</b><div style={{fontSize:12,opacity:.78}}>{npcDialogue.npc.role} · Haven Island</div><div style={{fontSize:12,marginTop:5,color:"#f0d49b"}}>{npcDialogue.npc.storyArc.title}</div></div><button type="button" aria-label="Close conversation" onClick={()=>setNpcDialogue(null)} style={{border:0,borderRadius:8,padding:"6px 10px",background:"#52665a",color:"#fff"}}>✕</button></div>
      <p style={{fontSize:14,lineHeight:1.5,margin:"12px 0"}}>{npcDialogue.response}</p>
      <p style={{fontSize:12,lineHeight:1.45,margin:"0 0 10px",opacity:.78}}>{npcDialogue.npc.storyArc.summary}</p>
      <div style={{display:"flex",flexWrap:"wrap",gap:8}}>{npcDialogue.npc.topics.map((topic,index)=><button key={topic.label} type="button" onClick={()=>setNpcDialogue(current=>current?{...current,response:getNpcTopic(current.npc,index)}:null)} style={{border:"1px solid rgba(255,255,255,.35)",borderRadius:9,padding:"8px 10px",background:"#3c6255",color:"#fff",fontSize:12}}>{topic.label}</button>)}</div>
    </section>}
    <div className="infinity-preview__label">Local explorer prototype · movement is not yet synced to other players · {sessionToken ? "Farm layout syncs to your Telegram account" : "Preview mode · layout saves on this device"}</div>
  </div>;
}
