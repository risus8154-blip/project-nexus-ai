/* NEXUS four-game hub — autonomous compliance monitoring; gameplay stays gated. */
const games = [
  {name:"Cosmocadia",slug:"cosmocadia",status:"Publisher permission/API not verified",mode:"Manual access only",detail:"No verified external gameplay-control API or bot permission. Built-in game gathering is not NEXUS authorization.",url:"https://cosmocadia.io",icon:"🌱"},
  {name:"Robots.Farm",slug:"robots-farm",status:"Wallet login available; NEXUS OAuth not verified",mode:"Official wallet connection only",detail:"The current official page presents wallet connection and a live robot-farming experience. NEXUS cannot reuse the site wallet session or sign for you; gameplay API permission is not verified.",url:"https://robots.farm/farm",icon:"🤖"},
  {name:"DeFi Kingdoms",slug:"defi-kingdoms",status:"Public GraphQL data API; gameplay control not approved",mode:"Read-only API",detail:"Official API documents public Heroes, sales, rentals, equipment, pets, profiles and Bazaar data. It is not a gameplay-control authorization.",url:"https://game.defikingdoms.com",icon:"⚔️"},
  {name:"Heroes of Mavia",slug:"heroes-of-mavia",status:"Current gameplay API/bot permission not verified",mode:"Manual app access only",detail:"The game is available on Android and Windows; a current public API does not establish permission for external gameplay bots.",url:"https://www.mavia.com",icon:"🏰"}
];
(function(){
  const page=document.getElementById("page-games");
  if(!page || document.getElementById("nxFourGameResearchHub")) return;
  const section=document.createElement("section");
  section.id="nxFourGameResearchHub"; section.className="card"; section.style.margin="14px 0";
  const head=document.createElement("div"); head.className="cardhead";
  const title=document.createElement("span"); title.className="ctitle"; title.textContent="Autonomous Game Operations";
  const tag=document.createElement("span"); tag.className="statepill warn"; tag.textContent="COMPLIANCE GATE · GAMEPLAY OFF";
  head.append(title,tag); section.append(head);
  const intro=document.createElement("p"); intro.className="game-status-line";
  intro.textContent="NEXUS automatically loads its readiness report. It only enables a game adapter after publisher permission, an official supported API, user-approved OAuth and a safe test environment are verified.";
  section.append(intro);
  const status=document.createElement("p"); status.className="game-status-line"; status.textContent="Checking NEXUS readiness service…"; status.setAttribute("aria-live","polite"); section.append(status);
  const refresh=document.createElement("button"); refresh.type="button"; refresh.className="btn"; refresh.textContent="Refresh readiness"; refresh.style.margin="0 14px 12px";
  const grid=document.createElement("div"); grid.className="game-list";
  games.forEach(g=>{
    const card=document.createElement("article"); card.className="game-card";
    const top=document.createElement("div"); top.className="game-tags";
    const icon=document.createElement("span"); icon.textContent=g.icon; icon.style.fontSize="23px";
    const mode=document.createElement("span"); mode.className="game-tag"; mode.textContent=g.mode;
    top.append(icon,mode); card.append(top);
    const h=document.createElement("h3"); h.textContent=g.name; card.append(h);
    const st=document.createElement("p"); st.textContent=g.status; st.style.color="var(--gold)"; card.append(st);
    const d=document.createElement("p"); d.textContent=g.detail; card.append(d);
    const link=document.createElement("a"); link.href=g.url; link.target="_blank"; link.rel="noopener noreferrer"; link.className="btn"; link.textContent="Official website ↗"; link.style.display="inline-block"; link.style.marginTop="7px"; card.append(link);
    grid.append(card);
  });
  section.append(grid);
  const foot=document.createElement("p"); foot.className="game-status-line";
  foot.textContent="Safety: no password/OTP collection, no CAPTCHA or anti-cheat bypass, no private-key handling, no unattended wallet signatures, claims or withdrawals.";
  section.append(foot);
  const anchor=page.querySelector("#nxUpcomingCryptoGames");
  if(anchor) anchor.insertAdjacentElement("afterend",section); else page.append(section);
  async function check(){
    refresh.disabled=true; status.textContent="Checking readiness service…";
    try {
      const response=await fetch("/api/game-automation-readiness",{method:"GET",cache:"no-store",credentials:"omit"});
      if(!response.ok) throw new Error("Readiness service unavailable ("+response.status+")");
      const data=await response.json();
      const blocked=data.games.filter(g=>g.status!=="approved_for_automation").length;
      status.textContent="Last checked: "+new Date(data.checkedAt).toLocaleString()+" · "+data.games.length+" games reviewed · "+blocked+" still gated · gameplay automation "+(data.automationEnabled?"enabled":"OFF");
    } catch(error) {
      status.textContent="Readiness service could not be reached. Safe default remains: no login or gameplay automation.";
    } finally { refresh.disabled=false; }
  }
  refresh.addEventListener("click",check); section.insertBefore(refresh,grid); check();
})();
