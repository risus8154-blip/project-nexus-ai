/* NEXUS four-game research hub — read-only, no account automation. */
const games = [
  {name:"Cosmocadia",slug:"cosmocadia",status:"Native gathering actions; external bot not approved",mode:"Manual game access / read-only",detail:"The publisher described avatar auto-chopping/mining as a built-in mechanic. It does not authorize NEXUS to control your account.",url:"https://cosmocadia.io",icon:"🌱"},
  {name:"Robots.Farm",slug:"robots-farm",status:"Invite-only beta; external bot permission unverified",mode:"Manual access / read-only",detail:"Official site currently asks users to connect a wallet to check beta access. NEXUS will not connect or sign for you.",url:"https://robots.farm/farm",icon:"🤖"},
  {name:"DeFi Kingdoms",slug:"defi-kingdoms",status:"Public GraphQL data API available; gameplay bot permission unverified",mode:"Public data API / read-only",detail:"Official API exposes public game data (heroes, sales, rentals, equipment, pets, profiles, bazaar). It is not a gameplay-control or transaction authorization.",url:"https://game.defikingdoms.com",icon:"⚔️"},
  {name:"Heroes of Mavia",slug:"heroes-of-mavia",status:"Game is live; public gameplay API / bot permission unverified",mode:"Manual mobile login / read-only",detail:"Official docs describe Google sign-in on Android and Apple/Google on iOS. NEXUS cannot sign in without your action; older API plans do not prove a current bot API.",url:"https://www.mavia.com",icon:"🏰"}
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