/* NEXUS official game account connection hub.
 * This is a launch/readiness layer, not an OAuth provider. Never collect game passwords,
 * OTPs, seed phrases or private keys. Only mark a connection verified after an official
 * publisher OAuth callback or a supported signed challenge has been validated server-side.
 */
(function(){
  "use strict";
  const host=document.getElementById("page-games");
  if(!host || document.getElementById("nxGameAccountConnectHub")) return;
  const games=[
    {id:"cosmocadia",name:"Cosmocadia",method:"Sign-in method not publicly verified",state:"Publisher OAuth/API details required",detail:"No public NEXUS OAuth registration or documented external account-auth API has been verified. Use the official game site only.",url:"https://cosmocadia.io",action:"Open official game"},
    {id:"robots-farm",name:"Robots.Farm",method:"Wallet connection on official site",state:"Wallet session is not NEXUS OAuth",detail:"The current official game page exposes wallet connection. NEXUS cannot reuse that session or sign for you; the wallet owner must approve any connection.",url:"https://robots.farm/farm",action:"Open official wallet sign-in"},
    {id:"defi-kingdoms",name:"DeFi Kingdoms",method:"Game wallet connection",state:"Public data API only; account link not verified",detail:"The Community API provides public game data. It does not authorize NEXUS to access a player's private game session. Any wallet connection/signature must happen through the official game and be user-approved.",url:"https://game.defikingdoms.com",action:"Open official game"},
    {id:"heroes-of-mavia",name:"Heroes of Mavia",method:"Google sign-in inside mobile app",state:"No NEXUS web OAuth client verified",detail:"Official onboarding documentation describes Google sign-in in the Android/iOS app. This does not provide NEXUS with a web OAuth token or gameplay API access.",url:"https://www.mavia.com",action:"Open official Mavia site"}
  ];
  const section=document.createElement("section");
  section.id="nxGameAccountConnectHub";section.className="card";section.style.margin="14px 0";
  const header=document.createElement("div");header.className="cardhead";
  const title=document.createElement("span");title.className="ctitle";title.textContent="Official Game Account Connections";
  const pill=document.createElement("span");pill.className="statepill warn";pill.textContent="NEXUS LINKS: NOT VERIFIED";
  header.append(title,pill);section.append(header);
  const intro=document.createElement("p");intro.className="game-status-line";
  intro.textContent="Open each publisher's official sign-in page below. NEXUS will only show CONNECTED after a publisher-approved OAuth callback or supported signed-wallet challenge is validated by its backend.";
  section.append(intro);
  const grid=document.createElement("div");grid.className="game-list";
  games.forEach(g=>{
    const card=document.createElement("article");card.className="game-card";
    const h=document.createElement("h3");h.textContent=g.name;card.append(h);
    const method=document.createElement("p");method.textContent="Sign-in: "+g.method;card.append(method);
    const state=document.createElement("p");state.textContent="NEXUS status: "+g.state;state.style.color="var(--gold)";card.append(state);
    const detail=document.createElement("p");detail.textContent=g.detail;card.append(detail);
    const link=document.createElement("a");link.href=g.url;link.target="_blank";link.rel="noopener noreferrer";link.className="btn";link.textContent=g.action+" ↗";link.style.display="inline-block";link.style.marginTop="7px";card.append(link);
    grid.append(card);
  });
  section.append(grid);
  const checklist=document.createElement("div");checklist.className="riskbox";
  const ch=document.createElement("strong");ch.textContent="What is needed to activate verified NEXUS OAuth";checklist.append(ch);
  const list=document.createElement("ul");
  ["Publisher-approved NEXUS app registration and client ID","Official OAuth/OIDC or wallet-auth documentation and allowed scopes","Publisher-approved callback URL and test account","Server-side state/PKCE validation and encrypted token storage","Written permission for any gameplay API or automation, separately from login"].forEach(item=>{const li=document.createElement("li");li.textContent=item;list.append(li)});
  checklist.append(list);section.append(checklist);
  const safety=document.createElement("p");safety.className="game-status-line";
  safety.textContent="Security: no password/OTP collection; no seed phrase/private key storage; no CAPTCHA or anti-cheat bypass; no transaction, claim or withdrawal signing. Signing in to a game does not itself grant autoplay permission.";
  section.append(safety);
  const anchor=host.querySelector("#nxFourGameResearchHub")||host.querySelector("#nxUpcomingCryptoGames");
  if(anchor)anchor.insertAdjacentElement("afterend",section);else host.append(section);
})();
