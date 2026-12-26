import { useEffect, useRef, useState, type CSSProperties } from "react";
import { DEFAULT_AVATAR_LOOK, sanitizeAvatarLook, type NovaraAvatarLook } from "./game/novaraAvatar";
import { getPlayerAvatar, savePlayerAvatar, resetPlayerAvatar } from "./game/auth";

type AvatarLook = NovaraAvatarLook;
/* type AvatarLook = {
  faceWidth: number;
  jaw: number;
  eyeScale: number;
  nose: number;
  bodyHeight: number;
  bodyBuild: number;
  skin: string;
  hair: string;
  hairStyle: "short" | "long" | "curly";
}; */

const SKIN_TONES = ["#f0c7a4", "#dba47d", "#b97855", "#87543f", "#633d32"];
const HAIR_TONES = ["#211b19", "#493027", "#795039", "#b28a54", "#d5c5a1"];

export function CameraAvatarCreator({ onClose, sessionToken = "" }: { onClose: () => void; sessionToken?: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraState, setCameraState] = useState<"idle" | "starting" | "ready" | "error">("idle");
  const [cameraError, setCameraError] = useState("");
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
  };
  useEffect(() => () => {
    streamRef.current?.getTracks().forEach(track => track.stop());
    streamRef.current = null;
  }, []);

  const startCamera = async () => {
    setCameraError("");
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
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraState("ready");
    } catch (error) {
      setCameraState("error");
      setCameraError(error instanceof Error && error.name === "NotAllowedError"
        ? "Camera permission was not granted. You can still build your character manually."
        : "Camera could not start. Check browser permission and try again, or continue manually.");
    }
  };

  const captureReference = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 720 / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    // The reference image stays only in component memory; it is never uploaded or persisted.
    setReferencePhoto(canvas.toDataURL("image/jpeg", 0.82));
    stopCamera();
    setCameraState("idle");
  };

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
      const appearance = { schemaVersion: 1 as const, ...look };
      const saved = await savePlayerAvatar(sessionToken, appearance, avatarVersion);
      const safe = sanitizeAvatarLook(saved.appearance);
      setAvatarVersion(saved.version);
      window.localStorage.setItem("novara.player.avatar.v1", JSON.stringify(safe));
      window.dispatchEvent(new CustomEvent("novara-avatar-updated", { detail: safe }));
      stopCamera();
      onClose();
    } catch (error) {
      setCameraError(error instanceof Error
        ? error.message
        : "Could not save this character to your NOVARA account. Please retry.");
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
    setLook(current => ({ ...current, [key]: value } as AvatarLook));

  return <section role="dialog" aria-modal="true" aria-label="NOVARA character creator" style={{position:"absolute",inset:10,zIndex:20,overflowY:"auto",padding:16,borderRadius:18,background:"rgba(20,31,29,.98)",border:"1px solid rgba(255,255,255,.22)",color:"#fff",boxShadow:"0 16px 50px rgba(0,0,0,.48)"}}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}>
      <div><b style={{fontSize:18}}>NOVARA · Character Creator</b><div style={{fontSize:12,opacity:.75,marginTop:4}}>Camera reference + complete manual appearance controls</div></div>
      <button type="button" onClick={()=>{stopCamera();onClose();}} aria-label="Close character creator" style={{border:0,borderRadius:9,padding:"8px 12px",background:"#52665a",color:"#fff"}}>Close</button>
    </header>
    <div style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(0,1fr)",gap:14,marginTop:16}}>
      <div style={{minWidth:0}}>
        <div style={{height:210,borderRadius:14,overflow:"hidden",background:"#263d3a",display:"grid",placeItems:"center",position:"relative"}}>
          {referencePhoto ? <img src={referencePhoto} alt="Private camera reference preview" style={{width:"100%",height:"100%",objectFit:"cover"}}/> :
            <div style={{width:118,height:156,background:look.skin,position:"relative",borderRadius:"48% 48% "+(35+look.jaw*.25)+"% "+(35+look.jaw*.25)+"%",transform:"scale("+(.9+look.bodyBuild/500)+","+(.9+look.bodyHeight/500)+") scaleX("+(.82+look.faceWidth/280)+")",boxShadow:"inset 0 -18px 0 rgba(0,0,0,.08)"}}>
              <div style={{position:"absolute",top:31,left:16,right:16,height:35,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                <span style={{width:17,height:look.eyeScale*.22+3,borderRadius:"50%",background:"#33251f"}}/><span style={{width:17,height:look.eyeScale*.22+3,borderRadius:"50%",background:"#33251f"}}/>
              </div>
              <div style={{position:"absolute",top:61,left:"46%",width:Math.max(5,look.nose/9),height:29,borderRadius:8,background:"rgba(100,55,38,.22)"}}/>
              <div style={{position:"absolute",bottom:31,left:"39%",width:26,height:7,borderRadius:"0 0 12px 12px",background:"#8b4c45"}}/>
              <div style={{position:"absolute",top:-5,left:-2,right:-2,height:48,borderRadius:look.hairStyle==="long"?"48% 48% 12% 12%":"50% 50% 20% 20%",background:look.hair}}/>
              {look.hairStyle==="long"&&<><div style={{position:"absolute",top:25,left:-5,width:22,height:105,borderRadius:15,background:look.hair}}/><div style={{position:"absolute",top:25,right:-5,width:22,height:105,borderRadius:15,background:look.hair}}/></>}
              {look.hairStyle==="curly"&&<div style={{position:"absolute",top:-12,left:8,right:8,height:34,borderRadius:20,background:look.hair,filter:"blur(2px)"}}/>}
              <div style={{position:"absolute",bottom:-22,left:-22,right:-22,height:48,borderRadius:"50% 50% 0 0",background:"#536c62"}}/>
            </div>}
          <span style={{position:"absolute",left:8,bottom:8,fontSize:10,background:"rgba(0,0,0,.55)",padding:"4px 7px",borderRadius:6}}>{referencePhoto?"Camera reference · local only":"Live appearance preview"}</span>
        </div>
        <div style={{display:"flex",gap:7,flexWrap:"wrap",marginTop:9}}>
          <button type="button" onClick={startCamera} disabled={cameraState==="starting"} style={btn}>{cameraState==="starting"?"Opening camera…":"Open front camera"}</button>
          {cameraState==="ready"&&<button type="button" onClick={captureReference} style={btn}>Capture reference</button>}
          {referencePhoto&&<button type="button" onClick={()=>setReferencePhoto("")} style={btn}>Delete photo</button>}
        </div>
        {cameraState==="ready"&&<video ref={videoRef} autoPlay playsInline muted aria-label="Front camera live preview" style={{width:"100%",maxHeight:145,objectFit:"cover",borderRadius:10,marginTop:8}}/>}
        {cameraState!=="ready"&&<video ref={videoRef} playsInline muted style={{display:"none"}}/>}
        {cameraError&&<p role="alert" style={{fontSize:12,color:"#ffbf9f"}}>{cameraError}</p>}
        <p style={{fontSize:11,lineHeight:1.45,opacity:.72}}>Camera is optional. Captured reference stays in temporary screen memory and is cleared when this creator closes. No face recognition or server upload is performed.</p>
      </div>
      <div style={{minWidth:0,display:"grid",alignContent:"start",gap:11}}>
        <b>Face and body shape</b>
        {([["faceWidth","Face width"],["jaw","Jaw shape"],["eyeScale","Eye size"],["nose","Nose size"],["bodyHeight","Body height"],["bodyBuild","Body build"]] as const).map(([key,label])=><label key={key} style={{display:"grid",gap:4,fontSize:12}}>{label}<input type="range" min="0" max="100" value={look[key]} onChange={e=>update(key,Number(e.target.value))}/></label>)}
        <b style={{marginTop:4}}>Skin tone</b><div style={{display:"flex",gap:7,flexWrap:"wrap"}}>{SKIN_TONES.map(color=><button key={color} aria-label={"Skin tone "+color} onClick={()=>update("skin",color)} style={{width:27,height:27,borderRadius:20,border:look.skin===color?"3px solid white":"1px solid #aaa",background:color}}/>)}</div>
        <b>Hair colour</b><div style={{display:"flex",gap:7,flexWrap:"wrap"}}>{HAIR_TONES.map(color=><button key={color} aria-label={"Hair colour "+color} onClick={()=>update("hair",color)} style={{width:27,height:27,borderRadius:20,border:look.hair===color?"3px solid white":"1px solid #aaa",background:color}}/>)}</div>
        <label style={{fontSize:12}}>Hairstyle<select value={look.hairStyle} onChange={e=>update("hairStyle",e.target.value)} style={{display:"block",width:"100%",padding:9,marginTop:5,borderRadius:8}}><option value="short">Short</option><option value="long">Long</option><option value="curly">Curly</option></select></label>
      </div>
    </div>
    <div style={{display:"flex",justifyContent:"space-between",gap:8,flexWrap:"wrap",marginTop:14}}><button type="button" disabled={saving} onClick={resetAvatar} style={btn}>Reset appearance</button><button type="button" disabled={saving} onClick={saveAvatar} style={{...btn,padding:"11px 18px",fontWeight:700}}>{saving?"Saving…":sessionToken?"Save to NOVARA account":"Save on this device"}</button></div>
    {saveMessage&&<p role="status" style={{fontSize:12,color:"#c5e7d5"}}>{saveMessage}</p>}
    <div style={{marginTop:14,padding:10,borderRadius:10,background:"rgba(255,255,255,.07)",fontSize:12,lineHeight:1.5}}>
      <b>Prototype boundary:</b> This is a camera-reference capture and manual avatar preview, not yet an AI/3D face-mesh scan. The saved appearance drives a procedural 3D player model in this prototype. Automatic face-landmark fitting is not connected yet. Appearance parameters now save to the authenticated NOVARA account; the camera reference image is never sent.
    </div>
  </section>;
}

const btn: CSSProperties = {border:"1px solid rgba(255,255,255,.35)",borderRadius:9,padding:"8px 10px",background:"#3c6255",color:"#fff",fontSize:12};
