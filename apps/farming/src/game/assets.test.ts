import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

const publicRoot = resolve(process.cwd(), "public");
const sceneSource = readFileSync(resolve(process.cwd(), "src/game/FarmScene.ts"), "utf8");
const appSource = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
const previewSource = readFileSync(resolve(process.cwd(), "src/InfinityWorldPreview.tsx"), "utf8");
const landmarksSource = readFileSync(resolve(process.cwd(), "src/game/NovaraLandmarks3D.ts"), "utf8");
const npcDeliverySource = readFileSync(resolve(process.cwd(), "src/NpcDeliveryBoard.tsx"), "utf8");
const fruitPatchSource = readFileSync(resolve(process.cwd(), "src/FruitPatch.tsx"), "utf8");
const cssSource = readFileSync(resolve(process.cwd(), "src/styles.css"), "utf8");
const iconSource = readFileSync(resolve(process.cwd(), "src/FarmIcon.tsx"), "utf8");
const cropCatalogueSource = readFileSync(resolve(process.cwd(), "src/game/crops.ts"), "utf8");
const fishCatalogueSource = readFileSync(resolve(process.cwd(), "src/fishCatalog.ts"), "utf8");
const animalYardSource = readFileSync(resolve(process.cwd(), "src/AnimalYard.tsx"), "utf8");
const kitchenSource = readFileSync(resolve(process.cwd(), "src/CookingKitchen.tsx"), "utf8");
const fishingSource = readFileSync(resolve(process.cwd(), "src/FishingPractice.tsx"), "utf8");

const workshopSource = readFileSync(resolve(process.cwd(), "src/GatheringWorkshop.tsx"), "utf8");
const skillTreeSource = readFileSync(resolve(process.cwd(), "src/SkillTree.tsx"), "utf8");

const smokeSource = readFileSync(resolve(process.cwd(), "scripts/browser-smoke.mjs"), "utf8");
const assetUrls = [...sceneSource.matchAll(/this\.load\.image\([^,]+,\s*["']([^"']+)["']\)/g)]
  .map((match) => match[1]);

function assetPath(url: string): string {
  return resolve(publicRoot, url.replace(/^\/farming\//, ""));
}

describe("NOVARA Farming visual assets", () => {
  it("ships an original glTF 2.0 farmhouse and loads it with a movable procedural fallback", () => {
    const file = resolve(publicRoot, "assets/novara/novara-farmhouse.glb");
    expect(existsSync(file), "Missing original NOVARA farmhouse GLB").toBe(true);
    const bytes = readFileSync(file);
    expect(bytes.readUInt32LE(0)).toBe(0x46546c67);
    expect(bytes.readUInt32LE(4)).toBe(2);
    expect(bytes.readUInt32LE(8)).toBe(bytes.length);
    const jsonLength = bytes.readUInt32LE(12);
    const gltf = JSON.parse(bytes.subarray(20, 20 + jsonLength).toString("utf8"));
    expect(gltf.asset.version).toBe("2.0");
    expect(gltf.meshes.length).toBeGreaterThanOrEqual(6);
    expect(gltf.materials.length).toBeGreaterThanOrEqual(6);
    expect(gltf.accessors.some((accessor: { type: string }) => accessor.type === "VEC3")).toBe(true);
    expect(previewSource).toContain('import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js"');
    expect(previewSource).toContain("assets/novara/novara-farmhouse.glb");
    expect(previewSource).toContain("houseGroup.add(gltf.scene)");
    expect(previewSource).toContain("proceduralFallback.forEach");
    expect(previewSource).toContain('renderer.domElement.dataset.novaraFarmhouseAsset = "glb"');
    expect(smokeSource).toContain('dataset.novaraFarmhouseAsset === "glb"');
  });

  it("keeps the legacy Phaser and Rex runtimes out of the primary 3D startup bundle", () => {
    expect(appSource).toContain('if (infinityPreviewOpen) { setGame(null); setFarmSceneReady(false); return; }');
    expect(appSource).toContain('import("phaser")');
    expect(appSource).toContain('import("phaser3-rex-plugins/templates/ui/ui-plugin.js")');
    expect(appSource).toContain('import("./game/FarmScene")');
    expect(appSource).not.toMatch(/^import\\s+(?:Phaser|\\{[^}]*\\})\\s+from\\s+["']phaser["']/m);
    expect(appSource).not.toContain('from "phaser3-rex-plugins/templates/ui/ui-plugin.js"');
  });

  it("ships the original NOVARA glasshouse, orchard tree and market stall art", () => {
    for (const asset of ["glasshouse.svg", "orchard-tree.svg", "orchard-stall.svg"]) {
      const file = resolve(publicRoot, "assets/novara-pixel/" + asset);
      expect(existsSync(file), "Missing original NOVARA art: " + asset).toBe(true);
      expect(readFileSync(file, "utf8")).toMatch(/<svg\b/);
    }
    expect(sceneSource).toContain('"novara-glasshouse"');
    expect(sceneSource).toContain('"novara-orchard-tree"');
    expect(sceneSource).toContain('"novara-orchard-stall"');
    expect(sceneSource).toContain("private addExplorationWorld()");
    expect(sceneSource).toContain("public focusWorldLocation(x:number,y:number,zoom=1.05)");
    expect(sceneSource).toContain("camera.width>760?1.8:1");
    expect(appSource).toContain('className={treePlacementMode?"world-place-controls world-placement-controls":"world-place-controls"}');
    expect(appSource).toContain("focusWorldLocation(790,290,1.0)");
    expect(appSource).toContain("focusWorldLocation(860,680,0.9)");
    expect(appSource).toContain("focusWorldLocation(1000,400,0.9)");
    expect(sceneSource).toContain("Phaser.Math.Clamp(x,28,1092),targetY=Phaser.Math.Clamp(y,28,924)");
    expect(sceneSource).toContain('this.openBuildingInterior("glasshouse")');
    expect(sceneSource).toContain('this.openBuildingInterior("market")');
    expect(sceneSource).toContain("this.moveFarmerTo(790,350)");
    expect(sceneSource).toContain("this.moveFarmerTo(1000,500)");
  });

  it("offers in-world outer-tree arrangement, rotation and device-local layout persistence", () => {
    expect(appSource).toContain('world-placement-controls');
    expect(appSource).toContain('Saved on this device');
    expect(appSource).toContain('onClick={rotateTreePlacement}');
    expect(sceneSource).toContain('keydown-R');
    expect(sceneSource).toContain('window.localStorage.setItem(this.edgeTreeLayoutKey');
    expect(sceneSource).toContain('parseSavedLayout(window.localStorage.getItem(this.edgeTreeLayoutKey))');
    expect(sceneSource).toContain('this.finishMovingEdgeTree(false)');
    expect(sceneSource).toContain('id:`orchard-tree-${index}`');
    expect(sceneSource).toContain('id:"garden-mushroom"');
    expect(sceneSource).toContain('id:"garden-lamp"');
    expect(sceneSource).toContain('redrawable:true');
    expect(sceneSource).toContain('this.movableEdgeTrees=this.movableEdgeTrees.filter(entry=>!entry.redrawable)');

    expect(sceneSource).toContain('entry.seasonDecor=treeDecor');
    expect(sceneSource).toContain('entry.shadow?.setPosition(saved.x+(entry.shadowOffsetX||0),saved.y+(entry.shadowOffsetY||0))');
    expect(sceneSource).toContain('const invalidSavedIndex=invalid.findIndex');
    expect(sceneSource).toContain('[1100,835,"novara-pixel-willow",1.08,false]');
    expect(appSource).toContain('Drag an orchard tree or garden decoration to move it.');
    expect(cssSource).toContain('.world-placement-controls');
  });

  it("provides 3D camera focus presets and opens the existing farm management panels", () => {
    expect(previewSource).toContain("cameraControlsRef.current={");
    expect(previewSource).toContain("focus:(x,z,nextDistance)=>");
    expect(previewSource).toContain("onOpenToolsRef.current();");
    expect(previewSource).toContain("focus(1.3,-5.3,22)");
    expect(previewSource).toContain("focus(2.7,2.3,21)");
    expect(smokeSource).toContain("-tools.png");
  });

  it("loads detailed 3D landmarks as a separate async chunk and disposes late-loaded geometry", () => {
    expect(previewSource).toContain('void import("./game/NovaraLandmarks3D")');
    expect(previewSource).toContain("if(disposed)return;");
    expect(previewSource).toContain("disposeLandmarks?.()");
    expect(previewSource).toContain("landmarks.dispose");
  });

  it("builds original detailed 3D landmarks for the island", () => {
    const landmarksSource = readFileSync(resolve(process.cwd(), "src/game/NovaraLandmarks3D.ts"), "utf8");
    expect(previewSource).toContain("addNovaraLandmarks(scene,lowPower)");
    expect(landmarksSource).toContain("Glasshouse");
    expect(landmarksSource).toContain("Timber barn");
    expect(landmarksSource).toContain("Open-air market stall");
    expect(landmarksSource).toContain("MeshPhysicalMaterial");
    expect(landmarksSource).toContain("transmission: 0.18");
    expect(previewSource).toContain("Bark ridges and angled limbs");
    expect(previewSource).toContain("interiorShelf");
    expect(previewSource).toContain("interiorLamp");
    expect(previewSource).toContain("Sheep idle/graze cycle");
    expect(previewSource).toContain("sheep.userData.legs");
    expect(previewSource).toContain("sheep.userData.ears");
    expect(previewSource).toContain("rabbitBlink");
    expect(previewSource).toContain("chickenBlink");
    expect(previewSource).toContain("clearcoat:.9");
    expect(previewSource).toContain("fruitColors");
    expect(landmarksSource).toContain("Recessed, warmly lit barn interior");
    expect(landmarksSource).toContain("stacked hay bales");
    expect(landmarksSource).toContain("barnLamp");
    expect(landmarksSource).toContain("dispose: () =>");
  });

  it("loads the LDtk map from the configured Farming base path", () => {
    expect(sceneSource).toContain('`${import.meta.env.BASE_URL}assets/maps/meadowbrook.ldtk.json`');
    expect(existsSync(resolve(publicRoot, "assets/maps/meadowbrook.ldtk.json"))).toBe(true);
  });

  it("ships every image referenced by the Phaser preload list", () => {
    expect(assetUrls.length).toBeGreaterThan(0);
    for (const url of assetUrls) {
      expect(url.startsWith("/farming/"), "Unexpected asset URL: " + url).toBe(true);
      const relativePath = url.replace(/^\/farming\//, "");
      expect(existsSync(assetPath(url)), "Missing public asset: " + relativePath).toBe(true);
    }
  });

  it("contains decodable image headers for every preloaded asset", () => {
    for (const url of assetUrls) {
      const file = assetPath(url);
      const bytes = readFileSync(file);
      if (url.endsWith(".png")) {
        expect(bytes.subarray(0, 8).toString("hex"), url).toBe("89504e470d0a1a0a");
        expect(bytes.readUInt32BE(16), url + " width").toBeGreaterThan(0);
        expect(bytes.readUInt32BE(20), url + " height").toBeGreaterThan(0);
      } else if (url.endsWith(".svg")) {
        const svg = bytes.toString("utf8");
        expect(svg, url).toMatch(/<svg\b/);
        expect(svg, url).toMatch(/viewBox=["'][^"']+["']/);
      } else {
        throw new Error("Unrecognised Phaser image format: " + url);
      }
    }
  });

  it("kills nested redrawable board tweens before destroying board children", () => {
    expect(sceneSource).toContain("private clearRedrawableBoard()");
    expect(sceneSource).toContain("this.tweens.killTweensOf(object)");
    expect(sceneSource).toContain("if(object instanceof Phaser.GameObjects.Container)");
    expect(sceneSource).toContain("for(const child of [...this.board.list])dispose(child)");
    expect(sceneSource).toContain("this.board.removeAll(true)");
    expect(sceneSource).toContain("this.clearRedrawableBoard();");
  });

  it("cleans up old seasonal particle tweens before replacing weather", () => {
    expect(sceneSource).toContain("for(const child of [...this.weatherLayer.list])this.tweens.killTweensOf(child)");
    expect(sceneSource).toContain("this.weatherLayer.destroy(true)");
    expect(sceneSource).toContain("this.weatherLayer=undefined");
  });

  it("keeps the cow's original bounded grazing movement inside the farm pen", () => {
    expect(sceneSource).toContain("const nextX=414+Math.random()*48,nextY=418+Math.random()*37");
    expect(sceneSource).toContain("cow.setScale(nextX<cow.x?-1:1,1)");
    expect(sceneSource).toContain("if(!this.scene.isActive()||this.reducedMotion)return;");
  });

  it("adds a pulsing gold marker only to visually harvest-ready field crops", () => {
    expect(sceneSource).toContain("if(p.cropId&&stage===8)");
    expect(sceneSource).toContain("this.add.star(x+54,y+10,4,2,5,0xffe39a,0.92)");
    expect(sceneSource).toContain("targets:readyMarker,alpha:0.42,scale:0.9,angle:45");
    expect(sceneSource).toContain("server harvest eligibility is unchanged");
  });

  it("keeps pixel-perfect rendering enabled in the Phaser scene", () => {
    expect(appSource).toContain("pixelArt:true");
    expect(appSource).toContain("antialias:false");
    expect(appSource).toContain("roundPixels:true");
  });

  it("respects the operating system reduced-motion accessibility preference", () => {
    expect(appSource).toContain("prefers-reduced-motion: reduce");
    expect(appSource).toContain('document.addEventListener("visibilitychange",syncVisibility)');
    expect(appSource).toContain("game.loop.sleep()");
    expect(appSource).toContain("game.loop.wake()");
    expect(appSource).toContain('removeEventListener("change",syncMotionPreference)');
    expect(appSource).toContain('document.removeEventListener("visibilitychange",syncVisibility)');
    expect(sceneSource).toContain("setReducedMotion(reduced:boolean)");
    expect(sceneSource).toContain("this.tweens.timeScale=reduced?0.35:1");
    expect(sceneSource).toContain("this.anims.globalTimeScale=reduced?0.35:1");
    expect(sceneSource).toContain("this.reducedMotion=reduced");
    expect(sceneSource).toContain("if(this.reducedMotion)return;");
    // Every recurring ambient character callback must exit before scheduling
    // a tween while reduced motion is enabled.
    expect(sceneSource.match(/if\(!this\.scene\.isActive\(\)\|\|this\.reducedMotion\)return;/g)).toHaveLength(10);
    expect(sceneSource).toContain("if(this.reducedMotion!==reduced)");
    expect(sceneSource).toContain("this.createSeasonWeather();");
    expect(sceneSource).toContain("!this.scene.isActive()||this.reducedMotion");
  });

  it("keeps the third-party pixel pack attribution and CC0 notice beside the assets", () => {
    const notice = readFileSync(resolve(publicRoot, "assets/novara-pixel/LICENSE.md"), "utf8");
    expect(notice).toContain("CC0 1.0 Universal");
    expect(notice).toContain("https://github.com/JaiGod/rpg-pixel-pack");
  });

  it("releases the Phaser game and all EventBus listeners when the React view unmounts", () => {
    expect(appSource).toContain('EventBus.on("farm-ready",onReady)');
    expect(appSource).toContain('EventBus.on("farm-state",sync)');
    expect(appSource).toContain('EventBus.on("plot-selected",selected)');
    expect(appSource).toContain('EventBus.off("farm-ready",onReady)');
    expect(appSource).toContain('EventBus.off("farm-state",sync)');
    expect(appSource).toContain('EventBus.off("plot-selected",selected)');
    expect(appSource).toContain("instance?.destroy(true)");
  });

  it("uses a responsive pixel-art canvas and fits the farm camera to different screen sizes", () => {
    expect(appSource).toContain("import(\"phaser\")");
    expect(appSource).toContain("mode:PhaserRuntime.Scale.RESIZE");
    expect(appSource).not.toContain("mode:PhaserRuntime.Scale.FIT");
    expect(appSource).toContain("width:560,height:520");
    expect(sceneSource).toContain("fitCameraToViewport");
    expect(sceneSource).toContain("this.scale.on(\"resize\"");
    expect(sceneSource).toContain("FARM_CAMERA_BOUNDS");
  });

  it("keeps shipped PNG textures within a mobile-friendly size budget", () => {
    for (const url of assetUrls.filter((asset) => asset.endsWith(".png"))) {
      const file = assetPath(url);
      const bytes = readFileSync(file);
      const width = bytes.readUInt32BE(16);
      const height = bytes.readUInt32BE(20);
      expect(bytes.byteLength, url + " file size").toBeLessThanOrEqual(512 * 1024);
      expect(width, url + " width").toBeLessThanOrEqual(1024);
      expect(height, url + " height").toBeLessThanOrEqual(1024);
    }
  });

  it("keeps one coordinated chicken blink animation and layered feather highlights", () => {
    expect(sceneSource).toContain('delay:2450,loop:true');
    expect(sceneSource).toContain('targets:blink,alpha:1');
    expect(sceneSource).toContain('body.lineBetween(-17,-9,-14,-5)');
    expect(sceneSource).toContain('wing.lineBetween(-6,-3,-2,-1)');
  });

  it("renders a detailed original four-frame farmer sprite with outfit shading", () => {
    expect(sceneSource).toContain('createCanvas("novara-farmer-walk",128,32)');
    expect(sceneSource).toContain('px(13,19,6,4,"#376a9d")');
    expect(sceneSource).toContain('px(13,9,1,1,"#fff0d3")');
    expect(sceneSource).toContain('px(13,14,5,2,"#c45e50")');
    expect(sceneSource).toContain('frameRate:7,repeat:-1');
  });

  it("gives the delivery courier a periodic eye blink", () => {
    expect(sceneSource).toContain("const courierBlink=this.add.graphics()");
    expect(sceneSource).toContain("delay:3350,loop:true");
    expect(sceneSource).toContain("courier.add([shadow,art,satchel,parcel,boots,eyeGlint,courierBlink,scarf");
  });

  it("adds a small animated hedgehog visitor to the meadow rim", () => {
    expect(sceneSource).toContain("private addPathsideHedgehog()");
    expect(sceneSource).toContain("this.addPathsideHedgehog()");
    expect(sceneSource).toContain("this.staticLayer.add(hedgehog)");
    expect(sceneSource).toContain("Individual dark and warm spines");
    expect(sceneSource).toContain("const nose=this.add.graphics()");
    expect(sceneSource).toContain("targets:nose,scaleX:1.28");
  });

  it("supports keyboard navigation across the four-by-four farm plot grid", () => {
    expect(sceneSource).toContain('keydown-LEFT');
    expect(sceneSource).toContain('keydown-RIGHT');
    expect(sceneSource).toContain('keydown-UP');
    expect(sceneSource).toContain('keydown-DOWN');
    expect(sceneSource).toContain("private movePlotSelection(dx:number,dy:number)");
    expect(sceneSource).toContain("Phaser.Math.Clamp(col+dx,0,3)");
    expect(sceneSource).toContain("Phaser.Math.Clamp(row+dy,0,3)");
    expect(sceneSource).toContain('EventBus.emit("plot-selected",this.selected,this.plots[this.selected],this.getSnapshot())');
    expect(sceneSource).toContain("if(this.interior)return;");
  });

  it("visually hides live announcements and shows a visible keyboard focus ring on the farm", () => {
    expect(cssSource).toContain(".sr-only{");
    expect(cssSource).toContain("clip:rect(0,0,0,0)");
    expect(cssSource).toContain("#farm-game:focus-visible");
    expect(cssSource).toContain("outline:3px solid #e6a93e");
  });

  it("announces the selected plot number, state and crop to screen readers", () => {
    expect(appSource).toContain('role="status" aria-live="polite" aria-atomic="true"');
    expect(appSource).toContain('Selected plot {snapshot.selected+1}:');
    expect(appSource).toContain('selectedPlot.watered ? "watered" : "needs water"');
    expect(appSource).toContain('crop.name');
  });

  it("offers keyboard shortcuts for orbit, zoom, reset and farm management in the 3D world", () => {
    expect(previewSource).toContain('aria-keyshortcuts","ArrowLeft ArrowRight ArrowUp ArrowDown Enter Space Home + -"');
    expect(previewSource).toContain('e.key==="ArrowLeft"');
    expect(previewSource).toContain('e.key==="Home"');
    expect(previewSource).toContain('e.key==="Enter"||e.key===" "');
    expect(previewSource).toContain('id="farm-keyboard-help"');
  });

  it("clearly explains keyboard movement from the farm to plot actions", () => {
    expect(appSource).toContain("Enter/Space moves to actions · Tab to choose");
    expect(appSource).toContain('id="farm-actions" role="group" aria-label={`Actions for plot ${snapshot.selected+1}`}');
  });

  it("labels the seed picker group and describes how to choose seeds", () => {
    expect(appSource).toContain('id="seed-pouch-heading"');
    expect(appSource).toContain('role="group" aria-labelledby="seed-pouch-heading"');
    expect(appSource).toContain('aria-describedby="seed-picker-help"');
    expect(appSource).toContain('id="seed-picker-help"');
    expect(appSource).toContain("Choose a seed for the currently selected plot.");
  });

  it("explains farm action names and why disabled actions are unavailable", () => {
    expect(appSource).toContain('Plant ${CROPS.find(item=>item.id===snapshot.selectedSeed)?.name||"selected"} seed in plot');
    expect(appSource).toContain('unavailable: plot is occupied');
    expect(appSource).toContain('unavailable: no crop planted');
    expect(appSource).toContain('unavailable: already watered');
    expect(appSource).toContain('unavailable: water the crop first');
    expect(appSource).toContain('unavailable: crop is still growing');
  });

  it("gives each seed selector an accessible crop name and live stock count", () => {
    expect(appSource).toContain('aria-label={`Select ${item.name} seed, ${snapshot.seeds[item.id]||0} available`}');
    expect(appSource).toContain('aria-pressed={snapshot.selectedSeed===item.id}');
  });

  it("provides accessible labels and age guidance for the Telegram profile form", () => {
    expect(appSource).toContain('htmlFor="novara-player-name"');
    expect(appSource).toContain('id="novara-player-name" name="playerName" autoComplete="name"');
    expect(appSource).toContain('htmlFor="novara-player-age"');
    expect(appSource).toContain('id="novara-player-age" name="ageYears" type="number" inputMode="numeric" min={18} max={120}');
    expect(appSource).toContain('aria-describedby="novara-age-help"');
    expect(appSource).toContain('id="novara-age-help"');
    expect(appSource).toContain("You must be 18 or older to play.");
    expect(appSource).toContain('htmlFor="novara-adult-confirm"');
    expect(appSource).toContain('id="novara-adult-confirm" name="adultAttested" type="checkbox"');
  });

  it("associates keyboard guidance with the primary 3D world canvas", () => {
    expect(previewSource).toContain('aria-describedby","farm-keyboard-help"');
    expect(previewSource).toContain('id="farm-keyboard-help"');
    expect(previewSource).toContain("use arrow keys to orbit");
  });

  it("exposes the interactive 3D farm canvas as a keyboard-focusable accessible group", () => {
    expect(previewSource).toContain('renderer.domElement.tabIndex = 0;');
    expect(previewSource).toContain('setAttribute("role","group")');
    expect(previewSource).toContain('setAttribute("aria-label","Interactive 3D farm world');
  });

  it("uses touch-friendly browser input behavior for buttons", () => {
    expect(cssSource).toContain("button{font:inherit;cursor:pointer;touch-action:manipulation;min-height:44px}");
    expect(cssSource).toContain(".action-row button,.seed-tile,.market-row button{min-height:44px}");
  });

  it("respects reduced-motion preferences and mobile safe-area insets", () => {
    expect(cssSource).toContain("@media(prefers-reduced-motion:reduce)");
    expect(cssSource).toContain("animation-duration:.01ms!important");
    expect(cssSource).toContain("transition-duration:.01ms!important");
    expect(cssSource).toContain("padding-bottom:max(24px,env(safe-area-inset-bottom))");
    expect(cssSource).toContain("min-height:100dvh");
    expect(cssSource).toContain("padding-top:env(safe-area-inset-top)");
    expect(cssSource).toContain("padding-bottom:max(22px,env(safe-area-inset-bottom))");
  });

  it("prevents accidental text selection and callout on the interactive farm canvas", () => {
    expect(cssSource).toContain("user-select:none;-webkit-user-select:none;-webkit-touch-callout:none");
    expect(cssSource).toContain("touch-action:pan-y");
    expect(cssSource).toContain("overscroll-behavior:contain");
    expect(cssSource).toContain("-webkit-tap-highlight-color:transparent");
  });
  it("keeps the playable farm visible when SVG terrain textures fail to load", () => {
    expect(sceneSource).toContain("private ensureTerrainTextures()");
    expect(sceneSource).toContain("this.ensureTerrainTextures();");
    expect(sceneSource).toContain('make("novara-terrain-atlas",64,16');
    expect(sceneSource).toContain('make("novara-tile-soil",16,16');
    expect(sceneSource).toContain('make("novara-tile-cobble",16,16');
    expect(sceneSource).toContain('make("novara-tile-water",16,16');
    expect(sceneSource).toContain("texture.refresh()");
    expect(sceneSource).not.toContain("1+((tx*7+ty*13+Math.floor(tx/4))%4)");
  });

  it("keeps the seed stall compact and gives farm cards tactile visual feedback", () => {
    expect(cssSource).toContain("#shop{max-height:540px;overflow-y:auto;overscroll-behavior:contain");
    expect(cssSource).toContain("#shop .side-heading{position:sticky");
    expect(cssSource).toContain(".market-row:hover{background:#fbf8e9}");
    expect(cssSource).toContain(".resource-card:hover{transform:translateY(-2px)");
    expect(cssSource).toContain("@media(max-width:760px){");
    expect(cssSource).toContain("@media(prefers-reduced-motion:reduce){");
  });

  it("keeps animal care, workshop and fruit growing alongside the farm on desktop", () => {
    const farmColumn = appSource.indexOf('className="farm-column"');
    const animalYard = appSource.indexOf("<AnimalYard state=");
    const workshop = appSource.indexOf("<GatheringWorkshop state=");
    const fruitPatch = appSource.indexOf("<FruitPatch season=");
    const marketSidebar = appSource.indexOf('<aside className="side-column">');
    expect(farmColumn).toBeGreaterThanOrEqual(0);
    expect(animalYard).toBeGreaterThan(farmColumn);
    expect(workshop).toBeGreaterThan(animalYard);
    expect(fruitPatch).toBeGreaterThan(workshop);
    expect(marketSidebar).toBeGreaterThan(fruitPatch);
  });

  it("renders summer pollen as a distinct slow-drifting weather particle", () => {
    expect(sceneSource).toContain('"snow"|"leaf"|"rain"|"pollen"');
    expect(sceneSource).toContain('makeDrifter(i,0xffe6a0,"pollen")');
    expect(sceneSource).toContain('kind==="pollen"?5900');
    expect(sceneSource).toContain('kind==="pollen"?25');
  });

  it("adds season-specific decorative props without gameplay rewards", () => {
    expect(sceneSource).toContain("private addSeasonalLandmarkDecor()");
    expect(sceneSource).toContain("this.addSeasonalLandmarkDecor();");
    expect(sceneSource).toContain('this.seasonName==="Spring"');
    expect(sceneSource).toContain('this.seasonName==="Summer"');
    expect(sceneSource).toContain('this.seasonName==="Autumn"');
    expect(sceneSource).toContain('this.seasonName==="Winter"');
    expect(sceneSource).toContain("never mint rewards or alter crop timings");
  });

  it("adds the Meadowbrook village wayfinder as a cosmetic landmark", () => {
    expect(sceneSource).toContain("private addVillageWayfinder()");
    expect(sceneSource).toContain("this.addVillageWayfinder();");
    expect(sceneSource).toContain('"MEADOWBROOK"');
    expect(sceneSource).toContain('"ORCHARD"');
    expect(sceneSource).toContain('"POND"');
    expect(sceneSource).toContain("presentation-only: signs never gate travel or rewards");
  });

  it("adds dusk-only fireflies without covering crop plots", () => {
    expect(sceneSource).toContain("Fireflies gather along the meadow edges after dusk");
    expect(sceneSource).toContain('this.events.on("novara-night-alpha"');
    expect(sceneSource).toContain("const fireflies:");
  });

  it("contains long delivery and harvest lists without hiding their contents", () => {
    expect(cssSource).toContain("#delivery-board{");
    expect(cssSource).toContain("#bag{");
    expect(cssSource).toContain("overflow-y:auto");
    expect(cssSource).toContain("overscroll-behavior:contain");
  });

  it("makes long inventory panels keyboard reachable and clearly labelled", () => {
    expect(appSource).toContain('id="shop" role="region" aria-label="Seed stall inventory" tabIndex={0}');
    expect(appSource).toContain('<NpcDeliveryBoard orders={snapshot.deliveries||[]} inventory={snapshot.inventory}');
    expect(npcDeliverySource).toContain('id="delivery-board" role="region" aria-label="Daily NPC delivery requests" tabIndex={0}');
    expect(appSource).toContain('id="bag" role="region" aria-label="Harvest basket inventory" tabIndex={0}');
    expect(cssSource).toContain("#shop:focus-visible,#delivery-board:focus-visible,#bag:focus-visible");
  });



  it("supports closer high-detail camera inspection without near-plane clipping", () => {
    expect(previewSource).toContain('new THREE.Fog("#a9d9e8", 46, 105)');
    expect(previewSource).toContain("new THREE.PerspectiveCamera(38, 1, 0.05, 140)");
    expect(previewSource).toContain("THREE.MathUtils.clamp(distance+delta,8.5,46)");
    expect(previewSource).toContain("THREE.MathUtils.clamp(nextDistance,8.5,46)");
    expect(previewSource).toContain("THREE.MathUtils.clamp(pinchDistance*pinchStart/Math.max(1,span),8.5,46)");
    expect(previewSource).toContain("Math.max(8.5,Math.min(46,distance+e.deltaY*.018))");
  });

  it("improves 3D daylight fill, close-range shadow definition and stable material exposure", () => {
    expect(previewSource).toContain('const fillLight = new THREE.DirectionalLight("#d8edff", lowPower ? 0.28 : 0.42)');
    expect(previewSource).toContain("fillLight.intensity=(lowPower?.18:.28)+daylight*(lowPower?.16:.22)");
    expect(previewSource).toContain("sun.shadow.mapSize.set(lowPower ? 512 : 2048");
    expect(previewSource).toContain("sun.shadow.camera.left = -16; sun.shadow.camera.right = 16");
    expect(previewSource).toContain("sun.shadow.normalBias = 0.035");
    expect(previewSource).toContain("renderer.toneMappingExposure = 1.12");
  });

  it("adds a wet-sand waterline and gently shimmering broken shoreline foam", () => {
    expect(previewSource).toContain("const wetSand = new THREE.Mesh(");
    expect(previewSource).toContain("new THREE.TorusGeometry(10.43, 0.075");
    expect(previewSource).toContain("const foamFragments:{mesh:THREE.Mesh;phase:number;material:THREE.MeshBasicMaterial}[]=[]");
    expect(previewSource).toContain("const foamFragmentCount=lowPower?8:16");
    expect(previewSource).toContain("foamFragments.forEach(({mesh,phase,material})=>");
    expect(previewSource).toContain("material.opacity=.24+shimmer*.28");
  });

  it("adds a layered 3D shoreline with foam, sand and individually shaped stones", () => {
    expect(previewSource).toContain("const shoreFoam = new THREE.Mesh(");
    expect(previewSource).toContain("new THREE.TorusGeometry(10.55, 0.12");
    expect(previewSource).toContain("const sandLip = new THREE.Mesh(");
    expect(previewSource).toContain("new THREE.TorusGeometry(10.28, 0.22");
    expect(previewSource).toContain("const shoreStoneCount = lowPower ? 18 : 36");
    expect(previewSource).toContain("new THREE.DodecahedronGeometry(0.16");
    expect(previewSource).toContain("stone.castShadow = true; stone.receiveShadow = true");
  });

  it("adds an original animated Cloud Sheep companion without changing animal gameplay", () => {
    expect(sceneSource).toContain("private addSheepCompanion()");
    expect(sceneSource).toContain("this.addSheepCompanion();");
    expect(sceneSource).toContain("Cloud Sheep is an original ambient companion");
    expect(sceneSource).toContain("this.tweens.add({targets:wool");
    expect(sceneSource).toContain("this.tweens.add({targets:head");
    expect(sceneSource).toContain("if(!this.scene.isActive()||this.reducedMotion)return;");
  });

  it("renders distinct mature rhubarb, beetroot and cauliflower crop silhouettes", () => {
    expect(sceneSource).toContain('if(stage>=6&&id==="rhubarb")');
    expect(sceneSource).toContain('else if(id==="beetroot")');
    expect(sceneSource).toContain('if(stage>=6&&id==="cauliflower")');
    expect(sceneSource).toContain('if(id==="carrot"||id==="parsnip")');
    expect(sceneSource).toContain('}else if(id==="radish"){');
    expect(sceneSource).toContain('}else if(id==="potato"){');
    expect(sceneSource).toContain('}else if(id==="yam"){');
    expect(sceneSource).toContain('}else if(id==="turnip"){');
    expect(sceneSource).toContain('id==="cauliflower";');
    expect(sceneSource).toContain('stage>=7?8:6');
  });

  it("renders original fruit-specific orchard trees with reduced-motion support", () => {
    expect(fruitPatchSource).toContain('className={`fruit-tree fruit-tree--${fruit.id}`}');
    for (const fruit of ["tomato","lemon","blueberry","orange","apple","banana"]) {
      expect(cssSource).toContain(`.fruit-tree--${fruit}`);
    }
    expect(cssSource).toContain("@media(prefers-reduced-motion:reduce){.fruit-tree-canopy{animation:none!important}}");
  });

  it("keeps the top navigation compact on narrow 320px phones", () => {
    expect(cssSource).toContain("@media(max-width:360px)");
    expect(cssSource).toContain(".game-topbar{gap:6px}");
    expect(cssSource).toContain(".top-nav a{padding:6px 4px;font-size:8px}");
    expect(cssSource).toContain(".player-chip{gap:3px;padding:4px}");
  });
  it("connects the glasshouse and orchard interiors to their real secure farm tools", () => {
    expect(sceneSource).toContain('EventBus.emit("open-farm-tools","seeds")');
    expect(sceneSource).toContain('EventBus.emit("open-farm-tools","market")');
    expect(sceneSource).toContain('this.interiorKind=kind;');
    expect(appSource).toContain('EventBus.on("open-farm-tools",openFarmTools)');
    expect(appSource).toContain('EventBus.off("open-farm-tools",openFarmTools)');
    expect(appSource).toContain('destination==="seeds"?"shop":"player-market"');
  });

  it("removes emoji glyphs from every farming graphic and uses original 2.5D SVG artwork", () => {
    const uiSources = [
      appSource, sceneSource, npcDeliverySource, fruitPatchSource, cssSource,
      animalYardSource, kitchenSource, fishingSource, workshopSource, skillTreeSource,
      cropCatalogueSource, fishCatalogueSource
    ].join("\n");
    expect(uiSources).not.toMatch(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}]/u);
    expect(uiSources).not.toMatch(/\bemoji\s*:|\.emoji\b/);
    expect(iconSource).toContain("export function FarmIcon");
    expect(iconSource).toContain('kind==="animal"');
    expect(iconSource).toContain('kind==="crop"');
    expect(iconSource).toContain('kind==="tool"');
    expect(iconSource).toContain('kind==="fish"');
    expect(iconSource).toContain('kind==="food"');
    expect(iconSource).toContain('kind==="building"');
    expect(cssSource).toContain('drop-shadow');
    expect(iconSource).toContain('strokeWidth="3"');
    expect(iconSource).toContain('fill="#fff2c6"');
    expect(cropCatalogueSource).toContain("iconKey:string");
    expect(fishCatalogueSource).toContain("iconKey: string");
    expect(appSource).toContain('import { FarmIcon } from "./FarmIcon"');
    expect(cssSource).toContain(".farm-icon{");
    expect(cssSource).toContain(".fishing-bobber-core");
  });


  it("adds articulated cow and calf ear detail with natural blinking", () => {
    expect(previewSource).toContain("ears:THREE.Mesh[]=[]");
    expect(previewSource).toContain("const innerEar=new THREE.Mesh(new THREE.SphereGeometry(.105");
    expect(previewSource).toContain("group.userData.ears=ears");
    expect(previewSource).toContain("ear.rotation.x=(index===0?-1:1)*.18");
    expect(previewSource).toContain("const blink=Math.sin(t*.29+phase+1.7)>.997?.12:1");
    expect(previewSource).toContain("eye.scale.y=blink");
  });


  it("adds a shaped muzzle, lower jaw and curved mouth to cow and calf models", () => {
    expect(previewSource).toContain("const lowerJaw=new THREE.Mesh(new THREE.SphereGeometry(.16");
    expect(previewSource).toContain("const mouthCurve=new THREE.CatmullRomCurve3");
    expect(previewSource).toContain("new THREE.TubeGeometry(mouthCurve,12,.012,6,false)");
  });

  it("adds close-view greenhouse roof glazing, structural ribs and leafy planters", () => {
    expect(landmarksSource).toContain("Close-view greenhouse glazing, roof ribs and leafy bench planters.");
    expect(landmarksSource).toContain("const roofPane = new THREE.Mesh");
    expect(landmarksSource).toContain("const rib = new THREE.Mesh");
    expect(landmarksSource).toContain("const vine = new THREE.Group()");
  });

  it("adds a detailed interactive-world orchard fence with iron joinery, climbing ivy and a herb bed", () => {
    expect(landmarksSource).toContain("const orchardFence = new THREE.Group()");
    expect(landmarksSource).toContain("const fencePosts = lowPower ? 5 : 7");
    expect(landmarksSource).toContain("const ivyStem = new THREE.Mesh(new THREE.TubeGeometry");
    expect(landmarksSource).toContain("const ivyLeaves = lowPower ? 9 : 18");
    expect(landmarksSource).toContain("const herbBed = new THREE.Group()");
    expect(landmarksSource).toContain("const bedSoil = new THREE.Mesh(new THREE.BoxGeometry(.82, .16, .62)");
    expect(landmarksSource).toContain("decorative world geometry only; it never blocks movement");
  });

  it("adds layered close-zoom sheep fleece curls and individually shaped chicken feathers", () => {
    expect(previewSource).toContain("const fleeceCurls=lowPower?12:24");
    expect(previewSource).toContain("Fine layered fleece curls break up the smooth silhouette");
    expect(previewSource).toContain("const featherCount=lowPower?3:5");
    expect(previewSource).toContain("Individually layered flight feathers");
    expect(previewSource).toContain("Small breast plumage adds a soft layered transition");
  });

  it("allows closer 3D inspection while preserving a safe near clipping plane and bounded zoom", () => {
    expect(previewSource).toContain("new THREE.PerspectiveCamera(38, 1, 0.05, 140)");
    expect(previewSource).toContain("THREE.MathUtils.clamp(distance+delta,8.5,46)");
    expect(previewSource).toContain("distance=THREE.MathUtils.clamp(nextDistance,8.5,46)");
    expect(previewSource).toContain("distance=THREE.MathUtils.clamp(pinchDistance*pinchStart/Math.max(1,span),8.5,46)");
    expect(previewSource).toContain("Math.max(8.5,Math.min(46,distance+e.deltaY*.018))");
    expect(previewSource).toContain("renderer.setPixelRatio(Math.min(Math.max(devicePixelRatio, lowPower ? 1.5 : 1.75), lowPower ? 1.75 : 2))");
  });

  it("uses one consistent close-zoom range for camera buttons, pinch, wheel and keyboard", () => {
    expect(previewSource).toContain("zoom:(delta)=>{distance=THREE.MathUtils.clamp(distance+delta,8.5,46);updateCamera();}");
    expect(previewSource).toContain("distance=THREE.MathUtils.clamp(pinchDistance*pinchStart/Math.max(1,span),8.5,46)");
    expect(previewSource).toContain("distance=Math.max(8.5,Math.min(46,distance+e.deltaY*.018))");
    expect(previewSource).toContain('distance=THREE.MathUtils.clamp(distance-1.5,8.5,46)');
    expect(previewSource).toContain('distance=THREE.MathUtils.clamp(distance+1.5,8.5,46)');
    expect(previewSource).not.toContain("distance=Math.max(17,distance-1.5)");
    expect(previewSource).not.toContain("distance=Math.min(42,distance+1.5)");
  });

  it("limits low-power 3D rendering to a battery-conscious frame rate", () => {
    expect(previewSource).toContain("Cap low-power devices at 30 rendered frames per second");
    expect(previewSource).toContain("if(lowPower&&now-lastRenderAt<1000/30)return;");
    expect(previewSource).toContain("lastRenderAt=now;");
  });

  it("adds lightweight animated ocean ripples and close-up cloven hoof details", () => {
    expect(previewSource).toContain("const waterRipples:{mesh:THREE.Mesh;phase:number;material:THREE.MeshBasicMaterial}[]=[]");
    expect(previewSource).toContain("const rippleCount=lowPower?3:6");
    expect(previewSource).toContain("waterRipples.forEach(({mesh,phase,material})=>");
    expect(previewSource).toContain("material.opacity=(1-pulse)*.2");
    expect(previewSource).toContain("Split rounded toe lobes and a narrow cleft");
    expect(previewSource).toContain("const hoofCleft=new THREE.Mesh");
  });

  it("adds close-zoom 3D crop leaf veins, fruit stems, botanical calyxes and soil clods", () => {
    expect(previewSource).toContain("Close-zoom crop craftsmanship: raised leaf veins, petioles and a botanical fruit calyx.");
    expect(previewSource).toContain("new THREE.TubeGeometry(veinCurve,8,.009,5,false)");
    expect(previewSource).toContain("const fruitStem=new THREE.Mesh");
    expect(previewSource).toContain("const calyx=new THREE.Group()");
    expect(previewSource).toContain("new THREE.DodecahedronGeometry(.035+(clod%2)*.012,0)");
    expect(previewSource).toContain("if(!lowPower)");
  });

  it("adds refined close-up dairy-cow horns, eyes, muzzle and hoof coronets", () => {
    expect(previewSource).toContain("const hornBase=new THREE.Mesh");
    expect(previewSource).toContain("const eyeRim=new THREE.Mesh");
    expect(previewSource).toContain("const blaze=new THREE.Mesh");
    expect(previewSource).toContain("const muzzleHighlight=new THREE.Mesh");
    expect(previewSource).toContain("const coronet=new THREE.Mesh");
  });

  it("adds sheep cloven hoof, fetlock, brow and cheek close-up details", () => {
    expect(previewSource).toContain("Cloven hooves, fetlock wool and subtle knee transitions");
    expect(previewSource).toContain("const fetlock=new THREE.Mesh");
    expect(previewSource).toContain("const toe=new THREE.Mesh(new THREE.SphereGeometry(.06");
    expect(previewSource).toContain("const cleft=new THREE.Mesh");
    expect(previewSource).toContain("const brow=new THREE.Mesh");
    expect(previewSource).toContain("const cheek=new THREE.Mesh");
  });

  it("adds close-up chicken beak, comb, wattle, nostril and articulated foot details", () => {
    expect(previewSource).toContain("Close-up poultry details: a lower mandible, nostrils, scalloped comb and paired wattles.");
    expect(previewSource).toContain("const lowerBeak=new THREE.Mesh");
    expect(previewSource).toContain("const wattle=new THREE.Mesh");
    expect(previewSource).toContain("const combLobe=new THREE.Mesh");
    expect(previewSource).toContain("const footPad=new THREE.Mesh");
    expect(previewSource).toContain("const rearToe=new THREE.Mesh");
  });

  it("adds close-up rabbit paw, curved whiskers, cheek detail and chicken eye highlights", () => {
    expect(previewSource).toContain("Soft paw pads and toe shapes give the rabbit a readable grounded silhouette");
    expect(previewSource).toContain("const rabbitPawMat=mat");
    expect(previewSource).toContain("const rabbitMouth=new THREE.Mesh");
    expect(previewSource).toContain("Fine curved whiskers, cheek pads and eye catchlights improve the rabbit face at close zoom.");
    expect(previewSource).toContain("new THREE.TubeGeometry(curve,10,.0055,5,false)");
    expect(previewSource).toContain("const rabbitPhiltrum=new THREE.Mesh");
    expect(previewSource).toContain("const eyeSocket=new THREE.Mesh");
    expect(previewSource).toContain("const glint=new THREE.Mesh");
    expect(previewSource).toContain("const sheepNoseMat=mat");
    expect(previewSource).toContain("const sheepSmileCurve=new THREE.CatmullRomCurve3");
  });

  it("adds individually modeled orchard leaf blades and detailed selectable-plot crops", () => {
    expect(previewSource).toContain("const canopyLeafCount=lowPower?10:22");
    expect(previewSource).toContain("Individually modeled leaf blades add a crisp botanical edge");
    expect(previewSource).toContain("const leafVein=new THREE.Mesh");
    expect(previewSource).toContain("const crown=new THREE.Group();crown.position.set(0,.37,.015)");
    expect(previewSource).toContain("const stem=new THREE.Mesh(new THREE.CylinderGeometry(.009,.012,.075,6)");
    expect(previewSource).toContain("fruit.castShadow=true;plant.add(fruit)");
  });

  it("adds close-zoom farmhouse craftsmanship and forked orchard tree geometry", () => {
    expect(previewSource).toContain("Forked secondary limbs, bark knots and leaf sprays");
    expect(previewSource).toContain("const barkKnot=new THREE.Mesh");
    expect(previewSource).toContain("Close-up farmhouse craftsmanship: stone plinth, layered roof seams, shutters and porch joinery");
    expect(previewSource).toContain("const stoneBlock=new THREE.Mesh");
    expect(previewSource).toContain("const roofTile=new THREE.Mesh");
    expect(previewSource).toContain("const porchPost=new THREE.Mesh");
    expect(previewSource).toContain("const chimneyCap=new THREE.Mesh");
  });

  it("adds device-scaled PBR texture detail to the 3D barn, timber and roof landmarks", () => {
    expect(landmarksSource).toContain('const foliageTexture = makeTexture("#5d914d", .22, .85)');
    expect(landmarksSource).toContain('const ivyLightTexture = makeTexture("#78a85c", .18, .9)');
    expect(landmarksSource).toContain("textured(foliageTexture, .88, .025)");
    expect(landmarksSource).toContain("textured(ivyLightTexture, .88, .02)");
    expect(landmarksSource).toContain("const makeTexture = (base: string, variation: number, grain: number)");
    expect(landmarksSource).toContain("const size = lowPower ? 256 : 512");
    expect(landmarksSource).toContain("const woodTexture = makeTexture");
    expect(landmarksSource).toContain("const barnTexture = makeTexture");
    expect(landmarksSource).toContain("const roofTexture = makeTexture");
    expect(landmarksSource).toContain("const timber = textured(woodTexture, .94, .04)");
    expect(landmarksSource).toContain("textured(barnTexture, .93, .035)");
    expect(landmarksSource).toContain("const disposed = new Set<THREE.Texture>()");
    expect(landmarksSource).toContain("texture.dispose()");
  });

  it("uses deterministic high-resolution PBR surface maps for close-zoom 3D materials and disposes GPU textures", () => {
    expect(previewSource).toContain("const makeSurfaceTexture = (base: string, variation: number, grain: number)");
    expect(previewSource).toContain("const size = 512");
    expect(previewSource).toContain("new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat)");
    expect(previewSource).toContain("texture.generateMipmaps = true");
    expect(previewSource).toContain("texture.minFilter = THREE.LinearMipmapLinearFilter");
    expect(previewSource).toContain("const barkTexture = makeSurfaceTexture");
    expect(previewSource).toContain("const plasterTexture = makeSurfaceTexture");
    expect(previewSource).toContain("const roofTexture = makeSurfaceTexture");
    expect(previewSource).toContain("const cowCoatTexture = makeSurfaceTexture");
    expect(previewSource).toContain("const fleeceTexture = makeSurfaceTexture");
    expect(previewSource).toContain("const featherTexture = makeSurfaceTexture");
    expect(previewSource).toContain("const rabbitFurTexture = makeSurfaceTexture");
    expect(previewSource).toContain("texturedMaterial(cowCoatTexture,.94,.018)");
    expect(previewSource).toContain("texturedMaterial(fleeceTexture,.96,.022)");
    expect(previewSource).toContain("texturedMaterial(featherTexture,.92,.012)");
    expect(previewSource).toContain("texturedMaterial(rabbitFurTexture,.95,.016)");
    expect(previewSource).toContain("texturedMaterial(barkTexture,.94,.045)");
    expect(previewSource).toContain("texturedMaterial(plasterTexture,.91,.018)");
    expect(previewSource).toContain("texturedMaterial(roofTexture,.88,.035)");
    expect(previewSource).toContain("const disposedTextures=new Set<THREE.Texture>()");
    expect(previewSource).toContain("texture.dispose()");
  });


  it("animates chicken tail plumage and rabbit tail as living-world idle details", () => {
    expect(previewSource).toContain('chicken.userData.tailFeathers=tailFeathers');
    expect(previewSource).toContain('(chicken.userData.tailFeathers as THREE.Group).rotation.z=Math.sin(t*1.35+.6)*.12');
    expect(previewSource).toContain('rabbit.userData.tail=rabbitTail');
    expect(previewSource).toContain('(rabbit.userData.tail as THREE.Mesh).scale.setScalar(.92+Math.max(0,Math.sin(t*2.2))*.14)');
    expect(previewSource).toContain('(rabbit.userData.tail as THREE.Mesh).rotation.z=Math.sin(t*1.7)*.16');
  });

});