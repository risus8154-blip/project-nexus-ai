import { useEffect, useRef, useState, type CSSProperties } from "react";
import { DEFAULT_AVATAR_LOOK, fitAvatarLookFromLandmarks, sanitizeAvatarLook, type NovaraAvatarLook } from "./game/novaraAvatar";
import { getPlayerAvatar, savePlayerAvatar, resetPlayerAvatar } from "./game/auth";

type AvatarLook = NovaraAvatarLook;
type NumericLookKey =
  | "faceWidth" | "jaw" | "eyeScale" | "eyeSpacing" | "eyeShape" | "browShape"
  | "nose" | "noseWidth" | "mouthWidth" | "lipFullness" | "earSize"
  | "bodyHeight" | "bodyBuild" | "shoulderWidth" | "torsoLength" | "legLength";

const SKIN_TONES = ["#f0c7a4", "#dba47d", "#b97855", "#87543f", "#633d32"];
const HAIR_TONES = ["#211b19", "#493027", "#795039", "#b28a54", "#d5c5a1"];
const OUTFIT_TONES = ["#355c78", "#3f6b4f", "#8b4b36", "#6d4c8d", "#b08a45", "#343b48"];
const SLIDER_GROUPS: Array<{ title: string; controls: Array<[NumericLookKey, string]> }> = [
  { title: "Face shape", controls: [["faceWidth","Face width"],["jaw","Jaw width"],["nose","Nose length"],["noseWidth","Nose width"],["earSize","Ear size"]] },
  { title: "Eyes and brows", controls: [["eyeScale","Eye size"],["eyeSpacing","Eye spacing"],["eyeShape","Eye shape"],["browShape","Brow thickness"]] },
  { title: "Mouth", controls: [["mouthWidth","Mouth width"],["lipFullness","Lip fullness"]] },
  { title: "Body proportions", controls: [["bodyHeight","Overall height"],["bodyBuild","Body build"],["shoulderWidth","Shoulder width"],["torsoLength","Torso length"],["legLength","Leg length"]] },
];

export function CameraAvatarCreator({ onClose, sessionToken = "" }: { onClose: () => void; sessionToken?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const componentActiveRef = useRef(true);
  const landmarkerRef = useRef<import("@mediapipe/tasks-vision").FaceLandmarker | null>(null);
  const [cameraState, setCameraState] = useState<"idle" | "starting" | "ready" | "error">("idle");
  const [cameraError, setCameraError] = useState("");
  const [scanMessage, setScanMessage] = useState("");
  const [scanBusy, setScanBusy] = useState(false);
  const [referencePhoto, setReferencePhoto] = useState("");
  const [look, setLook] = useState<AvatarLook>(() => {
    try {
      const saved = window.localStorage.getItem("novara.player.avatar.v1");
      return sanitizeAvatarLook(saved ? JSON.parse(saved) : DEFAULT_AVATAR_LOOK);
    } catch { return { ...DEFAULT_AVATAR_LOOK }; }
  });
  const [avatarVersion, setAvatarVersion] = useState(0);
  const [saveMessage, setSaveMessage] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!sessionToken) return;
    let active = true;
    getPlayerAvatar(sessionToken).then(remote => {
      if (!active) return;
      setAvatarVersion(remote.version);
      if (remote.version > 0) {
        const safe = sanitizeAvatarLook(remote.appearance);
        setLook(safe);
        try { window.localStorage.setItem("novara.player.avatar.v1", JSON.stringify(safe)); } catch { /* Account copy remains saved. */ }
      }
    }).catch(() => {
      if (active) setSaveMessage("Account sync is unavailable; this device's saved appearance is still available.");
    });
    return () => { active = false; };
  }, [sessionToken]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraState("idle");
  };
  useEffect(() => {
    componentActiveRef.current = true;
    return () => {
      componentActiveRef.current = false;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, []);

  const startCamera = async () => {
    setCameraError("");
    setScanMessage("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState("error");
      setCameraError("Camera access needs a secure HTTPS browser and camera support.");
      return;
    }
    setCameraState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      if (!componentActiveRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      if (componentActiveRef.current) setCameraState("ready");
    } catch (error) {
      if (!componentActiveRef.current) {
        streamRef.current?.getTracks().forEach(track => track.stop());
        streamRef.current = null;
        return;
      }
      stopCamera();
      setCameraState("error");
      setCameraError(error instanceof Error && error.name === "NotAllowedError"
        ? "Camera permission was not granted. You can still build your character manually."
        : "Camera could not start. Check browser permission and try again, or continue manually.");
    }
  };

  const getLandmarker = async () => {
    if (landmarkerRef.current) return landmarkerRef.current;
    const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
    const localAssets = `${import.meta.env.BASE_URL}models/novara-face/`;
    const fileset = await FilesetResolver.forVisionTasks(`${localAssets}wasm`);
    const landmarker = await FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: `${localAssets}face_landmarker.task`, delegate: "CPU" },
      runningMode: "IMAGE",
      numFaces: 2,
      outputFaceBlendshapes: false,
    });
    if (!componentActiveRef.current) {
      landmarker.close();
      throw new Error("Character creator was closed before local face fitting finished.");
    }
    landmarkerRef.current = landmarker;
    return landmarker;
  };

  const scanFace = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError("Camera is not ready yet. Wait for the preview, then scan again.");
      return;
    }
    setScanBusy(true);
    setCameraError("");
    setScanMessage("Loading the on-device face model…");
    try {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 960 / video.videoWidth);
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext("2d", { willReadFrequently: false });
      if (!context) throw new Error("Could not prepare a private camera frame.");
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const landmarker = await getLandmarker();
      if (!componentActiveRef.current) return;
      const result = landmarker.detect(canvas);
      if (!componentActiveRef.current) return;
      const faces = result.faceLandmarks ?? [];
      if (faces.length !== 1) throw new Error(faces.length === 0
        ? "No clear face was found. Face the camera directly with even light, or continue manually."
        : "Only one person should be visible during face fitting. Try again alone, or continue manually.");
      const fitted = fitAvatarLookFromLandmarks(faces[0]);
      if (!fitted) throw new Error("The face angle or lighting was unclear. Try a front-facing photo, or continue manually.");
      setLook(current => sanitizeAvatarLook({ ...current, ...fitted }));
      setReferencePhoto(canvas.toDataURL("image/jpeg", 0.82));
      setScanMessage("Local face landmarks fitted. Fine-tune any feature with the manual controls below.");
      stopCamera();
    } catch (error) {
      if (componentActiveRef.current) {
        setCameraError(error instanceof Error ? error.message : "Local face fitting failed. You can continue manually.");
        setScanMessage("");
        stopCamera();
      }
    } finally {
      if (componentActiveRef.current) setScanBusy(false);
    }
  };

  const deleteReference = () => setReferencePhoto("");

  const saveAvatar = async () => {
    if (!sessionToken) {
      try {
        window.localStorage.setItem("novara.player.avatar.v1", JSON.stringify(look));
        window.dispatchEvent(new CustomEvent("novara-avatar-updated", { detail: look }));
        setSaveMessage("Saved on this device only. Sign in to sync this appearance to your NOVARA account.");
      } catch {
        setCameraError("Could not save this character on this device. Check available storage.");
      }
      return;
    }
    setSaving(true);
    setCameraError("");
    setSaveMessage("");
    try {
      const saved = await savePlayerAvatar(sessionToken, look, avatarVersion);
      const safe = sanitizeAvatarLook(saved.appearance);
      setAvatarVersion(saved.version);
      window.localStorage.setItem("novara.player.avatar.v1", JSON.stringify(safe));
      window.dispatchEvent(new CustomEvent("novara-avatar-updated", { detail: safe }));
      stopCamera();
      onClose();
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : "Could not save this character to your NOVARA account. Please retry.");
    } finally {
      setSaving(false);
    }
  };

  const resetAvatar = async () => {
    setSaving(true);
    setCameraError("");
    setSaveMessage("");
    try {
      if (sessionToken) {
        const reset = await resetPlayerAvatar(sessionToken, avatarVersion);
        setAvatarVersion(reset.version);
      }
      setLook({ ...DEFAULT_AVATAR_LOOK });
      window.localStorage.setItem("novara.player.avatar.v1", JSON.stringify(DEFAULT_AVATAR_LOOK));
      window.dispatchEvent(new CustomEvent("novara-avatar-updated", { detail: DEFAULT_AVATAR_LOOK }));
      setSaveMessage(sessionToken ? "Default appearance restored to your NOVARA account." : "Default appearance restored on this device only.");
    } catch (error) {
      setCameraError(error instanceof Error ? error.message : "Could not reset the saved avatar.");
    } finally {
      setSaving(false);
    }
  };

  const update = (key: keyof AvatarLook, value: number | string) =>
    setLook(current => sanitizeAvatarLook({ ...current, [key]: value }));

  return <section role="dialog" aria-modal="true" aria-label="NOVARA character creator" style={panel}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}>
      <div><b style={{fontSize:18}}>NOVARA · Character Creator</b><div style={{fontSize:12,opacity:.75,marginTop:4}}>On-device face fitting + detailed manual customization</div></div>
      <button type="button" onClick={()=>{stopCamera();onClose();}} aria-label="Close character creator" style={btn}>Close</button>
    </header>
    <div style={layout}>
      <div style={{minWidth:0}}>
        <div style={{height:220,borderRadius:14,overflow:"hidden",background:"#263d3a",display:"grid",placeItems:"center",position:"relative"}}>
          {referencePhoto ? <img src={referencePhoto} alt="Private camera reference preview" style={{width:"100%",height:"100%",objectFit:"cover"}}/> :
            <div style={{width:118,height:156,background:look.skin,position:"relative",borderRadius:"48% 48% "+(35+look.jaw*.25)+"% "+(35+look.jaw*.25)+"%",transform:"scale("+(.9+look.bodyBuild/500)+","+(.9+look.bodyHeight/500)+") scaleX("+(.82+look.faceWidth/280)+")",boxShadow:"inset 0 -18px 0 rgba(0,0,0,.08)"}}>
              <div style={{position:"absolute",top:31,left:16,right:16,height:35,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <span style={{width:17,height:look.eyeScale*.22+3,borderRadius:"50%",background:"#33251f"}}/><span style={{width:17,height:look.eyeScale*.22+3,borderRadius:"50%",background:"#33251f"}}/>
              </div>
              <div style={{position:"absolute",top:61,left:"46%",width:Math.max(5,look.noseWidth/9),height:29,borderRadius:8,background:"rgba(100,55,38,.22)"}}/>
              <div style={{position:"absolute",bottom:31,left:"39%",width:26+look.mouthWidth/8,height:7+look.lipFullness/18,borderRadius:"0 0 12px 12px",background:"#8b4c45"}}/>
              <div style={{position:"absolute",top:-5,left:-2,right:-2,height:48,borderRadius:look.hairStyle==="long"||look.hairStyle==="braided"?"48% 48% 12% 12%":"50% 50% 20% 20%",background:look.hair}}/>
              {(look.hairStyle==="long"||look.hairStyle==="braided")&&<><div style={{position:"absolute",top:25,left:-5,width:22,height:105,borderRadius:15,background:look.hair}}/><div style={{position:"absolute",top:25,right:-5,width:22,height:105,borderRadius:15,background:look.hair}}/></>}
              <div style={{position:"absolute",bottom:-22,left:-22,right:-22,height:48,borderRadius:"50% 50% 0 0",background:look.outfitColor}}/>
            </div>}
          <span style={{position:"absolute",left:8,bottom:8,fontSize:10,background:"rgba(0,0,0,.55)",padding:"4px 7px",borderRadius:6}}>{referencePhoto?"Camera reference · local only":"Appearance preview"}</span>
        </div>
        <p style={{fontSize:11,lineHeight:1.4,opacity:.78}}>By choosing Open front camera, you grant camera access for one local face-fitting step. No microphone is requested.</p>
        <div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:9}}>
          <button type="button" onClick={startCamera} disabled={cameraState==="starting"||scanBusy} style={btn}>{cameraState==="starting"?"Opening camera…":"Open front camera"}</button>
          {cameraState==="ready"&&<button type="button" onClick={scanFace} disabled={scanBusy} style={btn}>{scanBusy?"Fitting face…":"Scan & fit avatar"}</button>}
          {referencePhoto&&<button type="button" onClick={deleteReference} style={btn}>Delete photo</button>}
        </div>
        <video ref={videoRef} autoPlay playsInline muted aria-label="Front camera live preview" style={{display:cameraState==="ready"?"block":"none",width:"100%",maxHeight:155,objectFit:"cover",borderRadius:10,marginTop:8}}/>
        {cameraError&&<p role="alert" style={{fontSize:12,color:"#ffbf9f"}}>{cameraError}</p>}
        {scanMessage&&<p role="status" style={{fontSize:12,color:"#c5e7d5"}}>{scanMessage}</p>}
        <p style={{fontSize:11,lineHeight:1.45,opacity:.72}}>Camera is optional. Face fitting runs locally with files served by NOVARA itself. Camera frames and landmarks are not uploaded or saved. The result is an approximate editable likeness, not a photorealistic identity clone.</p>
      </div>
      <div style={{minWidth:0,display:"grid",alignContent:"start",gap:10}}>
        {SLIDER_GROUPS.map(group=><fieldset key={group.title} style={fieldset}>
          <legend style={{fontWeight:700,fontSize:13}}>{group.title}</legend>
          {group.controls.map(([key,label])=><label key={key} style={sliderLabel}>{label}<span style={{opacity:.7}}>{look[key]}</span><input aria-label={label} type="range" min="0" max="100" value={look[key]} onChange={e=>update(key,Number(e.target.value))}/></label>)}
        </fieldset>)}
        <fieldset style={fieldset}>
          <legend style={{fontWeight:700,fontSize:13}}>Skin, hair and facial details</legend>
          <Palette label="Skin tone" colors={SKIN_TONES} value={look.skin} onChange={color=>update("skin",color)}/>
          <Palette label="Hair colour" colors={HAIR_TONES} value={look.hair} onChange={color=>update("hair",color)}/>
          <Select label="Hairstyle" value={look.hairStyle} onChange={v=>update("hairStyle",v)} options={[["short","Short"],["long","Long"],["curly","Curly"],["braided","Braided"],["bun","Bun"]]}/>
          <Select label="Eyebrow style" value={look.browStyle} onChange={v=>update("browStyle",v)} options={[["soft","Soft"],["straight","Straight"],["arched","Arched"],["thick","Thick"]]}/>
          <Select label="Facial hair" value={look.facialHair} onChange={v=>update("facialHair",v)} options={[["none","None"],["stubble","Stubble"],["beard","Beard"]]}/>
        </fieldset>
        <fieldset style={fieldset}>
          <legend style={{fontWeight:700,fontSize:13}}>Clothing and armour</legend>
          <Select label="Outfit" value={look.outfitStyle} onChange={v=>update("outfitStyle",v)} options={[["traveler","Traveler"],["guard","Guard armour"],["royal","Royal attire"]]}/>
          <Palette label="Outfit colour" colors={OUTFIT_TONES} value={look.outfitColor} onChange={color=>update("outfitColor",color)}/>
          <Select label="Accessory" value={look.accessory} onChange={v=>update("accessory",v)} options={[["none","None"],["scarf","Scarf"],["cape","Cape"],["shoulder-guard","Shoulder guards"]]}/>
        </fieldset>
      </div>
    </div>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap",marginTop:14}}>
      <button type="button" disabled={saving||scanBusy} onClick={resetAvatar} style={btn}>Reset appearance</button>
      <button type="button" disabled={saving||scanBusy} onClick={saveAvatar} style={{...btn,padding:"11px 18px",fontWeight:700}}>{saving?"Saving…":sessionToken?"Save to NOVARA account":"Save on this device"}</button>
    </div>
    {saveMessage&&<p role="status" style={{fontSize:12,color:"#c5e7d5"}}>{saveMessage}</p>}
    <div style={{marginTop:14,padding:10,borderRadius:10,background:"rgba(255,255,255,.07)",fontSize:12,lineHeight:1.5}}>
      <b>Privacy and prototype boundary:</b> The face model is downloaded at build time and served from NOVARA's own origin. The camera frame and landmark coordinates remain in browser memory. Only your chosen appearance sliders and style options are saved to your account. The procedural avatar is an approximation and still needs production-grade sculpted assets and rigging.
    </div>
  </section>;
}

function Palette({label,colors,value,onChange}:{label:string;colors:string[];value:string;onChange:(color:string)=>void}) {
  return <div style={{display:"grid",gap:5,margin:"8px 0"}}><span style={{fontSize:12}}>{label}</span><div style={{display:"flex",gap:7,flexWrap:"wrap"}}>{colors.map(color=><button type="button" key={color} aria-label={label+" "+color} aria-pressed={value===color} onClick={()=>onChange(color)} style={{width:27,height:27,borderRadius:20,border:value===color?"3px solid white":"1px solid #aaa",background:color}}/>)}</div></div>;
}
function Select({label,value,onChange,options}:{label:string;value:string;onChange:(value:string)=>void;options:Array<[string,string]>}) {
  return <label style={{display:"grid",gap:5,fontSize:12,margin:"8px 0"}}>{label}<select aria-label={label} value={value} onChange={event=>onChange(event.target.value)} style={{width:"100%",padding:9,borderRadius:8}}>{options.map(([v,title])=><option key={v} value={v}>{title}</option>)}</select></label>;
}

const panel: CSSProperties = {position:"absolute",inset:10,zIndex:20,overflowY:"auto",padding:16,borderRadius:18,background:"rgba(20,31,29,.98)",border:"1px solid rgba(255,255,255,.22)",color:"#fff",boxShadow:"0 16px 50px rgba(0,0,0,.48)"};
const layout: CSSProperties = {display:"grid",gridTemplateColumns:"minmax(0, .85fr) minmax(0, 1.15fr)",gap:14,marginTop:16};
const fieldset: CSSProperties = {border:"1px solid rgba(255,255,255,.2)",borderRadius:10,padding:10,minWidth:0};
const sliderLabel: CSSProperties = {display:"grid",gridTemplateColumns:"1fr auto",gap:"3px 8px",fontSize:12,margin:"8px 0"};
const btn: CSSProperties = {border:"1px solid rgba(255,255,255,.35)",borderRadius:9,padding:"8px 10px",background:"#3c6255",color:"#fff",fontSize:12};
