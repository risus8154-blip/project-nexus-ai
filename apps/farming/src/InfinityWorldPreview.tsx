import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

type Props = { onClose: () => void };

export function InfinityWorldPreview({ onClose }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
    } catch {
      setError("3D graphics are unavailable in this browser. Return to the farm to continue playing.");
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    host.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#a9d9e8");
    scene.fog = new THREE.Fog("#a9d9e8", 34, 85);
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
    camera.position.set(17, 15, 21);
    const hemi = new THREE.HemisphereLight("#e9f7ff", "#687d4d", 2.1);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight("#fff0cf", 3.1);
    sun.position.set(-9, 18, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -22; sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 22; sun.shadow.camera.bottom = -22;
    scene.add(sun);
    const mat = (color: string, roughness = 0.86) => new THREE.MeshStandardMaterial({ color, roughness });
    const oceanMat = new THREE.MeshStandardMaterial({ color: "#4fa9bd", roughness: 0.28, metalness: 0.12 });
    const oceanGeometry = new THREE.PlaneGeometry(180, 180, 72, 72);
    const oceanBase = Float32Array.from(oceanGeometry.attributes.position.array as ArrayLike<number>);
    const ocean = new THREE.Mesh(oceanGeometry, oceanMat);
    ocean.rotation.x = -Math.PI / 2; ocean.position.y = -1.35; scene.add(ocean);
    const island = new THREE.Mesh(new THREE.CylinderGeometry(10.4, 11.2, 1.9, 64, 1), mat("#8b7654"));
    island.position.y = -0.25; island.scale.z = 0.78; island.receiveShadow = true; scene.add(island);
    const meadow = new THREE.Mesh(new THREE.CylinderGeometry(10.1, 10.1, 0.42, 64), mat("#91bd69"));
    meadow.position.y = 0.82; meadow.scale.z = 0.78; meadow.receiveShadow = true; scene.add(meadow);
    const path = new THREE.Mesh(new THREE.RingGeometry(2.4, 3.05, 64), mat("#d6bd88"));
    path.rotation.x = -Math.PI / 2; path.position.set(0, 1.045, 0); path.scale.set(1.1, 0.75, 1); scene.add(path);
    const trunkMat=mat("#80563a"), leafMats=[mat("#4f8b50"),mat("#6ca75a"),mat("#8bbd68")];
    const addTree=(x:number,z:number,s=1)=>{
      const trunk=new THREE.Mesh(new THREE.CylinderGeometry(.16*s,.24*s,1.5*s,8),trunkMat);
      trunk.position.set(x,1.65*s,z); trunk.castShadow=true; scene.add(trunk);
      for(let i=0;i<3;i++){
        const crown=new THREE.Mesh(new THREE.IcosahedronGeometry((.8-i*.08)*s,2),leafMats[i]);
        crown.position.set(x+(i-1)*.25*s,2.55*s+i*.28*s,z+(i%2)*.18*s);
        crown.scale.set(1.05,.95,1); crown.castShadow=true; scene.add(crown);
      }
    };
    [[-6,-3,1.1],[-7,2,.9],[6,-5,1.05],[7,1,.9],[4,6,.8],[-4,6,.85]].forEach(([x,z,s])=>addTree(x,z,s));
    const houseGroup=new THREE.Group(); houseGroup.position.set(-2.4,1.05,-2.1); scene.add(houseGroup);
    const house=new THREE.Mesh(new THREE.BoxGeometry(3.2,2.2,2.7),mat("#f2d9a7")); house.position.y=1.1; house.castShadow=true; houseGroup.add(house);
    const roof=new THREE.Mesh(new THREE.ConeGeometry(2.35,1.55,4),mat("#a95e48")); roof.rotation.y=Math.PI/4; roof.position.y=2.85; roof.scale.set(1,1,0.9); roof.castShadow=true; houseGroup.add(roof);
    const door=new THREE.Mesh(new THREE.BoxGeometry(.62,1.25,.08),mat("#76503a")); door.position.set(.2,.62,1.39); houseGroup.add(door);
    const windowMat=new THREE.MeshStandardMaterial({color:"#9ed7e4",roughness:.2,metalness:.1});
    for(const x of [-.95,1.05]){const w=new THREE.Mesh(new THREE.BoxGeometry(.55,.55,.07),windowMat);w.position.set(x,1.35,1.39);houseGroup.add(w);}
    const makeAnimal=(x:number,z:number,scale=1)=>{
      const group=new THREE.Group();group.position.set(x,1.08,z);group.scale.setScalar(scale);scene.add(group);
      const white=mat("#fff5e4"), dark=mat("#4c4038"), pink=mat("#eaa4a0");
      const body=new THREE.Mesh(new THREE.SphereGeometry(.78,20,16),white);body.scale.set(1.15,.78,.72);body.position.y=.78;body.castShadow=true;group.add(body);
      const head=new THREE.Mesh(new THREE.SphereGeometry(.48,20,16),white);head.position.set(.65,1.12,.05);head.castShadow=true;group.add(head);
      for(const dx of [-.27,.27]){const ear=new THREE.Mesh(new THREE.SphereGeometry(.17,12,10),pink);ear.scale.set(1,.55,1.4);ear.position.set(.6+dx,1.48,.04);group.add(ear);}
      const muzzle=new THREE.Mesh(new THREE.SphereGeometry(.22,16,12),pink);muzzle.scale.set(1,.7,.8);muzzle.position.set(1.03,.99,.1);group.add(muzzle);
      for(const [dx,dz] of [[.5,-.32],[.82,.34]]){const eye=new THREE.Mesh(new THREE.SphereGeometry(.055,10,8),dark);eye.position.set(dx,1.22,dz);group.add(eye);}
      for(const [dx,dz] of [[-.42,-.28],[.45,-.28]]){const leg=new THREE.Mesh(new THREE.CylinderGeometry(.09,.11,.48,10),white);leg.position.set(dx,.27,dz);group.add(leg);}
      return group;
    };
    const cow=makeAnimal(2.7,2.3);
    const calf=makeAnimal(4.45,-1.45,.58);
    calf.rotation.y=-.35;
    const flowerMat=mat("#f4cf68");
    for(let i=0;i<24;i++){
      const a=i*2.399, r=4.2+(i%4)*.72, x=Math.cos(a)*r,z=Math.sin(a)*r*.76;
      const stem=new THREE.Mesh(new THREE.CylinderGeometry(.025,.035,.42,6),mat("#4d8b4d"));stem.position.set(x,1.25,z);scene.add(stem);
      const bloom=new THREE.Mesh(new THREE.SphereGeometry(.13,10,8),flowerMat);bloom.position.set(x,1.49,z);scene.add(bloom);
    }
    const clock=new THREE.Clock();
    let frame=0, disposed=false, dragging=false, lastX=0, lastY=0, azimuth=.68, elevation=.58, distance=27;
    const activePointers=new Map<number,{x:number;y:number}>();
    let pinchStart=0,pinchDistance=27;
    const target=new THREE.Vector3(0,1,0);
    const updateCamera=()=>{camera.position.set(Math.sin(azimuth)*Math.cos(elevation)*distance,Math.sin(elevation)*distance,Math.cos(azimuth)*Math.cos(elevation)*distance);camera.lookAt(target);};
    updateCamera();
    const resize=()=>{if(!host)return;const w=Math.max(1,host.clientWidth),h=Math.max(1,host.clientHeight);camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false);};
    const down=(e:PointerEvent)=>{
      activePointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
      renderer.domElement.setPointerCapture(e.pointerId);
      if(activePointers.size===1){dragging=true;lastX=e.clientX;lastY=e.clientY;}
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
        if(pinchStart>0)distance=Math.max(17,Math.min(42,pinchDistance*pinchStart/Math.max(1,span)));
        updateCamera();return;
      }
      if(!dragging)return;
      azimuth-=(e.clientX-lastX)*.006;elevation=Math.max(.18,Math.min(1.15,elevation+(e.clientY-lastY)*.004));lastX=e.clientX;lastY=e.clientY;updateCamera();
    };
    const up=(e:PointerEvent)=>{activePointers.delete(e.pointerId);if(activePointers.size<2)pinchStart=0;dragging=activePointers.size===1;if(dragging){const p=[...activePointers.values()][0];lastX=p.x;lastY=p.y;}};
    const wheel=(e:WheelEvent)=>{distance=Math.max(17,Math.min(42,distance+e.deltaY*.018));updateCamera();};
    renderer.domElement.addEventListener("pointerdown",down);renderer.domElement.addEventListener("pointermove",move);renderer.domElement.addEventListener("pointerup",up);renderer.domElement.addEventListener("pointercancel",up);renderer.domElement.addEventListener("wheel",wheel,{passive:true});
    const observer=new ResizeObserver(resize);observer.observe(host);resize();
    const animate=()=>{if(disposed)return;frame=requestAnimationFrame(animate);const t=clock.getElapsedTime();oceanMat.color.setHSL(.53,.42,.5+Math.sin(t*.35)*.025);
      const positions=oceanGeometry.attributes.position;
      for(let i=0;i<positions.count;i++){const x=oceanBase[i*3],y=oceanBase[i*3+1];positions.setZ(i,Math.sin(x*.105+t*.72)*.075+Math.cos(y*.12+t*.58)*.055);}
      positions.needsUpdate=true;oceanGeometry.computeVertexNormals();
      cow.position.y=1.08+Math.sin(t*2)*.035;calf.position.y=1.08+Math.sin(t*2.6+1.2)*.025;
      calf.rotation.y=-.35+Math.sin(t*.7)*.12;
      renderer.render(scene,camera);};
    animate();
    return ()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();renderer.domElement.removeEventListener("pointerdown",down);renderer.domElement.removeEventListener("pointermove",move);renderer.domElement.removeEventListener("pointerup",up);renderer.domElement.removeEventListener("pointercancel",up);renderer.domElement.removeEventListener("wheel",wheel);activePointers.clear();scene.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();const materials=Array.isArray(o.material)?o.material:[o.material];materials.forEach(m=>m.dispose());}});renderer.dispose();renderer.domElement.remove();};
  },[]);
  return <div className="infinity-preview" role="region" aria-label="NOVARA Infinity 3D world preview">
    <div className="infinity-preview__canvas" ref={hostRef}/>
    <div className="infinity-preview__top"><div><b>NOVARA INFINITY · 3D LAB</b><small>Drag to orbit · Pinch or scroll to zoom</small></div><button type="button" onClick={onClose}>Return to farm</button></div>
    {error&&<div className="infinity-preview__error" role="alert">{error}</div>}
    <div className="infinity-preview__label">Living island prototype · real-time 3D</div>
  </div>;
}
