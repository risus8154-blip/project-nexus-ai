/* NEXUS four-game research hub — read-only, no account automation. */
const games = [
  {name:"Cosmocadia",slug:"cosmocadia",status:"Built-in gathering automation only",mode:"Research / read-only",detail:"Some resource gathering is handled by native game mechanics. This is not permission for an external bot to control an account.",url:"https://cosmocadia.com",icon:"🌱"},
  {name:"Robots.Farm",slug:"robots-farm",status:"Official gameplay automation not verified",mode:"Research / read-only",detail:"Quest, XP and reward mechanics can be researched. No approved external autoplay adapter is enabled.",url:"https://robots.farm",icon:"🤖"},
  {name:"DeFi Kingdoms",slug:"defi-kingdoms",status:"Developer API exists; gameplay permission unverified",mode:"API research / read-only",detail:"Public developer/community APIs may support data integrations; they do not by themselves authorize automated gameplay.",url:"https://defikingdoms.com",icon:"⚔️"},
  {name:"Heroes of Mavia",slug:"heroes-of-mavia",status:"Current gameplay API / bot permission unverified",mode:"Research / read-only",detail:"Older materials mentioned a planned public API. Current availability and permission need publisher confirmation.",url:"https://heroesofmavia.com",icon:"🏰"}
];
(function(){
  const page=document.getElementById("page-games");
  if(!page || document.getElementById("nxFourGameResearchHub")) return;
  const section=document.createElement("section");
  section.id="nxFourGameResearchHub";
  section.className="card";
  section.style.margin="14px 0";
  const head=document.createElement("div");head.className="cardhead";
  const title=document.createElement("span");title.className="ctitle";title.textContent="Four-Game Integration Hub";
  const tag=document.createElement("span");tag.className="statepill warn";tag.textContent="READ-ONLY · NO AUTOPLAY";
  head.append(title,tag);section.append(head);
  const intro=document.createElement("p");intro.className="game-status-line";
  intro.textContent="All four candidates are now grouped here for publisher/API checks and reward-status monitoring. No external game account is logged in and no tokens, XP or rewards are claimed by this panel.";
  section.append(intro);
  const grid=document.createElement("div");grid.className="game-list";
  games.forEach(g=>{
    const card=document.createElement("article");card.className="game-card";
    const top=document.createElement("div");top.className="game-tags";
    const icon=document.createElement("span");icon.textContent=g.icon;icon.style.fontSize="23px";
    const mode=document.createElement("span");mode.className="game-tag";mode.textContent=g.mode;
    top.append(icon,mode);card.append(top);
    const h=document.createElement("h3");h.textContent=g.name;card.append(h);
    const st=document.createElement("p");st.textContent=g.status;st.style.color="var(--gold)";card.append(st);
    const d=document.createElement("p");d.textContent=g.detail;card.append(d);
    const link=document.createElement("a");link.href=g.url;link.target="_blank";link.rel="noopener noreferrer";link.className="btn";link.textContent="Official website ↗";link.style.display="inline-block";link.style.marginTop="7px";card.append(link);
    grid.append(card);
  });
  section.append(grid);
  const foot=document.createElement("p");foot.className="game-status-line";
  foot.textContent="Next gate for any gameplay adapter: current official Terms + explicit automation permission + documented supported API + safe test account. Until all gates pass, status remains read-only.";
  section.append(foot);
  const anchor=page.querySelector("#nxUpcomingCryptoGames");
  if(anchor) anchor.insertAdjacentElement("afterend",section); else page.append(section);
})();