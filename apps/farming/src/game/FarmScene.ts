import Phaser from "phaser";
import { CROPS, cropStage, cropVisualStage, emptyPlots, type FieldCropId, type PlotState } from "./crops";
import { EventBus } from "./EventBus";
import { canPlace, parseSavedLayout, rotatePlaceable, snapFarmPoint, type Placeable } from "./placement";
import { findCourierRoute, findFarmerRoute } from "./navigation";
import { extractLdtkLevelData, extractLdtkTiles } from "./ldtk";
import { clampFarmCameraScroll, clampFarmZoom, farmCameraScrollAfterZoom, farmCameraScrollForCenter, FARM_CAMERA_BOUNDS, FARM_WORLD_BOUNDS } from "./camera";

const C = { grass:0x8fbd69, grassLight:0xb6d58a, grassDark:0x679750, soil:0x916044, soilLight:0xc08a5a, cream:0xfff4d4, water:0x8ed9e7, wood:0x9b6946, outline:0x536d43, leaf:0x4f8c4d, flower:0xf8d46d };

export class FarmScene extends Phaser.Scene {
  private reducedMotion=false;
  private movableEdgeTrees:Array<{display:Phaser.GameObjects.Image;shadow?:Phaser.GameObjects.Ellipse;shadowOffsetX?:number;shadowOffsetY?:number;seasonDecor?:Phaser.GameObjects.Container;depthByY?:{base:number;factor:number};shadowDepthByY?:{base:number;factor:number};redrawable?:boolean;item:Placeable}>=[];
  private movingEdgeTree:{index:number;valid:boolean}|null=null;
  private selectedEdgeTreeIndex:number|null=null;
  private edgeTreePlacementMode=false;
  private readonly edgeTreeLayoutKey="novara-farm-edge-tree-layout-v1";
  private activeWorldGesture:{pointerId:number;lastX:number;lastY:number;downX:number;downY:number;moved:boolean}|null=null;
  private pinchGesture:{startDistance:number;startZoom:number}|null=null;
  private plots:PlotState[]=emptyPlots(); private selected=0; private selectedSeed:FieldCropId="sunflower";
  private inventory:Record<string,number>={}; private seeds:Record<string,number>={sunflower:4,potato:3,rhubarb:1,};
  private tokens=30; private xp=0; private market:Array<{id:string;itemId:string;quantity:number;priceEach:number;sellerName?:string}>=[]; private board!:Phaser.GameObjects.Container; private staticLayer!:Phaser.GameObjects.Container; private ambient!:Phaser.GameObjects.Container; private interior?:Phaser.GameObjects.Container; private interiorKind?:"farmhouse"|"barn"|"glasshouse"|"market"; private farmerActor?:Phaser.GameObjects.Container; private farmerShadow?:Phaser.GameObjects.Ellipse; private farmerSprite?:Phaser.GameObjects.Sprite; private lastStageSignature=""; private waterFlowTween?:Phaser.Tweens.Tween; private seasonName:"Spring"|"Summer"|"Autumn"|"Winter"="Spring"; private weatherLayer?:Phaser.GameObjects.Container; private orchardSeasonLayer?:Phaser.GameObjects.Container; private worldHour=12; private nightOverlay?:Phaser.GameObjects.Rectangle; private nightSky?:Phaser.GameObjects.Container; private farmerIdleTween?:Phaser.Tweens.Tween; private farmerTool?:Phaser.GameObjects.Graphics; private guideCourier?:Phaser.GameObjects.Container; private courierDialogue?:Phaser.GameObjects.Container;
  constructor(){super("FarmScene");}
  preload(){
    this.load.json("novara-ldtk-meadowbrook",`${import.meta.env.BASE_URL}assets/maps/meadowbrook.ldtk.json`);
    this.load.image("novara-terrain-atlas","/farming/assets/novara-pixel/tiles/terrain-atlas.svg");
    this.load.image("novara-tile-soil","/farming/assets/novara-pixel/tiles/soil.svg");
    this.load.image("novara-tile-cobble","/farming/assets/novara-pixel/tiles/cobble.svg");
    this.load.image("novara-tile-water","/farming/assets/novara-pixel/tiles/water.svg");
    this.load.image("novara-world-grass",`${import.meta.env.BASE_URL}assets/novara-pixel/tiles/grass.svg`);
    this.load.image("novara-pixel-cottage","/farming/assets/novara-pixel/house_cottage.png");
    this.load.image("novara-pixel-barn","/farming/assets/novara-pixel/farm_red_barn.png");
    this.load.image("novara-pixel-oak","/farming/assets/novara-pixel/tree_oak.png");
    this.load.image("novara-pixel-well","/farming/assets/novara-pixel/well.png");
    this.load.image("novara-pixel-cherry","/farming/assets/novara-pixel/tree_cherry.png");
    this.load.image("novara-pixel-willow","/farming/assets/novara-pixel/tree_willow.png");
    this.load.image("novara-pixel-autumn","/farming/assets/novara-pixel/tree_autumn.png");
    this.load.image("novara-pixel-lamp","/farming/assets/novara-pixel/lamp_post.png");
    this.load.image("novara-pixel-mushroom","/farming/assets/novara-pixel/mushroom_giant.png");
    this.load.image("novara-glasshouse","/farming/assets/novara-pixel/glasshouse.svg");
    this.load.image("novara-orchard-tree","/farming/assets/novara-pixel/orchard-tree.svg");
    this.load.image("novara-orchard-stall","/farming/assets/novara-pixel/orchard-stall.svg");
  }
  // SVG terrain images are preferred, but the farm must remain visible if a CDN,
  // browser decoder or static-file host fails to load one. Build tiny local pixel
  // textures as a deterministic fallback so a loader hiccup never leaves a blue canvas.
  private ensureTerrainTextures(){
    const make=(key:string,width:number,height:number,bases:string[],seed:number)=>{
      if(this.textures.exists(key))return;
      const texture=this.textures.createCanvas(key,width,height);
      if(!texture)return;
      const ctx=texture.getContext();
      const tileWidth=key==="novara-terrain-atlas"?16:width;
      for(let tile=0;tile<bases.length;tile++){
        const ox=tile*tileWidth;
        ctx.fillStyle=bases[tile];ctx.fillRect(ox,0,tileWidth,height);
        for(let i=0;i<18;i++){
          const x=ox+((i*7+seed*3)%tileWidth),y=(i*11+seed*5)%height;
          ctx.fillStyle=i%3===0?"rgba(255,245,190,.34)":i%3===1?"rgba(43,78,44,.24)":"rgba(255,255,255,.18)";
          ctx.fillRect(x,y,1+(i%3===0?1:0),1);
        }
      }
      texture.refresh();
    };
    make("novara-terrain-atlas",64,16,["#8fbd69","#8ab764","#91bf6c","#86b460"],1);
    make("novara-tile-soil",16,16,["#916044"],2);
    make("novara-tile-cobble",16,16,["#b9a47d"],3);
    make("novara-tile-water",16,16,["#79c8d8"],4);
    make("novara-world-grass",16,16,["#8fbd69"],5);
  }
  create(){
    this.input.addPointer(1);
    this.ensureTerrainTextures(); this.addOceanIslandBackdrop(); this.addWorldEdgeGarden(); this.createFarmerSpriteSheet(); this.board=this.add.container(0,0); this.staticLayer=this.add.container(0,0).setDepth(3.5); this.drawWorld(); this.addGroundDetails(); this.addMeadowRimDetails(); this.addPathsideFlora(); this.addPondBankPolish(); this.addFishingPierLandmark(); this.addForestFloorAccents(); this.addMeadowGrassClumps(); this.addTreeBaseDetails(); this.addForestSquirrel();this.addPathsideHedgehog(); this.addScarecrowLandmark(); this.addBarnWeatherVane(); this.drawAmbientLife();this.addMeadowBirds();this.addFlowerMeadows();this.addEnvironmentEffects();this.createSeasonWeather(); this.addFarmerCharacter(); this.addChickenCompanion(); this.addCowCompanion(); this.addSheepCompanion(); this.addFeedingStations(); this.addFarmyardDetails(); this.addGardenEquipmentDetails(); this.addWaterCollectionStation(); this.addGardenAtmosphere(); this.addVillageWayfinder(); this.addApiaryDetails(); this.addBridgeLanterns(); this.addGuideCourier(); this.createNightCycle(); this.addNightLandmarkLights(); this.addExplorationWorld(); this.restoreSavedEdgeTreeLayout(); this.addRexHud();
    this.input.keyboard?.on("keydown-ESC",()=>{
      if(this.movingEdgeTree||this.edgeTreePlacementMode)this.cancelTreePlacement();
      else this.closeBuildingInterior();
    });
    this.input.keyboard?.on("keydown-P",()=>this.setTreePlacementMode(!this.edgeTreePlacementMode));
    this.input.keyboard?.on("keydown-R",()=>this.rotateSelectedEdgeTree());
    this.input.keyboard?.on("keydown-LEFT",()=>this.movePlotSelection(-1,0));
    this.input.keyboard?.on("keydown-RIGHT",()=>this.movePlotSelection(1,0));
    this.input.keyboard?.on("keydown-UP",()=>this.movePlotSelection(0,-1));
    this.input.keyboard?.on("keydown-DOWN",()=>this.movePlotSelection(0,1));
    this.input.on("pointerdown",(pointer:Phaser.Input.Pointer)=>{
      const first=this.input.pointer1,second=this.input.pointer2;
      if(first.isDown&&second.isDown){
        const distance=Phaser.Math.Distance.Between(first.x,first.y,second.x,second.y);
        if(distance>0)this.pinchGesture={startDistance:distance,startZoom:this.cameras.main.zoom};
        this.activeWorldGesture=null;
        return;
      }
      if(this.edgeTreePlacementMode){
        const worldPoint=this.cameras.main.getWorldPoint(pointer.x,pointer.y);
        const nearest=this.movableEdgeTrees.map((entry,index)=>({index,id:entry.item.id,distance:Phaser.Math.Distance.Between(worldPoint.x,worldPoint.y,entry.display.x,entry.display.y),contains:entry.display.getBounds().contains(worldPoint.x,worldPoint.y),x:entry.display.x,y:entry.display.y})).filter(entry=>entry.contains||entry.distance<42).sort((a,b)=>(a.contains?0:1)-(b.contains?0:1)||a.distance-b.distance)[0];
        this.game.canvas.dataset.placementPointer=JSON.stringify({screen:{x:pointer.x,y:pointer.y},world:{x:worldPoint.x,y:worldPoint.y},nearest});
        if(nearest){
          this.selectedEdgeTreeIndex=nearest.index;
          this.movingEdgeTree={index:nearest.index,valid:true};
          this.movableEdgeTrees[nearest.index].display.setTint(0xf1d06a);
          return;
        }
        return;
      }
      this.activeWorldGesture={pointerId:pointer.id,lastX:pointer.x,lastY:pointer.y,downX:pointer.x,downY:pointer.y,moved:false};
    });
    this.input.on("pointermove",(pointer:Phaser.Input.Pointer)=>{
      if(this.movingEdgeTree){
        const entry=this.movableEdgeTrees[this.movingEdgeTree.index];
        if(entry){
          const worldPoint=this.cameras.main.getWorldPoint(pointer.x,pointer.y);
          const snapped=snapFarmPoint({x:worldPoint.x,y:worldPoint.y},16);
          this.game.canvas.dataset.placementMove=JSON.stringify({screen:{x:pointer.x,y:pointer.y},world:worldPoint,snapped});
          const candidate={...entry.item,...snapped};
          const result=canPlace(candidate,this.movableEdgeTrees.filter((_,i)=>i!==this.movingEdgeTree!.index).map(x=>x.item),FARM_WORLD_BOUNDS,16);
          this.movingEdgeTree.valid=result.ok;
          entry.display.setPosition(snapped.x,snapped.y);
          entry.shadow?.setPosition(snapped.x+(entry.shadowOffsetX||0),snapped.y+(entry.shadowOffsetY||0));
          entry.seasonDecor?.setPosition(snapped.x,snapped.y);
          if(entry.depthByY)entry.display.setDepth(entry.depthByY.base+snapped.y*entry.depthByY.factor);
          if(entry.shadowDepthByY)entry.shadow?.setDepth(entry.shadowDepthByY.base+snapped.y*entry.shadowDepthByY.factor);
          entry.display.setTint(result.ok?0xf1d06a:0xe36b62);
        }
        return;
      }
      if(this.pinchGesture){
        const first=this.input.pointer1,second=this.input.pointer2;
        if(first.isDown&&second.isDown){
          const distance=Phaser.Math.Distance.Between(first.x,first.y,second.x,second.y);
          const targetZoom=clampFarmZoom(this.pinchGesture.startZoom*distance/this.pinchGesture.startDistance);
          this.zoomCamera(targetZoom-this.cameras.main.zoom,(first.x+second.x)/2,(first.y+second.y)/2);
        }
        return;
      }
      const gesture=this.activeWorldGesture;
      if(!gesture||gesture.pointerId!==pointer.id||!pointer.isDown)return;
      const dx=pointer.x-gesture.lastX,dy=pointer.y-gesture.lastY;
      if(!gesture.moved&&Phaser.Math.Distance.Between(pointer.x,pointer.y,gesture.downX,gesture.downY)>6)gesture.moved=true;
      if(gesture.moved){
        const camera=this.cameras.main;
        camera.setScroll(camera.scrollX-dx/camera.zoom,camera.scrollY-dy/camera.zoom);
        this.clampFarmCamera();
      }
      gesture.lastX=pointer.x;gesture.lastY=pointer.y;
    });
    this.input.on("pointerup",(pointer:Phaser.Input.Pointer)=>{
      if(this.movingEdgeTree){this.finishMovingEdgeTree(true);return;}
      if(this.pinchGesture){this.pinchGesture=null;this.activeWorldGesture=null;return;}
      const gesture=this.activeWorldGesture;
      if(!gesture||gesture.pointerId!==pointer.id)return;
      this.activeWorldGesture=null;
      if(!gesture.moved&&!this.edgeTreePlacementMode)this.handleWorldTap(pointer);
    });
    this.input.on("pointerupoutside",(pointer:Phaser.Input.Pointer)=>{
      if(this.movingEdgeTree)this.finishMovingEdgeTree(false);
      if(this.pinchGesture)this.pinchGesture=null;
      if(this.activeWorldGesture?.pointerId===pointer.id)this.activeWorldGesture=null;
    });
    this.input.on("wheel",(pointer:Phaser.Input.Pointer,_over:Phaser.GameObjects.GameObject[],_deltaX:number,deltaY:number)=>{
      this.zoomCamera(deltaY>0?-0.12:0.12,pointer.x,pointer.y);
    });
    this.time.addEvent({delay:1000,loop:true,callback:()=>{const signature=this.getCropStageSignature();if(signature!==this.lastStageSignature){this.drawWorld();EventBus.emit("farm-state",this.getSnapshot());}}});
    this.scale.on("resize",(gameSize:{width:number;height:number})=>{this.fitCameraToViewport(gameSize.width,gameSize.height);this.layoutBuildingInterior();});
    // worldView is recalculated by Phaser during rendering, not synchronously
    // by setScroll/setZoom. Publish diagnostics after each rendered frame so
    // browser smoke tests observe the camera transform that was actually drawn.
    this.events.on("postrender",()=>this.updateCameraDiagnostics());
    // The scene can be created before Phaser's first DOM measurement on
    // tall Telegram WebViews. Force a scale refresh, then fit again after the
    // parent has been measured; otherwise the initial 560x520 boot size can
    // be stretched to portrait CSS dimensions and crop the island.
    this.scale.refresh();
    this.time.delayedCall(120,()=>{
      // Phaser's RESIZE mode can retain its 560x520 boot buffer when a
      // Telegram WebView mounts the canvas into a fixed, full-screen parent.
      // Read the actual parent box and resize the backing game buffer before
      // fitting the camera; CSS-only stretching makes the island appear
      // stranded in a corner even when the DOM canvas fills the phone.
      const parentRect=this.game.canvas.parentElement?.getBoundingClientRect();
      const measuredWidth=Math.max(1,Math.round(parentRect?.width||this.scale.gameSize.width));
      const measuredHeight=Math.max(1,Math.round(parentRect?.height||this.scale.gameSize.height));
      if(Math.abs(this.scale.gameSize.width-measuredWidth)>2||Math.abs(this.scale.gameSize.height-measuredHeight)>2){
        this.scale.resize(measuredWidth,measuredHeight);
      }
      const size=this.scale.gameSize;
      this.fitCameraToViewport(size.width,size.height);
      this.layoutBuildingInterior();
    });
    this.input.keyboard?.on("keydown-PLUS",()=>this.zoomCamera(0.15));
    this.input.keyboard?.on("keydown-MINUS",()=>this.zoomCamera(-0.15));
    this.input.keyboard?.on("keydown-HOME",()=>this.resetCamera());
    EventBus.emit("farm-ready",this.getSnapshot());
  }
  private addOceanIslandBackdrop(){
    // NOVARA's farm is a continuous island world: ocean surrounds a raised
    // landmass, while all existing farm and exploration content stays intact.
    this.cameras.main.setBackgroundColor("#397f9a");
    const ocean=this.add.tileSprite(420,390,4200,3200,"novara-tile-water").setDepth(-22).setAlpha(1);
    ocean.setTint(0x8ed7e6);
    if(!this.reducedMotion)this.tweens.add({targets:ocean,tilePositionX:32,tilePositionY:-18,duration:24000,repeat:-1,ease:"Sine.InOut"});
    const cliff=this.add.graphics().setDepth(-18);
    cliff.fillStyle(0x344f4b,0.96);cliff.fillEllipse(420,397,1810,1420);
    cliff.fillStyle(0x536f55,1);cliff.fillEllipse(420,377,1782,1392);
    cliff.fillStyle(0x8a7654,1);cliff.fillEllipse(420,360,1750,1360);
    cliff.fillStyle(0xc6b27e,1);cliff.fillEllipse(420,350,1726,1338);
    cliff.fillStyle(0x9bc875,1);cliff.fillEllipse(420,338,1696,1310);
    cliff.fillStyle(0x7fae5e,0.46);cliff.fillEllipse(420,338,1648,1260);
    const rim=this.add.graphics().setDepth(-17.5);
    rim.lineStyle(15,0x4b684f,0.9);rim.strokeEllipse(420,382,1792,1400);
    rim.lineStyle(8,0x8b6948,0.96);rim.strokeEllipse(420,366,1752,1360);
    rim.lineStyle(3,0xe4d09a,0.9);rim.strokeEllipse(420,352,1726,1338);
    const meadow=this.add.tileSprite(420,338,1696,1310,"novara-world-grass").setDepth(-12);
    const mask=this.make.graphics({x:0,y:0});
    mask.fillStyle(0xffffff,1);mask.fillEllipse(420,338,1696,1310);
    meadow.setMask(mask.createGeometryMask());
    const surf=this.add.graphics().setDepth(-11.5);
    surf.lineStyle(2,0xe2fbf4,0.74);surf.strokeEllipse(420,350,1734,1345);
    surf.lineStyle(1,0x62c3d4,0.82);surf.strokeEllipse(420,350,1760,1370);
    const foamSpots:Array<[number,number,number]>=[[-380,160,1],[-300,-170,0],[15,-300,1],[470,-315,0],[900,-205,1],[1210,90,0],[1290,450,1],[1150,800,0],[790,1030,1],[340,1055,0],[-110,980,1],[-390,690,0],[-455,430,1],[-430,290,0]];
    foamSpots.forEach(([x,y,variant],i)=>{
      const foam=this.add.ellipse(x,y,variant?34:23,variant?7:5,0xe8fbf3,0.72).setDepth(-11.2);
      const glint=this.add.ellipse(x-5,y-1,variant?13:9,2,0xffffff,0.8).setDepth(-11.1);
      if(!this.reducedMotion)this.tweens.add({targets:[foam,glint],x:x+(i%2?8:-7),alpha:0.3,duration:1900+(i%5)*260,yoyo:true,repeat:-1,delay:i*115,ease:"Sine.InOut"});
    });
    const waveLayer=this.add.container(0,0).setDepth(-20.5);
    for(let i=0;i<18;i++){
      const x=-500+((i*173)%1900),y=-300+((i*257)%1400);
      const wave=this.add.ellipse(x,y,22+(i%4)*10,2,0xd7f4ec,0.26).setRotation((i%5-2)*0.12);
      waveLayer.add(wave);
      if(!this.reducedMotion)this.tweens.add({targets:wave,x:x+(i%2?26:-22),alpha:0.08,duration:2600+(i%6)*430,yoyo:true,repeat:-1,delay:i*120,ease:"Sine.InOut"});
    }
  }
  private addWorldEdgeGarden(){
    const ground=this.add.graphics().setDepth(-4);
    const patches:[number,number,number,number][]=[[-250,-55,230,92],[650,-45,240,100],[-250,565,250,100],[650,570,250,110],[-110,255,92,180],[610,260,100,170]];
    patches.forEach(([x,y,w,h],index)=>{
      ground.fillStyle(index%2?0x719c52:0x9bc978,0.42);ground.fillEllipse(x+w/2,y+h/2,w,h);
      ground.lineStyle(2,0x638b4a,0.24);ground.strokeEllipse(x+w/2,y+h/2,w-8,h-8);
      for(let i=0;i<14;i++){
        const fx=x+12+((i*37+index*13)%(Math.max(20,w-24)));
        const fy=y+10+((i*23+index*19)%(Math.max(20,h-20)));
        ground.fillStyle(i%4===0?0xffe6a0:i%4===1?0xf5f0cb:i%4===2?0xd4e7a0:0xf1b2a6,0.78);ground.fillCircle(fx,fy,i%5===0?2:1.6);
      }
    });
    const stones:[[number,number],[number,number],[number,number],[number,number],[number,number],[number,number],[number,number],[number,number]]=[
      [-300,150],[-270,180],[790,165],[820,188],[-285,620],[-255,650],[780,615],[815,640]
    ];
    stones.forEach(([x,y],index)=>{
      ground.fillStyle(0x536d43,0.2);ground.fillEllipse(x+2,y+5,19,8);
      ground.fillStyle(index%2?0xa9a18b:0xc6b995,0.96);ground.fillEllipse(x,y,15,8);
      ground.fillStyle(0xe4dcc6,0.62);ground.fillEllipse(x-3,y-2,6,2);
    });
    const edgeFlowers=this.add.graphics().setDepth(-3.8);
    const flowerClusters:[[number,number],[number,number],[number,number],[number,number],[number,number],[number,number],[number,number],[number,number]]=[
      [-325,285],[-300,330],[765,280],[805,320],[-315,700],[-260,745],[760,690],[800,750]
    ];
    flowerClusters.forEach(([x,y],index)=>{
      for(let i=0;i<7;i++){
        const px=x+(i%3)*7-6,py=y+Math.floor(i/3)*6-(i%2)*2;
        edgeFlowers.fillStyle(0x4f8c4d,1);edgeFlowers.fillRect(px,py+2,1,4);
        edgeFlowers.fillStyle([0xf6d879,0xf4b4af,0xf3eee0,0xb9d8ef][(i+index)%4],0.96);
        edgeFlowers.fillCircle(px,py,2);
        edgeFlowers.fillStyle(0xfff6dd,0.9);edgeFlowers.fillCircle(px,py,0.8);
      }
    });
    const edgeTrees:[number,number,string,number,boolean][]=[
      [-145,66,"novara-pixel-oak",1.25,false],
      [690,52,"novara-pixel-cherry",1.2,true],
      [-150,472,"novara-pixel-willow",1.22,true],
      [694,492,"novara-pixel-autumn",1.2,false],
      [-350,-230,"novara-pixel-cherry",1.0,false],
      [825,-235,"novara-pixel-oak",0.95,true],
      [-360,735,"novara-pixel-autumn",1.02,true],
      [1100,835,"novara-pixel-willow",1.08,false],
      [-390,300,"novara-pixel-oak",0.82,true],
      [930,360,"novara-pixel-cherry",0.86,false],
      [90,835,"novara-pixel-willow",0.92,true],
      [575,840,"novara-pixel-autumn",0.9,false]
    ];
    edgeTrees.forEach(([x,y,key,scale,flip],index)=>{
      if(!this.textures.exists(key))return;
      const shadow=this.add.ellipse(x+5,y+15,52,15,0x385d3b,0.2).setDepth(-3.2);
      const tree=this.add.image(x,y,key).setDepth(-3).setScale(scale).setFlipX(flip);
      // The outer-garden trees are the first safe placement group. Their
      // footprints are conservative collision boxes; animated canopy sway
      // remains visual and does not affect placement geometry.
      this.movableEdgeTrees.push({display:tree,shadow,shadowOffsetX:5,shadowOffsetY:15,item:{id:`edge-tree-${index}`,kind:"tree",x,y,width:48*scale,height:64*scale,rotation:0}});
      if(!this.reducedMotion)this.tweens.add({targets:tree,angle:index%2?1.2:-1.2,duration:2600+index*210,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
  }
  private addExplorationWorld(){
    // A new walkable countryside loop links the main farm to a glasshouse,
    // fruit orchard and produce stall. It is visual/navigation-only.
    const ground=this.add.graphics().setDepth(-4.35);
    ground.fillStyle(0x6c9851,0.52);ground.fillEllipse(795,302,350,205);
    ground.fillStyle(0xa6c978,0.35);ground.fillEllipse(790,294,310,174);
    ground.fillStyle(0x719a54,0.46);ground.fillEllipse(860,683,420,300);
    ground.fillStyle(0xa7c67a,0.24);ground.fillEllipse(858,675,382,264);
    ground.fillStyle(0x526e43,0.18);ground.fillEllipse(986,438,210,105);
    for(let i=0;i<58;i++){
      const x=632+((i*79)%468),y=478+((i*53)%420);
      if((x>690&&x<1050&&y>548&&y<810&&i%3!==0)||(x>680&&x<900&&y<360))continue;
      ground.fillStyle(i%4===0?0x6d9851:i%4===1?0xb5d184:i%4===2?0x8eb967:0xd5dba0,0.65);
      ground.fillEllipse(x,y,2+(i%3),1.5+(i%2));
    }
    for(let i=0;i<24;i++){
      const x=660+((i*67)%430),y=520+((i*41)%370);
      ground.fillStyle([0xf3d879,0xf3b6bd,0xfff2d1,0xc4d9ed][i%4],0.9);
      ground.fillCircle(x,y,1.8+(i%3)*0.25);
      ground.fillStyle(0x4e8749,0.95);ground.fillRect(x-0.5,y+2,1,3);
    }
    // Soft earth lips and repeating cobbles create a readable route to each area.
    const paths=this.add.container(0,0).setDepth(-3.75);
    const route=(x:number,y:number,width:number,height:number,angle=0)=>{
      const shadow=this.add.ellipse(x,y+4,width+8,height+7,0x3c4f32,0.17).setRotation(angle);
      const earth=this.add.tileSprite(x,y,width+5,height+5,"novara-tile-soil").setAlpha(0.38).setRotation(angle);
      const stone=this.add.tileSprite(x,y,width,height,"novara-tile-cobble").setAlpha(0.98).setRotation(angle);
      paths.add([shadow,earth,stone]);
    };
    route(590,325,150,23,-0.04);
    route(705,350,24,95,-0.06);
    route(765,423,132,22,0.04);
    route(845,500,23,105,0.02);
    route(920,560,155,22,-0.02);
    route(890,705,25,130,0.03);
    route(990,785,165,22,0.02);
    // Raised stone plinth and original 2.5D glasshouse art.
    this.add.ellipse(790,327,220,43,0x2e4430,0.26).setDepth(2.9);
    const plinth=this.add.graphics().setDepth(3.05);
    plinth.fillStyle(0x73513a,1);plinth.fillRoundedRect(691,302,198,33,5);
    plinth.fillStyle(0xc8b58b,1);plinth.fillRoundedRect(696,298,188,29,4);
    plinth.fillStyle(0xe5d6b0,0.94);plinth.fillRect(701,301,177,3);
    for(let stone=0;stone<13;stone++){
      const sx=700+stone*14;
      plinth.fillStyle(stone%2?0x9b967d:0xbab08d,0.95);
      plinth.fillRoundedRect(sx,320+(stone%2)*2,11,6,1);
      plinth.fillStyle(0xe0d5b8,0.7);plinth.fillRect(sx+1,321+(stone%2)*2,5,1);
    }
    const glassGlow=this.add.ellipse(790,269,125,60,0xffdc92,0.13).setDepth(3.45);
    this.tweens.add({targets:glassGlow,alpha:0.2,scaleX:1.08,duration:3300,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    const greenhouse=this.add.image(790,326,"novara-glasshouse").setDisplaySize(194,172).setOrigin(0.5,0.96).setDepth(3.85);
    const greenhouseYard=this.add.graphics().setDepth(3.91);
    greenhouseYard.fillStyle(0x73513a,1);greenhouseYard.fillRoundedRect(680,325,42,15,3);greenhouseYard.fillRoundedRect(858,325,43,15,3);
    greenhouseYard.fillStyle(0xb47c4e,1);greenhouseYard.fillRect(683,326,36,4);greenhouseYard.fillRect(861,326,37,4);
    for(let i=0;i<8;i++){
      const x=686+i*3.8,y=322-(i%2)*2;
      greenhouseYard.fillStyle([0xf2c86d,0xed9fa8,0xf3edcf,0xc4d8eb][i%4],0.98);
      greenhouseYard.fillCircle(x,y,2.2);greenhouseYard.fillStyle(0x51864b,1);greenhouseYard.fillRect(x-0.5,y+2,1,4);
    }
    for(let i=0;i<5;i++){
      const x=864+i*6,y=322-(i%2)*2;
      greenhouseYard.fillStyle(i%2?0xf2c86d:0xed9fa8,0.98);greenhouseYard.fillCircle(x,y,2);
      greenhouseYard.fillStyle(0x51864b,1);greenhouseYard.fillRect(x,y+2,1,4);
    }
    greenhouseYard.fillStyle(0x805438,1);greenhouseYard.fillRoundedRect(893,300,14,25,2);
    greenhouseYard.fillStyle(0xb47b4a,1);greenhouseYard.fillRoundedRect(891,297,18,6,2);
    greenhouseYard.lineStyle(1,0x704b35,0.9);greenhouseYard.lineBetween(897,302,897,321);
    greenhouseYard.fillStyle(0x8fc4b3,0.95);greenhouseYard.fillRoundedRect(896,302,8,11,1);
    this.events.on("novara-night-alpha",(alpha:number)=>{
      glassGlow.setAlpha(0.08+alpha*0.23);
      greenhouse.setTint(Phaser.Display.Color.GetColor(255-alpha*13,255-alpha*20,255-alpha*7));
    });
    // A low grape trellis adds a layered garden edge and a new walking landmark.
    const trellis=this.add.graphics().setDepth(3.72);
    trellis.fillStyle(0x4e6f43,0.2);trellis.fillEllipse(645,389,80,11);
    trellis.lineStyle(3,0x79583a,0.96);trellis.lineBetween(615,357,615,398);trellis.lineBetween(675,357,675,398);
    trellis.lineStyle(2,0xb78a5a,0.9);trellis.lineBetween(615,364,675,364);trellis.lineBetween(615,381,675,381);
    for(let i=0;i<7;i++){
      const x=620+i*8,y=367+(i%3)*6;
      trellis.lineStyle(1.4,0x4a8047,0.95);trellis.lineBetween(x,359,x-2,394);
      trellis.fillStyle(0x659b52,0.95);trellis.fillEllipse(x-4,y,8,4);trellis.fillEllipse(x+3,y+5,8,4);
      trellis.fillStyle(i%2?0x825aa1:0x6e8fbd,0.98);trellis.fillCircle(x-2,y+2,2);trellis.fillCircle(x+3,y+6,2);
    }
    // Orchard rows have a soft clearing, low fences and a gently winding path.
    const orchardFence=this.add.graphics().setDepth(3.3);
    orchardFence.fillStyle(0x506744,0.16);orchardFence.fillEllipse(855,686,420,244);
    orchardFence.lineStyle(4,0xe4d2a5,0.95);
    orchardFence.lineBetween(666,564,834,564);orchardFence.lineBetween(914,564,1062,564);
    orchardFence.lineBetween(666,564,666,811);orchardFence.lineBetween(1062,564,1062,811);orchardFence.lineBetween(666,811,1062,811);
    orchardFence.fillStyle(0x765039,1);orchardFence.fillRoundedRect(830,552,7,25,2);orchardFence.fillRoundedRect(911,552,7,25,2);
    orchardFence.lineStyle(2,0xb98555,0.95);orchardFence.lineBetween(837,558,911,558);orchardFence.lineBetween(837,569,911,569);
    for(let x=674;x<1060;x+=34){
      orchardFence.fillStyle(0xf4e5c2,1);orchardFence.fillRoundedRect(x-3,555,6,20,2);orchardFence.fillRoundedRect(x-3,801,6,20,2);
    }
    for(let y=573;y<805;y+=35){
      orchardFence.fillStyle(0xf4e5c2,1);orchardFence.fillRoundedRect(657,y-3,19,6,2);orchardFence.fillRoundedRect(1052,y-3,19,6,2);
    }
    const orchardTrees:[[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number]]=[
      [710,625,0.92],[820,605,1.02],[955,630,0.94],[750,755,0.88],[895,760,1.04],[1010,744,0.91]
    ];
    orchardTrees.forEach(([x,y,scale],index)=>{
      const shadow=this.add.ellipse(x+3,y-4,62*scale,17*scale,0x2f4731,0.22).setDepth(3.42+y*0.0001);
      const tree=this.add.image(x,y,"novara-orchard-tree").setDisplaySize(74*scale,96*scale).setOrigin(0.5,0.94).setDepth(3.5+y*0.0001);
      this.movableEdgeTrees.push({display:tree,shadow,shadowOffsetX:3,shadowOffsetY:-4,depthByY:{base:3.5,factor:0.0001},shadowDepthByY:{base:3.42,factor:0.0001},item:{id:`orchard-tree-${index}`,kind:"tree",x,y,width:74*scale,height:96*scale,rotation:0}});
      if(!this.reducedMotion)this.tweens.add({targets:tree,angle:index%2?1.5:-1.5,duration:3100+index*190,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*120});
    });
    this.createOrchardSeasonDecor();
    // Produce stall, warm lantern and fruit baskets make the far end readable.
    this.add.ellipse(1000,458,148,23,0x334a32,0.23).setDepth(3.45);
    this.add.image(1000,456,"novara-orchard-stall").setDisplaySize(156,122).setOrigin(0.5,0.94).setDepth(3.9);
    const stallLantern=this.add.container(1000,391).setDepth(4.2);
    const lanternArt=this.add.graphics();
    lanternArt.fillStyle(0x765039,1);lanternArt.fillRoundedRect(-5,-9,10,14,2);
    lanternArt.fillStyle(0xffdf98,0.9);lanternArt.fillRoundedRect(-3,-7,6,10,1);
    stallLantern.add(lanternArt);
    this.tweens.add({targets:stallLantern,angle:4,duration:1650,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    const stallGlow=this.add.circle(1000,402,30,0xffd98a,0.07).setDepth(4.15);
    this.events.on("novara-night-alpha",(alpha:number)=>stallGlow.setAlpha(alpha*0.5));
    // An orchard keeper provides scale and gentle motion near the new greenhouse.
    const keeper=this.add.container(700,465).setDepth(4.25);
    const keeperShadow=this.add.ellipse(0,14,28,7,0x30462e,0.22);
    const keeperBody=this.add.graphics();
    keeperBody.fillStyle(0x3d6546,1);keeperBody.fillRoundedRect(-8,-16,16,20,3);
    keeperBody.fillStyle(0x557d50,1);keeperBody.fillRoundedRect(-6,-15,12,16,2);
    keeperBody.fillStyle(0xcaa269,1);keeperBody.fillRoundedRect(-7,-3,14,8,2);
    keeperBody.fillStyle(0xf0d8b1,1);keeperBody.fillCircle(0,-24,8);
    keeperBody.fillStyle(0x73513b,1);keeperBody.fillRect(-7,-31,14,5);keeperBody.fillTriangle(-10,-28,0,-36,10,-28);
    keeperBody.fillStyle(0x4a3329,1);keeperBody.fillCircle(-3,-25,1);keeperBody.fillCircle(3,-25,1);
    keeperBody.fillStyle(0xd68b75,1);keeperBody.fillEllipse(0,-20,4,2);
    keeperBody.fillStyle(0x4c6f46,1);keeperBody.fillRect(-11,-14,4,13);keeperBody.fillRect(7,-14,4,13);
    keeperBody.fillStyle(0x634a37,1);keeperBody.fillRoundedRect(-7,5,5,9,1);keeperBody.fillRoundedRect(2,5,5,9,1);
    const keeperCan=this.add.graphics();
    keeperCan.fillStyle(0x7e9fa0,1);keeperCan.fillRoundedRect(11,-7,12,9,2);
    keeperCan.lineStyle(2,0x5e7e80,0.95);keeperCan.strokeRoundedRect(11,-7,12,9,2);keeperCan.lineBetween(22,-3,28,-7);keeperCan.lineBetween(28,-7,30,-5);
    keeperCan.fillStyle(0xb4d6cc,0.95);keeperCan.fillCircle(17,-4,2);
    keeper.add([keeperShadow,keeperBody,keeperCan]);
    if(!this.reducedMotion){
      this.tweens.add({targets:keeperBody,scaleY:1.025,duration:1550,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      this.tweens.add({targets:keeperCan,angle:7,duration:1200,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      this.tweens.add({targets:keeper,y:463,duration:2350,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    // A short sprinkler arc animates around the orchard flower border.
    const droplets=this.add.container(0,0).setDepth(4.3);
    for(let i=0;i<5;i++){
      const drop=this.add.ellipse(683+i*7,448-(i%3)*4,2,4,0x95dceb,0.75);
      droplets.add(drop);
      if(!this.reducedMotion)this.tweens.add({targets:drop,y:drop.y+13,alpha:0.1,duration:750+i*75,delay:i*160,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    // Additional orchard lamps share the same day/night signal as the farmhouse.
    [[750,338],[1052,570]].forEach(([x,y],index)=>{
      const glow=this.add.circle(x,y,26,0xffd98a,0.08).setDepth(4.45).setAlpha(0);
      const core=this.add.circle(x,y,10,0xffe7ad,0.12).setDepth(4.46).setAlpha(0);
      this.events.on("novara-night-alpha",(alpha:number)=>{glow.setAlpha(alpha*0.38);core.setAlpha(alpha*0.58);});
      if(!this.reducedMotion)this.tweens.add({targets:[glow,core],scale:1.12,duration:1900+index*220,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    // A bench and a flower border make the orchard feel like a destination.
    const bench=this.add.graphics().setDepth(4.05);
    bench.fillStyle(0x4e422f,0.18);bench.fillEllipse(895,797,64,9);
    bench.fillStyle(0x755039,1);bench.fillRoundedRect(867,779,58,7,2);
    bench.fillStyle(0xb47c4c,1);bench.fillRoundedRect(870,777,52,5,2);
    bench.fillStyle(0x765039,1);bench.fillRect(875,784,4,14);bench.fillRect(913,784,4,14);
    bench.fillStyle(0xd4ab78,0.9);bench.fillRect(873,781,47,1);
    const flowerbed=this.add.graphics().setDepth(4.02);
    flowerbed.fillStyle(0x4e7c44,0.94);flowerbed.fillEllipse(866,814,42,10);
    for(let i=0;i<7;i++){
      const x=849+i*5.5;
      flowerbed.lineStyle(1,0x4d8149,0.95);flowerbed.lineBetween(x,813,x-1,803-(i%2)*3);
      flowerbed.fillStyle([0xf2c96d,0xf0a2b1,0xf2eee0][i%3],0.98);flowerbed.fillCircle(x-1,803-(i%2)*3,2.2);
      flowerbed.fillStyle(0xfff5d2,0.92);flowerbed.fillCircle(x-1.2,803-(i%2)*3,0.7);
    }
    this.setWorldTime(this.worldHour);
  }
  private createOrchardSeasonDecor(){
    if(this.orchardSeasonLayer){
      for(const child of [...this.orchardSeasonLayer.list]){
        if(child instanceof Phaser.GameObjects.Container){
          for(const nested of [...child.list])this.tweens.killTweensOf(nested);
        }
        this.tweens.killTweensOf(child);
      }
      this.orchardSeasonLayer.destroy(true);
      this.orchardSeasonLayer=undefined;
    }
    const layer=this.add.container(0,0).setDepth(3.64);
    this.orchardSeasonLayer=layer;
    const trees:[[number,number],[number,number],[number,number],[number,number],[number,number],[number,number]]=[
      [710,625],[820,605],[955,630],[750,755],[895,760],[1010,744]
    ];
    trees.forEach(([defaultX,defaultY],index)=>{
      const entry=this.movableEdgeTrees.find(item=>item.item.id===`orchard-tree-${index}`);
      const x=entry?.item.x??defaultX,y=entry?.item.y??defaultY;
      const treeDecor=this.add.container(x,y);
      const canopy=this.add.graphics();
      if(this.seasonName==="Spring"){
        for(let petal=0;petal<7;petal++){
          const px=-18+((petal*13+index*7)%38),py=-81+((petal*9+index*5)%24);
          canopy.fillStyle(petal%3===0?0xfff3dc:petal%2?0xf2afc2:0xffd9e5,0.92);
          canopy.fillCircle(px,py,2.2);
          canopy.fillStyle(0xfff4cb,0.95);canopy.fillCircle(px-0.3,py-0.2,0.8);
        }
      }else if(this.seasonName==="Summer"){
        for(let fruit=0;fruit<4;fruit++){
          const px=-13+((fruit*13+index*5)%27),py=-59+((fruit*7+index*3)%20);
          canopy.fillStyle(0xe6bd60,0.98);canopy.fillEllipse(px,py,5,7);
          canopy.fillStyle(0xffe7a4,0.9);canopy.fillRect(px-1,py-2,1,3);
          canopy.fillStyle(0x4e8346,1);canopy.fillRect(px,py-6,2,3);
        }
      }else if(this.seasonName==="Autumn"){
        for(let leaf=0;leaf<6;leaf++){
          const px=-20+((leaf*11+index*9)%42),py=-53+((leaf*9+index*4)%54);
          canopy.fillStyle([0xe68b3b,0xe3bd59,0xb85c45][(leaf+index)%3],0.95);
          canopy.fillEllipse(px,py,5,3);
          canopy.fillStyle(0x8a5a39,0.75);canopy.fillRect(px,py-1,2,1);
        }
      }else{
        canopy.fillStyle(0xf5fbff,0.88);
        canopy.fillEllipse(-10,-68,20,5);canopy.fillEllipse(9,-58,18,4);
        canopy.fillStyle(0xe2edf0,0.92);canopy.fillEllipse(0,-46,29,4);
      }
      treeDecor.add(canopy);
      layer.add(treeDecor);
      if(entry)entry.seasonDecor=treeDecor;
      if(!this.reducedMotion&&this.seasonName!=="Winter"){
        this.tweens.add({targets:canopy,angle:index%2?1.8:-1.8,duration:3300+index*210,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*80});
      }
    });
  }
  setTreePlacementMode(enabled:boolean):boolean{
    this.edgeTreePlacementMode=enabled;
    EventBus.emit("tree-placement-mode",enabled);
    if(!enabled){
      if(this.movingEdgeTree)this.finishMovingEdgeTree(false);
      this.selectedEdgeTreeIndex=null;
      this.movableEdgeTrees.forEach(entry=>entry.display.clearTint());
    }
    return this.edgeTreePlacementMode;
  }
  rotateSelectedEdgeTree():boolean{
    const index=this.selectedEdgeTreeIndex;
    if(!this.edgeTreePlacementMode||index===null)return false;
    const entry=this.movableEdgeTrees[index];
    if(!entry)return false;
    const rotated=rotatePlaceable(entry.item,1);
    const result=canPlace(rotated,this.movableEdgeTrees.filter((_,i)=>i!==index).map(other=>other.item),FARM_WORLD_BOUNDS,16);
    if(!result.ok)return false;
    entry.item=result.item;
    this.tweens.killTweensOf(entry.display);
    entry.display.setAngle(entry.item.rotation).setTint(0xf1d06a);
    entry.seasonDecor?.setAngle(entry.item.rotation);
    if(entry.item.rotation===0&&!this.reducedMotion){
      this.tweens.add({targets:entry.display,angle:index%2?1.2:-1.2,duration:2600+index*210,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    this.persistEdgeTreeLayout();
    return true;
  }
  cancelTreePlacement(){
    this.setTreePlacementMode(false);
  }
  private finishMovingEdgeTree(commit:boolean){
    const moving=this.movingEdgeTree;
    if(!moving)return;
    const entry=this.movableEdgeTrees[moving.index];
    if(entry){
      if(commit&&moving.valid){entry.item={...entry.item,x:entry.display.x,y:entry.display.y};this.persistEdgeTreeLayout();}
      else entry.display.setPosition(entry.item.x,entry.item.y);
      entry.shadow?.setPosition(entry.item.x+(entry.shadowOffsetX||0),entry.item.y+(entry.shadowOffsetY||0));
      entry.seasonDecor?.setPosition(entry.item.x,entry.item.y).setAngle(entry.item.rotation);
      if(entry.depthByY)entry.display.setDepth(entry.depthByY.base+entry.item.y*entry.depthByY.factor);
      if(entry.shadowDepthByY)entry.shadow?.setDepth(entry.shadowDepthByY.base+entry.item.y*entry.shadowDepthByY.factor);
      entry.display.setTint(this.edgeTreePlacementMode&&this.selectedEdgeTreeIndex===moving.index?0xf1d06a:0xffffff);
    }
    this.movingEdgeTree=null;
  }
  private persistEdgeTreeLayout(){
    try{
      window.localStorage.setItem(this.edgeTreeLayoutKey,JSON.stringify(this.movableEdgeTrees.map(entry=>entry.item)));
    }catch{
      // Private browsing or storage quotas must never interrupt farm play.
    }
  }
  private restoreSavedEdgeTreeLayout(){
    try{
      const parsed=parseSavedLayout(window.localStorage.getItem(this.edgeTreeLayoutKey));
      if(!parsed.length)return;
      const savedById=new Map(parsed.map(item=>[item.id,item]));
      // Start with the complete saved layout, then selectively reset only
      // invalid saved objects. This supports older saves and trees moved as a
      // group without discarding every valid placement when one item conflicts.
      const layout=this.movableEdgeTrees.map(entry=>savedById.get(entry.item.id)??entry.item);
      for(let pass=0;pass<layout.length;pass++){
        const invalid=layout.map((item,index)=>!canPlace(item,layout.filter((_,other)=>other!==index),FARM_WORLD_BOUNDS,16).ok);
        if(!invalid.some(Boolean))break;
        const invalidSavedIndex=invalid.findIndex((isInvalid,index)=>isInvalid&&savedById.has(layout[index].id));
        if(invalidSavedIndex<0)throw new Error("Invalid authored tree layout");
        layout[invalidSavedIndex]=this.movableEdgeTrees[invalidSavedIndex].item;
      }
      const checked=layout.map((item,index)=>{
        const result=canPlace(item,layout.filter((_,other)=>other!==index),FARM_WORLD_BOUNDS,16);
        if(!result.ok)throw new Error("Invalid authored tree layout");
        return savedById.has(item.id)?result.item:item;
      });
      const byId=new Map(checked.map(item=>[item.id,item]));
      this.movableEdgeTrees.forEach(entry=>{
        const saved=byId.get(entry.item.id);
        if(!saved)return;
        entry.item=saved;
        entry.display.setPosition(saved.x,saved.y).setAngle(saved.rotation);
        entry.shadow?.setPosition(saved.x+(entry.shadowOffsetX||0),saved.y+(entry.shadowOffsetY||0));
        entry.seasonDecor?.setPosition(saved.x,saved.y).setAngle(saved.rotation);
        if(entry.depthByY)entry.display.setDepth(entry.depthByY.base+saved.y*entry.depthByY.factor);
        if(entry.shadowDepthByY)entry.shadow?.setDepth(entry.shadowDepthByY.base+saved.y*entry.shadowDepthByY.factor);
        if(saved.rotation!==0)this.tweens.killTweensOf(entry.display);
        // The authored sway tween is already active for unrotated trees.
      });
    }catch{
      // Ignore stale/corrupt local layouts and keep the original farm layout.
    }
  }
  private handleWorldTap(pointer:Phaser.Input.Pointer){
    if(this.interior){
      const room=this.interiorKind;
      this.closeBuildingInterior();
      if(room==="glasshouse")EventBus.emit("open-farm-tools","seeds");
      if(room==="market")EventBus.emit("open-farm-tools","market");
      return;
    }
    const px=pointer.worldX,py=pointer.worldY;
    if(this.guideCourier&&Phaser.Math.Distance.Between(px,py,this.guideCourier.x,this.guideCourier.y)<24){this.showCourierDialogue();return;}
    if(px>=330&&px<=390&&py>=145&&py<=185){this.animateFeedingStation(360,166,0xf0d18a);return;}
    if(px>=414&&px<=474&&py>=398&&py<=438){this.animateFeedingStation(444,418,0xb6d58a);return;}
    if(px>=383&&px<=531&&py>=23&&py<=128){this.openBuildingInterior("farmhouse");return;}
    if(px>=174&&px<=274&&py>=62&&py<=120){this.openBuildingInterior("barn");return;}
    if(px>=690&&px<=900&&py>=150&&py<=340){
      this.openBuildingInterior("glasshouse");
      this.moveFarmerTo(790,350);return;
    }
    if(px>=920&&px<=1085&&py>=330&&py<=465){
      this.openBuildingInterior("market");
      this.moveFarmerTo(1000,500);return;
    }
    if(px>=665&&px<=1070&&py>=560&&py<=820){
      this.showWorldLandmarkDialogue("MEADOWBROOK ORCHARD","Fruit trees change with the seasons. Follow the stone path to the market.",860,650);
      this.moveFarmerTo(px,py);return;
    }
    const col=Math.floor((pointer.worldX-104)/76),row=Math.floor((pointer.worldY-164)/76);
    if(col>=0&&col<4&&row>=0&&row<4){this.selected=row*4+col;this.moveFarmerTo(104+col*76+32,164+row*76+72);EventBus.emit("plot-selected",this.selected,this.plots[this.selected],this.getSnapshot());this.drawWorld();return;}
    this.moveFarmerTo(px,py);
  }
  private clampFarmCamera(){
    const camera=this.cameras.main;
    const scroll=clampFarmCameraScroll(camera.scrollX,camera.scrollY,camera.width,camera.height,camera.zoom,FARM_CAMERA_BOUNDS);
    camera.setScroll(scroll.scrollX,scroll.scrollY);
  }
  private fitCameraToViewport(width=this.scale.width,height=this.scale.height){
    const camera=this.cameras.main;
    // Phaser's RESIZE scale mode can deliver the new gameSize one frame before
    // camera.width/height reflect it. Calculate the fit and scroll from the
    // same live dimensions so portrait devices centre the island correctly.
    const viewportWidth=Math.max(1,width),viewportHeight=Math.max(1,height);
    // Keep the camera's actual viewport in lockstep with the RESIZE event.
    // On some Telegram WebViews the canvas CSS box resizes before Phaser's
    // camera viewport does; scroll calculations alone cannot correct that
    // mismatch because rendering still uses the stale camera rectangle.
    camera.setViewport(0,0,viewportWidth,viewportHeight);
    const fullWorldFit=Math.min(viewportWidth/FARM_WORLD_BOUNDS.width,viewportHeight/FARM_WORLD_BOUNDS.height);
    // Portrait phones need a wider farm view than the desktop homestead
    // frame: the tall island should remain legible without cropping the crop
    // beds, orchard and connected paths. Keep a moderate zoom so players can
    // still identify the farm world at phone scale, then pan/pinch to explore.
    const isPortraitPhone=viewportWidth<=760;
    const responsiveFit=isPortraitPhone?Math.max(fullWorldFit,0.52):Math.max(fullWorldFit,0.88);
    const fitZoom=clampFarmZoom(responsiveFit);
    // The island centre is the portrait anchor; desktop keeps the homestead
    // slightly right of centre to balance its wider viewport.
    const centerX=isPortraitPhone?420:500;
    const centerY=isPortraitPhone?338:450;
    camera.setZoom(fitZoom);
    const scroll=farmCameraScrollForCenter(centerX,centerY,viewportWidth,viewportHeight,fitZoom,FARM_CAMERA_BOUNDS);
    camera.setScroll(scroll.scrollX,scroll.scrollY);
    // Rebuild the camera transform immediately after changing its viewport,
    // zoom and scroll. Telegram WebViews can capture the first frame while
    // Phaser still holds the previous worldView/matrix from a location jump.
    camera.preRender();
    this.updateCameraDiagnostics();
  }
  private updateCameraDiagnostics(){
    const camera=this.cameras.main;
    const canvas=this.game.canvas;
    canvas.dataset.farmCamera=JSON.stringify({
      viewportWidth:camera.width,viewportHeight:camera.height,zoom:camera.zoom,
      scrollX:camera.scrollX,scrollY:camera.scrollY,
      worldView:{x:camera.worldView.x,y:camera.worldView.y,width:camera.worldView.width,height:camera.worldView.height},
      cameraOrigin:{x:camera.originX,y:camera.originY},
      worldBounds:FARM_WORLD_BOUNDS,cameraBounds:FARM_CAMERA_BOUNDS
    });
  }
  public zoomCamera(delta:number,anchorX=this.cameras.main.width/2,anchorY=this.cameras.main.height/2){
    const camera=this.cameras.main;
    const nextZoom=clampFarmZoom(camera.zoom+delta);
    const scroll=farmCameraScrollAfterZoom(camera.scrollX,camera.scrollY,anchorX,anchorY,camera.zoom,nextZoom,camera.width,camera.height,FARM_CAMERA_BOUNDS);
    camera.setZoom(nextZoom);camera.setScroll(scroll.scrollX,scroll.scrollY);
  }
  public resetCamera(){this.fitCameraToViewport();}
  public openWorldInterior(kind:"farmhouse"|"barn"|"glasshouse"|"market"){this.openBuildingInterior(kind);}
  public focusWorldLocation(x:number,y:number,zoom=1.05){
    const camera=this.cameras.main;
    // Desktop viewports are much wider than the authored island, so apply a
    // stronger destination zoom there. Portrait phones keep the caller's
    // carefully framed zoom to avoid cropping the orchard rows.
    const responsiveZoom=zoom*(camera.width>760?1.8:1);
    const nextZoom=clampFarmZoom(responsiveZoom);
    camera.setZoom(nextZoom);
    camera.centerOn(x,y);
    this.clampFarmCamera();
  }
  setSeason(name:"Spring"|"Summer"|"Autumn"|"Winter"){if(this.seasonName===name)return;this.seasonName=name;this.drawWorld();this.createSeasonWeather();this.createOrchardSeasonDecor();}
  private createNightCycle(){
    // Keep the sky effects above the farm art but below building interiors and HUD.
    // These layers are created once, so crop redraws never reset the night ambience.
    this.nightOverlay=this.add.rectangle(280,260,4200,3200,0x101a3b,1).setOrigin(0.5).setDepth(18).setAlpha(0);
    const sky=this.add.container(0,0).setDepth(19).setAlpha(0);
    this.nightSky=sky;
    const moon=this.add.graphics();
    moon.fillStyle(0xf6edc5,0.96);moon.fillCircle(470,42,13);
    moon.fillStyle(0x101a3b,0.92);moon.fillCircle(476,37,12);
    moon.fillStyle(0xf6edc5,0.5);moon.fillCircle(451,51,1.4);moon.fillCircle(489,59,1);
    sky.add(moon);
    for(let i=0;i<52;i++){
      const x=18+((i*83)%1090),y=12+((i*47)%910);
      const star=this.add.circle(x,y,0.8+(i%3)*0.45,0xfff4cf,0.9);
      sky.add(star);
      this.tweens.add({targets:star,alpha:0.22,scale:0.65,duration:900+(i%5)*260,yoyo:true,repeat:-1,delay:i*95,ease:"Sine.InOut"});
    }
    // Fireflies drift above the meadow after dusk; they are decorative only.
    const fireflySpots:[[number,number],[number,number],[number,number],[number,number]]=[
      [74,326],[132,392],[286,344],[518,292]
    ];
    fireflySpots.forEach(([x,y],index)=>{
      const glow=this.add.circle(x,y,7,0xcaf28a,0.12);
      const light=this.add.circle(x,y,2,0xe7ffad,0.9);
      sky.add([glow,light]);
      this.tweens.add({targets:[glow,light],x:x+(index%2?8:-7),y:y-8,duration:2600+index*420,yoyo:true,repeat:-1,delay:index*380,ease:"Sine.InOut"});
      this.tweens.add({targets:glow,alpha:0.025,scale:0.55,duration:1150+index*170,yoyo:true,repeat:-1,delay:index*260,ease:"Sine.InOut"});
      this.tweens.add({targets:light,alpha:0.18,scale:0.65,duration:900+index*190,yoyo:true,repeat:-1,delay:index*310,ease:"Sine.InOut"});
    });
    this.setWorldTime(this.worldHour);
  }
  private addNightLandmarkLights(){
    // Small pools of warm light sit above the night tint, making the lamp and
    // glowing mushroom readable after dusk without changing gameplay state.
    const lights:Array<[number,number,number,number]>=[
      [345,139,0xffd98a,34],
      [482,389,0xb9e99a,27],
      [790,270,0xffd98a,52],
      [1000,402,0xffd98a,34],
      [1052,570,0xffcf78,38],
      [750,338,0xffd98a,30]
    ];
    lights.forEach(([x,y,color,radius],index)=>{
      const halo=this.add.circle(x,y,radius,color,0.075).setDepth(20).setAlpha(0);
      const core=this.add.circle(x,y,radius*0.42,color,0.12).setDepth(20).setAlpha(0);
      this.tweens.add({targets:halo,scale:1.13,duration:1900+index*330,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      this.tweens.add({targets:core,scale:0.88,duration:1450+index*270,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:180});
      this.events.on("novara-night-alpha",(alpha:number)=>{
        halo.setAlpha(alpha*0.42);
        core.setAlpha(alpha*0.58);
      });
    });
  }
  setReducedMotion(reduced:boolean){
    // Respect the device accessibility preference without freezing gameplay.
    // Ambient callbacks and seasonal particles are suppressed; remaining motion
    // is slowed so movement and farming feedback remain understandable.
    // Gameplay timers and server-authoritative crop progression remain unchanged.
    if(this.reducedMotion!==reduced){
      this.reducedMotion=reduced;
      // Rebuild weather only when the preference changes: reduced-motion
      // sessions allocate no seasonal particles or looping weather tweens.
      this.createSeasonWeather();
    }
    // Keep gameplay movement (farmer travel/tool actions) responsive; slow
    // remaining tweens and sprite animation instead of freezing the game loop.
    this.tweens.timeScale=reduced?0.35:1;
    this.anims.globalTimeScale=reduced?0.35:1;
  }
  setWorldTime(hour:number){
    this.worldHour=((hour%24)+24)%24;
    const darkness=this.worldHour<5?0.34:this.worldHour<7?0.34*(1-(this.worldHour-5)/2):this.worldHour<18?0:this.worldHour<20?0.34*((this.worldHour-18)/2):0.34;
    this.nightOverlay?.setAlpha(darkness);
    this.nightSky?.setAlpha(Phaser.Math.Clamp(darkness/0.34,0,1));
    this.events.emit("novara-night-alpha",Phaser.Math.Clamp(darkness/0.34,0,1));
  }
  getSnapshot(){return{plots:this.plots.map(p=>({...p})),selected:this.selected,seeds:{...this.seeds},inventory:{...this.inventory},tokens:this.tokens,xp:this.xp,selectedSeed:this.selectedSeed,market:this.market};}
  applyServerSnapshot(state:{plots:PlotState[];seeds:Record<string,number>;inventory:Record<string,number>;tokens:number;xp:number;market?:Array<{id:string;itemId:string;quantity:number;priceEach:number;sellerName?:string}>}){
    this.plots=state.plots.map(p=>({...p}));
    this.seeds={...state.seeds};this.inventory={...state.inventory};
    this.tokens=state.tokens;this.xp=state.xp;this.market=state.market||[];
    this.drawWorld();EventBus.emit("farm-state",this.getSnapshot());
  }
  selectSeed(id:FieldCropId){this.selectedSeed=id;EventBus.emit("farm-state",this.getSnapshot());}
  buySeed(id:FieldCropId){const crop=CROPS.find(x=>x.id===id)!;if(crop.unlockLevel>1)return{ok:false,message:`Reach XP Level ${crop.unlockLevel} to unlock ${crop.name}.`};if(this.tokens<crop.seedCost)return{ok:false,message:"Not enough NOVARA Tokens yet."};this.tokens-=crop.seedCost;this.seeds[id]=(this.seeds[id]||0)+1;this.drawWorld();EventBus.emit("farm-state",this.getSnapshot());return{ok:true,message:`A fresh packet of ${crop.name} seeds is yours!`};}
  plant(){const p=this.plots[this.selected];if(p.cropId)return{ok:false,message:"Choose an empty garden bed first."};if((this.seeds[this.selectedSeed]||0)<1)return{ok:false,message:"Your seed pouch is empty. Visit the Seed Market."};this.playFarmAction("plant",this.selected);this.seeds[this.selectedSeed]--;this.plots[this.selected]={cropId:this.selectedSeed,plantedAt:Date.now(),watered:false};this.changed();return{ok:true,message:"A tiny seed is in the soil. Give it a drink of water!"};}
  water(){const p=this.plots[this.selected];if(!p.cropId)return{ok:false,message:"Plant a seed before watering."};if(p.watered)return{ok:false,message:"This little plant has had enough water for now."};this.playFarmAction("water",this.selected);p.watered=true;this.changed();return{ok:true,message:"Splash! Your little plant is watered and happy."};}
  harvest(){const p=this.plots[this.selected];if(!p.cropId||cropStage(p)!==3)return{ok:false,message:"Not quite ready. Let your crop enjoy a little more sunshine."};if(!p.watered)return{ok:false,message:"Give your crop some water before harvesting."};const crop=CROPS.find(x=>x.id===p.cropId)!;this.playFarmAction("harvest",this.selected);this.playHarvestBurst(this.selected);this.inventory[crop.id]=(this.inventory[crop.id]||0)+crop.harvest;this.tokens+=crop.harvest*2;this.xp+=crop.xp;this.plots[this.selected]={cropId:null,plantedAt:null,watered:false};this.changed();return{ok:true,message:`Beautiful harvest! ${crop.harvest} ${crop.name} collected · +${crop.xp} XP.`};}
  private movePlotSelection(dx:number,dy:number){
    if(this.interior)return;
    const col=this.selected%4,row=Math.floor(this.selected/4);
    const nextCol=Phaser.Math.Clamp(col+dx,0,3),nextRow=Phaser.Math.Clamp(row+dy,0,3);
    const next=nextRow*4+nextCol;
    if(next===this.selected)return;
    this.selected=next;
    this.moveFarmerTo(104+nextCol*76+32,164+nextRow*76+72);
    EventBus.emit("plot-selected",this.selected,this.plots[this.selected],this.getSnapshot());
    this.drawWorld();
  }
  private changed(){this.drawWorld();EventBus.emit("farm-state",this.getSnapshot());}
  // Build an original four-frame pixel sprite sheet at runtime so no third-party art is bundled.
  private createFarmerSpriteSheet(){
    if(this.textures.exists("novara-farmer-walk"))return;
    const texture=this.textures.createCanvas("novara-farmer-walk",128,32);
    if(!texture)return;
    const ctx=texture.getContext();ctx.imageSmoothingEnabled=false;
    for(let frame=0;frame<4;frame++){
      const x=frame*32;
      const px=(dx:number,dy:number,w:number,h:number,color:string)=>{ctx.fillStyle=color;ctx.fillRect(x+dx,dy,w,h);};
      // Dark outline and alternating boots/legs keep the silhouette crisp at small scale.
      const stride=frame===1?2:frame===3?-2:0;
      px(9,23,7,7,"#493a32");px(17,23,7,7,"#493a32");
      px(10+stride,24,5,4,"#77503b");px(18-stride,24,5,4,"#77503b");
      px(10+stride,27,5,1,"#c18b5b");px(18-stride,27,5,1,"#c18b5b");
      px(11+stride,19,4,6,"#315b86");px(18-stride,19,4,6,"#315b86");
      // Warm shirt, shaded sleeves and blue overalls with straps and stitched pocket.
      px(9,13,15,8,"#9b6045");px(10,13,13,7,"#e0a06e");
      px(8+(frame%2),15,4,6,"#c98560");px(22-(frame%2),15,4,6,"#c98560");
      px(7+(frame%2),19,4,3,"#efb985");px(22-(frame%2),19,4,3,"#efb985");
      px(10,17,13,7,"#315f91");px(11,18,11,6,"#477fb0");
      px(12,14,3,6,"#e7b94f");px(19,14,3,6,"#e7b94f");
      px(13,19,6,4,"#376a9d");px(14,20,4,1,"#9dc1d4");
      px(14,15,1,1,"#f7d78c");px(19,15,1,1,"#f7d78c");
      px(12,22,2,1,"#a9c8d9");px(20,22,2,1,"#a9c8d9");
      // Face, ears, hairline, expressive eyes and a small smile.
      px(11,6,12,9,"#9b6045");px(12,6,10,8,"#efbd8c");
      px(9,8,2,4,"#d99569");px(23,8,2,4,"#d99569");
      px(11,6,3,2,"#80513a");px(20,6,3,2,"#80513a");
      px(14,10,2,2,"#49372d");px(19,10,2,2,"#49372d");
      px(16,12,2,1,"#d99569");px(15,14,4,1,"#a85c51");
      px(13,9,1,1,"#fff0d3");px(18,9,1,1,"#fff0d3");
      // Straw hat with brim shadow, band, stitch marks and a tiny sunflower pin.
      px(6,5,22,3,"#79502f");px(7,4,20,3,"#9a673d");
      px(10,1,14,5,"#c18a3d");px(11,1,12,4,"#e7b94f");
      px(13,0,9,2,"#f4d477");px(8,4,18,1,"#d69a3f");
      px(12,4,12,1,"#a86c35");px(17,3,2,1,"#ffe49a");
      px(22,4,2,1,"#f7dc8a");px(8,5,2,1,"#f7dc8a");
      // Small satchel strap and scarf add character without external textures.
      px(21,14,2,6,"#8b5b38");px(22,18,3,4,"#9b6745");
      px(13,14,5,2,"#c45e50");px(16,15,2,3,"#a94f45");
      px(15,16,1,1,"#f2b18d");
    }
    for(let frame=0;frame<4;frame++)texture.add(String(frame),0,frame*32,0,32,32);
    texture.refresh();
    this.anims.create({key:"novara-farmer-walk",frames:[0,1,2,3].map(frame=>({key:"novara-farmer-walk",frame:String(frame)})),frameRate:7,repeat:-1});
  }
  private addFeedingStations(){
    const makeTrough=(x:number,y:number,feedColor:number)=>{
      const station=this.add.container(x,y).setDepth(4);
      const shadow=this.add.ellipse(0,12,48,10,0x354b32,0.22);
      const legs=this.add.graphics();legs.fillStyle(0x765039);legs.fillRect(-18,1,4,12);legs.fillRect(14,1,4,12);
      const wood=this.add.graphics();wood.fillStyle(0x986541);wood.fillRoundedRect(-23,-5,46,13,3);wood.lineStyle(2,0x68442f);wood.strokeRoundedRect(-23,-5,46,13,3);
      wood.lineStyle(1,0xc08a5a,0.8);wood.lineBetween(-17,-2,17,-2);wood.lineBetween(-14,3,14,3);
      const feed=this.add.graphics();feed.fillStyle(feedColor);feed.fillEllipse(0,-6,30,7);feed.fillStyle(0xf8e6b2,0.9);feed.fillCircle(-7,-8,2);feed.fillCircle(1,-9,2);feed.fillCircle(8,-7,2);
      const label=this.add.text(0,19,"TAP TO FEED",{fontFamily:"Arial",fontSize:"7px",color:"#fff4d4",backgroundColor:"#536d43",padding:{x:4,y:2}}).setOrigin(0.5);
      station.add([shadow,legs,wood,feed,label]);
      this.tweens.add({targets:feed,y:-1,duration:1200,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      this.tweens.add({targets:station,alpha:0.94,duration:1800,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    };
    makeTrough(360,166,0xf0d18a);
    makeTrough(444,418,0xb6d58a);
  }
  private animateFeedingStation(x:number,y:number,color:number){
    // Cosmetic interaction only: no inventory, NOVARA balance or progression is changed.
    for(let i=0;i<9;i++){
      const angle=(Math.PI*2*i)/9,particle=this.add.circle(x+Math.cos(angle)*7,y-8+Math.sin(angle)*4,2.5,color,0.95).setDepth(25);
      this.tweens.add({targets:particle,x:x+Math.cos(angle)*22,y:y-22+Math.sin(angle)*13,alpha:0,scale:0.2,duration:560+(i%3)*80,ease:"Cubic.Out",onComplete:()=>particle.destroy()});
    }
    const hearts=this.add.container(x,y-30).setDepth(26);
    const heartArt=this.add.graphics();
    heartArt.fillStyle(0x8a4c46,0.9);heartArt.fillCircle(-4,0,5.5);heartArt.fillCircle(4,0,5.5);heartArt.fillTriangle(-9,1,9,1,0,12);
    heartArt.fillStyle(0xffb1a8,1);heartArt.fillCircle(-4,-1,4.2);heartArt.fillCircle(4,-1,4.2);heartArt.fillTriangle(-7.5,0,7.5,0,0,9.5);
    heartArt.fillStyle(0xffe1d0,0.85);heartArt.fillCircle(-5,-2,1.6);
    hearts.add(heartArt);
    this.tweens.add({targets:hearts,y:y-54,alpha:0,duration:800,ease:"Sine.Out",onComplete:()=>hearts.destroy()});
  }
  private addFarmyardDetails(){
    // A quiet work corner beside the cottage makes the yard feel inhabited.
    const corner=this.add.container(394,137).setDepth(4);
    const shadow=this.add.ellipse(0,10,54,9,0x354b32,0.2);
    const bench=this.add.graphics();
    bench.fillStyle(0x67442f);bench.fillRoundedRect(-22,-1,44,5,1);
    bench.fillStyle(0xa8754b);bench.fillRoundedRect(-24,-7,48,7,2);
    bench.lineStyle(1,0x70472f,0.9);bench.lineBetween(-18,-5,18,-5);
    bench.fillStyle(0x805438);bench.fillRect(-18,4,3,8);bench.fillRect(15,4,3,8);
    bench.fillStyle(0xc08a5a,0.9);bench.fillRect(-20,-9,40,2);
    const basket=this.add.graphics();
    basket.fillStyle(0x8b5a38);basket.fillRoundedRect(11,-12,13,10,2);
    basket.lineStyle(1,0xd4a56b,0.95);basket.lineBetween(12,-11,23,-11);basket.lineBetween(14,-10,14,-3);basket.lineBetween(20,-10,20,-3);
    basket.fillStyle(0xd96d43);basket.fillCircle(15,-14,3);basket.fillStyle(0xe7b94f);basket.fillCircle(21,-14,3);
    basket.fillStyle(0x5d9149);basket.fillEllipse(17,-17,5,3);
    const wateringCan=this.add.graphics();
    wateringCan.fillStyle(0x6e9eaa);wateringCan.fillRoundedRect(-34,-10,10,8,2);
    wateringCan.lineStyle(1.5,0x476d78,1);wateringCan.strokeRoundedRect(-34,-10,10,8,2);
    wateringCan.lineBetween(-34,-8,-39,-12);wateringCan.lineBetween(-24,-7,-21,-10);
    // Two seedling pots and a small hand fork turn the bench into a
    // believable potting station; these remain purely decorative props.
    const pots=this.add.graphics();
    [-12,-1].forEach((x,i)=>{
      pots.fillStyle(i===0?0xb87552:0xc58a5c,1);pots.fillRoundedRect(x-4,-13,8,7,1);
      pots.fillStyle(0x694b35,0.95);pots.fillEllipse(x,-13,7,2);
      pots.lineStyle(1,0x477c45,1);pots.lineBetween(x,-14,x-2,-21);pots.lineBetween(x,-14,x+3,-20);
      pots.fillStyle(0x75a958,1);pots.fillEllipse(x-2,-21,5,3);pots.fillEllipse(x+3,-20,5,3);
      pots.fillStyle(0xc4df8c,0.9);pots.fillCircle(x-2,-21,0.8);pots.fillCircle(x+3,-20,0.8);
    });
    const handFork=this.add.graphics();
    handFork.lineStyle(1.5,0x9caa9b,1);handFork.lineBetween(25,-8,29,-17);
    handFork.lineStyle(1,0xc5c8b2,1);handFork.lineBetween(27,-15,25,-18);handFork.lineBetween(28,-16,28,-19);handFork.lineBetween(29,-16,31,-18);
    corner.add([shadow,bench,basket,wateringCan,pots,handFork]);
    this.staticLayer.add(corner);
    this.tweens.add({targets:pots,angle:2,duration:2300,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:basket,angle:2.5,duration:2100,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:corner,alpha:0.96,duration:2600,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // A shallow stone birdbath adds a quiet garden landmark beside the bench.
    const bath=this.add.container(452,151).setDepth(3.9);
    const bathShadow=this.add.ellipse(1,9,24,7,0x354b32,0.2);
    const pedestal=this.add.graphics();
    pedestal.fillStyle(0x8b8d7b,1);pedestal.fillRoundedRect(-3,-3,6,12,1);
    pedestal.fillStyle(0xb3b09a,1);pedestal.fillEllipse(0,-4,20,6);
    pedestal.fillStyle(0x83b8bd,0.85);pedestal.fillEllipse(0,-5,15,3);
    pedestal.lineStyle(1,0xe0e2c5,0.8);pedestal.lineBetween(-6,-6,4,-6);
    bath.add([bathShadow,pedestal]);this.staticLayer.add(bath);
    const bathGlint=this.add.ellipse(449,145,4,1.2,0xf4fff0,0.8).setDepth(4);
    this.tweens.add({targets:bathGlint,alpha:0.15,scaleX:0.55,duration:1300,yoyo:true,repeat:-1,ease:"Sine.InOut"});
  }
  private addGardenEquipmentDetails(){
    // A compact wheelbarrow and seedling tray add a readable gardening prop
    // near the lower field edge without overlapping crop beds or controls.
    const cart=this.add.container(82,462).setDepth(4);
    const shadow=this.add.ellipse(3,12,48,8,0x344b32,0.2);
    const frame=this.add.graphics();
    frame.lineStyle(3,0x805438,1);frame.lineBetween(-10,3,16,12);frame.lineBetween(12,8,25,15);
    frame.fillStyle(0x805438);frame.fillRoundedRect(-20,-1,5,17,2);
    const tray=this.add.graphics();
    tray.fillStyle(0x765039);tray.fillRoundedRect(-20,-12,36,14,3);
    tray.fillStyle(0xb77c4b);tray.fillRoundedRect(-18,-15,34,12,2);
    tray.lineStyle(1,0x70472f,0.9);tray.lineBetween(-12,-13,-12,-5);tray.lineBetween(-2,-13,-2,-5);tray.lineBetween(8,-13,8,-5);
    tray.fillStyle(0x72503a);tray.fillEllipse(-1,-15,25,4);
    tray.fillStyle(0x8dbb5d);tray.fillEllipse(-7,-18,9,5);tray.fillEllipse(2,-19,10,6);tray.fillEllipse(9,-16,8,5);
    tray.fillStyle(0xc8df87);tray.fillCircle(-8,-20,1.2);tray.fillCircle(2,-22,1.2);tray.fillCircle(10,-18,1.1);
    const wheel=this.add.container(22,14);
    const wheelArt=this.add.graphics();wheelArt.fillStyle(0x4b4b3f);wheelArt.fillCircle(0,0,5);wheelArt.lineStyle(1.4,0xc0b08b);wheelArt.strokeCircle(0,0,4);wheelArt.lineBetween(-3,0,3,0);wheelArt.lineBetween(0,-3,0,3);
    wheel.add(wheelArt);
    cart.add([shadow,frame,tray,wheel]);this.staticLayer.add(cart);
    this.tweens.add({targets:tray,angle:-1.2,duration:2400,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:wheel,angle:8,duration:2400,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // A small stacked log pile and split ends give the barn approach more depth.
    const logs=this.add.container(315,133).setDepth(4);
    const logShadow=this.add.ellipse(1,8,34,7,0x344b32,0.18);
    const pile=this.add.graphics();
    for(let row=0;row<2;row++)for(let col=0;col<3;col++){
      const x=-12+col*11+(row%2)*3,y=2-row*7;
      pile.fillStyle(0x70472f);pile.fillRoundedRect(x-5,y-3,12,7,3);
      pile.fillStyle(0xb9875c);pile.fillEllipse(x-4,y-1,4,4);
      pile.lineStyle(1,0x593b2d,0.75);pile.lineBetween(x+1,y-2,x+5,y+1);
    }
    logs.add([logShadow,pile]);this.staticLayer.add(logs);
    // Seed sacks and a small slatted crate make the barn-side supply corner
    // feel stocked without introducing any new inventory or game mechanics.
    const supplies=this.add.container(347,143).setDepth(4);
    const supplyShadow=this.add.ellipse(0,9,37,8,0x344b32,0.18);
    const crate=this.add.graphics();
    crate.fillStyle(0x765039,1);crate.fillRoundedRect(-17,-5,22,14,2);
    crate.fillStyle(0xb07a4d,1);crate.fillRect(-15,-4,18,2);crate.fillRect(-15,1,18,2);
    crate.lineStyle(1,0x68462f,0.95);crate.lineBetween(-9,-4,-9,8);crate.lineBetween(-2,-4,-2,8);
    const sacks=this.add.graphics();
    sacks.fillStyle(0xc4a477,1);sacks.fillRoundedRect(5,-11,14,18,5);
    sacks.fillStyle(0xe0c69a,0.95);sacks.fillEllipse(12,-10,11,4);
    sacks.lineStyle(1,0x8f7654,0.9);sacks.lineBetween(8,-8,9,4);sacks.lineBetween(12,-8,13,5);sacks.lineBetween(16,-8,16,4);
    sacks.lineStyle(1.2,0x785f45,1);sacks.lineBetween(7,-10,17,-10);
    sacks.fillStyle(0x9c7a4e,0.9);sacks.fillCircle(11,-11,1);
    supplies.add([supplyShadow,crate,sacks]);this.staticLayer.add(supplies);
    this.tweens.add({targets:sacks,angle:1.2,duration:2800,yoyo:true,repeat:-1,ease:"Sine.InOut"});
  }
  private addWaterCollectionStation(){
    // Barn-side rainwater collection: decorative only, no inventory/economy effects.
    const station=this.add.container(289,119).setDepth(4);
    const shadow=this.add.ellipse(2,13,31,7,0x344b32,0.2);
    const barrel=this.add.graphics();
    barrel.fillStyle(0x684832);barrel.fillRoundedRect(-12,-11,24,25,4);
    barrel.fillStyle(0x9a6942);barrel.fillRoundedRect(-10,-10,20,21,3);
    barrel.fillStyle(0x6c4a31);barrel.fillRect(-12,-5,24,2);barrel.fillRect(-12,5,24,2);
    barrel.lineStyle(1,0xd1a16a,0.9);barrel.lineBetween(-8,-8,-8,8);barrel.lineBetween(8,-8,8,8);
    barrel.fillStyle(0x4c91a0);barrel.fillEllipse(0,-10,17,4);
    barrel.lineStyle(1,0xdbc18c,0.95);barrel.strokeEllipse(0,-10,19,5);
    const spout=this.add.graphics();
    spout.lineStyle(3,0x777d70,1);spout.lineBetween(-23,-19,-15,-19);spout.lineBetween(-23,-19,-23,-13);
    spout.lineStyle(1,0xb8c0aa,0.9);spout.lineBetween(-22,-18,-16,-18);
    spout.fillStyle(0x76c5d1,0.9);spout.fillCircle(-23,-11,1.5);
    // Rivets, stave grain and a small tap make the water station read as a
    // crafted wooden barrel rather than a flat cylinder.
    const fittings=this.add.graphics();
    fittings.fillStyle(0xe0b879,0.95);
    [-7,7].forEach(y=>{fittings.fillCircle(-11,y,1);fittings.fillCircle(11,y,1);});
    fittings.lineStyle(0.8,0x593d2b,0.65);
    fittings.lineBetween(-4,-7,-4,7);fittings.lineBetween(3,-7,3,7);
    const tap=this.add.graphics();
    tap.lineStyle(2,0x8a927f,1);tap.lineBetween(12,2,17,2);tap.lineBetween(17,2,17,6);
    tap.fillStyle(0xd8c69b,1);tap.fillCircle(17,1,2);
    const waterline=this.add.ellipse(0,-10,11,2,0xc5f0ee,0.45);
    station.add([shadow,barrel,spout,fittings,tap,waterline]);this.staticLayer.add(station);
    const puddle=this.add.ellipse(289,134,28,5,0x75b8bd,0.15).setDepth(3.9);
    this.tweens.add({targets:puddle,scaleX:1.12,alpha:0.08,duration:2300,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    const drop=this.add.ellipse(266,108,2,4,0x9ce4ec,0.85).setDepth(4.2);
    this.tweens.add({targets:drop,y:115,alpha:0,duration:1250,yoyo:true,repeat:-1,ease:"Sine.In"});
    // A little wall-mounted herb rack adds color and a lived-in workshop feel.
    const rack=this.add.container(266,125).setDepth(4);
    const wood=this.add.graphics();
    wood.fillStyle(0x795238);wood.fillRoundedRect(-13,-3,26,5,1);
    wood.lineStyle(2,0x68452f,1);wood.lineBetween(-10,1,-10,10);wood.lineBetween(10,1,10,10);
    const pots=this.add.graphics();
    [-8,0,8].forEach((x,i)=>{
      pots.fillStyle(i===1?0xb76f50:0xc18a58);pots.fillRoundedRect(x-3,-1,6,6,1);
      pots.fillStyle(0x6d9b4e);pots.fillEllipse(x,-5,5,7);
      pots.fillStyle(0xb7d77d);pots.fillCircle(x-1,-7,1);
    });
    rack.add([wood,pots]);this.staticLayer.add(rack);
    this.tweens.add({targets:rack,y:126,duration:2100,yoyo:true,repeat:-1,ease:"Sine.InOut"});
  }
  private addChickenCompanion(){
    const chicken=this.add.container(358,145).setDepth(3);
    const body=this.add.graphics();
    body.fillStyle(0xfff8e8);body.fillEllipse(0,0,22,16);body.fillStyle(0xe9e0cb);body.fillEllipse(-3,-1,11,7);
    body.fillStyle(0xd98c36);body.fillRect(-5,7,2,6);body.fillRect(5,7,2,6);
    // Layered tail feathers and a separate wing give the chicken a readable silhouette.
    body.fillStyle(0xe7ddc8);body.fillTriangle(-10,-5,-17,-12,-13,-2);body.fillTriangle(-7,-7,-11,-15,-5,-4);
    body.fillStyle(0xf4ead8);body.fillTriangle(-14,-7,-20,-10,-15,-2);
    body.lineStyle(0.8,0xc9bda7,0.9);body.lineBetween(-17,-9,-14,-5);body.lineBetween(-12,-11,-10,-6);
    body.lineStyle(0.7,0xffffff,0.75);body.lineBetween(-15,-8,-14,-6);body.lineBetween(-10,-10,-9,-7);
    const wing=this.add.graphics();wing.fillStyle(0xe6ddca);wing.fillEllipse(-3,0,12,8);
    wing.lineStyle(1,0xc9bda7,0.9);wing.lineBetween(-7,-2,-1,1);wing.lineBetween(-6,1,1,3);wing.lineBetween(-4,3,2,4);
    wing.lineStyle(0.7,0xfffdf3,0.9);wing.lineBetween(-6,-3,-2,-1);wing.lineBetween(-5,0,0,2);
    const head=this.add.container(8,-8);
    const headArt=this.add.graphics();
    headArt.fillStyle(0xfff8e8);headArt.fillCircle(0,0,7);
    headArt.fillStyle(0xd96b59);headArt.fillCircle(-3,-7,3);headArt.fillCircle(2,-7,3);headArt.fillTriangle(-1,-10,1,-15,3,-9);
    headArt.fillStyle(0xe7a6a0);headArt.fillTriangle(-1,5,2,5,1,9);
    headArt.fillStyle(0x45372e);headArt.fillCircle(2,-1,1.4);
    headArt.fillStyle(0xffffff,0.95);headArt.fillCircle(2.35,-1.45,0.45);
    headArt.fillStyle(0xe9a63e);headArt.fillTriangle(5,1,12,3,5,4);
    head.add(headArt);
    const chickenBlink=this.add.graphics();
    chickenBlink.lineStyle(1.5,0x45372e,1);chickenBlink.lineBetween(0,-1,4,-1);
    chickenBlink.setAlpha(0);head.add(chickenBlink);
    this.time.addEvent({delay:2450,loop:true,callback:()=>{
      if(!this.scene.isActive()||this.reducedMotion)return;
      this.tweens.add({targets:chickenBlink,alpha:1,duration:65,yoyo:true,hold:70,ease:"Sine.Out"});
    }});
    // Feather scallops, warm cheek and tiny feet give the hen more character
    // while keeping the silhouette crisp at small Telegram viewport sizes.
    const featherDetails=this.add.graphics();
    featherDetails.fillStyle(0xfffdf3,0.92);
    featherDetails.fillEllipse(-5,-3,5,3);featherDetails.fillEllipse(-1,-4,5,3);
    featherDetails.fillEllipse(3,-2,4,3);
    featherDetails.fillStyle(0xf1b1a0,0.82);featherDetails.fillCircle(4,2,1.3);
    const feet=this.add.graphics();
    feet.lineStyle(1.6,0xd98c36,0.95);
    feet.lineBetween(-5,7,-5,12);feet.lineBetween(-5,12,-9,14);feet.lineBetween(-5,12,-2,14);
    feet.lineBetween(5,7,5,12);feet.lineBetween(5,12,2,14);feet.lineBetween(5,12,9,14);
    const wingFeathers=this.add.graphics();
    wingFeathers.lineStyle(1,0xb9aa91,0.8);
    wingFeathers.lineBetween(-8,-1,-2,2);wingFeathers.lineBetween(-8,1,-1,4);wingFeathers.lineBetween(-7,3,0,5);
    chicken.add([feet,body,featherDetails,wing,wingFeathers,head]);
    this.tweens.add({targets:chicken,x:chicken.x+24,duration:3100,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:head,y:head.y+3,duration:460,yoyo:true,repeat:-1,repeatDelay:1800,ease:"Sine.InOut"});
    this.tweens.add({targets:wing,angle:-18,duration:260,yoyo:true,repeat:-1,repeatDelay:2600,ease:"Sine.InOut"});
    this.tweens.add({targets:featherDetails,alpha:0.72,duration:1700,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:body,scaleY:1.018,duration:1350,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:feet,angle:2.5,duration:390,yoyo:true,repeat:-1,repeatDelay:900,ease:"Sine.InOut"});
    // Short peck cycles: head dips, body bobs, then the chicken pauses to look around.
    this.time.addEvent({delay:1750,loop:true,callback:()=>{
      if(!this.scene.isActive()||this.reducedMotion)return;
      this.tweens.add({targets:head,angle:24,duration:170,yoyo:true,hold:130,ease:"Sine.InOut"});
      this.tweens.add({targets:chicken,y:chicken.y+3,duration:170,yoyo:true,hold:130,ease:"Sine.InOut"});
    }});
    // A sheep with a separately animated head, grazing dip and gentle chewing motion.
    const sheep=this.add.container(487,430).setDepth(3);
    const wool=this.add.graphics();
    wool.fillStyle(0x4c6745,0.18);wool.fillEllipse(2,11,32,8);
    wool.fillStyle(0xfff4df);wool.fillCircle(-8,0,9);wool.fillCircle(0,-5,11);wool.fillCircle(9,0,9);wool.fillEllipse(1,3,20,13);
    wool.fillStyle(0xffffff,0.82);wool.fillCircle(-9,-3,3);wool.fillCircle(-1,-9,3.5);wool.fillCircle(8,-3,3);wool.fillCircle(0,2,3);
    wool.lineStyle(1,0xe4d6bd,0.85);wool.lineBetween(-11,5,-7,7);wool.lineBetween(-2,7,2,9);wool.lineBetween(7,5,10,7);
    const legs=this.add.graphics();
    legs.fillStyle(0x8b6857);legs.fillRoundedRect(-8,7,3,9,1);legs.fillRoundedRect(5,7,3,9,1);
    const sheepHead=this.add.container(13,-2);
    const headShape=this.add.graphics();
    headShape.fillStyle(0x8c6558);headShape.fillEllipse(0,0,13,12);
    headShape.fillStyle(0xb98978);headShape.fillEllipse(4,3,8,6);
    headShape.fillStyle(0x8c6558);headShape.fillEllipse(-6,-4,7,4);headShape.fillEllipse(4,-6,6,4);
    headShape.fillStyle(0xd69c91);headShape.fillEllipse(-7,-4,3.2,1.7);headShape.fillEllipse(5,-6,2.8,1.6);
    headShape.fillStyle(0x342c2a);headShape.fillCircle(2,-2,1.1);
    headShape.fillStyle(0xffffff,0.9);headShape.fillCircle(2.3,-2.35,0.4);
    headShape.lineStyle(0.8,0x684b43,0.8);headShape.lineBetween(6,5,9,5);
    headShape.fillStyle(0xf4d5c7);headShape.fillCircle(7,3,1);
    // Soft fleece curls, tiny hooves and a little meadow collar make the sheep
    // silhouette read clearly at the game's compact mobile scale.
    for(let tuft=0;tuft<7;tuft++){
      const a=(Math.PI*2*tuft)/7,tx=Math.cos(a)*9,ty=-3+Math.sin(a)*6;
      wool.fillStyle(tuft%2?0xffffff:0xe8ddc9,0.82);
      wool.fillCircle(tx,ty,2.2);
      wool.fillStyle(0xffffff,0.65);wool.fillCircle(tx-0.6,ty-0.7,0.8);
    }
    const hooves=this.add.graphics();
    hooves.fillStyle(0x55443b,0.98);
    hooves.fillRoundedRect(-9,14,4,3,1);hooves.fillRoundedRect(4,14,4,3,1);
    const ears=this.add.graphics();
    ears.fillStyle(0x8c6558);ears.fillEllipse(-7,-5,6,3);ears.fillEllipse(6,-6,6,3);
    ears.fillStyle(0xd69c91);ears.fillEllipse(-7,-5,3,1.5);ears.fillEllipse(6,-6,3,1.5);
    const sheepBlink=this.add.graphics();
    sheepBlink.lineStyle(1.4,0x342c2a,0.95);sheepBlink.lineBetween(0,-2,3,-2);
    sheepBlink.setAlpha(0);
    sheepHead.add([ears,headShape,sheepBlink]);
    this.time.addEvent({delay:3100,loop:true,callback:()=>{
      if(!this.scene.isActive()||this.reducedMotion)return;
      this.tweens.add({targets:sheepBlink,alpha:1,duration:65,yoyo:true,hold:75,ease:"Sine.Out"});
    }});
    const collar=this.add.graphics();
    collar.lineStyle(1.5,0x9b7650,0.95);collar.beginPath();collar.arc(12,4,7,0.25,2.35,false);collar.strokePath();
    collar.fillStyle(0xe7bd59);collar.fillCircle(17,9,1.8);
    const tail=this.add.graphics();
    tail.fillStyle(0xfff4df);tail.fillCircle(-16,-1,3);tail.fillCircle(-18,-3,2);
    sheep.add([wool,legs,hooves,tail,collar,sheepHead]);
    this.tweens.add({targets:sheep,x:sheep.x-13,duration:3700,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:wool,angle:2,duration:950,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:tail,angle:13,duration:420,yoyo:true,repeat:-1,repeatDelay:1800,ease:"Sine.InOut"});
    this.tweens.add({targets:ears,angle:8,duration:220,yoyo:true,repeat:-1,repeatDelay:2300,ease:"Sine.InOut"});
    this.tweens.add({targets:sheepHead,y:sheepHead.y+5,duration:780,yoyo:true,repeat:-1,repeatDelay:1250,ease:"Sine.InOut"});
    this.tweens.add({targets:headShape,scaleY:0.94,duration:310,yoyo:true,repeat:-1,repeatDelay:700,ease:"Sine.InOut"});
    this.tweens.add({targets:legs,angle:4,duration:520,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // Grazing pauses are followed by a small head lift and a brief ear twitch.
    this.time.addEvent({delay:3900,loop:true,callback:()=>{
      if(!this.scene.isActive()||this.reducedMotion)return;
      this.tweens.add({targets:sheepHead,y:-7,duration:260,yoyo:true,hold:500,ease:"Sine.InOut"});
      this.tweens.add({targets:sheepHead,angle:-12,duration:180,yoyo:true,hold:180,ease:"Sine.InOut"});
    }});
  }
  private addSheepCompanion(){
    // Cloud Sheep is an original ambient companion; it never changes animal-yard ownership or rewards.
    const sheep=this.add.container(493,356).setDepth(3.55);
    const shadow=this.add.ellipse(0,13,39,9,0x405b3c,0.2);
    const legs=this.add.graphics();
    legs.fillStyle(0x665044,1);legs.fillRoundedRect(-13,4,5,13,2);legs.fillRoundedRect(-4,5,5,12,2);legs.fillRoundedRect(9,4,5,13,2);
    const wool=this.add.graphics();
    wool.fillStyle(0xe8e2d2,1);wool.fillEllipse(0,-3,38,27);
    wool.fillStyle(0xf7f1e3,1);
    [[-13,-8,7],[-7,-13,8],[2,-14,8],[11,-9,8],[15,-1,7],[7,5,8],[-4,6,8],[-14,1,7],[-1,-3,8],[8,-4,7]].forEach(([x,y,r])=>wool.fillCircle(x,y,r));
    wool.fillStyle(0xd1c8b7,0.65);wool.fillEllipse(-2,-1,21,12);
    const head=this.add.container(19,-8);
    const ears=this.add.graphics();
    ears.fillStyle(0xe8e0d1,1);ears.fillEllipse(-8,-4,13,7);ears.fillEllipse(8,-4,13,7);
    ears.fillStyle(0xc98f87,1);ears.fillEllipse(-8,-4,7,3);ears.fillEllipse(8,-4,7,3);
    const face=this.add.graphics();
    face.fillStyle(0xf0dfca,1);face.fillEllipse(0,0,17,19);
    face.fillStyle(0x4b3b34,1);face.fillCircle(-4,-2,1.2);face.fillCircle(4,-2,1.2);
    face.fillStyle(0xffffff,0.9);face.fillCircle(-4.4,-2.5,0.45);face.fillCircle(3.6,-2.5,0.45);
    face.fillStyle(0xc8877f,1);face.fillEllipse(0,5,5,3);
    face.lineStyle(0.8,0x9d7067,0.9);face.lineBetween(-2,8,0,9);face.lineBetween(0,9,2,8);
    const forelock=this.add.graphics();forelock.fillStyle(0xf7f1e3,1);forelock.fillCircle(-3,-9,5);forelock.fillCircle(3,-10,5);forelock.fillCircle(0,-12,5);
    const blink=this.add.graphics();blink.lineStyle(1.5,0x4b3b34,1);blink.lineBetween(-6,-2,-2,-2);blink.lineBetween(2,-2,6,-2);blink.setAlpha(0);
    head.add([ears,face,forelock,blink]);sheep.add([shadow,legs,wool,head]);this.staticLayer.add(sheep);
    this.tweens.add({targets:wool,y:-2,duration:1550,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:head,angle:3,duration:2100,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:ears,angle:5,duration:1750,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.time.addEvent({delay:3200,loop:true,callback:()=>{
      if(!this.scene.isActive()||this.reducedMotion)return;
      this.tweens.add({targets:blink,alpha:1,duration:70,yoyo:true,hold:90,ease:"Sine.Out"});
    }});
  }
  private addCowCompanion(){
    const cow=this.add.container(435,438).setDepth(3);
    const shadow=this.add.ellipse(0,13,42,10,0x405b3c,0.2);
    const legs=this.add.graphics();legs.fillStyle(0x5a4a3b);legs.fillRoundedRect(-14,4,5,15,2);legs.fillRoundedRect(-3,5,5,14,2);legs.fillRoundedRect(10,4,5,15,2);
    const body=this.add.graphics();body.fillStyle(0xf5edda);body.fillEllipse(0,-2,43,27);body.fillStyle(0x5d5145);body.fillEllipse(-10,-7,11,9);body.fillEllipse(8,3,9,8);body.fillEllipse(13,-8,7,6);body.fillStyle(0xe4d8c1);body.fillEllipse(-4,-4,19,13);
    const tail=this.add.graphics();tail.lineStyle(3,0x8a6951);tail.lineBetween(19,-7,26,3);tail.fillStyle(0x5d5145);tail.fillTriangle(24,2,30,5,25,9);
    const head=this.add.container(20,-9);const face=this.add.graphics();
    face.fillStyle(0xf3e8d3);face.fillEllipse(0,0,17,17);
    // Pink inner ears, tiny horns, bright eyes and a softly shaded muzzle.
    face.fillStyle(0xd49b91);face.fillTriangle(-5,-9,-8,-13,-3,-11);face.fillTriangle(5,-9,8,-13,3,-11);
    face.fillStyle(0xe8d9bd);face.fillTriangle(-5,-8,-9,-14,-2,-11);face.fillTriangle(5,-8,9,-14,2,-11);
    face.fillStyle(0x47382f);face.fillCircle(-4,-2,1.2);face.fillCircle(5,-2,1.2);
    face.fillStyle(0xffffff,0.9);face.fillCircle(-4.4,-2.5,0.45);face.fillCircle(4.6,-2.5,0.45);
    face.fillStyle(0x8c5e50);face.fillEllipse(1,6,12,7);
    face.fillStyle(0xb97570);face.fillEllipse(1,5,8,4);
    face.fillStyle(0x694b42);face.fillCircle(-1,5,0.8);face.fillCircle(3,5,0.8);
    head.add(face);
    // Soft outer ears sit behind the face and flick occasionally while the cow rests.
    const ears=this.add.container(0,0);
    const earArt=this.add.graphics();
    earArt.fillStyle(0xe8d9bd);earArt.fillEllipse(-8,-4,8,5);earArt.fillEllipse(8,-4,8,5);
    earArt.fillStyle(0xd49b91);earArt.fillEllipse(-8,-4,4,2.5);earArt.fillEllipse(8,-4,4,2.5);
    ears.add(earArt);head.add(ears);
    const cowBlink=this.add.graphics();
    cowBlink.lineStyle(1.5,0x47382f,0.98);cowBlink.lineBetween(-6,-2,-2,-2);cowBlink.lineBetween(3,-2,7,-2);
    cowBlink.setAlpha(0);head.add(cowBlink);
    this.time.addEvent({delay:3650,loop:true,callback:()=>{
      if(!this.scene.isActive()||this.reducedMotion)return;
      this.tweens.add({targets:cowBlink,alpha:1,duration:70,yoyo:true,hold:80,ease:"Sine.Out"});
    }});
    // A small brass bell and stitched leather collar add a readable farm-animal detail.
    const collar=this.add.graphics();collar.lineStyle(2,0x9b7650,0.95);collar.beginPath();collar.arc(4,0,11,0.45,2.35,false);collar.strokePath();
    collar.fillStyle(0xe7bd59);collar.fillCircle(4,10,2.6);collar.fillStyle(0x8a653c);collar.fillCircle(4,11,0.8);
    const bellGlint=this.add.graphics();bellGlint.fillStyle(0xfff0a8,0.95);bellGlint.fillTriangle(2,8,4,8,3,10);
    const bell=this.add.container(4,10);const bellArt=this.add.graphics();
    bellArt.fillStyle(0xf2cf70);bellArt.fillRoundedRect(-2,-2,4,5,1);bellArt.fillStyle(0x8a653c);bellArt.fillCircle(0,3,0.7);
    bell.add(bellArt);cow.add([shadow,legs,body,tail,collar,head,bell,bellGlint]);
    this.tweens.add({targets:bell,angle:12,duration:390,yoyo:true,repeat:-1,repeatDelay:1750,ease:"Sine.InOut"});
    this.tweens.add({targets:bellGlint,alpha:0.25,duration:900,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // Bounded, slow grazing walks adapt the reviewed animal-wander pattern
    // without importing its Godot implementation or affecting farm interactions.
    this.time.addEvent({delay:2600,loop:true,callback:()=>{
      if(!this.scene.isActive()||this.reducedMotion)return;
      const nextX=414+Math.random()*48,nextY=418+Math.random()*37;
      cow.setScale(nextX<cow.x?-1:1,1);
      this.tweens.add({targets:cow,x:nextX,y:nextY,duration:1500+Math.random()*650,ease:"Sine.InOut"});
    }});
    // Slow breathing, ear flicks and a soft shadow pulse add life without busy motion.
    this.tweens.add({targets:body,scaleY:1.025,duration:1850,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:shadow,scaleX:1.06,alpha:0.15,duration:1850,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:ears,angle:7,duration:260,yoyo:true,repeat:-1,repeatDelay:2400,ease:"Sine.InOut"});
    this.tweens.add({targets:head,y:head.y+2,duration:1250,yoyo:true,repeat:-1,repeatDelay:1800,ease:"Sine.InOut"});
    this.tweens.add({targets:tail,angle:16,duration:440,yoyo:true,repeat:-1,repeatDelay:1500,ease:"Sine.InOut"});
    this.tweens.add({targets:legs,angle:1.8,duration:980,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // Gentle chewing and an occasional tail flick make the cow feel alive at rest.
    const jaw=this.add.graphics();jaw.fillStyle(0x8c5e50);jaw.fillEllipse(1,7,10,5);head.add(jaw);
    this.tweens.add({targets:jaw,y:2,duration:360,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.time.addEvent({delay:3200,loop:true,callback:()=>{
      if(!this.scene.isActive()||this.reducedMotion)return;
      this.tweens.add({targets:tail,angle:-22,duration:210,yoyo:true,hold:100,ease:"Sine.InOut"});
      this.tweens.add({targets:head,angle:7,duration:320,yoyo:true,hold:420,ease:"Sine.InOut"});
    }});
  }
  private addFarmerCharacter(){
    const shadow=this.add.ellipse(286,153,28,8,0x4d6942,0.25).setDepth(2);
    const actor=this.add.container(286,151).setDepth(3);this.farmerActor=actor;this.farmerShadow=shadow;
    const farmer=this.add.sprite(0,0,"novara-farmer-walk","0").setOrigin(0.5,1).setScale(1.35);this.farmerSprite=farmer;
    farmer.setFrame("0");
    const tool=this.add.graphics().setPosition(13,-19);
    tool.fillStyle(0x805438);tool.fillRoundedRect(-1,-1,3,19,1);
    tool.lineStyle(0.8,0xb9875a,0.9);tool.lineBetween(0,3,0,14);
    tool.fillStyle(0xb9c4c4);tool.fillRoundedRect(-5,-4,11,5,2);
    tool.fillStyle(0xe7eeee);tool.fillRect(-4,-4,4,2);
    // A small stitched work satchel and neckerchief give the farmer a distinct silhouette.
    const outfit=this.add.graphics();
    outfit.fillStyle(0x9b6745);outfit.fillRoundedRect(-11,-20,7,9,2);
    outfit.lineStyle(1,0xe0b77c,0.9);outfit.lineBetween(-9,-18,-6,-18);outfit.lineBetween(-9,-15,-6,-15);
    outfit.fillStyle(0x6f472f);outfit.fillCircle(-7,-12,1.2);
    outfit.fillStyle(0xd96f58);outfit.fillTriangle(-3,-18,3,-17,0,-12);
    // Tiny overall buttons, pocket stitching and a hat-band highlight sharpen the
    // farmer silhouette without changing the runtime sprite sheet or movement.
    outfit.fillStyle(0xf2d28b);outfit.fillCircle(-2,-8,1);outfit.fillCircle(3,-8,1);
    outfit.lineStyle(1,0xe9c58d,0.9);outfit.lineBetween(-3,-5,3,-5);outfit.lineBetween(-8,-14,-8,-12);
    const hatDetail=this.add.graphics();hatDetail.lineStyle(1,0xffe29a,0.9);hatDetail.lineBetween(-10,-31,10,-31);
    hatDetail.fillStyle(0xf7dc8a,0.9);hatDetail.fillRect(-2,-33,4,1);
    actor.add([outfit,hatDetail]);
    this.farmerTool=tool;actor.add([farmer,tool]);
    this.farmerIdleTween=this.tweens.add({targets:farmer,y:-2,duration:720,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // The farmer periodically performs a short hoeing motion, rather than swinging tools continuously.
    this.time.addEvent({delay:5200,loop:true,callback:()=>{
      if(!this.scene.isActive()||this.reducedMotion)return;
      this.tweens.add({targets:tool,angle:58,duration:190,yoyo:true,hold:120,ease:"Sine.InOut"});
      this.tweens.add({targets:farmer,y:-3,duration:190,yoyo:true,hold:120,ease:"Sine.InOut"});
    }});
  }
  private moveFarmerTo(x:number,y:number){
    if(!this.farmerActor||!this.farmerShadow||!this.farmerSprite)return;
    const targetX=Phaser.Math.Clamp(x,28,1092),targetY=Phaser.Math.Clamp(y,28,924);
    const distance=Phaser.Math.Distance.Between(this.farmerActor.x,this.farmerActor.y,targetX,targetY);
    if(distance<8)return;
    const authoredMap=this.cache.json.get("novara-ldtk-meadowbrook");
    const collision=authoredMap?extractLdtkLevelData(authoredMap,"Meadowbrook").collision:[];
    const route=findFarmerRoute(this.farmerActor.x,this.farmerActor.y,targetX,targetY,collision);
    if(route.length<2)return;
    const farmer=this.farmerSprite,actor=this.farmerActor,shadow=this.farmerShadow;
    farmer.setFlipX(targetX<this.farmerActor.x);
    this.farmerIdleTween?.stop();farmer.y=0;
    farmer.play("novara-farmer-walk",true);
    this.tweens.killTweensOf(actor);
    this.tweens.killTweensOf(shadow);
    let segment=1;
    const walkNext=()=>{
      if(!this.scene.isActive()||!this.farmerActor||!this.farmerShadow)return;
      const point=route[segment];
      if(!point){
        farmer.stop();farmer.setFrame("0");farmer.y=0;
        this.farmerIdleTween=this.tweens.add({targets:farmer,y:-2,duration:720,yoyo:true,repeat:-1,ease:"Sine.InOut"});
        return;
      }
      const previousX=actor.x;
      const duration=Phaser.Math.Clamp(Phaser.Math.Distance.Between(actor.x,actor.y,point.x,point.y)*7,110,260);
      this.tweens.add({targets:actor,x:point.x,y:point.y,duration,ease:"Linear",onUpdate:()=>{
        farmer.setFlipX(actor.x<previousX);
      },onComplete:()=>{
        segment+=1;
        walkNext();
      }});
      this.tweens.add({targets:shadow,x:point.x,y:point.y+2,duration,ease:"Linear"});
    };
    walkNext();
  }
  // Lightweight original ambient animation: drifting butterflies, a busy bee and soft clouds.
  // Kept outside the redrawable board so the farm can refresh crop stages without resetting motion.
  private addMeadowBirds(){
    // Small distant bird silhouettes add a readable sense of scale to the open sky.
    // Keep them sparse and lightweight: each bird uses one container and two Graphics objects.
    const flocks=[
      {x:-28,y:34,s:0.78,speed:21000,delay:0},
      {x:590,y:53,s:0.62,speed:25500,delay:4200}
    ];
    flocks.forEach((flock,index)=>{
      const bird=this.add.container(flock.x,flock.y).setDepth(2.6).setScale(flock.s);
      const body=this.add.graphics();
      body.fillStyle(0x536b60,0.72);
      body.fillEllipse(0,0,10,4);
      body.fillTriangle(3,0,9,-2,8,2);
      const wings=this.add.graphics();
      wings.fillStyle(0x536b60,0.72);
      wings.fillTriangle(-2,-1,-11,-7,-6,1);
      wings.fillTriangle(1,-1,9,-7,6,1);
      bird.add([body,wings]);
      if(index===1)bird.setScale(-flock.s,flock.s);
      const destination=index===0?590:-30;
      this.tweens.add({
        targets:bird,x:destination,y:flock.y-7,
        duration:flock.speed,delay:flock.delay,repeat:-1,
        ease:"Sine.InOut",
        onRepeat:()=>bird.setY(flock.y)
      });
      this.tweens.add({
        targets:wings,scaleY:0.42,duration:260+index*45,
        yoyo:true,repeat:-1,repeatDelay:160,
        ease:"Sine.InOut",delay:flock.delay
      });
    });
  }
  private drawAmbientLife(){
    this.ambient=this.add.container(0,0);
    const makeButterfly=(x:number,y:number,color:number,delay:number)=>{
      const bug=this.add.container(x,y);
      const wings=this.add.graphics();
      wings.fillStyle(color,0.95);wings.fillEllipse(-7,-2,12,9);wings.fillEllipse(7,-2,12,9);
      wings.fillStyle(0xfff4d4,0.85);wings.fillCircle(-8,-3,2);wings.fillCircle(8,-3,2);
      const body=this.add.graphics();body.fillStyle(0x536d43);body.fillRoundedRect(-1,-5,2,11,1);
      bug.add([wings,body]);this.ambient.add(bug);
      this.tweens.add({targets:bug,y:y-13,duration:1450+delay,yoyo:true,repeat:-1,ease:"Sine.InOut",delay});
      this.tweens.add({targets:wings,scaleX:0.48,duration:170,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      this.tweens.add({targets:bug,angle:7,duration:2100,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    };
    const makeCloud=(x:number,y:number,scale:number,duration:number)=>{
      const cloud=this.add.graphics();cloud.fillStyle(0xffffff,0.52);
      cloud.fillEllipse(0,0,44*scale,13*scale);cloud.fillCircle(-11*scale,-4*scale,8*scale);cloud.fillCircle(2*scale,-7*scale,10*scale);cloud.fillCircle(14*scale,-2*scale,7*scale);
      cloud.setPosition(x,y);this.ambient.add(cloud);
      this.tweens.add({targets:cloud,x:x+18,duration,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    };
    makeCloud(210,28,0.72,5200);makeCloud(300,82,0.48,6900);
    // Soft chimney puffs drift upward and fade without rebuilding the farm board.
    for(let i=0;i<3;i++){
      const puff=this.add.ellipse(501,18,7,5,0xf4f0df,0.48).setDepth(2);
      this.ambient.add(puff);
      this.tweens.add({targets:puff,y:2-i*5,x:505+i*2,alpha:0,scale:1.8,duration:2600,delay:i*850,repeat:-1,onRepeat:()=>{puff.setPosition(501,18);puff.setAlpha(0.48);puff.setScale(1);}});
    }
    const millSails=this.add.container(333,67);
    const sailArt=this.add.graphics();
    sailArt.fillStyle(0x79543b);sailArt.fillCircle(0,0,5);
    for(let blade=0;blade<4;blade++){
      const angle=blade*Math.PI/2;
      // Four compact sails are drawn around the hub without external assets.
      const bx=Math.cos(angle)*18,by=Math.sin(angle)*18;
      sailArt.fillStyle(0xf2e4c4);sailArt.fillRoundedRect(bx-3,by-12,6,23,2);
      sailArt.fillStyle(0xb18a60);sailArt.fillRect(bx-1,by-10,2,18);
    }
    millSails.add(sailArt);this.ambient.add(millSails);
    this.tweens.add({targets:millSails,angle:360,duration:14000,repeat:-1,ease:"Linear"});
    makeButterfly(178,127,0xffa9c5,0);makeButterfly(337,137,0xffe08b,430);makeButterfly(72,286,0xb9b2f2,850);
    // Warm pollen motes drift above the flower beds; deliberately sparse for mobile performance.
    const pollen=this.add.container(0,0).setDepth(2.7);
    for(let i=0;i<7;i++){
      const x=42+((i*67)%465),y=155+((i*47)%315);
      const mote=this.add.circle(x,y,i%3===0?1.8:1.25,i%2?0xffe6a3:0xfff4c9,0.72);
      const halo=this.add.circle(x,y,4.2,0xffe8a8,0.12);
      pollen.add([halo,mote]);
      this.tweens.add({targets:[mote,halo],x:x+(i%2?9:-8),y:y-8-(i%3)*3,duration:2600+(i%4)*430,yoyo:true,repeat:-1,delay:i*210,ease:"Sine.InOut"});
      this.tweens.add({targets:halo,alpha:0.035,scale:0.62,duration:1100+(i%3)*180,yoyo:true,repeat:-1,delay:i*130,ease:"Sine.InOut"});
    }
    this.ambient.add(pollen);
    const bee=this.add.container(270,145);
    const beeBody=this.add.graphics();beeBody.fillStyle(0xf3c84f);beeBody.fillEllipse(0,0,12,8);beeBody.fillStyle(0x594b37);beeBody.fillRect(-2,-4,2,8);beeBody.fillRect(3,-4,2,8);
    beeBody.fillStyle(0xffffff,0.8);beeBody.fillEllipse(-3,-7,6,5);beeBody.fillEllipse(4,-7,6,5);
    bee.add(beeBody);this.ambient.add(bee);
    this.tweens.add({targets:bee,x:bee.x+25,y:bee.y-8,duration:1900,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:beeBody,angle:12,duration:130,yoyo:true,repeat:-1});
    // Fireflies appear at dusk and fade with the server-synchronised night layer.
    const fireflies=this.add.container(0,0).setAlpha(0);
    for(let i=0;i<9;i++){
      const x=35+((i*61)%485),y=190+((i*43)%285);
      const glow=this.add.circle(x,y,5,0xffe88b,0.1);const core=this.add.circle(x,y,1.7,0xfff4b3,0.95);
      fireflies.add([glow,core]);
      this.tweens.add({targets:[glow,core],x:x+(i%2?7:-7),y:y-9,duration:1800+(i%4)*360,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:i*180});
      this.tweens.add({targets:glow,alpha:0.03,scale:0.55,duration:850,yoyo:true,repeat:-1,delay:i*120,ease:"Sine.InOut"});
    }
    this.ambient.add(fireflies);
    this.events.on("novara-night-alpha",(alpha:number)=>fireflies.setAlpha(alpha));
  }
  // Layered environmental animation; independent from the redrawable crop board.
  private addBarnWeatherVane(){
    // A small rooftop weather vane adds a readable moving detail to the barn.
    const vane=this.add.container(224,24).setDepth(7);
    const mast=this.add.graphics();
    mast.fillStyle(0x72513a);mast.fillRect(-1,-1,2,22);
    mast.fillStyle(0xd8b56e);mast.fillCircle(0,0,2.4);
    const spinner=this.add.container(0,0);
    const art=this.add.graphics();
    art.fillStyle(0xb66d43);art.fillTriangle(0,-2,17,-6,17,2);
    art.fillStyle(0xe8c36d);art.fillTriangle(0,-2,-10,-8,-10,4);
    art.fillStyle(0x80563b);art.fillRect(-1,-2,19,3);
    spinner.add(art);vane.add([mast,spinner]);
    this.tweens.add({targets:spinner,angle:360,duration:7800,repeat:-1,ease:"Linear"});
    const glint=this.add.circle(0,-1,2,0xffe8a4,0.8).setDepth(8);
    vane.add(glint);
    this.tweens.add({targets:glint,alpha:0.25,scale:0.7,duration:1100,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.staticLayer.add(vane);
  }
  private addForestSquirrel(){
    const squirrel=this.add.container(39,410).setDepth(1.8);
    const shadow=this.add.ellipse(0,8,19,5,0x344b32,0.22);
    const tail=this.add.container(-8,-2);
    const tailArt=this.add.graphics();
    tailArt.fillStyle(0x9a633c,1);tailArt.fillEllipse(-2,-5,12,18);
    tailArt.fillStyle(0xc98b53,1);tailArt.fillEllipse(-4,-7,6,10);
    tailArt.fillStyle(0xe2b47b,0.9);tailArt.fillEllipse(-4,-7,3,6);
    tail.add(tailArt);
    const body=this.add.graphics();
    body.fillStyle(0x9a633c,1);body.fillEllipse(1,1,16,13);
    body.fillStyle(0xc98b53,1);body.fillEllipse(3,3,9,8);
    body.fillStyle(0x9a633c,1);body.fillTriangle(4,-4,7,-12,10,-4);
    body.fillStyle(0xe8c49a,1);body.fillTriangle(6,-5,7,-9,8,-5);
    body.fillStyle(0x9a633c,1);body.fillTriangle(-1,-4,1,-11,4,-4);
    body.fillStyle(0xe8c49a,1);body.fillTriangle(1,-5,2,-8,3,-5);
    body.fillStyle(0x2f2b27,1);body.fillCircle(6,-2,1);
    body.fillStyle(0xf1d7b5,1);body.fillCircle(10,2,1.4);
    body.fillStyle(0x765039,1);body.fillEllipse(-2,7,5,2);body.fillEllipse(6,7,5,2);
    squirrel.add([shadow,tail,body]);
    this.tweens.add({targets:squirrel,x:48,y:407,duration:1250,yoyo:true,repeat:-1,repeatDelay:2100,ease:"Sine.InOut"});
    this.tweens.add({targets:squirrel,scaleY:0.96,duration:430,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:tail,angle:12,duration:520,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    const acorns=this.add.graphics();
    acorns.fillStyle(0x9a633c,1);acorns.fillEllipse(27,416,4,6);acorns.fillEllipse(32,418,4,6);
    acorns.fillStyle(0x6f8f49,1);acorns.fillEllipse(27,412,4,2);acorns.fillEllipse(32,414,4,2);
    acorns.setDepth(1.75);
  }
  private addScarecrowLandmark(){
    const x=468,y=466;
    const shadow=this.add.ellipse(x,y+15,35,9,0x354b32,0.2).setDepth(2);
    const figure=this.add.container(x,y).setDepth(4);
    const post=this.add.graphics();
    post.fillStyle(0x765039);post.fillRoundedRect(-2,-2,4,34,1);
    post.lineStyle(2,0x9a704a,0.9);post.lineBetween(-1,7,-19,-3);post.lineBetween(1,7,19,-3);
    const clothes=this.add.graphics();
    clothes.fillStyle(0x9c6a45);clothes.fillTriangle(-13,0,13,0,17,21);clothes.fillTriangle(-13,0,-17,21,17,21);
    clothes.fillStyle(0xe0b76f);clothes.fillRect(-13,2,26,4);
    clothes.fillStyle(0x668b50);clothes.fillRect(-17,5,5,13);clothes.fillRect(12,5,5,13);
    clothes.fillStyle(0xf0dfb8);clothes.fillCircle(0,-11,10);
    clothes.fillStyle(0x6b503b);clothes.fillCircle(-3,-12,1.2);clothes.fillCircle(4,-12,1.2);
    clothes.lineStyle(1,0x9a6950);clothes.lineBetween(-3,-7,3,-7);
    clothes.fillStyle(0x8d6040);clothes.fillRoundedRect(-13,-21,26,4,2);
    clothes.fillStyle(0xb47d4d);clothes.fillTriangle(-9,-21,0,-31,9,-21);
    clothes.fillStyle(0xead29b);clothes.fillRect(-8,-20,16,2);
    const patches=this.add.graphics();
    patches.fillStyle(0xf1d18c);patches.fillRect(-8,5,6,5);
    patches.fillStyle(0xd8a66a);patches.fillRect(4,12,6,5);
    patches.lineStyle(0.8,0x8b6044,0.9);
    patches.lineBetween(-8,4,-2,4);patches.lineBetween(-8,11,-2,11);
    patches.lineBetween(4,11,10,11);patches.lineBetween(4,18,10,18);
    // Straw peeking from the sleeves and stitched buttons make the handmade
    // scarecrow read as a crafted world prop rather than a flat silhouette.
    const straw=this.add.graphics();
    straw.lineStyle(1.3,0xd9b76d,0.95);
    straw.lineBetween(-17,9,-22,13);straw.lineBetween(-17,12,-21,17);
    straw.lineBetween(17,9,22,13);straw.lineBetween(17,12,21,17);
    straw.lineBetween(-4,20,-7,25);straw.lineBetween(0,20,0,26);straw.lineBetween(4,20,7,25);
    const buttons=this.add.graphics();
    buttons.fillStyle(0x604a39,0.95);buttons.fillCircle(0,7,1.1);buttons.fillCircle(0,13,1.1);
    figure.add([post,clothes,patches,straw,buttons]);
    const scarf=this.add.graphics();scarf.fillStyle(0xc65e50);scarf.fillTriangle(3,-2,21,1,15,6);scarf.fillTriangle(15,4,23,10,13,8);figure.add(scarf);
    this.tweens.add({targets:figure,angle:1.8,duration:2300,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:scarf,angle:9,duration:780,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:shadow,scaleX:1.06,alpha:0.14,duration:2300,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // Two tiny birds perch briefly nearby, then flutter away on a gentle loop.
    for(let i=0;i<2;i++){
      const bird=this.add.container(x-25+i*49,y-28).setDepth(5);
      const art=this.add.graphics();art.fillStyle(0x59634e);art.fillEllipse(0,0,8,5);art.fillTriangle(2,-1,8,-3,5,2);art.fillStyle(0xe2b65d);art.fillTriangle(4,0,9,1,4,2);
      const wing=this.add.graphics();wing.fillStyle(0x77836a);wing.fillEllipse(-1,-2,5,3);bird.add([art,wing]);
      this.tweens.add({targets:bird,y:bird.y-5,duration:950+i*170,yoyo:true,repeat:-1,delay:i*430,ease:"Sine.InOut"});
      this.tweens.add({targets:wing,angle:-24,duration:310,yoyo:true,repeat:-1,delay:i*210,ease:"Sine.InOut"});
    }
  }
  private addMeadowRimDetails(){
    // Small, restrained edge dressing frames the playable farm without
    // cluttering crop plots, paths or touch targets.
    const rim=this.add.container(0,0).setDepth(1.72);
    const tufts=[[18,286],[34,370],[552,188],[541,344],[526,488],[150,510],[238,503],[330,506],[470,505],[18,116]];
    tufts.forEach(([x,y],i)=>{
      const grass=this.add.graphics();
      grass.lineStyle(1.2,i%2?0x527c43:0x668e4d,0.9);
      grass.lineBetween(x,y+4,x-3,y-3);grass.lineBetween(x,y+4,x+1,y-5);grass.lineBetween(x,y+4,x+4,y-2);
      grass.fillStyle(0xa4c779,0.72);grass.fillEllipse(x+2,y+2,4,2);
      rim.add(grass);
      if(i%3===0)this.tweens.add({targets:grass,angle:i%2?6:-6,duration:1700+i*80,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    const stones=[[24,300,3],[39,306,2],[534,352,3],[548,359,2],[510,496,3],[493,501,2],[162,505,2],[178,512,3],[350,498,2],[367,504,3]];
    stones.forEach(([x,y,r],i)=>{
      const pebble=this.add.ellipse(x,y,r*2.2,r*1.2,i%2?0xa49c82:0xc0b397,0.82).setStrokeStyle(0.7,0x777663,0.35);
      rim.add(pebble);
    });
    // Three tiny mushroom pairs add scale and color to the outer meadow.
    [[28,392],[536,420],[205,492]].forEach(([x,y],i)=>{
      const mushroom=this.add.container(x,y);
      const stem=this.add.ellipse(0,2,3,6,0xe8d9b9,0.95);
      const cap=this.add.ellipse(0,-1,9,6,i===1?0xd47a55:0xb85d4e,0.96);
      const spots=this.add.graphics();spots.fillStyle(0xf4d9b0,0.9);spots.fillCircle(-2,-2,0.9);spots.fillCircle(2,-1,0.8);
      mushroom.add([stem,cap,spots]);rim.add(mushroom);
      if(i===1)this.tweens.add({targets:cap,scaleX:1.08,duration:1900,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    this.staticLayer.add(rim);
  }
  private addPathsideFlora(){
    // Low-profile clover and tiny blooms soften the cobble edges while
    // keeping the center of the walking lane clear for touch movement.
    const border=this.add.container(0,0).setDepth(1.82);
    const cloverSpots=[[250,430],[292,416],[245,392],[299,368],[248,344],[301,320],[250,296],[298,272],[252,248],[300,224],[250,200],[300,176],[238,452],[327,454],[350,438],[215,465]];
    cloverSpots.forEach(([x,y],i)=>{
      const sprig=this.add.container(x,y);
      const stem=this.add.graphics();stem.lineStyle(1,0x477b45,0.9);stem.lineBetween(0,4,0,-3);
      const leaves=this.add.graphics();
      leaves.fillStyle(i%3===0?0x78a95b:0x5f914e,0.96);
      leaves.fillEllipse(-3,-1,5,3);leaves.fillEllipse(3,-3,5,3);leaves.fillEllipse(0,-5,4,3);
      leaves.fillStyle(0xb6d77b,0.85);leaves.fillCircle(-3,-2,0.8);leaves.fillCircle(3,-4,0.8);
      sprig.add([stem,leaves]);border.add(sprig);
      if(i%4===0)this.tweens.add({targets:sprig,angle:5,duration:1900+i*30,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      if(i%5===0){
        const bloom=this.add.graphics();bloom.fillStyle(i%2?0xf0c96e:0xe9a0a0,0.95);
        bloom.fillCircle(x+5,y-7,2);bloom.fillStyle(0xfff1c9,0.95);bloom.fillCircle(x+5,y-7,0.8);
        border.add(bloom);
      }
    });
    // A few embedded path-edge stones catch the light and visually tie
    // the walkway to the surrounding meadow.
    [[239,407],[316,382],[237,326],[315,286],[238,247],[315,207],[231,451],[340,447]].forEach(([x,y],i)=>{
      const stone=this.add.ellipse(x,y, i%2?7:9,4,i%2?0xb7aa8d:0xc9b997,0.88).setStrokeStyle(0.7,0x81765f,0.42);
      border.add(stone);
      const glint=this.add.ellipse(x-1,y-1,3,1,0xf0e3c4,0.65);
      border.add(glint);
    });
    this.staticLayer.add(border);
  }
  private addPondBankPolish(){
    // Softly layered stones and reeds give the pond a more natural shoreline.
    const bank=this.add.container(0,0).setDepth(2.25);
    const rocks:[[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number]]=[
      [13,51,7],[21,92,6],[48,108,5],[106,108,7],[132,87,6],[128,40,5]
    ];
    rocks.forEach(([x,y,size],i)=>{
      const shadow=this.add.ellipse(x+1,y+2,size*2.1,size*0.8,0x344f43,0.22);
      const stone=this.add.ellipse(x,y,size*2,size, i%2?0x9a9b88:0xb4ad91,0.95).setStrokeStyle(1,0x777b6c,0.5);
      const highlight=this.add.ellipse(x-size*0.22,y-size*0.2,size*0.72,1.6,0xe0d7bc,0.8);
      bank.add([shadow,stone,highlight]);
    });
    const reedSites=[[19,62],[25,105],[119,104],[137,62],[119,28],[31,28]];
    reedSites.forEach(([x,y],i)=>{
      const reeds=this.add.container(x,y);
      const stems=this.add.graphics();
      for(let blade=0;blade<3;blade++){
        const dx=(blade-1)*3;
        stems.lineStyle(1.2,blade===1?0x527f4a:0x679454,0.95);
        stems.beginPath();stems.moveTo(dx,4);stems.lineTo(dx+(blade-1)*2,-7-(blade%2)*3);stems.strokePath();
        stems.fillStyle(blade%2?0x88ad61:0x719d54,0.95);
        stems.fillEllipse(dx+(blade-1)*2,-7-(blade%2)*3,4,1.7);
      }
      if(i%2===0){
        stems.lineStyle(2,0x9a7549,0.95);stems.lineBetween(0,2,0,-9);
        stems.fillStyle(0x8d6240,1);stems.fillRoundedRect(-1.5,-13,3,6,1);
      }
      reeds.add(stems);bank.add(reeds);
      this.tweens.add({targets:reeds,angle:i%2?4:-4,duration:1700+i*140,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    // Broken pale foam flecks soften the water-to-bank transition.
    const foamSites=[[36,42],[40,99],[70,105],[99,103],[124,78],[126,49],[75,35]];
    foamSites.forEach(([x,y],i)=>{
      const foam=this.add.ellipse(x,y,i%2?7:5,1.7,0xd8eee0,0.42);
      bank.add(foam);
      this.tweens.add({targets:foam,alpha:0.12,scaleX:0.62,duration:1500+i*170,yoyo:true,repeat:-1,delay:i*130,ease:"Sine.InOut"});
    });
    // Tiny surface glints drift independently of the main water texture.
    const glints=[[51,48],[83,91],[108,61],[61,79]];
    glints.forEach(([x,y],i)=>{
      const glint=this.add.ellipse(x,y,i%2?8:5,1.6,0xe0fbf4,0.65);
      bank.add(glint);
      this.tweens.add({targets:glint,alpha:0.12,scaleX:0.55,duration:1250+i*220,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    // Small koi-like meadow fish and lily pads add a second layer of life to the pond.
    // Their movement is cosmetic only and stays inside the existing water bounds.
    const lilySites:[[number,number],[number,number]]=[[67,58],[101,78]];
    lilySites.forEach(([x,y],i)=>{
      const pad=this.add.ellipse(x,y,15,7,0x4d8a50,0.96).setStrokeStyle(1,0x315f3b,0.85);
      const notch=this.add.graphics();notch.lineStyle(1,0x294f35,0.9);notch.lineBetween(x,y,x+5,y-3);
      const vein=this.add.graphics();vein.lineStyle(1,0xa5c879,0.72);vein.lineBetween(x-5,y,x+3,y+1);
      bank.add([pad,notch,vein]);
      this.tweens.add({targets:pad,angle:i?3:-3,duration:2300+i*400,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    [[55,70,0xe7a96a],[91,47,0xf1d18a]].forEach(([x,y,color],i)=>{
      const fish=this.add.container(x,y);
      const art=this.add.graphics();
      art.fillStyle(0x315f70,0.55);art.fillTriangle(-8,0,-13,-4,-13,4);
      art.fillStyle(color,0.95);art.fillEllipse(0,0,14,7);
      art.fillStyle(0xfff1cf,0.95);art.fillCircle(3,-1,1.2);
      art.fillStyle(0x315f70,0.9);art.fillCircle(3,-1,0.55);
      art.lineStyle(1,0xfff0cf,0.65);art.lineBetween(-2,-2,2,-2);
      fish.add(art);bank.add(fish);
      this.tweens.add({targets:fish,x:x+(i?18:-16),y:y+(i?3:-2),duration:5200+i*900,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:i*700});
    });
    // Dragonflies skim above the water with a brief wing shimmer and a slow,
    // bounded patrol; this is ambience only and never touches farm state.
    [[43,54,1],[111,91,-1]].forEach(([x,y,direction],i)=>{
      const dragonfly=this.add.container(x,y).setDepth(2.32);
      const wings=this.add.graphics();
      wings.fillStyle(0xdaf5ed,0.72);
      wings.fillEllipse(-4,-3,8,3);wings.fillEllipse(4,-3,8,3);
      wings.fillStyle(0xf8fff0,0.65);
      wings.fillEllipse(-4,-3,4,1.4);wings.fillEllipse(4,-3,4,1.4);
      const body=this.add.graphics();
      body.fillStyle(i===0?0x5c9d8d:0x7e9d69,1);
      body.fillEllipse(0,0,11,2.4);
      body.fillStyle(0x354f48,1);body.fillCircle(-5,0,1.5);
      body.lineStyle(0.7,0xd5e8c2,0.85);body.lineBetween(-1,1,3,3);
      dragonfly.add([wings,body]);bank.add(dragonfly);
      this.tweens.add({targets:wings,scaleY:0.35,duration:95,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      this.tweens.add({targets:dragonfly,x:x+direction*7,y:y-3,duration:2100+i*350,yoyo:true,repeat:-1,delay:i*420,ease:"Sine.InOut"});
      this.tweens.add({targets:dragonfly,angle:direction*7,duration:1250,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    // Two small pond ducks add a distinct waterfowl silhouette to the meadow.
    // Their gentle drift stays within the authored pond bounds and is cosmetic only.
    [[73,88,0xf5ead0],[87,94,0xd9bd91]].forEach(([x,y,feather],index)=>{
      const duck=this.add.container(x,y).setDepth(2.28);
      const wake=this.add.ellipse(-1,5,23,5,0xe6f5e8,0.32);
      const body=this.add.graphics();
      body.fillStyle(0x315f70,0.2);body.fillEllipse(0,5,22,4);
      body.fillStyle(feather,1);body.fillEllipse(0,0,17,10);
      body.fillStyle(index===0?0xffffff:0xf1dfbd,0.95);body.fillEllipse(-2,-2,9,5);
      body.fillStyle(0xc58c42,1);body.fillTriangle(6,-5,13,-3,6,-1);
      body.fillStyle(0x4b4135,1);body.fillCircle(4,-5,1);
      body.fillStyle(0xffffff,0.9);body.fillCircle(4.3,-5.4,0.35);
      const wing=this.add.graphics();
      wing.fillStyle(index===0?0xe1d4b9:0xc8a979,1);wing.fillEllipse(-2,0,9,5);
      wing.lineStyle(0.7,0xb8a98d,0.8);wing.lineBetween(-5,-1,1,1);
      duck.add([wake,body,wing]);bank.add(duck);
      this.tweens.add({targets:duck,x:x+(index===0?5:-5),y:y+(index===0?-2:2),duration:4200+index*700,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*650});
      this.tweens.add({targets:wing,angle:index===0?-5:5,duration:1250,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*280});
      this.tweens.add({targets:wake,alpha:0.12,scaleX:0.72,duration:1900,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    // A tiny snail rests on the lower bank; its feelers sway gently.
    const snail=this.add.container(145,91).setDepth(2.3);
    const snailShadow=this.add.ellipse(1,3,13,4,0x344f43,0.2);
    const snailBody=this.add.graphics();
    snailBody.fillStyle(0xc6b77e,1);snailBody.fillRoundedRect(-5,-2,11,4,2);
    snailBody.lineStyle(1,0x8d815c,0.9);snailBody.lineBetween(3,-1,5,-5);snailBody.lineBetween(5,-5,7,-5);
    snailBody.fillStyle(0x5e7548,1);snailBody.fillCircle(7,-5,0.8);
    const shell=this.add.graphics();
    shell.fillStyle(0xb9794f,1);shell.fillCircle(-1,-3,4);
    shell.lineStyle(1,0xe0b27a,0.9);shell.strokeCircle(-1,-3,3);
    shell.lineStyle(0.8,0x8b573e,0.85);shell.lineBetween(-1,-5,1,-3);shell.lineBetween(1,-3,-1,-1);
    snail.add([snailShadow,snailBody,shell]);bank.add(snail);
    this.tweens.add({targets:snailBody,angle:5,duration:850,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.staticLayer.add(bank);
  }

  private addFishingPierLandmark(){
    // A compact timber fishing pier anchors the pond as a recognisable destination.
    // It is visual-only: no client-side item, XP or NOVARA balance changes.
    const pier=this.add.container(0,0).setDepth(2.42);
    const shadow=this.add.ellipse(119,91,45,16,0x344f43,0.22);
    const supports=this.add.graphics();
    supports.fillStyle(0x67472f,0.98);
    [[104,87],[127,77],[112,106],[135,96]].forEach(([x,y])=>{
      supports.fillRoundedRect(x-2,y-1,4,15,1);
      supports.fillStyle(0xb27c4d,0.9);supports.fillRect(x-1,y+1,1,10);
      supports.fillStyle(0x67472f,0.98);
    });
    const deck=this.add.graphics();
    deck.fillStyle(0x805438,1);deck.fillRoundedRect(99,72,42,30,3);
    deck.fillStyle(0xb17b4d,1);deck.fillRoundedRect(101,70,39,27,2);
    deck.lineStyle(1,0x70472f,0.95);deck.strokeRoundedRect(101,70,39,27,2);
    for(let plank=0;plank<6;plank++){
      const x=105+plank*5.5;
      deck.lineStyle(1,plank%2?0x805538:0xd09a61,0.9);
      deck.lineBetween(x,72,x,95);
      deck.fillStyle(0xe0b47a,0.8);deck.fillCircle(x+1,75,0.65);deck.fillCircle(x+1,92,0.65);
    }
    deck.lineStyle(2,0x69452f,0.9);deck.lineBetween(101,83,139,83);
    const rope=this.add.graphics();
    rope.lineStyle(1.3,0xe0c99a,0.9);rope.beginPath();rope.moveTo(103,69);rope.lineTo(98,64);rope.lineTo(99,58);rope.strokePath();
    const sign=this.add.container(94,65);
    const signPost=this.add.graphics();signPost.fillStyle(0x67472f);signPost.fillRect(-1,1,2,14);
    signPost.fillStyle(0xa8754b);signPost.fillRoundedRect(-13,-8,26,11,2);
    signPost.lineStyle(1,0x69452f);signPost.strokeRoundedRect(-13,-8,26,11,2);
    sign.add(signPost);
    const label=this.add.text(0,-5,"FISH",{fontFamily:"monospace",fontSize:"6px",fontStyle:"bold",color:"#fff0c8"}).setOrigin(0.5);
    sign.add(label);
    const basket=this.add.container(138,94);
    const basketArt=this.add.graphics();
    basketArt.fillStyle(0x8c5b37);basketArt.fillRoundedRect(-6,-5,12,9,2);
    basketArt.lineStyle(1,0xd5a36b,0.95);basketArt.strokeRoundedRect(-6,-5,12,9,2);
    basketArt.lineStyle(1,0xd5a36b,0.85);basketArt.beginPath();basketArt.arc(0,-5,5,Math.PI,0,false);basketArt.strokePath();
    basketArt.fillStyle(0x8ab8a0,0.95);basketArt.fillEllipse(-2,-6,4,3);basketArt.fillEllipse(2,-7,4,3);
    basket.add(basketArt);
    const rod=this.add.graphics();
    rod.lineStyle(2,0x765039,1);rod.beginPath();rod.moveTo(112,72);rod.lineTo(122,49);rod.lineTo(126,42);rod.strokePath();
    rod.lineStyle(0.8,0xf2e6c7,0.9);rod.beginPath();rod.moveTo(126,42);rod.lineTo(131,83);rod.strokePath();
    const float=this.add.container(131,83);
    const bobber=this.add.graphics();bobber.fillStyle(0xe9e1c9);bobber.fillEllipse(0,0,4,9);bobber.fillStyle(0xd86e56);bobber.fillRect(-2,-4,4,3);bobber.fillStyle(0x7c5540);bobber.fillCircle(0,-5,1);
    float.add(bobber);
    const ripple=this.add.ellipse(131,88,11,2,0xe4f7e9,0.65);
    pier.add([shadow,supports,deck,rope,sign,basket,rod,float,ripple]);
    this.tweens.add({targets:float,y:float.y+2,duration:1150,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:ripple,scaleX:1.6,alpha:0.16,duration:1250,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:basket,angle:2,duration:2100,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.staticLayer.add(pier);
  }

  private addTreeBaseDetails(){
    const layer=this.add.container(0,0).setDepth(1.35);
    const trees=[[45,208,31],[510,255,28],[44,402,25],[145,94,23]];
    trees.forEach(([x,y,r],index)=>{
      // Layered root collars and small exposed roots visually anchor each canopy.
      const collar=this.add.ellipse(x,y+2,r*1.22,r*0.34,0x344f36,0.18);
      const collarLight=this.add.ellipse(x-2,y+1,r*0.82,r*0.17,0x9db66e,0.16);
      layer.add([collar,collarLight]);
      const roots=this.add.graphics();
      roots.lineStyle(1.5,0x76583b,0.58);
      roots.beginPath();roots.moveTo(x,y);roots.lineTo(x-5,y+5);roots.lineTo(x-10,y+6);
      roots.moveTo(x,y);roots.lineTo(x+5,y+5);roots.lineTo(x+10,y+6);
      roots.moveTo(x-1,y+1);roots.lineTo(x-2,y+6);
      roots.moveTo(x+1,y+1);roots.lineTo(x+2,y+6);roots.strokePath();
      layer.add(roots);

      const mound=this.add.ellipse(x,y-1,r*1.55,r*0.42,0x496b3d,0.17);
      const root=this.add.graphics();
      root.lineStyle(2,0x76563a,0.48);
      root.beginPath();root.moveTo(x,y-2);root.lineTo(x-7,y+3);root.lineTo(x-12,y+4);
      root.moveTo(x,y-2);root.lineTo(x+6,y+3);root.lineTo(x+12,y+4);root.strokePath();
      layer.add([mound,root]);
      // Low shrubs and tiny ground leaves make each tree sit naturally in the meadow.
      for(let n=0;n<3;n++){
        const sx=x+(n-1)*r*0.72,sy=y+3+(n%2)*3;
        const bush=this.add.container(sx,sy);
        const art=this.add.graphics();art.fillStyle(index%2?0x527c43:0x62894a,0.92);
        art.fillEllipse(-4,0,11,7);art.fillEllipse(3,-2,12,9);art.fillStyle(0x9ab96c,0.65);art.fillCircle(1,-4,2);
        bush.add(art);layer.add(bush);
        this.tweens.add({targets:bush,scaleY:0.93,duration:1500+n*190,yoyo:true,repeat:-1,delay:index*140+n*90,ease:"Sine.InOut"});
      }
    });
    // A tucked bird nest with two pale eggs gives one woodland tree a focal detail.
    const nest=this.add.container(510,244).setDepth(1.55);
    const nestShadow=this.add.ellipse(0,4,18,6,0x344b32,0.2);
    const nestArt=this.add.graphics();
    nestArt.lineStyle(2,0x89613e,1);nestArt.strokeEllipse(0,0,17,8);
    nestArt.lineStyle(1.2,0xb98555,0.95);nestArt.lineBetween(-7,-1,6,2);nestArt.lineBetween(-5,2,8,-1);
    nestArt.fillStyle(0xf0e2bf,1);nestArt.fillEllipse(-3,-2,4,5);nestArt.fillEllipse(3,-2,4,5);
    nestArt.fillStyle(0xc49b6b,0.9);nestArt.fillCircle(-3,-3,0.7);nestArt.fillCircle(3,-3,0.7);
    nest.add([nestShadow,nestArt]);layer.add(nest);
    this.tweens.add({targets:nest, y:243, duration:2100,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // Scattered fallen leaves subtly drift near the wooded edges.
    for(let i=0;i<8;i++){
      const x=24+((i*67)%525),y=190+((i*53)%285);
      const leaf=this.add.ellipse(x,y,5,2, i%2?0xc88a55:0x8ca85b,0.8).setAngle(i*31);
      layer.add(leaf);
      this.tweens.add({targets:leaf,x:x+(i%2?8:-7),y:y+5,angle:leaf.angle+35,alpha:0.25,duration:2100+i*130,yoyo:true,repeat:-1,delay:i*180,ease:"Sine.InOut"});
    }
  }
  private addGroundDetails(){
    const details=this.add.container(0,0).setDepth(1.6);
    const tufts=[
      [22,160],[42,210],[78,245],[27,310],[84,420],[116,486],[552,150],[530,238],[555,290],[515,462],
      [154,34],[226,142],[292,32],[385,145],[472,151],[485,474],[360,493],[190,490]
    ];
    tufts.forEach(([x,y],i)=>{
      const grass=this.add.graphics();
      grass.lineStyle(1.4,i%3===0?0x456d3b:0x5c8545,0.9);
      grass.lineBetween(x,y+5,x-3,y-2);grass.lineBetween(x,y+5,x+1,y-5);grass.lineBetween(x,y+5,x+4,y-1);
      grass.fillStyle(0x91b86a,0.7);grass.fillEllipse(x+3,y+2,5,2);
      details.add(grass);
      this.tweens.add({targets:grass,angle:i%2?5:-5,duration:1450+(i%4)*170,yoyo:true,repeat:-1,delay:i*55,ease:"Sine.InOut"});
    });
    const stones=[
      [31,185,7],[54,194,5],[68,333,6],[45,348,4],[543,214,7],[520,226,4],
      [539,382,6],[512,394,5],[104,476,4],[128,464,6],[458,493,5],[477,482,4]
    ];
    stones.forEach(([x,y,r],i)=>{
      const stone=this.add.ellipse(x,y,r*1.6,r, i%2?0x9b9b88:0xb3aa91,0.88).setStrokeStyle(1,0x777d6a,0.45);
      const shine=this.add.ellipse(x-r*0.25,y-r*0.2,r*0.55,r*0.22,0xe6dfc7,0.55);
      details.add([stone,shine]);
      if(i%3===0){
        const moss=this.add.ellipse(x+r*0.35,y-r*0.2,r*0.65,r*0.3,0x66894c,0.78);
        details.add(moss);
      }
    });
    // Fallen branch accents frame the outer meadow without blocking plots or walkways.
    const branches=[[18,258,-18],[548,430,22],[88,505,-12]];
    branches.forEach(([x,y,angle])=>{
      const log=this.add.container(x,y).setAngle(angle);
      const bark=this.add.graphics();bark.fillStyle(0x80583c);bark.fillRoundedRect(-13,-3,26,6,3);
      bark.lineStyle(1,0xb58a60,0.9);bark.lineBetween(-8,-1,8,-1);
      bark.fillStyle(0x526f3e);bark.fillEllipse(-5,-4,8,4);bark.fillEllipse(5,-4,7,4);
      log.add(bark);details.add(log);
    });
    // A few tiny mushroom clusters add scale and depth to the shaded edges.
    [[47,275],[535,315],[100,445],[495,455]].forEach(([x,y],i)=>{
      const group=this.add.container(x,y);
      const art=this.add.graphics();art.fillStyle(0xe9dfc8);art.fillRect(-1,0,2,5);
      art.fillStyle(i%2?0xc87559:0xd9a75f);art.fillEllipse(0,-1,9,5);
      art.fillStyle(0xfff0d4,0.8);art.fillCircle(-2,-2,1);
      group.add(art);details.add(group);
      this.tweens.add({targets:group,scaleY:0.94,duration:1700+i*130,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
  }
  private addForestFloorAccents(){
    // Small fern fans and leaf litter create a richer transition around
    // the tree line without obscuring the farmer's routes or crop plots.
    const forest=this.add.container(0,0).setDepth(1.48);
    const ferns=[[32,221],[61,222],[497,268],[528,278],[29,416],[62,414],[128,112],[164,105],[492,239],[540,246]];
    ferns.forEach(([x,y],i)=>{
      const plant=this.add.container(x,y);
      const art=this.add.graphics();
      art.lineStyle(1.2,0x477548,0.95);art.lineBetween(0,5,0,-3);
      for(let frond=0;frond<5;frond++){
        const side=frond%2===0?-1:1,level=Math.floor(frond/2);
        const fy=-1-level*2.1,fx=side*(3+level*1.5);
        art.lineStyle(1,0x4f8048,0.95);art.lineBetween(0,fy,fx,fy-3);
        art.fillStyle(i%3===0?0x82a95b:0x68934e,0.96);
        art.fillEllipse(fx,fy-3,5,2.2);
        art.fillStyle(0xb2cf79,0.72);art.fillCircle(fx-side,fy-3,0.7);
      }
      plant.add(art);forest.add(plant);
      this.tweens.add({targets:plant,angle:i%2?5:-5,duration:2100+i*110,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    const litter=[[38,230,0xc68a55],[54,239,0x9ba85d],[506,286,0xc68a55],[521,291,0xd4a15f],[40,427,0x9ba85d],[55,421,0xc68a55],[136,119,0xd4a15f],[151,116,0x9ba85d],[501,250,0xc68a55],[535,257,0xd4a15f]];
    litter.forEach(([x,y,color],i)=>{
      const leaf=this.add.container(x,y);
      const blade=this.add.graphics();blade.fillStyle(color,0.9);blade.fillEllipse(0,0,5,2);
      blade.lineStyle(0.7,0x765a3d,0.75);blade.lineBetween(-2,0,2,0);
      leaf.add(blade);leaf.setAngle(i*29);
      forest.add(leaf);
      if(i%3===0)this.tweens.add({targets:leaf,x:x+(i%2?3:-3),angle:leaf.angle+24,alpha:0.55,duration:2600+i*120,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    // Low moss cushions soften exposed tree roots and rock edges.
    [[26,214],[67,215],[496,259],[535,266],[27,404],[61,406],[132,100],[161,99]].forEach(([x,y],i)=>{
      const moss=this.add.ellipse(x,y, i%2?12:9,4,i%3?0x5e8749:0x769957,0.75);
      forest.add(moss);
      const fleck=this.add.ellipse(x-2,y-1,3,1,0xb3c77b,0.65);forest.add(fleck);
    });
    this.staticLayer.add(forest);
  }
  private addMeadowGrassClumps(){
    // Small, low-contrast grass tufts soften the transitions between open lawn,
    // paths and the pond bank while staying clear of crop beds and touch targets.
    const layer=this.add.container(0,0).setDepth(1.52);
    const sites:[[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number],[number,number,number]]=[
      [16,151,0],[76,151,1],[151,145,2],[233,145,0],[318,145,1],[402,151,2],
      [548,164,1],[150,490,2],[224,490,0],[392,490,1],[535,455,2],[18,466,0]
    ];
    sites.forEach(([x,y,variant],index)=>{
      const tuft=this.add.container(x,y);
      const shadow=this.add.ellipse(1,3,15,4,0x38563a,0.16);
      const blades=this.add.graphics();
      const base=variant===0?0x5f914d:variant===1?0x6f9d52:0x7ba65a;
      for(let blade=0;blade<5;blade++){
        const offset=(blade-2)*2.2;
        const height=5+(blade%3)*2;
        blades.lineStyle(1,blade%2?base:0x4f8048,0.95);
        blades.beginPath();blades.moveTo(offset,2);blades.lineTo(offset+(blade-2)*1.7,-height);blades.strokePath();
        blades.fillStyle(blade%2?0xa8c978:0x8dbb65,0.72);
        blades.fillCircle(offset+(blade-2)*1.7,-height,0.85);
      }
      if(index%3===1){
        blades.fillStyle(0xd9c879,0.8);blades.fillCircle(-5,-8,1.2);blades.fillCircle(6,-7,1.1);
      }
      tuft.add([shadow,blades]);
      layer.add(tuft);
      this.tweens.add({targets:blades,angle:index%2?4:-4,duration:1850+(index%4)*170,yoyo:true,repeat:-1,delay:index*95,ease:"Sine.InOut"});
    });
    this.staticLayer.add(layer);
  }
  private addFlowerMeadows(){
    // Decorative pollinator-friendly flower pockets add a softer transition between paths and fields.
    const beds=[
      {x:145,y:126,c:0xf5a6bd},{x:295,y:113,c:0xf3d276},{x:520,y:190,c:0xb7a8ef},
      {x:65,y:365,c:0xf2a6a0},{x:520,y:345,c:0xf2d58a},{x:300,y:474,c:0xe9a9c6}
    ];
    beds.forEach((bed,index)=>{
      const patch=this.add.container(bed.x,bed.y).setDepth(2);
      const ground=this.add.ellipse(0,5,34,13,0x567747,0.18);
      patch.add(ground);
      for(let n=0;n<5;n++){
        const x=((n%3)-1)*9+(index%2?2:-2),y=(n<3?-2:5)+(n%2)*2;
        const stem=this.add.graphics();stem.lineStyle(1,0x547b43,0.9);stem.lineBetween(x,y+5,x+((n%2)?2:-1),y-2);
        stem.fillStyle(0x77a85b);stem.fillEllipse(x+3,y+2,5,2);
        const bloom=this.add.container(x,y-3);
        const petals=this.add.graphics();petals.fillStyle(bed.c,0.96);
        for(let p=0;p<5;p++){const a=(Math.PI*2*p)/5;petals.fillCircle(Math.cos(a)*3,Math.sin(a)*3,2.5);}
        petals.fillStyle(0xffe9a3);petals.fillCircle(0,0,1.8);
        bloom.add(petals);patch.add([stem,bloom]);
        this.tweens.add({targets:bloom,angle:(n%2?7:-7),duration:1250+n*95,yoyo:true,repeat:-1,delay:index*110+n*80,ease:"Sine.InOut"});
      }
      const glint=this.add.circle(0,-5,1.4,0xfff4cb,0.7);patch.add(glint);
      this.tweens.add({targets:glint,alpha:0.08,scale:0.3,duration:900+index*90,yoyo:true,repeat:-1,delay:index*160});
      // A tiny pollinator circles each flower pocket; its wings beat independently
      // so the meadow feels alive without adding heavy particle emitters.
      const pollinator=this.add.container(index%2?10:-11,-12);
      const wings=this.add.graphics();
      wings.fillStyle(index%2?0xffd58c:0xc9c1f3,0.9);
      wings.fillEllipse(-3,-1,5,4);wings.fillEllipse(3,-1,5,4);
      wings.fillStyle(0xfff4d2,0.8);wings.fillCircle(-3,-2,1);wings.fillCircle(3,-2,1);
      const body=this.add.graphics();body.fillStyle(0x554b37,0.95);body.fillRoundedRect(-0.8,-3,1.6,6,1);
      pollinator.add([wings,body]);patch.add(pollinator);
      this.tweens.add({targets:wings,scaleY:0.35,duration:105,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*75});
      this.tweens.add({targets:pollinator,x:index%2?-8:8,y:-18,duration:1550+index*120,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*180});
    });
  }
  private addEnvironmentEffects(){
    const water=this.add.container(0,0).setDepth(1);
    const ripple=(x:number,y:number,delay:number)=>{
      const ring=this.add.ellipse(x,y,8,3,0xffffff,0).setStrokeStyle(1,0xe9ffff,0.58);
      water.add(ring);
      this.tweens.add({targets:ring,scaleX:3.8,scaleY:2.2,alpha:0,duration:1900,delay,repeat:-1,ease:"Sine.Out"});
    };
    ripple(34,60,0);ripple(76,75,650);ripple(112,55,1200);
    // Dragonflies hover over the pond with quick translucent wing beats.
    [[43,38],[101,91]].forEach(([x,y],index)=>{
      const insect=this.add.container(x,y);
      const body=this.add.graphics();
      body.fillStyle(index===0?0x4c9da0:0x8b9b55,0.95);
      body.fillRoundedRect(-5,-1,10,2,1);
      body.fillCircle(5,0,1.5);
      const wings=this.add.container(0,-1);
      const wingArt=this.add.graphics();
      wingArt.fillStyle(0xd9f5ed,0.72);
      wingArt.fillEllipse(-2,-3,7,3);
      wingArt.fillEllipse(3,-3,7,3);
      wings.add(wingArt);
      insect.add([body,wings]);water.add(insect);
      this.tweens.add({targets:wings,scaleY:0.25,duration:95,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      this.tweens.add({targets:insect,x:x+(index===0?10:-9),y:y-4,duration:1900+index*300,yoyo:true,repeat:-1,delay:index*350,ease:"Sine.InOut"});
    });
    // Reeds and cattails frame the waterline with a soft, wind-driven sway.
    [[17,70],[126,63]].forEach(([x,y],index)=>{
      const bank=this.add.container(x,y);
      const stems=this.add.graphics();
      for(let reed=0;reed<3;reed++){
        const rx=(reed-1)*7,height=17+(reed%2)*6;
        stems.lineStyle(2,reed===1?0x56834b:0x6e9852,0.95);
        stems.lineBetween(rx,5,rx-2,height);
        stems.fillStyle(0x9b7545,0.95);
        stems.fillRoundedRect(rx-4,height-3,4,9,2);
        stems.fillStyle(0xc49a5c,0.85);
        stems.fillRect(rx-3,height-2,1,6);
      }
      bank.add(stems);water.add(bank);
      this.tweens.add({targets:bank,angle:index===0?4:-4,duration:2100+index*350,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*240});
    });
    // Small pond frogs rest on the bank and make occasional gentle hops.
    [[20,91],[128,91]].forEach(([x,y],index)=>{
      const frog=this.add.container(x,y);
      const body=this.add.graphics();
      body.fillStyle(index===0?0x5f9b54:0x739d58,0.98);
      body.fillEllipse(0,0,13,8);
      body.fillEllipse(-5,3,6,4);body.fillEllipse(5,3,6,4);
      body.fillCircle(-4,-4,3);body.fillCircle(4,-4,3);
      body.fillStyle(0xfff1c8);body.fillCircle(-4,-4,1.7);body.fillCircle(4,-4,1.7);
      body.fillStyle(0x344a35);body.fillCircle(-4,-4,0.8);body.fillCircle(4,-4,0.8);
      body.lineStyle(1,0x355b3c,0.9);body.beginPath();body.arc(0,1,3,0.2,Math.PI-0.2,false);body.strokePath();
      frog.add(body);water.add(frog);
      this.tweens.add({targets:frog,y:y-5,duration:260,yoyo:true,hold:900+index*430,repeat:-1,repeatDelay:1500+index*600,ease:"Sine.Out",delay:index*850});
      this.tweens.add({targets:frog,scaleX:1.08,duration:260,yoyo:true,repeat:-1,repeatDelay:2900+index*500,delay:index*1200,ease:"Sine.InOut"});
    });
    // Occasional tiny air bubbles rise and fade beneath the pond reflections.
    for(let bubble=0;bubble<5;bubble++){
      const x=24+((bubble*29)%104),y=50+((bubble*19)%42);
      const bead=this.add.circle(x,y,1.2+(bubble%2)*0.55,0xe9ffff,0.56).setStrokeStyle(0.6,0xffffff,0.7);
      water.add(bead);
      this.tweens.add({targets:bead,y:y-11-(bubble%3)*3,alpha:0.08,scale:0.35,duration:1250+bubble*170,delay:bubble*620,repeat:-1,ease:"Sine.Out",onRepeat:()=>bead.setPosition(x,y)});
    }
    // Tiny fish glide along the pond's outer edges, staying clear of the bridge.
    [[29,48,1],[116,82,-1]].forEach(([x,y,direction],index)=>{
      const fish=this.add.container(x,y);
      const body=this.add.graphics();
      body.fillStyle(index===0?0x477f83:0x668b72,0.86);
      body.fillEllipse(0,0,11,6);
      body.fillStyle(0xe9f5d6,0.9);body.fillCircle(3,-1,0.8);
      const tail=this.add.graphics();
      tail.fillStyle(index===0?0x477f83:0x668b72,0.86);
      tail.fillTriangle(-4,0,-10,-4,-10,4);
      fish.add([tail,body]);fish.setScale(direction,1);
      water.add(fish);
      this.tweens.add({targets:tail,scaleX:0.55,duration:180,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*90});
      this.tweens.add({targets:fish,x:x+(index===0?13:-13),y:y+(index===0?3:-3),duration:3600+index*650,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*700});
    });
    // A pair of tiny pond ducks drift along the quiet outer waterline.
    [[19,87],[124,39]].forEach(([x,y],index)=>{
      const duck=this.add.container(x,y);
      const wake=this.add.ellipse(-8,5,13,2,0xeaffff,0.48).setStrokeStyle(0.7,0xeaffff,0.5);
      const body=this.add.graphics();
      body.fillStyle(0x344c43,0.16);body.fillEllipse(1,7,22,6);
      body.fillStyle(index===0?0xf3e8c9:0xe8d8b5,0.98);body.fillEllipse(0,0,17,11);
      body.fillStyle(0xe3c99b,0.96);body.fillEllipse(-2,-2,9,6);
      body.fillStyle(0xf2e6ca,0.98);body.fillCircle(6,-5,5);
      body.fillStyle(0xd98b42,0.98);body.fillTriangle(10,-5,16,-3,10,-1);
      body.fillStyle(0x3c352d,0.98);body.fillCircle(7,-6,0.9);
      body.lineStyle(1,0xc4b18b,0.8);body.lineBetween(-5,-1,2,1);
      duck.add([wake,body]);water.add(duck);
      this.tweens.add({targets:duck,x:x+(index===0?7:-7),y:y-2,duration:4200+index*550,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*500});
      this.tweens.add({targets:duck,angle:index===0?2:-2,duration:1700+index*240,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      this.tweens.add({targets:wake,scaleX:1.55,alpha:0.12,duration:1900,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*430});
    });
    // Three tiny floating leaf fragments drift with the pond current.
    for(let fragment=0;fragment<3;fragment++){
      const x=39+fragment*31,y=42+(fragment%2)*39;
      const leaf=this.add.container(x,y);
      const art=this.add.graphics();
      art.fillStyle(fragment===1?0xc18b54:0x83a95e,0.78);
      art.fillEllipse(0,0,7,3);
      art.lineStyle(0.7,0x496e45,0.75);art.lineBetween(-2,0,2,0);
      leaf.add(art);water.add(leaf);
      this.tweens.add({targets:leaf,x:x+(fragment%2?7:-6),y:y+3,angle:fragment%2?24:-22,duration:3300+fragment*430,yoyo:true,repeat:-1,delay:fragment*570,ease:"Sine.InOut"});
    }
    // Floating lily pads soften the pond edge; keep clear of the footbridge crossing.
    [[35,78],[111,48]].forEach(([x,y],index)=>{
      const pad=this.add.ellipse(x,y,13,7,index===0?0x4f8d50:0x659c58,0.94).setStrokeStyle(1,0x315f3d,0.7);
      const notch=this.add.graphics();notch.lineStyle(1,0x315f3d,0.8);notch.lineBetween(x,y,x+5,y-4);
      water.add([pad,notch]);
      this.tweens.add({targets:pad,angle:index===0?5:-5,x:x+(index===0?2:-2),duration:2600+index*500,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      if(index===1){
        const bloom=this.add.container(x+2,y-5);
        const petals=this.add.graphics();petals.fillStyle(0xf7e7ed,0.94);
        for(let p=0;p<5;p++){const a=(Math.PI*2*p)/5;petals.fillCircle(Math.cos(a)*2,Math.sin(a)*2,1.8);}
        petals.fillStyle(0xffd36d);petals.fillCircle(0,0,1.3);bloom.add(petals);water.add(bloom);
        this.tweens.add({targets:bloom,scale:0.86,alpha:0.72,duration:1450,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      }
    });
    // Small moving highlights give the stream a gentle sense of current and reflected sky.
    for(let i=0;i<7;i++){
      const x=20+((i*23)%105),y=43+((i*17)%42);
      const glint=this.add.ellipse(x,y,7+(i%3)*3,1.8,0xeaffff,0.68);
      water.add(glint);
      this.tweens.add({targets:glint,x:x+12+(i%3)*4,alpha:0.12,scaleX:0.55,duration:1700+i*210,delay:i*260,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    // Tiny bank-side sparkles appear intermittently without obscuring crops or controls.
    for(let i=0;i<4;i++){
      const sparkle=this.add.star(25+i*34,105+(i%2)*7,4,1.2,3,0xfff1bd,0.62).setDepth(2);
      water.add(sparkle);
      this.tweens.add({targets:sparkle,alpha:0.12,angle:45,scale:0.55,duration:1150+i*180,delay:i*430,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    const pollen=this.add.container(0,0).setDepth(5);
    const colors=[0xffe49a,0xfff3c4,0xf5c5a7,0xd9edaa];
    for(let i=0;i<18;i++){
      const x=24+((i*83)%510),y=35+((i*59)%430),r=i%3===0?2:1.3;
      const mote=this.add.circle(x,y,r,colors[i%colors.length],0.72);
      pollen.add(mote);
      this.tweens.add({targets:mote,x:x+(i%2?12:-10),y:y-10-(i%4)*3,alpha:0.18,duration:2300+(i%5)*420,delay:i*115,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    const leaves=this.add.container(0,0).setDepth(6);
    for(let i=0;i<5;i++){
      const x=100+i*91,y=40+(i%3)*110;
      const leaf=this.add.ellipse(x,y,7,3,0x6e9b4c,0.78).setAngle(28+i*17);
      leaves.add(leaf);
      this.tweens.add({targets:leaf,x:x+18,y:y+12,angle:leaf.angle+85,duration:4200+i*370,delay:i*500,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    // Fireflies gather along the meadow edges after dusk; their glow is
    // driven by the same day/night signal as the lanterns and never covers plots.
    const fireflies:[[number,number],[number,number],[number,number],[number,number],[number,number],[number,number]]=[
      [24,176],[536,214],[28,328],[532,354],[76,478],[486,472]
    ];
    fireflies.forEach(([x,y],index)=>{
      const glow=this.add.circle(x,y,7+(index%2)*2,0xffe88b,0.13).setDepth(20).setAlpha(0);
      const core=this.add.circle(x,y,1.6,0xfff6bd,0.95).setDepth(21).setAlpha(0);
      this.tweens.add({targets:glow,scale:1.55,alpha:0.28,duration:950+index*130,yoyo:true,repeat:-1,delay:index*240,ease:"Sine.InOut"});
      this.tweens.add({targets:core,alpha:0.38,duration:700+index*110,yoyo:true,repeat:-1,delay:index*180,ease:"Sine.InOut"});
      this.events.on("novara-night-alpha",(alpha:number)=>{
        glow.setAlpha(alpha*0.58);
        core.setAlpha(alpha);
      });
      const mote=this.add.circle(x,y,0.8,0xfff4cf,0.85).setDepth(21);
      this.tweens.add({targets:mote,x:x+(index%2?5:-5),y:y-5,duration:2100+index*170,yoyo:true,repeat:-1,delay:index*270,ease:"Sine.InOut"});
      this.events.on("novara-night-alpha",(alpha:number)=>mote.setAlpha(alpha*0.9));
    });
  }
  // Seasonal weather lives outside the redrawable world so crop updates never reset it.
  private createSeasonWeather(){
    // Remove the previous season's particle tweens before destroying their
    // targets. This prevents invisible weather tweens accumulating after
    // repeated season changes on long-running mobile sessions.
    if(this.weatherLayer){
      for(const child of [...this.weatherLayer.list])this.tweens.killTweensOf(child);
      this.weatherLayer.destroy(true);
      this.weatherLayer=undefined;
    }
    const layer=this.add.container(0,0).setDepth(8);
    this.weatherLayer=layer;
    if(this.reducedMotion)return;
    const makeDrifter=(index:number,color:number,kind:"snow"|"leaf"|"rain"|"pollen")=>{
      const x=12+((index*131)%1080),startY=-12-((index*97)%930);
      let particle:Phaser.GameObjects.Shape;
      if(kind==="snow"){
        particle=this.add.circle(x,startY,1.5+(index%3)*0.7,color,0.82);
      }else if(kind==="leaf"){
        const leaf=this.add.ellipse(x,startY,6+(index%3),3+(index%2),color,0.9).setAngle(index*31);
        leaf.setStrokeStyle(0.7,0x80543a,0.55);particle=leaf;
      }else if(kind==="pollen"){
        particle=this.add.ellipse(x,startY,2+(index%3)*0.6,1.4+(index%2)*0.4,color,0.62).setAngle(index*23);
      }else{
        const drop=this.add.rectangle(x,startY,1.2,7+(index%4)*2,color,0.5).setAngle(12);
        particle=drop;
      }
      layer.add(particle);
      const duration=kind==="rain"?1100+(index%5)*180:kind==="leaf"?6500+(index%5)*900:kind==="pollen"?5900+(index%5)*520:5200+(index%6)*650;
      const drift=kind==="rain"?-10+(index%4)*4:kind==="leaf"?34+(index%5)*13:kind==="pollen"?25+(index%5)*9:12+(index%4)*8;
      this.tweens.add({targets:particle,x:x+drift,y:kind==="rain"?980:970,angle:particle.angle+(kind==="leaf"?240:kind==="snow"?45:kind==="pollen"?110:0),alpha:kind==="leaf"?0.45:kind==="pollen"?0.3:0.85,duration,delay:index*95,repeat:-1,ease:"Linear",onRepeat:()=>{
        particle.setPosition(12+((index*131)%1080),-14);
        particle.setAlpha(kind==="leaf"?0.9:kind==="snow"?0.82:kind==="pollen"?0.62:0.5);
      }});
    };
    if(this.seasonName==="Winter"){
      for(let i=0;i<30;i++)makeDrifter(i,0xf2fbff,"snow");
      // Fine drifting snow gives the winter scene depth without hiding crops.
      for(let i=0;i<12;i++)makeDrifter(i+30,0xdcecf2,"snow");
    }else if(this.seasonName==="Autumn"){
      const colors=[0xd97836,0xe8b34f,0xa94f35,0xc86d36];
      for(let i=0;i<14;i++)makeDrifter(i,colors[i%colors.length],"leaf");
    }else if(this.seasonName==="Spring"){
      // Short, light spring showers; sparse drops preserve visibility on small screens.
      for(let i=0;i<16;i++)makeDrifter(i,0xc6e8f4,"rain");
      // Tiny puddle rings on exposed paths make rain feel connected to the ground.
      // They stay faint and outside crop beds to preserve gameplay readability.
      for(let i=0;i<10;i++){
        const x=[62,286,318,526,78,548,690,820,960,1030][i],y=[176,146,462,330,448,190,366,446,582,760][i];
        const splash=this.add.ellipse(x,y,4,2,0xc9f0f5,0).setStrokeStyle(1,0xe6fbff,0.5);
        layer.add(splash);
        this.tweens.add({targets:splash,scaleX:2.8,scaleY:1.7,alpha:0,duration:1450,delay:i*235,repeat:-1,ease:"Sine.Out"});
      }
    }else{
      // Summer breeze is shown by a few slow golden pollen motes.
      for(let i=0;i<10;i++)makeDrifter(i,0xffe6a0,"pollen");
    }
    if(this.seasonName==="Autumn"||this.seasonName==="Winter"){
      const gust=this.add.graphics();
      gust.lineStyle(1,this.seasonName==="Winter"?0xe8f5fa:0xf2d9a7,0.22);
      for(let i=0;i<10;i++){const y=50+i*88;gust.lineBetween(-18,y,18,y-3);gust.lineBetween(1098,y+25,1135,y+21);}
      layer.add(gust);
      this.tweens.add({targets:gust,x:12,alpha:0.45,duration:2300,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
  }
  private addPathsideHedgehog(){
    // A tiny woodland visitor adds life to the lower meadow rim without
    // covering crop beds, the courier route, or primary touch targets.
    const hedgehog=this.add.container(512,444).setDepth(3.82);
    const shadow=this.add.ellipse(0,8,27,7,0x354b32,0.2);
    const body=this.add.graphics();
    body.fillStyle(0x72513d,1);body.fillEllipse(0,0,27,18);
    body.fillStyle(0x9a7656,1);body.fillEllipse(7,2,14,12);
    body.fillStyle(0xd8b28a,1);body.fillEllipse(11,1,8,7);
    // Individual dark and warm spines keep the silhouette readable at phone scale.
    body.fillStyle(0x49382f,1);
    for(let i=0;i<9;i++){const x=-10+i*2.4;body.fillTriangle(x-2,-4,x+1,-13+(i%3)*1.2,x+3,-3);}
    body.fillStyle(0xb58a5e,1);
    for(let i=0;i<5;i++){const x=-8+i*3.8;body.fillTriangle(x-1,-5,x+1,-10+(i%2),x+3,-4);}
    const face=this.add.graphics();
    face.fillStyle(0x302820,1);face.fillCircle(10,-1,1.2);
    face.fillStyle(0xffe0b5,0.9);face.fillCircle(9,-2,0.55);
    const nose=this.add.graphics();
    nose.fillStyle(0x49352c,1);nose.fillCircle(16,2,2);
    nose.fillStyle(0x8d6a5a,0.9);nose.fillCircle(15.5,1.3,0.65);
    const feet=this.add.graphics();
    feet.fillStyle(0x574034,1);feet.fillEllipse(-6,8,5,2);feet.fillEllipse(7,8,5,2);
    hedgehog.add([shadow,body,face,nose,feet]);
    this.staticLayer.add(hedgehog);
    this.tweens.add({targets:body,y:1,duration:950,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:face,scaleX:0.94,duration:1250,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:nose,scaleX:1.28,scaleY:0.9,duration:360,yoyo:true,repeat:-1,repeatDelay:1450,ease:"Sine.InOut"});
  }
  private addGardenAtmosphere(){
    // A compost corner and stacked produce crates give the working yard
    // small story details without covering crops or the primary path.
    const compost=this.add.container(350,151).setDepth(3.85);
    const compostShadow=this.add.ellipse(1,8,25,7,0x354b32,0.18);
    const bin=this.add.graphics();
    bin.fillStyle(0x765039,1);bin.fillRoundedRect(-10,-9,20,17,2);
    bin.fillStyle(0x9a6b45,1);bin.fillRect(-9,-8,18,2);
    bin.lineStyle(1,0x543d2d,0.85);bin.lineBetween(-5,-6,-5,6);bin.lineBetween(2,-6,2,6);
    bin.fillStyle(0x547e42,1);bin.fillEllipse(-3,-10,8,3);bin.fillStyle(0x86a957,1);bin.fillEllipse(3,-11,7,3);
    const lid=this.add.graphics();lid.fillStyle(0x5d9149,0.9);lid.fillEllipse(0,-10,17,4);
    compost.add([compostShadow,bin,lid]);this.staticLayer.add(compost);
    this.tweens.add({targets:lid,angle:2,duration:2600,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // Two produce crates with readable slats and colorful harvest peeking out.
    const crates=this.add.container(478,151).setDepth(3.85);
    const crateShadow=this.add.ellipse(0,8,35,7,0x354b32,0.18);
    const crateArt=this.add.graphics();
    crateArt.fillStyle(0x805438,1);crateArt.fillRoundedRect(-17,-9,16,15,1);crateArt.fillRoundedRect(2,-7,15,13,1);
    crateArt.fillStyle(0xb98555,1);crateArt.fillRect(-16,-8,14,2);crateArt.fillRect(3,-6,13,2);
    crateArt.lineStyle(1,0x68452f,0.95);crateArt.lineBetween(-12,-6,-12,5);crateArt.lineBetween(-5,-6,-5,5);crateArt.lineBetween(7,-4,7,4);crateArt.lineBetween(13,-4,13,4);
    crateArt.fillStyle(0xd96d43,1);crateArt.fillCircle(-11,-12,3);crateArt.fillStyle(0xe7b94f,1);crateArt.fillCircle(-5,-12,3);
    crateArt.fillStyle(0x5d9149,1);crateArt.fillEllipse(-8,-15,7,3);crateArt.fillStyle(0x83ad56,1);crateArt.fillEllipse(9,-10,8,3);
    crates.add([crateShadow,crateArt]);this.staticLayer.add(crates);
    this.tweens.add({targets:crates,y:150,duration:2400,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // Wind chimes under the cottage eave add a tiny moving highlight.
    const chime=this.add.container(520,119).setDepth(5);
    const chimeArt=this.add.graphics();
    chimeArt.lineStyle(1,0xb58b58,0.9);chimeArt.lineBetween(0,-5,0,1);chimeArt.lineBetween(-5,1,-5,8);chimeArt.lineBetween(0,1,0,10);chimeArt.lineBetween(5,1,5,8);
    chimeArt.fillStyle(0xe6cf9a,0.95);chimeArt.fillCircle(-5,9,1);chimeArt.fillCircle(0,11,1);chimeArt.fillCircle(5,9,1);
    chime.add(chimeArt);this.staticLayer.add(chime);
    this.tweens.add({targets:chime,angle:5,duration:1250,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    const chimeGlint=this.add.circle(520,128,1.2,0xffe7ad,0.75).setDepth(5);
    this.tweens.add({targets:chimeGlint,alpha:0.18,scale:0.6,duration:1450,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // A tiny robin visits the nearby birdbath; wing flicks and short hops
    // add life without turning the decorative landmark into an interaction.
    const robin=this.add.container(449,140).setDepth(5.1);
    const robinShadow=this.add.ellipse(0,5,10,3,0x354b32,0.18);
    const robinBody=this.add.graphics();
    robinBody.fillStyle(0x8b6548,1);robinBody.fillEllipse(0,0,10,7);
    robinBody.fillStyle(0xc96f55,1);robinBody.fillEllipse(1,1,5,4);
    robinBody.fillStyle(0x9a7654,1);robinBody.fillCircle(4,-3,3);
    robinBody.fillStyle(0xffe6c0,1);robinBody.fillCircle(5,-4,0.9);
    robinBody.fillStyle(0x3c342d,1);robinBody.fillCircle(5,-4,0.45);
    robinBody.fillStyle(0xd7a45b,1);robinBody.fillTriangle(6,-3,10,-2,6,-1);
    robinBody.lineStyle(1,0x654832,0.95);robinBody.lineBetween(-2,3,-3,6);robinBody.lineBetween(2,3,2,6);
    const wing=this.add.graphics();
    wing.fillStyle(0x6f513d,1);wing.fillEllipse(-1,-1,6,4);
    wing.lineStyle(0.7,0xb48a62,0.9);wing.lineBetween(-3,-1,1,0);
    robin.add([robinShadow,robinBody,wing]);this.staticLayer.add(robin);
    this.tweens.add({targets:wing,angle:18,duration:180,yoyo:true,repeat:-1,repeatDelay:1900,ease:"Sine.InOut"});
    this.tweens.add({targets:robin,y:138,duration:1050,yoyo:true,repeat:-1,repeatDelay:800,ease:"Sine.InOut"});

    // A pair of tiny meadow butterflies loop around the garden edge, away
    // from crop hit targets and the farmer's main walking lanes.
    const butterfly=this.add.container(514,330).setDepth(4.8);
    const butterflyShadow=this.add.ellipse(0,5,10,3,0x354b32,0.12);
    const butterflyWings=this.add.graphics();
    butterflyWings.fillStyle(0xe7a8b0,0.95);
    butterflyWings.fillEllipse(-4,-2,7,9);butterflyWings.fillEllipse(4,-2,7,9);
    butterflyWings.fillStyle(0xffe4c7,0.92);
    butterflyWings.fillEllipse(-3,-3,3,4);butterflyWings.fillEllipse(3,-3,3,4);
    butterflyWings.fillStyle(0x6b5946,1);butterflyWings.fillRoundedRect(-0.8,-4,1.6,9,1);
    butterfly.add([butterflyShadow,butterflyWings]);this.staticLayer.add(butterfly);
    this.tweens.add({targets:butterflyWings,scaleY:0.42,duration:170,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:butterfly,x:522,y:324,duration:1850,yoyo:true,repeat:-1,ease:"Sine.InOut"});
  }
  private addVillageWayfinder(){
    // A handcrafted village wayfinder gives the open meadow a readable landmark.
    // It is deliberately presentation-only: signs never gate travel or rewards.
    const sign=this.add.container(397,246).setDepth(4.05);
    const shadow=this.add.ellipse(1,17,34,8,0x344b32,0.2);
    const post=this.add.graphics();
    post.fillStyle(0x68452f,1);post.fillRoundedRect(-3,-13,6,34,1);
    post.fillStyle(0xb78352,0.95);post.fillRect(-1,-12,2,29);
    post.fillStyle(0x765039,1);post.fillRoundedRect(-7,17,14,3,1);
    const board=this.add.graphics();
    board.fillStyle(0x5c3d2c,1);board.fillRoundedRect(-30,-29,60,25,3);
    board.fillStyle(0xb77d4d,1);board.fillRoundedRect(-28,-28,56,21,2);
    board.fillStyle(0xe0b77a,0.96);board.fillRoundedRect(-25,-25,50,15,1);
    board.lineStyle(1,0x8a5b39,0.9);board.strokeRoundedRect(-25,-25,50,15,1);
    board.fillStyle(0x8b5a38,1);board.fillCircle(-23,-23,1.2);board.fillCircle(23,-23,1.2);
    board.fillStyle(0x7b5135,1);board.fillTriangle(-27,-28,-20,-28,-24,-33);
    const plaque=this.add.text(0,-22,"MEADOWBROOK",{
      fontFamily:"monospace",fontSize:"6px",fontStyle:"bold",color:"#fff4d4",
      stroke:"#765039",strokeThickness:1,align:"center"
    }).setOrigin(0.5);
    const left=this.add.graphics();
    left.fillStyle(0x8d603e,1);left.fillRoundedRect(-36,-12,37,11,2);
    left.fillStyle(0xe5c58b,1);left.fillRoundedRect(-34,-11,33,8,1);
    left.fillStyle(0x765039,1);left.fillTriangle(-36,-12,-42,-6,-36,-1);
    const right=this.add.graphics();
    right.fillStyle(0x8d603e,1);right.fillRoundedRect(0,-12,37,11,2);
    right.fillStyle(0xe5c58b,1);right.fillRoundedRect(2,-11,33,8,1);
    right.fillStyle(0x765039,1);right.fillTriangle(37,-12,43,-6,37,-1);
    const pond=this.add.text(-18,-10,"POND",{fontFamily:"monospace",fontSize:"5px",fontStyle:"bold",color:"#496c46"}).setOrigin(0.5);
    const orchard=this.add.text(18,-10,"ORCHARD",{fontFamily:"monospace",fontSize:"5px",fontStyle:"bold",color:"#496c46"}).setOrigin(0.5);
    const ribbon=this.add.graphics();
    ribbon.fillStyle(0xc75f4e,1);ribbon.fillTriangle(17,-29,25,-27,21,-19);
    ribbon.fillStyle(0xf1c36e,1);ribbon.fillCircle(20,-28,1.2);
    sign.add([shadow,post,board,left,right,plaque,pond,orchard,ribbon]);
    this.staticLayer.add(sign);
    this.tweens.add({targets:ribbon,angle:7,duration:1250,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:sign,y:245,duration:2900,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    const glint=this.add.circle(421,218,1.5,0xffedbd,0.75).setDepth(4.2);
    this.tweens.add({targets:glint,alpha:0.12,scale:0.55,duration:1600,yoyo:true,repeat:-1,ease:"Sine.InOut"});
  }
  private addApiaryDetails(){
    // A compact wooden hive gives the orchard edge a recognizable apiary prop.
    const hive=this.add.container(530,300).setDepth(3.65);
    const shadow=this.add.ellipse(1,10,31,8,0x344b32,0.2);
    const stand=this.add.graphics();
    stand.fillStyle(0x765039,1);stand.fillRect(-10,2,3,9);stand.fillRect(7,2,3,9);
    stand.fillStyle(0x9a6b45,1);stand.fillRect(-13,1,26,3);
    const body=this.add.graphics();
    body.fillStyle(0xd7a65e,1);body.fillRoundedRect(-11,-16,22,18,3);
    body.fillStyle(0xf0cb83,1);body.fillRoundedRect(-9,-14,18,14,2);
    body.lineStyle(1,0x9c7044,0.9);body.lineBetween(-8,-10,8,-10);body.lineBetween(-8,-5,8,-5);
    body.fillStyle(0x805438,1);body.fillEllipse(0,-1,5,3);
    body.fillStyle(0x8b5b38,1);body.fillTriangle(-14,-15,0,-24,14,-15);
    body.fillStyle(0xe6bf79,1);body.fillTriangle(-10,-16,0,-22,10,-16);
    body.fillStyle(0x8b5b38,1);body.fillRect(-14,-15,28,3);
    hive.add([shadow,stand,body]);this.staticLayer.add(hive);
    this.tweens.add({targets:hive,y:299,duration:2600,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    // Two small bees circle the hive on offset loops; no gameplay resources are awarded.
    [0,1].forEach((index)=>{
      const bee=this.add.container(530+(index?12:-12),282+(index?5:-3)).setDepth(4.2);
      const art=this.add.graphics();
      art.fillStyle(0xe8bd4d,1);art.fillEllipse(0,0,7,4);
      art.fillStyle(0x493a2b,1);art.fillRect(-1,-2,1,4);art.fillRect(2,-2,1,4);
      art.fillStyle(0xf4f1d8,0.9);art.fillEllipse(-2,-4,4,3);art.fillEllipse(2,-4,4,3);
      art.fillStyle(0x493a2b,1);art.fillCircle(3,-1,0.55);
      bee.add(art);this.staticLayer.add(bee);
      this.tweens.add({targets:bee,x:530+(index?17:-17),y:278+(index?12:-10),duration:1050+index*260,yoyo:true,repeat:-1,repeatDelay:120,ease:"Sine.InOut"});
      this.tweens.add({targets:art,angle:index?14:-14,duration:110,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    });
    const flowerbed=this.add.graphics();
    flowerbed.fillStyle(0x5f914e,0.95);flowerbed.fillEllipse(530,313,24,8);
    flowerbed.fillStyle(0xf0c96e,1);flowerbed.fillCircle(522,310,2);flowerbed.fillStyle(0xe9a0a0,1);flowerbed.fillCircle(530,308,2);flowerbed.fillStyle(0xfff1c9,1);flowerbed.fillCircle(538,311,2);
    this.staticLayer.add(flowerbed);
  }
  private addBridgeLanterns(){
    // Bridge lanterns live outside the redrawable world board so crop refreshes
    // never destroy their glow or animation.
    [[52,66],[96,66]].forEach(([x,y],index)=>{
      const lantern=this.add.container(x,y).setDepth(5.2);
      const hook=this.add.graphics();
      hook.lineStyle(1.4,0x765039,0.95);hook.lineBetween(0,-16,0,-8);hook.lineBetween(-3,-16,3,-16);
      const glow=this.add.circle(0,0,15,0xffd783,0.11);
      const frame=this.add.graphics();
      frame.fillStyle(0x765039,1);frame.fillRoundedRect(-5,-8,10,14,2);
      frame.fillStyle(0xffd783,0.95);frame.fillRoundedRect(-3,-6,6,9,1);
      frame.fillStyle(0x9b6946,1);frame.fillRect(-6,-9,12,2);frame.fillRect(-6,6,12,2);
      frame.fillStyle(0xfff0b4,0.85);frame.fillRect(-1,-5,2,7);
      lantern.add([glow,hook,frame]);
      this.tweens.add({targets:lantern,angle:index?2.5:-2.5,duration:1800+index*220,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      const halo=this.add.circle(x,y,24,0xffd783,0.07).setDepth(20).setAlpha(0);
      const core=this.add.circle(x,y,9,0xffe2a0,0.1).setDepth(20).setAlpha(0);
      this.tweens.add({targets:halo,scale:1.12,duration:2100+index*170,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      this.tweens.add({targets:core,scale:0.9,duration:1450+index*180,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      this.events.on("novara-night-alpha",(alpha:number)=>{
        halo.setAlpha(alpha*0.32);core.setAlpha(alpha*0.5);
      });
    });
  }
  private addGuideCourier(){
    const authoredMap=this.cache.json.get("novara-ldtk-meadowbrook");
    const collision=authoredMap?extractLdtkLevelData(authoredMap,"Meadowbrook").collision:[];
    const route=findCourierRoute(collision);
    if(route.length<2)return;
    // A small destination marker makes the courier's delivery loop legible
    // without adding UI or changing route timing/gameplay.
    const destination=route[route.length-1];
    const marker=this.add.container(destination.x,destination.y-10).setDepth(3);
    const markerShadow=this.add.ellipse(0,17,24,7,0x405c3c,0.22);
    const arrivalRing=this.add.ellipse(0,16,34,10,0xffdf8b,0.18);
    arrivalRing.setStrokeStyle(1,0xffe8a4,0.5);
    this.tweens.add({targets:arrivalRing,scaleX:1.24,scaleY:1.18,alpha:0.04,duration:1450,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    const markerPost=this.add.graphics();
    markerPost.fillStyle(0x765039,1);markerPost.fillRect(-2,-3,4,19);
    markerPost.fillStyle(0xc08a5a,1);markerPost.fillRect(-1,-2,1,16);
    const markerFlag=this.add.graphics();
    markerFlag.fillStyle(0xe7b94f,1);markerFlag.fillTriangle(1,-3,16,1,1,7);
    markerFlag.fillStyle(0xffe8a4,0.9);markerFlag.fillRect(2,-1,5,1);
    const markerParcel=this.add.graphics();
    markerParcel.fillStyle(0xe4c58d,1);markerParcel.fillRoundedRect(-5,9,10,7,1);
    markerParcel.lineStyle(1,0x9c6545,0.95);markerParcel.lineBetween(0,9,0,16);
    marker.add([arrivalRing,markerShadow,markerPost,markerFlag,markerParcel]);
    this.tweens.add({targets:markerFlag,y:-2,duration:520,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:marker,alpha:0.88,duration:1600,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    const courier=this.add.container(route[0].x,route[0].y).setDepth(4);
    this.guideCourier=courier;
    const shadow=this.add.ellipse(0,9,22,7,0x4d6942,0.26);
    const art=this.add.graphics();
    art.fillStyle(0x6f4935);art.fillRoundedRect(-7,-9,14,17,3);
    art.fillStyle(0xf0bd87);art.fillRect(-4,-7,8,6);
    art.fillStyle(0x477ca2);art.fillRect(-6,1,12,6);
    art.fillStyle(0xe6b84e);art.fillRect(-8,-12,16,4);art.fillRect(-5,-16,10,5);
    art.fillStyle(0x49372d);art.fillRect(-2,-5,2,2);art.fillRect(3,-5,2,2);
    // Courier satchel, parcel straps, boot pixels and face highlights add a
    // readable delivery character while keeping the original route behavior.
    const satchel=this.add.graphics();
    satchel.fillStyle(0x8b5b38);satchel.fillRoundedRect(5,-2,7,9,2);
    satchel.fillStyle(0xd9ae69);satchel.fillRect(6,0,5,1);
    satchel.lineStyle(1,0x6b442f,0.95);satchel.lineBetween(4,-8,8,4);
    const parcel=this.add.graphics();
    parcel.fillStyle(0xe4c58d);parcel.fillRoundedRect(-10,-4,6,6,1);
    parcel.fillStyle(0xb95d4c);parcel.fillRect(-8,-4,2,6);
    parcel.fillStyle(0xffe4a5);parcel.fillRect(-10,-2,6,1);
    const boots=this.add.graphics();
    boots.fillStyle(0x65452f);boots.fillRoundedRect(-6,6,5,3,1);boots.fillRoundedRect(2,6,5,3,1);
    boots.fillStyle(0xc18b5b);boots.fillRect(-5,6,2,1);boots.fillRect(3,6,2,1);
    const eyeGlint=this.add.graphics();
    eyeGlint.fillStyle(0xffffff,0.9);eyeGlint.fillCircle(-1.5,-4.5,0.55);eyeGlint.fillCircle(3.5,-4.5,0.55);
    const courierBlink=this.add.graphics();
    courierBlink.lineStyle(1.1,0x49372d,0.98);courierBlink.lineBetween(-2,-4,4,-4);
    courierBlink.setAlpha(0);
    this.time.addEvent({delay:3350,loop:true,callback:()=>{
      if(!this.scene.isActive()||this.reducedMotion)return;
      this.tweens.add({targets:courierBlink,alpha:1,duration:65,yoyo:true,hold:75,ease:"Sine.Out"});
    }});
    // A short neckerchief and its loose tail add a distinct courier silhouette.
    const scarf=this.add.graphics();
    scarf.fillStyle(0xb85c4e,0.98);scarf.fillTriangle(-5,-1,5,-1,1,3);
    scarf.fillStyle(0xd97961,0.95);scarf.fillTriangle(2,1,7,7,1,5);
    scarf.lineStyle(0.7,0x8f493e,0.85);scarf.lineBetween(2,2,5,6);
    const courierBadge=this.add.graphics();
    courierBadge.fillStyle(0xe7c36e,0.98);courierBadge.fillCircle(0,-10,2.2);
    courierBadge.fillStyle(0x8b5b38,0.95);courierBadge.fillCircle(0,-10,0.8);
    const parcelStamp=this.add.graphics();
    parcelStamp.lineStyle(0.8,0x8d5542,0.9);parcelStamp.strokeRect(-9,-3,4,4);
    parcelStamp.fillStyle(0x8d5542,0.85);parcelStamp.fillRect(-8,-2,2,1);
    const satchelBuckle=this.add.graphics();
    satchelBuckle.fillStyle(0xe9c477,0.98);satchelBuckle.fillRoundedRect(7,1,3,2,0.5);
    courier.add([shadow,art,satchel,parcel,boots,eyeGlint,courierBlink,scarf,courierBadge,parcelStamp,satchelBuckle]);
    this.tweens.add({targets:shadow,scaleX:0.88,alpha:0.17,duration:360,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:art,y:-1,duration:210,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:boots,y:1,duration:180,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:satchel,angle:4,duration:520,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:parcel,angle:-2,duration:420,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:scarf,angle:7,duration:360,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:90});
    const loop=[...route.slice(1),...route.slice(0,-1).reverse()];
    let cursor=0;
    const step=()=>{
      if(!this.scene.isActive())return;
      const target=loop[cursor];
      const distance=Phaser.Math.Distance.Between(courier.x,courier.y,target.x,target.y);
      this.tweens.add({targets:courier,x:target.x,y:target.y,duration:Math.max(250,Math.round(distance*13)),ease:"Linear",onUpdate:()=>{
        // Face the direction of travel so the satchel and parcel read naturally
        // on both legs of the courier's looping route.
        if(Math.abs(target.x-courier.x)>0.4)courier.setScale(target.x<courier.x?-1:1,1);
      },onComplete:()=>{
        // Two tiny landing puffs mark a route turn, then clean themselves up.
        for(let puff=0;puff<2;puff++){
          const dust=this.add.circle(courier.x+(puff?4:-4),courier.y+8,1.8,0xd8c69b,0.42).setDepth(3);
          this.tweens.add({targets:dust,x:dust.x+(puff?5:-5),y:dust.y-3,alpha:0,scale:1.8,duration:360,ease:"Sine.Out",onComplete:()=>dust.destroy()});
        }
        cursor=(cursor+1)%loop.length;
        step();
      }});
    };
    step();
  }
  private showWorldLandmarkDialogue(title:string,messageText:string,x:number,y:number){
    this.courierDialogue?.destroy(true);
    const bubble=this.add.container(x,y).setDepth(55);
    const panel=this.add.graphics();
    panel.fillStyle(0x49392d,0.25);panel.fillRoundedRect(-99,-32,198,62,8);
    panel.fillStyle(0xfff4d4,0.98);panel.fillRoundedRect(-97,-34,194,60,7);
    panel.lineStyle(1.5,0x8b6545,0.95);panel.strokeRoundedRect(-97,-34,194,60,7);
    panel.fillStyle(0xfff4d4,0.98);panel.fillTriangle(-9,25,2,25,-3,34);
    panel.lineStyle(1,0x8b6545,0.85);panel.lineBetween(-9,25,-3,34);panel.lineBetween(-3,34,2,25);
    const titleText=this.add.text(0,-21,title,{
      fontFamily:"monospace",fontSize:"9px",fontStyle:"bold",color:"#557548",
      align:"center",wordWrap:{width:174}
    }).setOrigin(0.5);
    const bodyText=this.add.text(0,3,messageText,{
      fontFamily:"Arial",fontSize:"8px",fontStyle:"bold",color:"#5b4634",
      align:"center",wordWrap:{width:174},lineSpacing:1
    }).setOrigin(0.5);
    bubble.add([panel,titleText,bodyText]);
    this.courierDialogue=bubble;
    this.tweens.add({targets:bubble,y:y-5,alpha:0.98,duration:150,ease:"Sine.Out"});
    this.time.delayedCall(2800,()=>{
      if(!bubble.active)return;
      this.tweens.add({targets:bubble,alpha:0,y:y-12,duration:180,ease:"Sine.In",onComplete:()=>bubble.destroy()});
      if(this.courierDialogue===bubble)this.courierDialogue=undefined;
    });
  }
  private showCourierDialogue(){
    if(!this.guideCourier||!this.scene.isActive())return;
    this.courierDialogue?.destroy(true);
    const x=Phaser.Math.Clamp(this.guideCourier.x,76,484);
    const y=Phaser.Math.Clamp(this.guideCourier.y-42,36,440);
    const bubble=this.add.container(x,y).setDepth(40);
    const panel=this.add.graphics();
    panel.fillStyle(0x49392d,0.24);panel.fillRoundedRect(-69,-19,138,40,7);
    panel.fillStyle(0xfff4d4,0.98);panel.fillRoundedRect(-67,-21,134,38,6);
    panel.lineStyle(1.5,0x8b6545,0.95);panel.strokeRoundedRect(-67,-21,134,38,6);
    panel.fillStyle(0xfff4d4,0.98);panel.fillTriangle(-9,16,1,16,-3,23);
    panel.lineStyle(1,0x8b6545,0.85);panel.lineBetween(-9,16,-3,23);panel.lineBetween(-3,23,1,16);
    const message=this.add.text(0,-2,"Need seeds? Visit the Seed Market!",{
      fontFamily:"Arial",fontSize:"9px",fontStyle:"bold",color:"#5b4634",
      align:"center",wordWrap:{width:118},lineSpacing:1
    }).setOrigin(0.5);
    bubble.add([panel,message]);
    this.courierDialogue=bubble;
    this.tweens.add({targets:bubble,y:y-5,alpha:0.98,duration:150,ease:"Sine.Out"});
    this.time.delayedCall(2600,()=>{
      if(!bubble.active)return;
      this.tweens.add({targets:bubble,alpha:0,y:y-12,duration:180,ease:"Sine.In",onComplete:()=>bubble.destroy()});
      if(this.courierDialogue===bubble)this.courierDialogue=undefined;
    });
  }
  private closeBuildingInterior(){
    this.interior?.destroy(true);
    this.interior=undefined;
    this.interiorKind=undefined;
  }
  private openBuildingInterior(kind:"farmhouse"|"barn"|"glasshouse"|"market"){
    this.closeBuildingInterior();
    const panel=this.add.container(0,0).setDepth(80).setScrollFactor(0);
    this.interior=panel;
    this.interiorKind=kind;
    this.layoutBuildingInterior();
    const g=this.add.graphics();
    panel.add(g);
    // A framed, pixel-art room overlay that stays separate from the farm redraw layer.
    g.fillStyle(0x263b2b,0.72);g.fillRect(0,0,560,520);
    g.fillStyle(0x493a30);g.fillRoundedRect(54,48,452,414,12);
    g.fillStyle(0xd8b987);g.fillRoundedRect(62,56,436,398,8);
    g.fillStyle(0x9c754e);g.fillRoundedRect(72,66,416,378,5);
    g.fillStyle(0xe9d8b5);g.fillRoundedRect(80,74,400,362,3);
    // Floorboards and perimeter trim.
    g.lineStyle(2,0xc3a276,0.9);
    for(let y=116;y<432;y+=34)g.lineBetween(84,y,476,y);
    g.lineStyle(3,0x80583e);g.strokeRect(80,74,400,362);
    if(kind==="farmhouse"){
      // Warm cottage kitchen, storage shelves, table, rug and a bright window.
      g.fillStyle(0x8c5a3d);g.fillRoundedRect(103,97,118,70,4);
      g.fillStyle(0xd6b27a);g.fillRect(110,104,104,8);g.fillRect(110,151,104,8);
      for(let i=0;i<4;i++){g.fillStyle([0x78965a,0xd5a24e,0x9b6c91,0x6b9ca5][i]);g.fillRoundedRect(117+i*23,119,14,26,2);}
      g.fillStyle(0x9d6946);g.fillRoundedRect(274,180,112,76,5);
      g.fillStyle(0xe5c894);g.fillRoundedRect(265,171,130,12,4);
      g.fillStyle(0x9a6847);g.fillRoundedRect(290,256,9,42,2);g.fillRoundedRect(360,256,9,42,2);
      g.fillStyle(0xb96f4e);g.fillRoundedRect(128,282,120,74,8);
      g.fillStyle(0xe4b58a);g.fillRoundedRect(136,290,104,58,5);
      g.fillStyle(0x8b5a3c);g.fillRoundedRect(398,96,60,90,4);
      g.fillStyle(0x9ed5df);g.fillRect(407,105,42,34);g.lineStyle(3,0xf3e4c3);g.strokeRect(407,105,42,34);g.lineBetween(428,105,428,139);g.lineBetween(407,122,449,122);
      g.fillStyle(0x71904f);g.fillEllipse(429,158,25,13);g.fillStyle(0x4f7c46);g.fillRect(426,158,6,19);
      g.fillStyle(0xd7a85d);g.fillRoundedRect(250,322,62,46,4);g.fillStyle(0xf1dcae);g.fillRect(257,329,48,32);
      this.addInteriorText(panel,"FARMHOUSE",280,88,18,"#60452f");
      this.addInteriorText(panel,"A cosy place to rest and plan the next harvest.",280,405,10,"#6c5138");
      // Fine kitchen dressing: wall hooks, copper pan, produce bowl and stitched rug.
      g.lineStyle(2,0x80583e,1);g.lineBetween(232,111,258,111);
      for(let hook=0;hook<3;hook++){g.lineBetween(237+hook*9,111,237+hook*9,119);g.fillStyle([0xb96d4b,0x8e9c5b,0xd1a65d][hook]);g.fillCircle(237+hook*9,123,3);}
      g.fillStyle(0x9b6543);g.fillEllipse(346,193,22,7);g.fillStyle(0xc58b56);g.fillEllipse(346,191,18,6);
      g.fillStyle(0xd69a42);g.fillCircle(341,189,3);g.fillStyle(0x78a34f);g.fillCircle(350,189,3);
      g.lineStyle(1,0x9c6c51,0.9);g.strokeRoundedRect(132,286,112,66,6);
      for(let stitch=0;stitch<6;stitch++){g.fillStyle(0xf3d7ad,0.8);g.fillRect(140+stitch*17,296,2,2);g.fillRect(140+stitch*17,342,2,2);}
      g.fillStyle(0x7e9a5b);g.fillEllipse(160,312,24,12);g.fillStyle(0xc7a35e);g.fillCircle(160,310,3);
      g.fillStyle(0x9a6946);g.fillRoundedRect(222,98,25,18,3);g.fillStyle(0xd4b27b);g.fillRect(225,101,19,3);g.fillRect(225,108,19,3);
      // Window glow gives the room a warm focal point.
      g.fillStyle(0xffe6a0,0.12);g.fillRect(404,102,48,40);
    }else if(kind==="barn"){
      // Barn interior: hay loft, feed sacks, tool rack, stalls and timber beams.
      g.fillStyle(0x8a583b);g.fillRect(95,104,370,12);g.fillRect(95,224,370,10);
      g.lineStyle(5,0x754a35);g.lineBetween(112,90,112,410);g.lineBetween(448,90,448,410);g.lineBetween(112,224,448,224);
      g.fillStyle(0xd8b76f);for(let i=0;i<5;i++){g.fillTriangle(130+i*58,184,154+i*58,125,178+i*58,184);}
      g.fillStyle(0xe0c27c);g.fillRoundedRect(130,262,88,58,6);g.fillRoundedRect(232,262,88,58,6);
      g.fillStyle(0xb88a4f);g.fillEllipse(174,290,54,24);g.fillEllipse(276,290,54,24);
      g.fillStyle(0x9a6946);g.fillRoundedRect(352,270,92,92,5);
      g.lineStyle(3,0x704b36);g.lineBetween(362,280,434,352);g.lineBetween(434,280,362,352);
      g.fillStyle(0x8d603f);g.fillRoundedRect(128,348,180,18,4);
      for(let i=0;i<5;i++){g.fillStyle(0xc4a16b);g.fillRoundedRect(138+i*32,319,7,30,2);}
      g.fillStyle(0xf0d69b);g.fillRoundedRect(365,108,72,55,4);
      g.fillStyle(0x7c573c);g.fillRect(373,116,56,6);g.fillRect(373,132,56,6);g.fillRect(373,148,56,6);
      this.addInteriorText(panel,"BARN",280,88,18,"#60452f");
      this.addInteriorText(panel,"Hay loft  •  feed store  •  tool rack",280,405,10,"#6c5138");
      // Extra barn storage: hay bale bindings, seed jars and a hanging tack rail.
      for(let bale=0;bale<3;bale++){
        const bx=122+bale*48,by=374;
        g.fillStyle(0xd6b36f);g.fillRoundedRect(bx,by,39,25,3);
        g.lineStyle(2,0x9a7848,0.9);g.lineBetween(bx+8,by+2,bx+8,by+23);g.lineBetween(bx+29,by+2,bx+29,by+23);
        g.lineStyle(1,0xf0d69b,0.8);g.lineBetween(bx+2,by+8,bx+36,by+8);
      }
      g.fillStyle(0x8b5a3c);g.fillRoundedRect(326,108,28,47,4);
      g.fillStyle(0xc6a16b);g.fillRoundedRect(330,113,20,12,2);g.fillRoundedRect(330,130,20,18,2);
      g.fillStyle(0x76965b);g.fillCircle(340,119,3);g.fillStyle(0xd4ae61);g.fillCircle(340,138,3);
      g.lineStyle(3,0x704b36);g.lineBetween(125,205,435,205);
      for(let tack=0;tack<5;tack++){
        const tx=150+tack*57;g.lineStyle(2,0x8c6447);g.lineBetween(tx,205,tx,215);
        g.fillStyle(0xc5a16b);g.fillCircle(tx,219,3);
      }
      g.fillStyle(0xffe0a0,0.1);g.fillRect(365,108,72,55);
    }else if(kind==="glasshouse"){
      // Detailed seedling nursery with glass roof, benches, trays and growing rows.
      g.fillStyle(0x9acfc0,0.28);g.fillRoundedRect(96,94,368,292,8);
      g.lineStyle(5,0x557e68,0.95);g.strokeRoundedRect(96,94,368,292,8);
      g.lineStyle(3,0xe7f4d9,0.8);
      for(let x=132;x<456;x+=54)g.lineBetween(x,98,x,382);
      g.lineBetween(100,152,460,152);g.lineBetween(100,220,460,220);
      g.fillStyle(0x6e5139);g.fillRoundedRect(116,176,328,18,4);
      g.fillStyle(0xc49a62);g.fillRoundedRect(121,171,318,8,2);
      g.fillStyle(0x6e5139);g.fillRoundedRect(116,286,328,18,4);
      g.fillStyle(0xc49a62);g.fillRoundedRect(121,281,318,8,2);
      for(let row=0;row<2;row++)for(let i=0;i<11;i++){
        const x=130+i*28,y=row===0?163:273;
        g.fillStyle(0x76533a);g.fillRoundedRect(x-8,y+14,17,12,2);
        g.fillStyle([0x719d55,0x8abf68,0x5c8d4b][i%3]);g.fillEllipse(x,y+6,15,11);
        g.fillStyle(i%3===0?0xf2d56e:0xe6b7a8);g.fillCircle(x-3,y+3,3);g.fillCircle(x+3,y+2,3);
      }
      g.fillStyle(0x9c7048);g.fillRoundedRect(184,330,192,34,5);
      g.fillStyle(0xe0c48f);g.fillRoundedRect(192,335,176,23,3);
      for(let i=0;i<6;i++){g.fillStyle(0x6e9b55);g.fillEllipse(205+i*28,345,16,10);g.fillStyle(0xb5d77c);g.fillCircle(205+i*28,341,3);}
      g.fillStyle(0x8b5d3c);g.fillRoundedRect(418,104,26,50,4);
      g.fillStyle(0xb6d9d0);g.fillRoundedRect(422,109,18,38,3);
      this.addInteriorText(panel,"NOVARA GLASSHOUSE",280,88,17,"#426d54");
      this.addInteriorText(panel,"Seedling nursery  •  seasonal growing beds",280,405,10,"#426d54");
      g.fillStyle(0xf2dfad,0.7);g.fillRoundedRect(112,118,86,24,4);
      g.fillStyle(0x54754c);g.fillRect(119,124,72,3);g.fillRect(119,132,48,3);
      g.fillStyle(0xffe9a7,0.12);g.fillCircle(280,238,90);
    }else{
      // Visual shopfront only; actual player trades remain in the secure Market panel.
      g.fillStyle(0x9d6946);g.fillRoundedRect(112,108,336,274,7);
      g.fillStyle(0xe7c894);g.fillRoundedRect(122,118,316,254,4);
      g.fillStyle(0x9a5c43);g.fillRoundedRect(136,137,288,54,5);
      g.fillStyle(0xf1d5a1);g.fillRoundedRect(144,145,272,38,3);
      this.addInteriorText(panel,"MEADOWBROOK ORCHARD MARKET",280,164,13,"#694b34");
      g.fillStyle(0x765039);g.fillRoundedRect(142,226,276,22,4);
      g.fillStyle(0xb7824e);g.fillRoundedRect(150,220,260,10,3);
      const fruitColors=[0xd85d4d,0xe8b94e,0x78a75a,0xb875a2,0xe58a4d,0xc94d42];
      for(let i=0;i<18;i++){
        const x=164+(i%9)*28,y=207+Math.floor(i/9)*37;
        g.fillStyle(fruitColors[i%fruitColors.length]);g.fillCircle(x,y,8);
        g.fillStyle(0x4e8547);g.fillRect(x-1,y-11,2,5);
      }
      g.fillStyle(0x8b5a3c);g.fillRoundedRect(166,294,228,52,5);
      g.fillStyle(0xe4c28c);g.fillRoundedRect(174,301,212,37,3);
      for(let i=0;i<5;i++){g.fillStyle(0x8c603f);g.fillRoundedRect(184+i*39,307,30,25,3);g.fillStyle(fruitColors[i],1);g.fillCircle(199+i*39,319,7);}
      this.addInteriorText(panel,"FRESH HARVEST  •  VILLAGE EXCHANGE",280,405,10,"#694b34");
      g.fillStyle(0x7a9c55);g.fillRoundedRect(150,355,260,18,4);
      this.addInteriorText(panel,"Use Farm tools > NOVARA Market to trade",280,364,8,"#fff4d4");
    }
    // 2.5D depth pass: cast shadows, bevelled furniture faces and crisp top-plane highlights.
    if(kind==="glasshouse"){
      g.fillStyle(0x4b5c43,0.2);g.fillEllipse(280,392,330,18);
      for(let bed=0;bed<3;bed++){
        const bx=112+bed*116,by=370+(bed%2)*12;
        g.fillStyle(0x765039,0.24);g.fillRoundedRect(bx+4,by+8,98,16,3);
        g.fillStyle(0x755039);g.fillRoundedRect(bx,by,98,15,3);
        g.fillStyle(0xcda36a);g.fillRoundedRect(bx+3,by-4,92,8,2);
        g.fillStyle(0x4f7147);g.fillRect(bx+5,by+3,88,3);
        for(let plant=0;plant<5;plant++){
          const px=bx+13+plant*17,py=by-8-(plant%2)*2;
          g.fillStyle(0x477d48);g.fillEllipse(px-4,py,12,6);
          g.fillStyle(0x78a95b);g.fillEllipse(px+3,py-2,12,6);
          g.fillStyle(0xb4d27a);g.fillRect(px,py-6,2,7);
        }
        g.lineStyle(1,0xe8d2a4,0.8);g.lineBetween(bx+4,by+1,bx+94,by+1);
        g.lineStyle(1,0x4e382b,0.8);g.lineBetween(bx+2,by+12,bx+96,by+12);
      }
      // Roof rafters converge in perspective toward the greenhouse back wall.
      g.lineStyle(2,0xf4f4dc,0.52);
      for(let beam=0;beam<5;beam++){const x=112+beam*82;g.lineBetween(x,98,280+(x-280)*0.52,148);}
      g.fillStyle(0xf4f7dc,0.12);g.fillTriangle(105,99,455,99,280,154);
    }else if(kind==="market"){
      g.fillStyle(0x4b382b,0.22);g.fillEllipse(280,382,310,18);
      // Timber produce crates have visible front faces, side planes and top rims.
      for(let crate=0;crate<4;crate++){
        const x=146+(crate%2)*144,y=250+Math.floor(crate/2)*88;
        g.fillStyle(0x5b402e,0.22);g.fillRoundedRect(x+8,y+8,112,58,4);
        g.fillStyle(0x9b6b42);g.fillRect(x,y,108,48);
        g.fillStyle(0xc49358);g.fillTriangle(x,y,x+108,y,x+96,y-12);
        g.fillStyle(0x704b32);g.fillTriangle(x+108,y,x+108,y+48,x+96,y+36);
        g.fillStyle(0xb9824e);g.fillRect(x,y+5,108,5);
        g.fillStyle(0x805536);g.fillRect(x+6,y+14,96,3);g.fillRect(x+6,y+34,96,3);
        g.lineStyle(2,0xe0b87a,0.85);g.strokeRect(x+2,y+3,103,42);
        for(let slat=0;slat<4;slat++){g.fillStyle(0xd0a16a,0.9);g.fillRect(x+10+slat*26,y+17,3,14);}
      }
      // Fruit piles sit above the crate rims with a small highlight and stem.
      const marketFruitColors=[0xd85d4d,0xe8b94e,0x78a75a,0xb875a2,0xe58a4d,0xc94d42];
      for(let fruit=0;fruit<12;fruit++){
        const x=163+(fruit%6)*46,y=238+Math.floor(fruit/6)*88;
        const color=marketFruitColors[fruit%marketFruitColors.length];
        g.fillStyle(0x533d2d,0.2);g.fillEllipse(x+2,y+8,17,5);
        g.fillStyle(color);g.fillEllipse(x,y,16,13);
        g.fillStyle(0xffffff,0.3);g.fillEllipse(x-3,y-3,5,3);
        g.lineStyle(2,0x4f7842);g.lineBetween(x,y-7,x+1,y-11);
      }
      g.fillStyle(0xf3d6a0,0.22);g.fillTriangle(125,130,435,130,280,194);
    }
    // NOVARA interior detail pass: timber trim and subtle wall-mounted accents.
    g.lineStyle(1,0xb58a5c,0.55);g.strokeRect(88,82,384,346);
    g.fillStyle(0x7d573c,0.45);g.fillRect(88,82,384,4);g.fillRect(88,428,384,4);
    // A living caretaker makes the rooms feel inhabited; warm lanterns and dust motes add depth.
    const caretaker=this.add.sprite(kind==="farmhouse"?330:280,kind==="farmhouse"?258:244,"novara-farmer-walk","0").setScale(1.08).setOrigin(0.5,1);
    caretaker.play("novara-farmer-walk");
    panel.add(caretaker);
    const lantern=this.add.container(kind==="farmhouse"?112:445,kind==="farmhouse"?190:190);
    const lampArt=this.add.graphics();
    lampArt.fillStyle(0x8a5b37);lampArt.fillRoundedRect(-5,-7,10,16,2);
    lampArt.fillStyle(0xffd56b);lampArt.fillCircle(0,1,4);
    lampArt.fillStyle(0xffe9a7,0.18);lampArt.fillCircle(0,1,15);
    lantern.add(lampArt);panel.add(lantern);
    this.tweens.add({targets:lampArt,alpha:0.72,duration:780,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    for(let mote=0;mote<5;mote++){
      const dust=this.add.circle(125+mote*69,205+(mote%2)*78,1.5,0xfff0c4,0.55);
      panel.add(dust);
      this.tweens.add({targets:dust,y:dust.y-13,x:dust.x+5,alpha:0.12,duration:1900+mote*170,delay:mote*230,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    }
    // Clear close hint and a door-shaped exit marker.
    g.fillStyle(0x6c4938);g.fillRoundedRect(246,420,68,16,3);
    g.fillStyle(0xe7c98f);g.fillRoundedRect(251,423,58,10,2);
    this.addInteriorText(panel,"TAP ANYWHERE OR PRESS ESC TO EXIT",280,476,10,"#fff4d4");
  }
  private layoutBuildingInterior(){
    if(!this.interior?.active)return;
    const scale=Math.min((this.scale.width-20)/560,(this.scale.height-20)/520);
    const safeScale=Phaser.Math.Clamp(scale,0.45,1.5);
    this.interior.setScale(safeScale);
    this.interior.setPosition((this.scale.width-560*safeScale)/2,(this.scale.height-520*safeScale)/2);
  }
  private addInteriorText(parent:Phaser.GameObjects.Container,value:string,x:number,y:number,size:number,color:string){
    const label=this.add.text(x,y,value,{fontFamily:"monospace",fontSize:size,color,fontStyle:"bold",stroke:"#f2e5c9",strokeThickness:1}).setOrigin(0.5);
    parent.add(label);
  }
  private addRexHud(){
    const rex=(this as unknown as {rexUI?:any}).rexUI;
    if(!rex?.add?.label||!rex?.add?.roundRectangle)return;
    const label=rex.add.label({
      x:280,y:505,orientation:0,
      background:rex.add.roundRectangle(0,0,0,0,8,0x385a3c,0.88),
      text:this.add.text(0,0,"NOVARA  •  MEADOWBROOK",{fontFamily:"monospace",fontSize:"10px",fontStyle:"bold",color:"#fff4d4"}),
      space:{left:10,right:10,top:5,bottom:5}
    });
    label.layout();
    label.setDepth(30);
  }
  private drawFlower(g:Phaser.GameObjects.Graphics,x:number,y:number,color:number){g.fillStyle(0x4f8c4d);g.fillRect(x,y,2,9);g.fillStyle(color);g.fillCircle(x+1,y,3);g.fillStyle(0xfff4d4);g.fillCircle(x+1,y,1);}
  private getCropStageSignature(){return this.plots.map(plot=>cropVisualStage(plot)).join("");}
  private clearRedrawableBoard(){
    // Remove registry references to board props before their display objects are destroyed.
    this.movableEdgeTrees=this.movableEdgeTrees.filter(entry=>!entry.redrawable);
    // Board decorations create looping tweens (trees, glints and ambient
    // lights). Kill tweens for every nested child before destroying the old
    // board so crop/season redraws cannot leave orphaned animation work behind.
    const dispose=(object:Phaser.GameObjects.GameObject)=>{
      this.tweens.killTweensOf(object);
      if(object instanceof Phaser.GameObjects.Container){
        for(const child of [...object.list])dispose(child);
      }
    };
    for(const child of [...this.board.list])dispose(child);
    this.board.removeAll(true);
  }
  private drawWorld(){
    this.clearRedrawableBoard();
    // Real 16px terrain tilemap: deterministic variants prevent a flat repeating lawn.
    const terrainMap=this.make.tilemap({tileWidth:16,tileHeight:16,width:35,height:33});
    const terrainTiles=terrainMap.addTilesetImage("novara-terrain","novara-terrain-atlas",16,16,0,0);
    if(!terrainTiles)throw new Error("NOVARA terrain tileset failed to initialise");
    const grass=terrainMap.createBlankLayer("meadow-ground",terrainTiles,0,0);
    if(!grass)throw new Error("NOVARA meadow tile layer failed to initialise");
    const authoredMap=this.cache.json.get("novara-ldtk-meadowbrook");
    const authoredTiles=authoredMap?extractLdtkTiles(authoredMap,"Meadowbrook"): [];
    if(authoredTiles.length){
      authoredTiles.forEach(tile=>{
        const tileIndex=Math.max(0,Math.min(3,Math.floor(tile.sourceX/16)));
        const tx=Math.floor(tile.x/16),ty=Math.floor(tile.y/16);
        if(tx>=0&&tx<35&&ty>=0&&ty<33){
          const placed=grass.putTileAt(tileIndex,tx,ty);
          // Preserve LDtk's horizontal/vertical tile transforms in the Phaser layer.
          placed.setFlip(tile.flipX,tile.flipY);
        }
      });
    }else{
      for(let ty=0;ty<33;ty++)for(let tx=0;tx<35;tx++)grass.putTileAt(((tx*7+ty*13+Math.floor(tx/4))%4),tx,ty);
    }
    const seasonPalette={Spring:{grass:0xffffff,water:0xffffff,trees:0xffffff},Summer:{grass:0xfff2cf,water:0xb9efff,trees:0xc8efaa},Autumn:{grass:0xe7c18a,water:0xffd2a1,trees:0xe7a15f},Winter:{grass:0xc5d7df,water:0xd9f4ff,trees:0xb7c9d1}} as const;
    const palette=seasonPalette[this.seasonName];grass.setTint(palette.grass).setDepth(0);
    this.board.add(grass);
    // Textured soil clearings break up the uninterrupted lawn and visually anchor
    // the orchard, barn approach and greenhouse/work area into the terrain.
    const soilTiles=this.add.container(0,0);this.board.add(soilTiles);
    const soilClearing=(x:number,y:number,w:number,h:number,rotation=0)=>{
      const maskShape=this.add.graphics({x:0,y:0}).setVisible(false);
      maskShape.fillStyle(0xffffff,1);
      maskShape.fillEllipse(x+w/2,y+h/2,w,h);
      const patch=this.add.tileSprite(x,y,w,h,"novara-tile-soil").setOrigin(0).setRotation(rotation).setAlpha(0.66);
      patch.setMask(maskShape.createGeometryMask());
      soilTiles.add([maskShape,patch]);
      return {x,y,w,h};
    };
    soilClearing(18,184,104,48,-0.08);
    soilClearing(446,228,102,54,0.1);
    soilClearing(156,105,68,34,-0.04);
    soilClearing(300,112,78,32,0.06);
    const clearingEdge=this.add.graphics();
    clearingEdge.lineStyle(1,0x6e8050,0.32);
    clearingEdge.strokeEllipse(70,208,106,49);
    clearingEdge.strokeEllipse(497,255,104,56);
    clearingEdge.strokeEllipse(190,122,70,36);
    clearingEdge.strokeEllipse(339,128,80,34);
    this.board.add(clearingEdge);
    const g=this.add.graphics();this.board.add(g);
    g.fillStyle(C.grassLight,0.34);for(let y=12;y<520;y+=34)for(let x=12+(Math.floor(y/34)%2)*17;x<560;x+=42)g.fillRect(x,y,3,3);
    // Pixel-scale meadow texture: clustered highlights, dark blades and tiny clover.
    for(let i=0;i<210;i++){
      const x=8+((i*73)%544),y=12+((i*47)%496);
      const shade=i%5===0?0x679750:i%3===0?0xa5ca78:0x8fbd69;
      g.fillStyle(shade,0.62);g.fillRect(x,y,2+(i%3),1);
      if(i%7===0){g.fillStyle(0xd0d98a,0.72);g.fillRect(x+2,y-2,1,2);}
    }
    for(let i=0;i<34;i++){
      const x=18+((i*89)%520),y=165+((i*61)%310);
      g.fillStyle(i%2?0x5f914d:0x76a85b,0.72);
      g.fillRect(x,y,2,5);g.fillRect(x+3,y-2,2,4);
    }
    // Winding stream uses a repeatable pixel-water tile clipped to its organic bank shape.
    this.waterFlowTween?.stop();
    const waterTile=this.add.tileSprite(0,0,160,94,"novara-tile-water").setOrigin(0).setPosition(-8,19);
    waterTile.setTint(palette.water);
    this.waterFlowTween=this.tweens.add({targets:waterTile,tilePositionX:32,duration:9000,repeat:-1,ease:"Linear"});
    const waterMaskShape=this.add.graphics({x:0,y:0}).setVisible(false);
    waterMaskShape.fillStyle(0xffffff,1);waterMaskShape.fillEllipse(72,66,150,84);
    waterTile.setMask(waterMaskShape.createGeometryMask());this.board.add(waterTile);
    g.fillStyle(0x6bbdcc);g.lineStyle(3,0x6bbdcc,0.65);g.strokeEllipse(72,66,155,90);
    g.fillStyle(0xc4edf0,0.8);g.fillEllipse(40,48,32,5);g.fillEllipse(91,78,42,4);g.fillEllipse(112,48,20,3);
    // Layered riverbank: dark wet edge, pale sand lip and embedded pebbles.
    g.lineStyle(5,0x4d9da7,0.78);g.strokeEllipse(72,66,153,87);
    g.lineStyle(2,0xd1c58e,0.9);g.strokeEllipse(72,66,160,94);
    for(let i=0;i<22;i++){
      const a=i*0.285,x=72+Math.cos(a)*79,y=66+Math.sin(a)*46;
      g.fillStyle(i%2?0xb7b39a:0xd2c5a1,0.92);g.fillEllipse(x,y,4+(i%3),2.5);
    }
    // Shoreline transition: soft bank shadows, damp grass tufts and sparse reeds
    // soften the tile-to-water edge without covering the footbridge crossing.
    g.fillStyle(0x365f45,0.16);g.fillEllipse(72,66,169,101);
    for(let i=0;i<30;i++){
      const a=(i/30)*Math.PI*2;
      const x=72+Math.cos(a)*83,y=66+Math.sin(a)*49;
      if(x>48&&x<98&&y>22&&y<112)continue;
      g.fillStyle(i%3===0?0x527d49:0x6f9c55,0.86);
      g.fillEllipse(x,y,7+(i%2)*2,3);
      g.fillStyle(0xb2ce7b,0.78);
      g.fillRect(x-1,y-4,1,4);g.fillRect(x+2,y-3,1,3);
    }
    for(let i=0;i<8;i++){
      const x=15+(i*37)%116,y=29+(i*19)%77;
      if((x>48&&x<98&&y>25&&y<109)||i%3===0)continue;
      g.lineStyle(1,0x67975a,0.9);
      g.lineBetween(x,y+3,x-2,y-5);g.lineBetween(x,y+3,x+2,y-7);
      g.fillStyle(0x9fbd70,0.85);g.fillCircle(x-2,y-5,1.2);g.fillCircle(x+2,y-7,1.2);
    }
    // Timber footbridge over the stream: stone abutments, shaded deck and individual planks.
    g.fillStyle(0x536d43,0.24);g.fillEllipse(74,67,39,91);
    g.fillStyle(0x8b6548);g.fillRoundedRect(56,28,36,78,5);
    g.fillStyle(0xd0a16b);g.fillRoundedRect(59,29,30,76,3);
    for(let y=33;y<103;y+=9){g.lineStyle(1,0x986b48,0.9);g.lineBetween(60,y,88,y);g.fillStyle(0xe3bd83,0.7);g.fillRect(62,y+1,24,1);}
    g.fillStyle(0x79543b);g.fillRoundedRect(54,27,5,81,2);g.fillRoundedRect(89,27,5,81,2);
    g.fillStyle(0xe4c18b);for(let y=31;y<108;y+=18){g.fillRect(53,y,7,5);g.fillRect(88,y,7,5);}
    for(const [x,y] of [[28,99],[118,96],[124,91]] as number[][]){g.fillStyle(0xb7b39a);g.fillEllipse(x,y,15,8);}
    // garden path and cottage
    g.fillStyle(0xd8bd83);g.fillEllipse(285,474,360,72);g.fillStyle(0xe8d3a2);g.fillEllipse(285,474,340,58);
    // Modular cobblestone walkways connect the garden to the farmhouse and barn.
    const pathTiles=this.add.container(0,0);this.board.add(pathTiles);
    const pathStone=(x:number,y:number,w:number,h:number)=>{
      g.fillStyle(0x77654c,0.2);g.fillEllipse(x+2,y+h-1,w+3,5);
      const stone=this.add.tileSprite(x,y,w,h,"novara-tile-cobble").setOrigin(0).setAlpha(0.96);
      pathTiles.add(stone);
      g.lineStyle(1,0x8e7a5d,0.48);g.strokeRoundedRect(x,y,w,h,3);
    };
    for(let i=0;i<10;i++){const y=444-i*12;pathStone(270+(i%2)*9,y,18,9);}
    for(let i=0;i<7;i++){const x=270+i*12;pathStone(x,137-(i%2)*3,12,8);}
    // Tiny grass seams and moss tufts break up the paving edges.
    for(let i=0;i<18;i++){
      const x=248+((i*29)%112),y=428+((i*17)%44);
      g.fillStyle(i%2?0x6c9b55:0x88ad63,0.85);
      g.fillEllipse(x,y,5,2);g.fillEllipse(x+3,y-2,4,2);
    }
    g.fillStyle(C.wood);g.fillRoundedRect(383,23,148,105,9);g.fillStyle(0x704b3a);g.fillTriangle(368,55,456,2,546,55);
    g.fillStyle(0xf3dfad);g.fillRect(402,57,108,68);g.fillStyle(0x9ac7d1);g.fillRect(415,70,25,22);g.fillRect(471,70,25,22);
    g.lineStyle(3,0x80573d);g.lineBetween(427,70,427,92);g.lineBetween(415,81,440,81);g.lineBetween(483,70,483,92);g.lineBetween(471,81,496,81);
    g.fillStyle(0x9b6946);g.fillRect(448,91,25,34);g.fillStyle(0xe4c37a);g.fillCircle(467,108,2);
    g.fillStyle(0xb85c49);g.fillTriangle(377,56,456,7,535,56);
    // Cottage façade accents: warm panes, timber shutters and a flower box.
    g.fillStyle(0x6f4b38);g.fillRoundedRect(411,67,33,27,2);g.fillRoundedRect(467,67,33,27,2);
    g.fillStyle(0xffe7a0,0.34);g.fillRect(417,72,21,17);g.fillRect(473,72,21,17);
    g.lineStyle(1,0x8a6044,0.95);g.lineBetween(427,71,427,91);g.lineBetween(416,81,439,81);g.lineBetween(483,71,483,91);g.lineBetween(472,81,495,81);
    g.fillStyle(0x8c5b3e);g.fillRoundedRect(406,66,5,30,1);g.fillRoundedRect(444,66,5,30,1);g.fillRoundedRect(462,66,5,30,1);g.fillRoundedRect(500,66,5,30,1);
    g.fillStyle(0x79513a);g.fillRoundedRect(412,94,32,4,1);g.fillStyle(0xb47a4c);g.fillRoundedRect(414,91,29,4,1);
    for(let pot=0;pot<5;pot++){const px=417+pot*5.3;g.lineStyle(1,0x477b46,0.9);g.lineBetween(px,91,px-1,85-pot%2);g.fillStyle(pot%2?0xe98c91:0xf2d071,0.95);g.fillCircle(px-1,84-pot%2,2);g.fillStyle(0x6e9d53);g.fillEllipse(px+1,88,3,1.6);}
    // addArchitecturalPixelPass: roof shingles, chimney, masonry and timber finish.
    g.fillStyle(0x754a39);g.fillRoundedRect(493,20,12,27,2);
    g.fillStyle(0xb96f50);g.fillRect(496,22,6,22);g.fillStyle(0x70483a);g.fillRect(491,18,16,4);
    g.fillStyle(0x6d4737);g.fillRect(380,54,153,5);
    for(let row=0;row<4;row++){
      const yy=17+row*10;
      g.lineStyle(1,0x8f4d3d,0.9);g.lineBetween(392+(row%2)*8,yy,520,yy+1);
      for(let tile=0;tile<7;tile++){const xx=390+tile*19+(row%2)*8;g.fillStyle(tile%2?0xd18a62:0xb96b4d,0.92);g.fillRect(xx,yy-2,10,2);}
    }
    g.fillStyle(0x7e563d);g.fillRect(383,57,5,65);g.fillRect(526,57,5,65);
    for(let plank=0;plank<8;plank++){const xx=390+plank*17;g.lineStyle(1,0xb58a5e,0.45);g.lineBetween(xx,100,xx,122);}
    g.fillStyle(0x6e4936);g.fillRect(447,92,27,34);g.lineStyle(1,0xc18d5a,0.9);g.lineBetween(451,96,451,122);g.lineBetween(457,96,457,122);
    g.fillStyle(0xe6c77e);g.fillCircle(469,108,1.5);
    for(let stone=0;stone<9;stone++){const sx=390+stone*16;g.fillStyle(stone%2?0x9a8c70:0xb5a789,0.9);g.fillRoundedRect(sx,124,13,5,2);}
    // Warm sill highlights and flower-box timber grain.
    g.lineStyle(1,0xffe6ad,0.7);g.lineBetween(413,95,442,95);g.lineBetween(469,95,498,95);
    g.lineStyle(1,0x70482f,0.8);g.lineBetween(414,96,442,96);
    // Small timber barn with readable roof layers, loft vent and sliding doors.
    g.fillStyle(0x4b6040,0.22);g.fillEllipse(224,121,112,12);
    g.fillStyle(0x754a35);g.fillRoundedRect(174,62,100,58,4);
    g.fillStyle(0xb86e4b);g.fillRect(180,68,88,50);
    g.fillStyle(0xd28b5d);g.fillRect(185,73,78,43);
    g.fillStyle(0x8e5039);g.fillTriangle(166,69,224,27,282,69);
    g.fillStyle(0xc47b50);g.fillTriangle(174,66,224,33,274,66);
    g.fillStyle(0x6c4536);g.fillRect(207,83,34,37);
    g.lineStyle(2,0xe4b77c,0.9);g.lineBetween(224,84,224,119);g.lineBetween(208,84,240,84);
    g.lineBetween(208,84,224,101);g.lineBetween(240,84,224,101);
    g.fillStyle(0xf0d39a);g.fillRect(216,48,16,11);
    g.fillStyle(0x704a36);g.fillRect(220,50,8,7);
    // Vent slats and stacked straw bales bring extra farmyard texture.
    g.fillStyle(0x704a36);g.fillRoundedRect(214,47,20,2,1);
    for(let slat=0;slat<4;slat++){g.lineStyle(1,0xe5b37d,0.9);g.lineBetween(216+slat*4,49,216+slat*4,55);}
    g.fillStyle(0x9a6a3f);g.fillRoundedRect(277,102,17,12,2);g.fillStyle(0xd7ad62);g.fillRoundedRect(279,99,17,12,2);
    g.lineStyle(1,0x9a713f,0.85);g.lineBetween(283,101,283,109);g.lineBetween(289,100,289,108);
    g.fillStyle(0xf0d18c,0.9);g.fillRect(281,102,2,1);g.fillRect(287,105,2,1);
    g.fillStyle(0x9a6a3f);g.fillRoundedRect(282,112,15,9,2);g.fillStyle(0xe2bc73);g.fillRoundedRect(284,110,15,9,2);
    g.lineStyle(1,0xa17a47,0.85);g.lineBetween(288,112,288,118);g.lineBetween(294,111,294,117);
    g.fillStyle(0x8b583e);g.fillRect(183,76,5,40);g.fillRect(260,76,5,40);
    // Barn roof shingle courses, board seams and stone footing.
    for(let row=0;row<4;row++){
      const yy=39+row*7;
      g.lineStyle(1,0x8b513b,0.9);g.lineBetween(184+row*2,yy,264-row*2,yy);
      for(let tile=0;tile<5;tile++){const xx=181+tile*18+(row%2)*7;g.fillStyle(tile%2?0xd18a5d:0xb96c4b,0.86);g.fillRect(xx,yy-2,11,2);}
    }
    for(let plank=0;plank<9;plank++){
      const xx=188+plank*9;g.lineStyle(1,0x8e5039,0.48);g.lineBetween(xx,75,xx,117);
    }
    g.lineStyle(1,0xe6ae7b,0.8);g.lineBetween(182,69,266,69);
    g.fillStyle(0x9b8d70,0.9);
    for(let stone=0;stone<7;stone++){const sx=180+stone*14;g.fillRoundedRect(sx,117,12,5,2);}
    g.fillStyle(0x6d4534);g.fillRect(205,82,3,37);g.fillRect(240,82,3,37);
    g.fillStyle(0xe5b77e);g.fillRect(209,85,1,30);g.fillRect(238,85,1,30);
    // Compact stone windmill tower; rotating sails are animated in the ambient layer.
    g.fillStyle(0x4d6545,0.22);g.fillEllipse(333,119,66,10);
    g.fillStyle(0xbcae8e);g.fillTriangle(309,112,316,54,350,54);g.fillTriangle(350,54,357,112,309,112);
    g.fillStyle(0xe7d8b8);g.fillTriangle(315,107,320,59,346,59);g.fillTriangle(346,59,351,107,315,107);
    g.fillStyle(0x9a6949);g.fillTriangle(308,59,333,35,358,59);
    g.fillStyle(0x6c4938);g.fillCircle(333,67,5);
    g.fillStyle(0x6c4938);g.fillRect(328,83,10,29);
    g.fillStyle(0xe7c98f);g.fillRect(319,76,9,10);g.fillRect(339,76,9,10);
    g.lineStyle(2,0x8c6b4c,0.9);g.strokeRect(319,76,9,10);g.strokeRect(339,76,9,10);
    // Stone footing, timber door hardware and a short miller's path anchor the tower.
    g.fillStyle(0x526b48,0.2);g.fillEllipse(333,115,54,9);
    for(let stone=0;stone<7;stone++){
      const sx=310+(stone%4)*15,sy=113+Math.floor(stone/4)*5;
      g.fillStyle(stone%2?0x9e967d:0xb5aa8c,0.9);g.fillEllipse(sx,sy,12,5);
      g.fillStyle(0xe1d4b7,0.55);g.fillEllipse(sx-2,sy-1,5,1.5);
    }
    g.fillStyle(0x82583d);g.fillRoundedRect(329,88,8,23,1);
    g.fillStyle(0xb78353);g.fillRect(330,90,1,19);g.fillRect(335,90,1,19);
    g.fillStyle(0xe6c77e);g.fillCircle(335,101,1.2);
    g.fillStyle(0x9b8d70,0.92);g.fillEllipse(333,126,13,4);
    g.fillStyle(0xc9b995,0.9);g.fillEllipse(333,126,9,2.5);
    // A few stepping stones lead from the mill door toward the farm lane.
    for(let step=0;step<3;step++){
      const sy=135+step*9,sx=333+(step%2?4:-3);
      g.fillStyle(0x776e5a,0.2);g.fillEllipse(sx+1,sy+2,11,4);
      g.fillStyle(0xc8b995,0.9);g.fillEllipse(sx,sy,10,3.5);
    }
    // fence and shrubs
    g.lineStyle(5,0xe6d3a2);g.lineBetween(84,151,477,151);g.lineBetween(84,463,477,463);
    for(let x=88;x<=476;x+=32){g.fillStyle(0xf1dfb5);g.fillRoundedRect(x-3,143,6,17,2);g.fillRoundedRect(x-3,455,6,17,2);}
    // Wood grain, peg heads and climbing meadow vines make the boundary fence less flat.
    for(const y of [151,463]){
      g.lineStyle(1,0x9b7950,0.82);g.lineBetween(91,y-2,474,y-2);
      g.lineStyle(1,0xf8e9c5,0.72);g.lineBetween(91,y+2,474,y+2);
      for(let x=104;x<=472;x+=64){
        g.fillStyle(0x76513a,0.82);g.fillCircle(x,y-2,1.35);
        g.fillStyle(0xf2d7a6,0.72);g.fillCircle(x+1,y+1,0.8);
      }
    }
    for(const [x,y] of [[128,151],[352,151],[448,151],[160,463],[384,463]] as number[][]){
      g.lineStyle(1.5,0x477c48,0.9);g.beginPath();g.moveTo(x,y+5);g.lineTo(x-2,y-2);g.lineTo(x+2,y-7);g.strokePath();
      for(let leaf=0;leaf<4;leaf++){
        const side=leaf%2?1:-1,ly=y-1-Math.floor(leaf/2)*4;
        g.fillStyle(leaf%2?0x78a95b:0x5f914e,0.95);g.fillEllipse(x+side*3,ly,5,2.5);
      }
      g.fillStyle(0xf2c96d,0.95);g.fillCircle(x+5,y-5,1.7);
    }
    // Welcoming farm gate, parcel mailbox and hand-painted wayfinding sign.
    g.fillStyle(0x536d43,0.22);g.fillEllipse(294,153,68,10);
    g.fillStyle(0x79543b);g.fillRoundedRect(276,139,7,25,2);g.fillRoundedRect(310,139,7,25,2);
    g.fillStyle(0xd8b17a);g.fillRoundedRect(280,143,33,5,2);g.fillRoundedRect(280,153,33,5,2);
    g.fillStyle(0x9b6946);g.fillRect(289,139,5,24);g.fillStyle(0xe5c58b);g.fillCircle(291,151,1.5);
    // Mailbox sits beside the cottage path, with a raised red flag.
    g.fillStyle(0x805638);g.fillRect(520,131,3,21);
    g.fillStyle(0x5f7891);g.fillRoundedRect(511,118,21,14,3);
    g.fillStyle(0x9fb9c8);g.fillRoundedRect(513,120,17,8,2);
    g.fillStyle(0xc85d50);g.fillRect(529,112,2,9);g.fillRect(526,112,7,3);
    g.fillStyle(0xffe5b1);g.fillCircle(516,124,1.2);
    // A timber signpost labels the farm entrance with a tiny sunflower emblem.
    g.fillStyle(0x77513a);g.fillRoundedRect(72,315,5,42,2);
    g.fillStyle(0xb47a4c);g.fillRoundedRect(54,308,43,17,3);
    g.fillStyle(0xe6c58d);g.fillRoundedRect(57,311,37,11,2);
    g.fillStyle(0x6a8d4c);g.fillCircle(63,316,3);
    g.fillStyle(0xf2c94c);for(let petal=0;petal<6;petal++){const a=petal*Math.PI/3;g.fillCircle(63+Math.cos(a)*3,316+Math.sin(a)*3,1.2);}
    g.fillStyle(0x60452f);g.fillCircle(63,316,1.5);
    // A tiny lantern beside the entrance gives the gate a readable focal point.
    g.fillStyle(0x75513a);g.fillRoundedRect(321,135,3,19,1);
    g.fillStyle(0x8b6545);g.fillRoundedRect(316,129,13,11,2);
    g.fillStyle(0xf1d58a,0.9);g.fillRoundedRect(318,131,9,7,1);
    g.fillStyle(0xffefb2,0.8);g.fillRect(320,132,2,5);
    g.lineStyle(1,0x624a35,0.9);g.strokeRoundedRect(316,129,13,11,2);
    g.fillStyle(0x6f4a35);g.fillRect(320,126,5,2);
    // Small stepping stones and tufts soften the approach to the farm gate.
    for(let step=0;step<5;step++){
      const sx=288+(step%2)*12,sy=177+step*12;
      g.fillStyle(0x766b55,0.22);g.fillEllipse(sx+1,sy+3,12,5);
      g.fillStyle(step%2?0xc9b58a:0xd8c69b,0.9);g.fillEllipse(sx,sy,11,4);
      g.fillStyle(0x8c9e61,0.72);g.fillRect(sx-6,sy+3,2,1);
    }
    // CC0 pixel-art props replace the earlier placeholder tree silhouettes.
    const seasonalTrees={Spring:["novara-pixel-cherry","novara-pixel-oak","novara-pixel-willow","novara-pixel-cherry"],Summer:["novara-pixel-oak","novara-pixel-oak","novara-pixel-willow","novara-pixel-oak"],Autumn:["novara-pixel-autumn","novara-pixel-autumn","novara-pixel-willow","novara-pixel-autumn"],Winter:["novara-pixel-willow","novara-pixel-willow","novara-pixel-oak","novara-pixel-willow"]} as const;
    const treeKeys=seasonalTrees[this.seasonName];
    const treeSprites=[
      this.add.image(45,208,treeKeys[0]).setScale(2.25).setOrigin(0.5,0.82),
      this.add.image(510,255,treeKeys[1]).setScale(2.05).setOrigin(0.5,0.82),
      this.add.image(44,402,treeKeys[2]).setScale(1.85).setOrigin(0.5,0.82),
      this.add.image(145,94,treeKeys[3]).setScale(1.75).setOrigin(0.5,0.82)
    ];
    treeSprites.forEach((tree,index)=>{
      tree.setTint(palette.trees);
      // Grounding shadows and a restrained breeze make the canopy feel planted in the world.
      const shadow=this.add.ellipse(tree.x,tree.y-2,tree.displayWidth*0.42,tree.displayHeight*0.12,0x405b3c,0.2).setDepth(1);
      this.board.add(shadow);
      this.tweens.add({targets:tree,angle:index%2===0?1.7:-1.5,duration:2600+index*370,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*210});
      this.tweens.add({targets:shadow,scaleX:1.06,alpha:0.14,duration:2600+index*370,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*210});
    });
    this.board.add(treeSprites);
    // Seasonal canopy accents add readable detail without changing the licensed base sprites.
    treeSprites.forEach((tree,index)=>{
      const accents=this.add.container(tree.x,tree.y-26).setDepth(2.2);
      if(this.seasonName==="Spring"){
        for(let petal=0;petal<7;petal++){
          const angle=(petal/7)*Math.PI*2,px=Math.cos(angle)*(13+(petal%2)*7),py=Math.sin(angle)*9-4;
          const blossom=this.add.circle(px,py,2.1,petal%2?0xffd5df:0xfff0e5,0.92);
          accents.add(blossom);
        }
      }else if(this.seasonName==="Summer"||this.seasonName==="Autumn"){
        for(let fruit=0;fruit<5;fruit++){
          const px=-17+(fruit*13)%37,py=-8+(fruit%3)*7;
          const color=this.seasonName==="Autumn"?0xd97836:(index%2?0xd94f43:0xe7b94f);
          const berry=this.add.circle(px,py,2.7,color,0.96);
          berry.setStrokeStyle(0.7,0x754b38,0.65);
          accents.add(berry);
          const shine=this.add.circle(px-0.8,py-1,0.8,0xfff0c5,0.85);
          accents.add(shine);
        }
      }else{
        const snow=this.add.graphics();
        snow.fillStyle(0xf1f8fa,0.86);
        snow.fillEllipse(-13,-5,18,5);snow.fillEllipse(7,-9,22,6);snow.fillEllipse(19,1,12,4);
        accents.add(snow);
      }
      this.board.add(accents);
      if(this.seasonName!=="Winter"){
        this.tweens.add({targets:accents,alpha:0.82,duration:1800+index*170,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*130});
      }
    });
    // Tiny distant birds cross the open sky on a slow, looping flight path.
    const birds=this.add.container(-28,34).setDepth(4);
    const birdArt=this.add.graphics();
    birdArt.lineStyle(1.5,0x526d58,0.72);
    birdArt.beginPath();birdArt.moveTo(0,3);birdArt.lineTo(4,0);birdArt.lineTo(8,3);
    birdArt.moveTo(12,7);birdArt.lineTo(16,4);birdArt.lineTo(20,7);
    birdArt.strokePath();
    birds.add(birdArt);this.board.add(birds);
    this.tweens.add({targets:birds,x:590,y:birds.y-9,duration:18500,repeat:-1,ease:"Linear",onRepeat:()=>{birds.setPosition(-28,34);}});
    // A working well landmark beside the entrance path, with mushroom and lantern details.
    const well=this.add.image(133,124,"novara-pixel-well").setScale(1.8).setOrigin(0.5,0.8);
    const mushroom=this.add.image(482,399,"novara-pixel-mushroom").setScale(1.25).setOrigin(0.5,0.82);
    const lamp=this.add.image(345,150,"novara-pixel-lamp").setScale(1.55).setOrigin(0.5,0.82);
    this.board.add([well,mushroom,lamp]);
    this.movableEdgeTrees.push({display:mushroom,redrawable:true,item:{id:"garden-mushroom",kind:"decoration",x:482,y:399,width:66,height:70,rotation:0}});
    this.movableEdgeTrees.push({display:lamp,redrawable:true,item:{id:"garden-lamp",kind:"decoration",x:345,y:150,width:38,height:72,rotation:0}});
    // A faint water glimmer inside the stone well makes the landmark feel alive.
    const wellWater=this.add.ellipse(133,101,15,4,0x8ed9e7,0.62).setDepth(3);
    const wellGlint=this.add.ellipse(130,100,5,1.4,0xeaffff,0.8).setDepth(3.1);
    const wellSpark=this.add.star(138,99,4,1,2.2,0xfff2bd,0.72).setDepth(3.2);
    this.board.add([wellWater,wellGlint,wellSpark]);
    this.tweens.add({targets:wellGlint,x:136,alpha:0.18,scaleX:0.65,duration:1800,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:wellSpark,alpha:0.12,angle:45,scale:0.55,duration:1250,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:wellWater,scaleX:1.12,alpha:0.42,duration:2300,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    for(let i=0;i<13;i++){this.drawFlower(g,160+(i%7)*46,139+(i%2)*7,[0xf8d46d,0xf3a5a0,0xf4e7dc][i%3]);}
    // Layered meadow dressing: deterministic tufts, pebble clusters and small flower beds.
    for(let i=0;i<52;i++){
      const x=18+((i*97)%524),y=155+((i*67)%330);
      if((x>96&&x<420&&y>155&&y<470)||(x>370&&y<135))continue;
      const shade=i%3===0?0x6e9c55:i%3===1?0xa8ca78:0x7fac61;
      g.fillStyle(0x456d43,0.18);g.fillEllipse(x+2,y+3,13,5);
      g.fillStyle(shade,0.9);g.fillEllipse(x-3,y,8,4);g.fillEllipse(x+2,y-3,9,5);g.fillEllipse(x+6,y,7,4);
      g.lineStyle(1,0xc2d994,0.65);g.lineBetween(x-2,y-1,x-4,y-5);g.lineBetween(x+2,y-1,x+3,y-6);
    }
    for(let i=0;i<15;i++){
      const x=18+((i*131)%520),y=170+((i*83)%315);
      if((x>96&&x<420&&y>155&&y<470)||(x>370&&y<135))continue;
      g.fillStyle(0x6b765b,0.22);g.fillEllipse(x+2,y+3,12,5);
      g.fillStyle(i%2?0xc4b99b:0x9d9c83);g.fillEllipse(x,y,8+(i%3)*2,5);
      g.fillStyle(0xe5d9bd,0.65);g.fillEllipse(x-1,y-1,3,1.5);
    }
    // Bushes add foreground depth around the farmhouse and stream bank.
    for(const [x,y,s] of [[151,112,.8],[178,119,.65],[350,117,.75],[364,124,.55],[477,135,.8],[75,128,.65]] as number[][]){
      g.fillStyle(0x456d43,0.24);g.fillEllipse(x,y+8,35*s,10*s);
      g.fillStyle(0x477f49);g.fillCircle(x-8*s,y,10*s);g.fillCircle(x+4*s,y-5*s,12*s);g.fillCircle(x+13*s,y+1*s,9*s);
      g.fillStyle(0x79ad5e);g.fillCircle(x-7*s,y-3*s,5*s);g.fillCircle(x+4*s,y-9*s,5*s);
      g.fillStyle(0xe7c879);g.fillCircle(x+10*s,y-1*s,1.8*s);
    }
    // Seasonal ground dressing uses deterministic placements to keep every redraw stable.
    if(this.seasonName==="Spring"){
      for(let i=0;i<24;i++){const x=14+((i*83)%530),y=160+((i*59)%330);if(x>98&&x<420&&y>155&&y<470)continue;g.fillStyle(i%3===0?0xf4b6c2:0xffe8a8,0.9);g.fillCircle(x,y,1.8);g.fillStyle(0x6f9d54,0.85);g.fillRect(x-1,y+2,2,3);}
    }else if(this.seasonName==="Summer"){
      for(let i=0;i<18;i++){const x=20+((i*97)%520),y=158+((i*71)%330);if(x>98&&x<420&&y>155&&y<470)continue;g.fillStyle(0xffef9a,0.62);g.fillRect(x,y,3,1);g.fillRect(x+1,y-1,1,3);}
    }else if(this.seasonName==="Autumn"){
      for(let i=0;i<34;i++){const x=12+((i*67)%536),y=156+((i*53)%340);if(x>98&&x<420&&y>155&&y<470)continue;g.fillStyle([0xd97836,0xe8b34f,0xa94f35][i%3],0.92);g.fillEllipse(x,y,4,2);g.fillRect(x+1,y-1,1,2);}
    }else{
      for(let i=0;i<28;i++){const x=12+((i*79)%536),y=156+((i*61)%340);if(x>98&&x<420&&y>155&&y<470)continue;g.fillStyle(0xeaf5f7,0.9);g.fillCircle(x,y,2+(i%2));g.fillStyle(0xc8dce3,0.75);g.fillRect(x-2,y+2,5,1);}
    }
    // Raised garden beds cast contact shadows and exposed timber side faces.
    for(let i=0;i<16;i++){
      const col=i%4,row=Math.floor(i/4),x=104+col*76,y=164+row*76,p=this.plots[i],stage=cropVisualStage(p);
      g.fillStyle(0x3e342b,0.22);g.fillEllipse(x+32,y+67,80,13);
      g.fillStyle(0x523a2a,0.9);g.fillRoundedRect(x-3,y+58,70,11,4);
      g.fillStyle(0x9a6943,0.98);g.fillRoundedRect(x-2,y+57,68,8,3);
      g.fillStyle(0xc58f5c,0.95);g.fillRect(x+1,y+58,62,2);
      g.fillStyle(i===this.selected?0xffd86e:0x76503a);g.fillRoundedRect(x-5,y-5,74,74,8);
      g.fillStyle(0xd1a16b);g.fillRoundedRect(x-2,y-2,68,68,6);
      g.fillStyle(0xf0c98d,0.58);g.fillRect(x+2,y-1,61,2);
      g.fillStyle(0x6e4932,0.55);g.fillRect(x+64,y+3,2,55);
      const soilTile=this.add.tileSprite(x,y,64,64,"novara-tile-soil").setOrigin(0).setAlpha(0.98);
      soilTiles.add(soilTile);
      // A narrow bevel on the front rim makes the plot read as a raised bed
      // rather than a flat UI tile, while keeping the crop hit area unchanged.
      g.fillStyle(0x563c2b,0.92);g.fillRoundedRect(x-2,y+62,68,9,3);
      g.fillStyle(0xb47c4e,0.98);g.fillRoundedRect(x,y+63,64,6,2);
      g.lineStyle(1,0xe4c18a,0.85);g.lineBetween(x+4,y+63,x+60,y+63);
      g.fillStyle(0x704a32,0.7);g.fillRect(x+5,y+67,54,1);
      g.lineStyle(2,0x684832,0.75);g.strokeRoundedRect(x,y,64,64,5);
      g.fillStyle(C.soilLight,.42);for(let k=0;k<5;k++)g.fillRect(x+6+k*12,y+10+(k%2)*22,6,3);
      if(p.cropId)this.drawCrop(g,p.cropId,stage,x,y,p.watered);else{g.fillStyle(0xe6c28d,.45);g.fillCircle(x+32,y+32,4);}
      // A restrained leaf sway makes established crops feel alive without
      // changing their server-authoritative growth stage or harvest timing.
      if(p.cropId&&stage>=3){
        const cropSway=this.add.container(x+32,y+22).setDepth(4.15);
        const leaves=this.add.graphics();
        leaves.fillStyle(0x3f7e45,0.78);leaves.fillEllipse(-6,1,10,4);leaves.fillEllipse(6,-2,10,4);
        leaves.fillStyle(0xb4d887,0.62);leaves.fillEllipse(-6,0,5,1.2);leaves.fillEllipse(6,-3,5,1.2);
        cropSway.add(leaves);this.board.add(cropSway);
        if(!this.reducedMotion)this.tweens.add({targets:cropSway,angle:2.8,duration:1750+(i%4)*130,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:i*75});
      }
      // Harvest-ready crops receive a tiny animated gold marker, adapted as
      // an original Phaser cue from the maturity indicators seen in the reviewed
      // farming references. It is visual-only; server harvest eligibility is unchanged.
      if(p.cropId&&stage===8){
        const readyMarker=this.add.star(x+54,y+10,4,2,5,0xffe39a,0.92).setDepth(4).setScale(0.72);
        this.board.add(readyMarker);
        this.tweens.add({targets:readyMarker,alpha:0.42,scale:0.9,angle:45,duration:900,yoyo:true,repeat:-1,ease:"Sine.InOut"});
      }
      if(i===this.selected){g.lineStyle(2,0xfff3bd,1);g.strokeRoundedRect(x-7,y-7,78,78,9);}
    }
    this.addLabel("MEADOWBROOK",199,495,11,0x557144);
    this.addFlowerEmblem(143,28,7,0xffd981);this.addFlowerEmblem(330,110,6,0xffe7a7);
    // Soft contact shadows and warm window bounce-light ground the licensed
    // building sprites in the terrain instead of letting them float above grass.
    const buildingShadows=this.add.graphics();
    buildingShadows.fillStyle(0x263b2b,0.28);
    buildingShadows.fillEllipse(456,124,142,24);
    buildingShadows.fillEllipse(224,126,132,22);
    buildingShadows.fillStyle(0x263b2b,0.12);
    buildingShadows.fillEllipse(456,127,164,17);
    buildingShadows.fillEllipse(224,129,150,16);
    this.board.add(buildingShadows);
    const cottageGlow=this.add.ellipse(456,113,58,12,0xffd98a,0.12);
    const barnGlow=this.add.ellipse(224,116,46,9,0xffc77a,0.08);
    this.board.add([cottageGlow,barnGlow]);
    this.tweens.add({targets:cottageGlow,alpha:0.2,scaleX:1.12,duration:3200,yoyo:true,repeat:-1,ease:"Sine.InOut"});
    this.tweens.add({targets:barnGlow,alpha:0.14,scaleX:1.1,duration:3700,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:450});
    // Replace the block-painted building facades with licensed, detailed pixel-art sprites.
    const cottage=this.add.image(456,72,"novara-pixel-cottage").setDisplaySize(118,118).setOrigin(0.5,0.58);
    const barn=this.add.image(224,78,"novara-pixel-barn").setDisplaySize(112,112).setOrigin(0.5,0.58);
    this.board.add([cottage,barn]);
    // A working four-sail windmill gives the skyline a clear, readable motion cue.
    const windmillSails=this.add.container(333,67).setDepth(5);
    const sailArt=this.add.graphics();
    sailArt.lineStyle(4,0x76513a,0.96);
    sailArt.lineBetween(0,0,0,-31);sailArt.lineBetween(0,0,31,0);
    sailArt.lineBetween(0,0,0,31);sailArt.lineBetween(0,0,-31,0);
    sailArt.fillStyle(0xe9d7ad,0.98);
    sailArt.fillRect(-2,-31,4,14);sailArt.fillRect(17,-2,14,4);
    sailArt.fillRect(-2,17,4,14);sailArt.fillRect(-31,-2,14,4);
    sailArt.fillStyle(0x9b6c48,1);sailArt.fillCircle(0,0,5);
    sailArt.lineStyle(1,0xf5e4bc,0.9);sailArt.strokeCircle(0,0,3);
    windmillSails.add(sailArt);
    this.board.add(windmillSails);
    this.tweens.add({targets:windmillSails,angle:360,duration:16000,repeat:-1,ease:"Linear"});
    // Soft chimney wisps add a subtle lived-in detail above the cottage roof.
    for(let i=0;i<3;i++){
      const smoke=this.add.ellipse(493+(i%2)*3,17-i*4,4+i,3+i*0.5,0xf7f0dc,0.28).setDepth(5.2);
      this.board.add(smoke);
      this.tweens.add({targets:smoke,y:smoke.y-20,alpha:0,scale:1.7,duration:2600+i*420,repeat:-1,delay:i*760,ease:"Sine.Out"});
    }
    // A small distant flock crosses the open sky above the garden, adding scale.
    for(let i=0;i<3;i++){
      const bird=this.add.container(295-i*12,24+i*7).setDepth(5.1);
      const silhouette=this.add.graphics();
      silhouette.lineStyle(1.6,0x5d684b,0.9);
      silhouette.beginPath();
      silhouette.moveTo(-5,1);silhouette.lineTo(-2,-1);silhouette.lineTo(0,1);
      silhouette.lineTo(2,-1);silhouette.lineTo(5,1);silhouette.strokePath();
      bird.add(silhouette);this.board.add(bird);
      this.tweens.add({targets:bird,x:bird.x+70+i*8,y:bird.y-9,duration:7600+i*950,repeat:-1,delay:i*850,ease:"Sine.InOut"});
      this.tweens.add({targets:silhouette,scaleY:0.58,duration:360,yoyo:true,repeat:-1,delay:i*120,ease:"Sine.InOut"});
    }
    // Soft blocky cloud banks drift behind the landmarks to add distant sky depth.
    for(let i=0;i<2;i++){
      const cloud=this.add.container(i===0?112:520,i===0?18:34).setDepth(0.8);
      const cloudArt=this.add.graphics();
      cloudArt.fillStyle(0xf4f5e2,0.72);
      cloudArt.fillRect(-22,0,44,7);cloudArt.fillRect(-14,-5,28,7);
      cloudArt.fillRect(-7,-9,15,6);cloudArt.fillRect(12,-3,12,5);
      cloudArt.fillStyle(0xffffff,0.28);
      cloudArt.fillRect(-16,1,30,2);cloud.add(cloudArt);this.board.add(cloud);
      this.tweens.add({targets:cloud,x:cloud.x+(i===0?24:-22),y:cloud.y+(i===0?2:-2),duration:18000+i*2400,repeat:-1,yoyo:true,ease:"Sine.InOut",delay:i*900});
    }
    // Tiny pixel butterflies drift between the meadow flowers without covering plots.
    for(let i=0;i<3;i++){
      const butterfly=this.add.container(112+i*156,190+(i%2)*34).setDepth(4.6);
      const wings=this.add.graphics();
      const wingColor=[0xf2c96d,0xe99aa8,0x9fc7df][i];
      wings.fillStyle(wingColor,0.96);
      wings.fillEllipse(-4,-2,5,7);wings.fillEllipse(4,-2,5,7);
      wings.fillStyle(0x6a543d,0.95);wings.fillRect(-1,-3,2,7);
      wings.lineStyle(1,0x76513a,0.8);wings.lineBetween(-1,-3,-3,-6);wings.lineBetween(1,-3,3,-6);
      butterfly.add(wings);this.board.add(butterfly);
      this.tweens.add({targets:butterfly,x:butterfly.x+(i%2?34:-28),y:butterfly.y-20,duration:4200+i*650,repeat:-1,yoyo:true,ease:"Sine.InOut",delay:i*480});
      this.tweens.add({targets:wings,scaleY:0.55,duration:260,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:i*90});
    }
    // Small farmyard props add scale and lived-in detail around the buildings.
    const yardProps=this.add.graphics();
    // Hay bales beside the barn, with tied bands and straw highlights.
    yardProps.fillStyle(0x6d5434,0.2);yardProps.fillEllipse(281,130,38,8);
    yardProps.fillStyle(0xb98b4e);yardProps.fillRoundedRect(264,111,20,17,3);
    yardProps.fillStyle(0xd9b36c);yardProps.fillRoundedRect(267,108,20,17,3);
    yardProps.lineStyle(1,0x8f683c,0.9);yardProps.lineBetween(273,110,273,124);yardProps.lineBetween(281,110,281,124);
    yardProps.lineStyle(1,0xf0d18a,0.85);yardProps.lineBetween(267,114,285,114);yardProps.lineBetween(267,120,285,120);
    // Produce crates with slatted fronts and a few bright harvest fruits.
    yardProps.fillStyle(0x765039);yardProps.fillRoundedRect(292,116,19,16,2);
    yardProps.fillStyle(0xb47a49);yardProps.fillRect(294,118,15,12);
    yardProps.lineStyle(1,0x70472f,0.9);yardProps.lineBetween(294,122,309,122);yardProps.lineBetween(294,126,309,126);
    yardProps.fillStyle(0xd96d43);yardProps.fillCircle(298,116,2.2);yardProps.fillStyle(0xe7b94f);yardProps.fillCircle(304,115,2.2);
    // Two flower pots and warm window-box blooms frame the cottage path.
    for(const [px,py] of [[421,119],[491,119]] as number[][]){
      yardProps.fillStyle(0x8e573d);yardProps.fillRoundedRect(px-5,py-4,10,7,2);
      yardProps.fillStyle(0xb96e4d);yardProps.fillRect(px-4,py-3,8,4);
      yardProps.lineStyle(1,0x477b45,0.95);yardProps.lineBetween(px,py-4,px-1,py-12);yardProps.lineBetween(px,py-4,px+4,py-10);
      yardProps.fillStyle(0xf2c96d);yardProps.fillCircle(px-1,py-12,2.4);yardProps.fillStyle(0xe99a9b);yardProps.fillCircle(px+4,py-10,2.1);
    }
    this.board.add(yardProps);
    // Fine pixel-scale façade accents: stone courses, roof edge pixels and
    // timber highlights tie the two licensed building sprites into NOVARA's palette.
    const facadePixelTrim=this.add.graphics();
    facadePixelTrim.fillStyle(0x78634a,0.82);
    for(let stone=0;stone<9;stone++){
      const sx=405+stone*11;
      facadePixelTrim.fillRect(sx,119+(stone%2)*2,7,3);
    }
    for(let stone=0;stone<7;stone++){
      const sx=181+stone*12;
      facadePixelTrim.fillRect(sx,119+(stone%2)*2,8,3);
    }
    facadePixelTrim.fillStyle(0xf1d49a,0.48);
    facadePixelTrim.fillRect(403,117,101,1);
    facadePixelTrim.fillRect(179,117,89,1);
    facadePixelTrim.fillStyle(0x5b4938,0.34);
    facadePixelTrim.fillRect(398,126,115,2);
    facadePixelTrim.fillRect(173,126,101,2);
    facadePixelTrim.lineStyle(1,0xf5d99d,0.52);
    facadePixelTrim.lineBetween(405,23,507,23);
    facadePixelTrim.lineBetween(181,31,265,31);
    facadePixelTrim.fillStyle(0x9c754d,0.7);
    facadePixelTrim.fillRect(412,26,2,2);facadePixelTrim.fillRect(497,26,2,2);
    facadePixelTrim.fillRect(188,34,2,2);facadePixelTrim.fillRect(258,34,2,2);
    this.board.add(facadePixelTrim);

    if(this.seasonName==="Autumn"){g.fillStyle(0xd77b37,0.12);g.fillRect(0,0,560,520);}
    else if(this.seasonName==="Winter"){g.fillStyle(0xd8e8f0,0.16);g.fillRect(0,0,560,520);}
    else if(this.seasonName==="Summer"){g.fillStyle(0xffdc83,0.08);g.fillRect(0,0,560,520);}
    // Subtle baked-style ambient light pools add depth without expensive post-processing.
    const ambientLightPass=this.add.container(0,0).setDepth(2.65);
    const lightPools=[
      {x:456,y:139,w:132,h:34,color:0xffd99a,alpha:0.075},
      {x:224,y:137,w:116,h:28,color:0xffcf91,alpha:0.055},
      {x:333,y:143,w:82,h:24,color:0xf8df9d,alpha:0.045},
      {x:133,y:137,w:62,h:20,color:0xb9e5d1,alpha:0.04},
      {x:45,y:230,w:70,h:25,color:0xffe3a6,alpha:0.035},
      {x:510,y:280,w:74,h:26,color:0xffe3a6,alpha:0.035}
    ];
    lightPools.forEach((pool,index)=>{
      const outer=this.add.ellipse(pool.x,pool.y,pool.w,pool.h,pool.color,pool.alpha);
      const inner=this.add.ellipse(pool.x,pool.y-1,pool.w*0.58,pool.h*0.55,pool.color,pool.alpha*0.72);
      ambientLightPass.add([outer,inner]);
      this.tweens.add({targets:outer,alpha:pool.alpha*0.72,scaleX:1.08,duration:3100+index*230,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*140});
      this.tweens.add({targets:inner,alpha:pool.alpha*0.5,scaleX:0.92,duration:2700+index*190,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:index*110});
    });
    // Fine highlights along selected path stones suggest a consistent soft sun direction.
    const sunlight=this.add.graphics();
    sunlight.fillStyle(0xfff0c5,0.11);
    [[281,468],[305,444],[282,420],[305,396],[282,372],[306,348],[282,324],[306,300]].forEach(([x,y],index)=>{
      sunlight.fillEllipse(x-2,y-2,7+(index%2)*2,1.5);
    });
    ambientLightPass.add(sunlight);
    this.board.add(ambientLightPass);
    // Night overlay and sky are managed once by createNightCycle(); keeping them
    // outside this redrawable board prevents duplicate layers and tween leaks.

    this.addSeasonalLandmarkDecor();
    if(!this.movingEdgeTree)this.restoreSavedEdgeTreeLayout();
    this.lastStageSignature=this.getCropStageSignature();
  }
  private addSeasonalLandmarkDecor(){
    // Small seasonal props refresh with the authoritative season snapshot.
    // They are cosmetic only and never mint rewards or alter crop timings.
    const decor=this.add.container(0,0).setDepth(3.92);
    const ground=this.add.graphics();
    ground.fillStyle(0x354b32,0.16);ground.fillEllipse(0,0,58,12);
    decor.add(ground);
    if(this.seasonName==="Spring"){
      const planter=this.add.graphics();
      planter.fillStyle(0x805438,1);planter.fillRoundedRect(-22,-14,44,13,2);
      planter.fillStyle(0xb98555,1);planter.fillRect(-20,-13,40,3);
      planter.fillStyle(0x5b8745,1);planter.fillRect(-19,-19,38,7);
      for(let i=0;i<5;i++){
        const x=-15+i*7,y=-21-(i%2)*3,color=[0xf19bb7,0xf1cf6b,0xb9a4e9,0xe98783,0xf4d88b][i];
        planter.fillStyle(0x4e8046,1);planter.fillRect(x,y+3,1,8);
        planter.fillStyle(color,1);for(let petal=0;petal<5;petal++){const angle=petal*Math.PI*2/5;planter.fillCircle(x+Math.cos(angle)*2.2,y+Math.sin(angle)*2.2,1.7);}
        planter.fillStyle(0xffedb0,1);planter.fillCircle(x,y,1);
      }
      decor.add(planter);decor.setPosition(143,474);
    }else if(this.seasonName==="Summer"){
      const basket=this.add.graphics();
      basket.fillStyle(0x805438,1);basket.fillRoundedRect(-20,-13,40,16,2);
      basket.lineStyle(2,0xb98555,1);basket.beginPath();basket.arc(0,-12,15,Math.PI,Math.PI*2,false);basket.strokePath();
      for(let i=0;i<4;i++){basket.lineStyle(1,0xc18b58,0.95);basket.lineBetween(-16+i*10,-10,-16+i*10,1);}
      basket.fillStyle(0xd95d4d,1);basket.fillCircle(-9,-17,6);basket.fillCircle(3,-19,7);basket.fillStyle(0xf1c96d,1);basket.fillCircle(13,-16,5);
      basket.fillStyle(0x65924d,1);basket.fillEllipse(-9,-23,5,2);basket.fillEllipse(3,-26,6,2);
      decor.add(basket);decor.setPosition(405,475);
    }else if(this.seasonName==="Autumn"){
      const harvest=this.add.graphics();
      harvest.fillStyle(0x8b5b38,1);harvest.fillRoundedRect(-23,-8,46,13,2);
      harvest.fillStyle(0xb77d4d,1);harvest.fillRect(-20,-6,40,2);
      harvest.fillStyle(0xd97836,1);harvest.fillEllipse(-12,-15,16,13);harvest.fillEllipse(5,-16,18,15);
      harvest.lineStyle(1,0x9d552f,0.9);harvest.lineBetween(-12,-20,-12,-10);harvest.lineBetween(5,-23,5,-9);
      harvest.fillStyle(0x638448,1);harvest.fillRect(-13,-23,3,4);harvest.fillRect(4,-25,3,4);
      harvest.fillStyle(0xe8c16d,1);harvest.fillRect(-20,-25,6,3);harvest.fillRect(14,-26,6,3);
      decor.add(harvest);decor.setPosition(143,475);
    }else{
      const snowman=this.add.graphics();
      snowman.fillStyle(0x718b99,0.22);snowman.fillEllipse(0,0,37,7);
      snowman.fillStyle(0xf3fbff,1);snowman.fillCircle(0,-9,10);snowman.fillCircle(0,-23,7);
      snowman.fillStyle(0x4d6573,1);snowman.fillRect(-7,-31,14,3);snowman.fillRect(-5,-39,10,9);
      snowman.fillStyle(0x344b55,1);snowman.fillCircle(-2,-24,0.9);snowman.fillCircle(2,-24,0.9);
      snowman.fillStyle(0xe28b55,1);snowman.fillTriangle(0,-21,0,-18,7,-20);
      snowman.lineStyle(1.5,0x8b5b38,1);snowman.lineBetween(-8,-12,-17,-17);snowman.lineBetween(8,-12,17,-17);
      snowman.fillStyle(0xb94f49,1);snowman.fillRoundedRect(-9,-17,18,3,1);
      decor.add(snowman);decor.setPosition(405,478);
    }
    this.board.add(decor);
    this.tweens.add({targets:decor,y:decor.y-1,duration:2400,yoyo:true,repeat:-1,ease:"Sine.InOut"});
  }
  private playFarmAction(kind:"plant"|"water"|"harvest",plotIndex:number){
    if(!this.farmerActor||!this.farmerShadow||!this.farmerTool)return;
    const col=plotIndex%4,row=Math.floor(plotIndex/4),targetX=136+col*76,targetY=212+row*76;
    const actor=this.farmerActor,tool=this.farmerTool,farmer=actor.getAt(0) as Phaser.GameObjects.Sprite;
    const distance=Phaser.Math.Distance.Between(actor.x,actor.y,targetX,targetY),travel=Phaser.Math.Clamp(distance*7,300,1500);
    this.farmerIdleTween?.stop();farmer.y=0;farmer.setFlipX(targetX<actor.x);farmer.play("novara-farmer-walk",true);
    this.tweens.killTweensOf(actor);this.tweens.killTweensOf(this.farmerShadow);
    this.tweens.add({targets:actor,x:targetX,y:targetY,duration:travel,ease:"Sine.InOut",onComplete:()=>{
      if(!this.scene.isActive())return;farmer.stop();farmer.setFrame("0");tool.clear();
      if(kind==="water"){
        tool.fillStyle(0x4b83a6);tool.fillRoundedRect(-5,-3,12,11,3);tool.lineStyle(2,0xb6d9e7);tool.strokeRoundedRect(-5,-3,12,11,3);tool.lineStyle(2,0x805438);tool.lineBetween(-1,-4,5,-10);
      }else if(kind==="harvest"){
        tool.fillStyle(0xc58a45);tool.fillRoundedRect(-6,-2,13,9,2);tool.lineStyle(2,0x805438);tool.lineBetween(-5,-3,6,-3);tool.fillStyle(0xf2d078);tool.fillCircle(-2,1,2);tool.fillCircle(3,1,2);
      }else{tool.fillStyle(0x805438);tool.fillRoundedRect(-1,-1,3,19,1);tool.fillStyle(0xb9c4c4);tool.fillRoundedRect(-5,-4,11,5,2);}
      this.tweens.add({targets:tool,angle:kind==="water"?-32:kind==="harvest"?48:62,duration:230,yoyo:true,hold:160,ease:"Sine.InOut",onComplete:()=>{
        tool.setAngle(0);if(!this.scene.isActive())return;
        for(let n=0;n<(kind==="water"?7:6);n++){
          const particle=kind==="water"?this.add.ellipse(targetX-13+(n%4)*9,targetY-18-Math.floor(n/4)*8,3,6,0x72cce7,0.9):this.add.circle(targetX-12+(n%3)*12,targetY-15-Math.floor(n/3)*8,2,kind==="plant"?0xa8d879:0xf2d078,0.95);
          particle.setDepth(24);this.tweens.add({targets:particle,y:particle.y+(kind==="water"?22:-14),alpha:0,scale:0.2,duration:430,onComplete:()=>particle.destroy()});
        }
      }});
      this.farmerIdleTween=this.tweens.add({targets:farmer,y:-2,duration:720,yoyo:true,repeat:-1,ease:"Sine.InOut",delay:520});
    }});
    this.tweens.add({targets:this.farmerShadow,x:targetX,y:targetY+2,duration:travel,ease:"Sine.InOut"});
  }
  private playHarvestBurst(plotIndex:number){
    // A short, lightweight pickup burst is drawn outside the redrawable board.
    const col=plotIndex%4,row=Math.floor(plotIndex/4),cx=136+col*76,cy=194+row*76;
    const colors=[0xffe08a,0xfff4c2,0x9bd879,0xf5c66b];
    for(let i=0;i<12;i++){
      const angle=(Math.PI*2*i)/12,radius=10+(i%3)*3;
      const sparkle=this.add.star(cx+Math.cos(angle)*radius,cy+Math.sin(angle)*radius,4,1.4,3.2,colors[i%colors.length],0.95).setDepth(30);
      this.tweens.add({targets:sparkle,x:cx+Math.cos(angle)*(30+(i%4)*4),y:cy+Math.sin(angle)*(26+(i%3)*5)-8,alpha:0,scale:0.25,angle:90,duration:520+(i%4)*65,ease:"Cubic.Out",onComplete:()=>sparkle.destroy()});
    }
  }
  private drawCrop(g:Phaser.GameObjects.Graphics,id:FieldCropId,stage:number,x:number,y:number,watered:boolean){
    const crop=CROPS.find(c=>c.id===id)!;
    const center=x+32;
    // Soft cast shadow and a raised soil mound make each plant read as a world object.
    g.fillStyle(0x3f3429,0.22);g.fillEllipse(center,y+51,35,8);
    g.fillStyle(0x68442f,0.34);g.fillEllipse(center,y+46,31,10);
    g.fillStyle(0x9b704b,0.5);g.fillEllipse(center,y+43,25,6);
    // Fine pixel furrows and a darker damp crescent make each bed feel planted.
    g.lineStyle(1,0x4e3428,0.34);g.lineBetween(center-10,y+45,center-5,y+48);g.lineBetween(center+3,y+46,center+9,y+44);
    g.fillStyle(watered?0x4c6b43:0x8c6344,0.36);g.fillEllipse(center,y+49,20,3);
    if(stage===0){
      g.fillStyle(0xd7bd8d,0.9);g.fillEllipse(center,y+39,5,2);
      g.fillStyle(0x7a563a,0.8);g.fillRect(center-1,y+37,2,3);
    }
    if(stage===1){
      // The first visible sprout is deliberately tiny; stage zero remains a seed.
      g.fillStyle(0x568a43);g.fillRect(center-1,y+34,2,10);
      g.fillStyle(0x78b65a);g.fillEllipse(center-4,y+35,7,4);g.fillEllipse(center+4,y+35,7,4);
    } else if(stage>=2) {
      const tall=id==="corn"||id==="wheat"||id==="barley";
      const leafy=id==="cabbage"||id==="kale"||id==="broccoli"||id==="artichoke"||id==="cauliflower";
      const stemTop=tall?(stage<=3?y+18:stage<=5?y+10:y+5):stage<=2?y+25:stage<=4?y+20:stage<=6?y+15:y+11;
      const stemWidth=stage<=3?2:stage<=5?3:4;
      g.fillStyle(0x315f39);g.fillRoundedRect(center-stemWidth/2+1,stemTop+1,stemWidth,y+43-stemTop,2);
      g.fillStyle(0x4e8d4c);g.fillRoundedRect(center-stemWidth/2,stemTop,stemWidth,y+42-stemTop,2);
      g.fillStyle(0xb4d887,0.58);g.fillRect(center-1,stemTop+2,1,Math.max(2,y+35-stemTop));
      // Alternating leaf pairs with highlights and darker undersides.
      const leafRows=stage<=2?1:stage<=4?2:stage<=6?(leafy?4:3):leafy?5:4;
      for(let row=0;row<leafRows;row++){
        const ly=stemTop+7+row*(leafy?7:8);
        const spread=stage<=2?7:stage<=4?10:stage<=6?14:leafy?18:16;
        g.fillStyle(0x315f39,0.94);g.fillEllipse(center-spread,ly+3,19,10);
        g.fillStyle(0x3f7e45);g.fillEllipse(center-spread,ly+2,18,9);
        g.fillStyle(0x69a95a);g.fillEllipse(center-spread+1,ly,15,7);
        g.fillStyle(0x315f39,0.94);g.fillEllipse(center+spread,ly+3,19,10);
        g.fillStyle(0x3f7e45);g.fillEllipse(center+spread,ly+2,18,9);
        g.fillStyle(0x78b967);g.fillEllipse(center+spread-1,ly,15,7);
        g.lineStyle(1,0x9bc979,0.8);
        g.lineBetween(center-spread-5,ly+1,center-3,ly+4);
        g.lineBetween(center+spread+5,ly+1,center+3,ly+4);
        // Fine center veins and a tiny specular edge give leaves more pixel depth.
        g.lineStyle(1,0xc2dc91,0.58);
        g.lineBetween(center-spread+1,ly,center-4,ly+3);
        g.lineBetween(center+spread-1,ly,center+4,ly+3);
        g.fillStyle(0xb4d887,0.62);g.fillRect(center-spread+2,ly-2,2,1);g.fillRect(center+spread-3,ly-2,2,1);
      }
      if(tall){
        g.fillStyle(id==="corn"?0x75a94c:0xd2b15e);
        for(let stalk=0;stalk<3;stalk++){
          const sx=center-11+stalk*11;
          const stalkTop=stage<=3?y+20:stage<=5?y+13:y+8;
          const stalkHeight=stage<=3?21:stage<=5?28:35;
          g.fillRoundedRect(sx-1,stalkTop,3,stalkHeight,1);
          if(stage>=6){
            g.fillStyle(id==="corn"?0xf0cd54:0xe7cb78);
            g.fillEllipse(sx+1,y+14+(stalk%2)*4,7,15);
            g.fillStyle(0x6d9b49);
            g.fillEllipse(sx-5,y+28,13,6);
          }
          g.fillStyle(id==="corn"?0x75a94c:0xd2b15e);
        }
      } else if(leafy){
        g.fillStyle(crop.color);g.fillEllipse(center,y+23,stage>=7?21:14,stage>=7?17:12);
        g.fillStyle(0x9acb75,0.9);g.fillEllipse(center-4,y+20,8,6);
        g.fillEllipse(center+5,y+25,7,5);
      } else if(stage>=5){
        // Main crop body: shape varies for roots, fruiting crops and flowering crops.
        if(id==="carrot"||id==="parsnip"){
          const rootColor=id==="carrot"?0xef873c:0xd9c79e;
          g.fillStyle(rootColor);g.fillEllipse(center,y+38,stage>=7?13:9,13);
          g.fillTriangle(center-6,y+36,center+6,y+36,center,y+53);
          g.fillStyle(id==="carrot"?0xffc078:0xf0e3c5,0.8);
          g.fillTriangle(center-2,y+36,center+2,y+36,center,y+48);
          g.fillStyle(0x4e8a46);g.fillEllipse(center-4,y+25,10,6);g.fillEllipse(center+4,y+25,10,6);
        }else if(id==="radish"){
          g.fillStyle(0xd64f59);g.fillEllipse(center,y+37,stage>=7?17:12,13);
          g.fillStyle(0xf4e7d4);g.fillTriangle(center-5,y+39,center+5,y+39,center,y+52);
          g.fillStyle(0x4f8c49);g.fillEllipse(center-4,y+23,9,8);g.fillEllipse(center+4,y+22,9,8);
        }else if(id==="potato"){
          g.fillStyle(0xb98a58);g.fillEllipse(center-5,y+39,13,10);g.fillEllipse(center+5,y+36,12,10);
          g.fillStyle(0xd8b17c);g.fillEllipse(center-6,y+37,4,3);g.fillEllipse(center+5,y+34,3,2);
          g.fillStyle(0x598b47);g.fillEllipse(center-6,y+24,10,6);g.fillEllipse(center+5,y+22,11,7);
        }else if(id==="yam"){
          g.fillStyle(0x91634e);g.fillEllipse(center,y+39,stage>=7?22:15,9);
          g.fillStyle(0xc18d6c);g.fillEllipse(center-3,y+37,10,3);
          g.fillStyle(0x4d8445);g.fillEllipse(center-5,y+23,11,7);g.fillEllipse(center+5,y+21,10,6);
        }else if(id==="turnip"){
          g.fillStyle(0xe9dfc5);g.fillEllipse(center,y+39,stage>=7?19:14,13);
          g.fillStyle(0x8b9c60);g.fillEllipse(center,y+34,stage>=7?19:14,7);
          g.fillStyle(0xf6ead1);g.fillTriangle(center-4,y+43,center+4,y+43,center,y+52);
          g.fillStyle(0x4c8746);g.fillEllipse(center-4,y+22,9,8);g.fillEllipse(center+5,y+21,10,8);
        }else if(id==="beetroot"){
          g.fillStyle(0x6e9c4b);g.fillEllipse(center-5,y+18,8,16);g.fillEllipse(center+5,y+16,8,17);
          g.fillStyle(0xa94e70);g.fillEllipse(center,y+39,16,14);
          g.fillStyle(0xd78aa0);g.fillEllipse(center-3,y+36,4,5);
        }else{
          g.fillStyle(0x426e3c,0.8);g.fillEllipse(center,y+28,24,15);
          g.fillStyle(crop.color);g.fillCircle(center-5,y+24,stage>=7?8:6);
          g.fillCircle(center+5,y+22,stage>=7?8:6);
          g.fillCircle(center,y+17,stage>=7?8:6);
          g.fillStyle(0xffedbd,0.85);g.fillCircle(center-7,y+21,2);g.fillCircle(center+2,y+15,2);
        }
      }
      // Crop-specific silhouettes make the mature field readable at a glance.
      if(stage>=5&&["pumpkin","zucchini","pepper","eggplant"].includes(id)){
        const vine=id==="pumpkin"?0x477d43:0x3e7543;
        g.lineStyle(3,vine,0.95);g.lineBetween(center-17,y+38,center-7,y+26);g.lineBetween(center-7,y+26,center+5,y+31);g.lineBetween(center+5,y+31,center+17,y+20);
        g.fillStyle(0x78b765);g.fillEllipse(center-12,y+29,13,7);g.fillEllipse(center+8,y+30,14,7);
        if(id==="pumpkin"){
          g.fillStyle(0xe68b37);g.fillEllipse(center+3,y+38,18,13);
          g.fillStyle(0xf4b35a);g.fillEllipse(center+3,y+38,5,12);g.fillEllipse(center-2,y+38,5,10);
          g.fillStyle(0x477d43);g.fillRect(center+1,y+29,3,5);
        }else if(id==="zucchini"){
          g.fillStyle(0x4c873e);g.fillEllipse(center+4,y+37,8,20);g.fillStyle(0x8fba68);g.fillEllipse(center+2,y+35,2,11);
        }else{
          const fruit=id==="pepper"?0xd84c42:0x76508f;
          g.fillStyle(fruit);g.fillEllipse(center+5,y+36,10,15);g.fillStyle(0x4c873e);g.fillTriangle(center+1,y+29,center+9,y+29,center+5,y+34);
          if(id==="pepper"){g.fillStyle(0xf27c58);g.fillEllipse(center+5,y+35,3,8);}
        }
      }
      if(stage>=5&&id==="onion"){
        g.fillStyle(0x6c9b4b);g.fillEllipse(center-5,y+18,7,19);g.fillEllipse(center+4,y+17,7,20);
        g.fillStyle(crop.color);g.fillEllipse(center,y+39,17,15);
        g.lineStyle(1,0xe5d5e5,0.75);g.lineBetween(center-5,y+33,center-3,y+45);g.lineBetween(center+4,y+33,center+3,y+45);
      }
      if(stage>=6&&id==="rhubarb"){
        // Mature ruby-red stalks and broad leaves distinguish rhubarb from leafy crops.
        for(let stalk=0;stalk<3;stalk++){
          const sx=center-8+stalk*8;
          g.fillStyle(0x9d405b);g.fillRoundedRect(sx-2,y+20,4,25,2);
          g.fillStyle(0xd77b86);g.fillRect(sx-1,y+24,1,17);
          g.fillStyle(0x477d43);g.fillEllipse(sx-4,y+17,13,7);
        }
      }
      if(stage>=6&&id==="cauliflower"){
        g.fillStyle(0xf2ead2);g.fillCircle(center,y+24,8);g.fillCircle(center-6,y+27,6);g.fillCircle(center+6,y+27,6);
        g.fillStyle(0xd9d0b8);g.fillCircle(center-2,y+21,2);g.fillCircle(center+4,y+26,2);
      }
      if(stage>=5&&id==="soybean"){
        for(let pod=0;pod<3;pod++){const px=center-9+pod*9;g.fillStyle(0x79934c);g.fillEllipse(px,y+34+(pod%2)*4,8,5);g.fillStyle(0xb9c77c);g.fillCircle(px-2,y+34+(pod%2)*4,1.2);g.fillCircle(px+2,y+34+(pod%2)*4,1.2);}
      }
      if(stage>=6&&(id==="wheat"||id==="barley")){
        for(let ear=0;ear<3;ear++){const ex=center-10+ear*10;g.lineStyle(1,0xc6a44e);g.lineBetween(ex,y+12,ex,y+3);for(let grain=0;grain<4;grain++){g.fillStyle(id==="wheat"?0xe8c66a:0xd2b76b);g.fillEllipse(ex+(grain%2?3:-3),y+5+grain*2,5,2.5);}}
      }
      if(stage===8){
        // A subtle harvest-ready glint sits above the mature canopy.
        g.fillStyle(0xfff1bd,0.9);g.fillCircle(center-15,y+10,1.5);g.fillCircle(center+16,y+16,1.2);
        g.lineStyle(1,0xfff1bd,0.7);g.lineBetween(center-15,y+5,center-15,y+2);g.lineBetween(center+16,y+11,center+16,y+8);
      }
      if(id==="sunflower"&&stage>=6){
        g.fillStyle(0x4b813e);g.fillEllipse(center,y+17,23,10);
        g.fillStyle(0xf2c94c);for(let petal=0;petal<8;petal++){
          const angle=petal*Math.PI/4;
          g.fillCircle(center+Math.cos(angle)*9,y+7+Math.sin(angle)*9,4);
        }
        g.fillStyle(0x76502f);g.fillCircle(center,y+7,6);
        g.fillStyle(0xffe9a1);g.fillCircle(center-2,y+5,2);
      }
      if(stage===8&&id!=="sunflower"&&!leafy&&!tall){
        g.fillStyle(0xfff3d0,0.95);g.fillCircle(center+13,y+8,2);g.fillCircle(center+17,y+4,1.5);
      }
    }
    if(watered){
      g.fillStyle(0x74cde0,0.95);g.fillCircle(x+52,y+10,4);
      g.fillStyle(0xe9ffff,0.95);g.fillCircle(x+51,y+9,1.4);
      g.fillStyle(0x83d8e8,0.55);g.fillEllipse(center,y+48,24,4);
    }
  }
  private addFlowerEmblem(x:number,y:number,radius:number,color:number){
    const art=this.add.graphics();
    for(let petal=0;petal<8;petal++){
      const angle=(Math.PI*2*petal)/8,px=x+Math.cos(angle)*radius*0.8,py=y+Math.sin(angle)*radius*0.8;
      art.fillStyle(0x73543a,0.22);art.fillEllipse(px+0.6,py+1,radius*0.84,radius*0.66);
      art.fillStyle(color,0.98);art.fillEllipse(px,py,radius*0.8,radius*0.63);
      art.fillStyle(0xfff4cf,0.45);art.fillCircle(px-radius*0.13,py-radius*0.12,radius*0.12);
    }
    art.fillStyle(0xa8753d,1);art.fillCircle(x+1,y+1,radius*0.39);
    art.fillStyle(0xfff0bd,1);art.fillCircle(x,y,radius*0.3);
    this.board.add(art.setDepth(4));
  }
  private addLabel(text:string,x:number,y:number,size:number,color:number){const t=this.add.text(x,y,text,{fontFamily:"monospace",fontSize:size,color:"#"+color.toString(16).padStart(6,"0"),fontStyle:"bold",stroke:"#526c43",strokeThickness:2});this.board.add(t);}
}
