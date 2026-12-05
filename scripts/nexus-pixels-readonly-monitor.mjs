/* Pixels private-ledger monitor. Read-only: this does not call game endpoints or perform gameplay. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id),root=$("nxPixelsReadOnlyMonitor");
  if(!root)return;
  const status=$("nxPixelsMonitorStatus"),list=$("nxPixelsRecentRecords");
  const fmt=v=>Number(v||0).toLocaleString();
  const node=(tag,value,cls)=>{const el=document.createElement(tag);if(value!==undefined)el.textContent=String(value);if(cls)el.className=cls;return el;};
  async function read(table,params){
    const q=new URLSearchParams(params);
    const r=await window.NEXUS_AUTH.fetch("/rest/v1/"+table+"?"+q.toString(),{method:"GET",headers:{Accept:"application/json"}},true);
    const raw=await r.text();let data;try{data=raw?JSON.parse(raw):[];}catch{throw new Error("NEXUS returned unreadable Pixels ledger data.");}
    if(!r.ok)throw new Error("Pixels ledger read failed (HTTP "+r.status+").");
    return Array.isArray(data)?data:[];
  }
  async function load(){
    const button=$("nxPixelsRefresh");if(button)button.disabled=true;
    status.textContent="Reading private NEXUS Pixels ledger…";
    try{
      await window.NEXUS_AUTH.getValidSession();
      const slugs="(pixels,pixels-xyz,pixels-game)";
      const [rewards,tasks]=await Promise.all([
        read("nexus_game_reward_events",{select:"game_slug,asset_symbol,amount,reward_kind,reward_status,evidence,observed_at",game_slug:"in."+slugs,order:"observed_at.desc",limit:"100"}),
        read("nexus_game_agent_tasks",{select:"game_slug,action,status,last_result,updated_at",game_slug:"in."+slugs,order:"updated_at.desc",limit:"100"})
      ]);
      const confirmed=rewards.filter(x=>x.asset_symbol==="PIXEL"&&["withdrawable","claimed"].includes(x.reward_status));
      const total=confirmed.reduce((n,x)=>n+Number(x.amount||0),0);
      $("nxPixelsActivityCount").textContent=fmt(tasks.length);
      $("nxPixelsRewardCount").textContent=fmt(confirmed.length);
      $("nxPixelsCreditTotal").textContent=fmt(total);
      list.replaceChildren();
      const rows=[...rewards.map(x=>({...x,kind:"reward"})),...tasks.map(x=>({...x,kind:"activity",observed_at:x.updated_at}))].sort((a,b)=>Date.parse(b.observed_at||0)-Date.parse(a.observed_at||0)).slice(0,10);
      if(!rows.length)list.append(node("div","No Pixels activity or publisher-confirmed rewards have been recorded in NEXUS yet. This is not a live Pixels account connection.","game-empty"));
      rows.forEach(x=>{
        const line=node("div",undefined,"game-automation-row");
        const left=x.kind==="reward"?(x.asset_symbol+" · "+x.reward_kind+" · "+x.game_slug):(x.action+" · "+x.game_slug);
        const right=x.kind==="reward"?(fmt(x.amount)+" "+x.asset_symbol+" · "+x.reward_status):String(x.status||"recorded");
        line.append(node("span",left),node("b",right));list.append(line);
      });
      status.textContent="Private NEXUS ledger checked · "+rewards.length+" reward rows · "+tasks.length+" activity rows. No direct Pixels API connection is configured; empty records mean no verified data is available.";
    }catch(e){status.textContent=String(e&&e.message||e).slice(0,260);}
    finally{if(button)button.disabled=false;}
  }
  $("nxPixelsRefresh")?.addEventListener("click",load);
  window.addEventListener("nexus-auth-change",e=>{if(e.detail?.signedIn)void load();});
  if(window.NEXUS_AUTH)void load();
})();