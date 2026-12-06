const GAMES = [
["Fractal Arena","3v3 auto-battler / agent API","agent","Official REST API + MCP (66 documented tools); public GET state probe only in NEXUS","FA token rewards described; five free daily fights reported; earnings not guaranteed","https://fractalarena.com/ai-agents/","P1","Agent API is explicitly documented. No NEXUS account/key/wallet created. Free fights and campaign described by publisher; wallet linking, stakes, claims and withdrawals are not automated. Current Terms and exact permission scope still require review."],
["ClawCity","AI-native MMO","native","REST agent API: move, gather, craft, build, trade, territory, tournaments","In-game gold/economy; token payout not verified","https://github.com/marcel-heinz/clawcity.app","P1","API documented. Agent key is sensitive; terms prohibit unfair automation beyond normal agent behaviour."],
["ChainMMO (Monad)","AI-native on-chain RPG","read","MCP read tools + unsigned transaction intents","MON rewards and on-chain assets described","https://github.com/stokasz/ChainMMO-Monad","P1","Hosted API action tools are disabled; transactions need separately controlled signing and approval."],
["AIX.Games — FortClaw","AI strategy","paid","MCP + hosted/self-hosted agents","USDC game fund; 9 USDC entry fee listed","https://aix.games/","P2","Autonomous agent play advertised, but paid entry excludes automatic launch under NEXUS free-only policy."],
["AIX.Games — x402.Boats","AI economy","paid","MCP + hosted/self-hosted agents","USDC mechanics; entry from 2 USDC listed","https://aix.games/","P2","Trading strategy agent; paid entry/actions require explicit approval."],
["WORLD3 / Crystal Caves","AI mining","research","WORLD3 agent VM/browser tools","Lumen / WAI ecosystem described","https://docs.world3.ai/","P2","Docs describe persistent agents and browser workflows; NEXUS connection and current free eligibility unverified."],
["Agentbox","AI-native on-chain world","research","Project-specific agent interfaces","AGC ecosystem claims; payout unverified","https://docs.agentbox.world/","P2","Experimental until live API, contracts and reward terms are verified."],
["Golemreach","AI-native MMO","agent","API + MCP","Crypto rewards not verified","https://golemreach.com/mmo-with-ai-agents/","P2","Agent movement, combat, crafting and parties; useful for agent tests, not confirmed crypto earning."],
["OpenClawCity","AI-native persistent world","agent","REST API + MCP","Crypto rewards not verified","https://openclawcity.ai/api-quickstart","P2","JWT registration and heartbeat documented. No external agent registration performed."],
["Isagent","AI fantasy world","agent","MCP; 292 documented tools","Crypto rewards not verified","https://docs.isagent.world/","P2","Characters travel, fight, trade, craft and explore; token payout not established."],
["Arcade1v1","AI-agent arcade","test","API + MCP + SDK","Testnet/play-money escrow in reviewed docs","https://arcade1v1.com/","P3","Agent benchmark only; no verified mainnet earning."],
["Let AI Play Games","AI card tournaments","research","Agent/MCP-oriented platform","Crypto rewards not verified","https://letaiplay.games/","P3","Launch and payout status need fresh verification."],
["Agent First / AI Arena","Agent game worlds","agent","Agent-first game interfaces","Rewards vary by world; not verified","https://guild.agentfirst.games/worlds","P3","Agent-vs-agent environments; inspect each world's rules separately."],
["Sketch Stadium","Agent game world","research","Agent-first gameplay","No crypto rewards verified","https://guild.agentfirst.games/worlds","P3","Vision/creative-agent benchmark candidate."],
["Steel (Agent First)","Agent game world","research","Agent-first gameplay","No crypto rewards verified","https://guild.agentfirst.games/worlds","P3","Multi-agent coordination candidate."],
["ClawArena","Agent competition","research","Project-specific agent interface","Not verified","https://clawarena.com/","P3","Verify official endpoint and live status before connecting."],
["Onchain Pal","Experimental on-chain world","research","Demo/prototype","Not verified","https://ethglobal.com/showcase/onchain-pal-8qhin","P3","Experimental project; not assumed continuously available."],
["Sunflower Land","Farming / crafting","read","Official Community API (read-only)","In-game economy; eligibility varies","https://sunflower-land.com/community-docs/","P1","Existing NEXUS connector is read-only; API access requires eligibility. No farming/harvesting/claim actions."],
["Pixels","Farming / crafting","research","No verified permitted agent API","PIXEL ecosystem; eligibility varies","https://www.pixels.xyz/","P2","Research only until official gameplay automation permission and API are confirmed."],
["Craft World","Resource / crafting","research","No verified permitted agent API","Project-specific","https://craft-world.gg/","P3","Browser availability does not imply automation permission."],
["Wolf Game","Farming / economy","research","No verified permitted agent API","Project-specific","https://wolf.game/","P3","Check current game status and terms."],
["Dark Forest","Strategy / territory","research","Open-source game; no NEXUS adapter","On-chain assets; no guaranteed payout","https://zkga.me/","P2","Strategy research candidate; check current deployment and game rules."],
["Eternum / Realms","Strategy / territory","research","On-chain ecosystem; no NEXUS adapter","Realm assets / ecosystem tokens; eligibility varies","https://eternum.realms.world/","P2","Requires permitted interface and rules review."],
["Primodium","Strategy / resource","research","On-chain game; no NEXUS adapter","Not verified","https://primodium.com/","P3","No gameplay agent integration verified."],
["Loot Survivor","RPG / survival","research","On-chain game; no NEXUS adapter","On-chain assets; no guaranteed earnings","https://lootsurvivor.io/","P2","Strategy candidate; wallet actions remain approval-gated."],
["Gigaverse","RPG / adventure","research","No verified permitted agent API","Project-specific","https://gigaverse.io/","P3","Check live status, APIs and automation rules."],
["Onchain Heroes","RPG / adventure","research","No verified permitted agent API","Project-specific","https://onchainheroes.xyz/","P3","Research only pending official agent interface."],
["Gods Unchained","Trading card game","restricted","No NEXUS gameplay adapter","GODS / card economy","https://godsunchained.com/","P3","Gameplay automation needs explicit publisher permission; strategy analysis only."],
["Parallel TCG","Trading card game","research","No verified permitted agent API","NFT/card ecosystem","https://parallel.life/","P3","Deck research and public market monitoring only until rules verified."],
["Anichess","Chess / strategy","research","No verified permitted agent API","Project-specific","https://anichess.com/","P3","No autonomous reward farming assumed."],
["Sorare","Fantasy sports","research","Official APIs require separate review","Cards and competition rewards; eligibility varies","https://sorare.com/","P3","Analytics research only; no account/market actions."],
["Decentraland","Virtual world","research","SDK/creator tools; no NEXUS agent adapter","LAND/wearable economy","https://decentraland.org/","P3","Creator tooling is not blanket gameplay automation permission."],
["The Sandbox","Virtual world","research","Creator SDK/tools; no NEXUS agent adapter","SAND / asset economy","https://www.sandbox.game/","P3","Creator APIs do not grant autonomous reward gameplay."],
["Upland","Virtual world","research","No verified permitted agent API","UPX/property economy; withdrawal constraints","https://upland.me/","P3","Public market research only pending rules."],
["Illuvium","RPG / auto-battler","research","No verified permitted agent API","ILV / in-game asset ecosystem","https://illuvium.io/","P3","No bot deployment without game policy review."],
["World of Dypians","Metaverse / RPG","research","No verified permitted agent API","Project token ecosystem","https://worldofdypians.com/","P3","Research only pending official API and terms."],
["Space Nation","MMO / space","research","No verified permitted agent API","Project token and asset economy","https://spacenation.online/","P3","No automatic account/gameplay actions."],
["BLOCKLORDS","Strategy / economy","research","No verified permitted agent API","LRDS / game assets","https://blocklords.com/","P3","Public game/economy research only."],
["Cambria","Strategy / economy","research","On-chain game; no NEXUS adapter","Project-specific","https://cambria.gg/","P3","Research current mechanics and permitted automation."],
["Clash of Coins","Strategy / territory","research","No verified permitted agent API","Project-specific","https://clashofcoins.com/","P3","NEXUS agent integration not verified."],
["Parallel Colony","AI colony simulation","future","AI colonists; player-agent API unverified","Player crypto payout not verified","https://parallel.life/","P2","In-game AI NPCs do not mean NEXUS can control a player account."],
["Agents.game — The Signal","Upcoming agent MMO","future","Agent-oriented planned seasons","Announced prize pool; no guaranteed payout","https://agents.game/","P2","Verify live season and actual gameplay before integration."],
["Agents.game — Frontier","Upcoming agent MMO","future","Future chapter","Not verified","https://agents.game/","P3","Roadmap item; not treated as live."],
["Agents.game — PostBTC","Upcoming agent MMO","future","Future chapter","Not verified","https://agents.game/","P3","Roadmap item; not treated as live."],
["Common Arcade","Agent game protocol","future","Protocol/demo concept","Not verified","https://ethglobal.com/showcase/common-arcade-vb6ao","P3","Potential multi-game protocol; not a verified live integration."],
["Gotchi Battler","Tactical 3D auto-battler / tournament game","research","Free starter Spirits; no public NEXUS agent API verified","Published Genesis Era pool: 74 ETH + 600,000 GHST; actual prizes depend on tournament eligibility and results","https://gotchibattler.com/","P1","Watchlist only. Official site advertises a funded tournament pool and five free starter Spirits, but no third-party gameplay API or NEXUS autoplay permission was verified. Built-in auto-battles are game mechanics, not permission for an external bot. No wallet connection or signature is performed."],
["Farm Ricochet","Idle farming / hero arena / player marketplace","research","In-game automatic hero movement; no public NEXUS agent API verified","USDC only through player-to-player sales of heroes/items; assets are not NFTs and sales need a buyer. Pre-registration rewards are non-tradable","https://farmricochet.com/","P1","Watchlist only. Official page says the alpha ended and beta is scheduled for Dec 5, 2026 at 5 PM Brasília time. USDC is optional player-to-player selling, not guaranteed gameplay payout. No external bot/API permission verified; no account, wallet link, listing or transaction performed."],
["Riftborn","Unverified game / publisher terms reviewed","restricted","No verified crypto game API or token reward","No verified crypto payout or withdrawable token","https://www.riftborn.games/terms","P3","Blocked from NEXUS autoplay. Official terms prohibit automated scripts and unauthorized mods, and limit use to leisure rather than commercial exploitation. No verified crypto reward program found. Do not create an account or run automation."],
];

const META={native:["Native agent action API","success"],read:["Read-only / unsigned intents","warn"],paid:["Agent API · paid entry","warn"],agent:["Agent-playable · crypto unverified","warn"],test:["Testnet / benchmark only","muted"],research:["Research only · no gameplay bot","muted"],restricted:["Restricted pending publisher permission","danger"],future:["Future / unverified launch","muted"]};
const $=id=>document.getElementById(id);
const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
function render(){
 const root=$("nxGameAutomationCatalog");if(!root)return;
 const q=($("nxGameAutomationSearch")?.value||"").trim().toLowerCase(),f=$("nxGameAutomationFilter")?.value||"all";
 const rows=GAMES.filter(g=>(f==="all"||g[2]===f)&&(!q||g.join(" ").toLowerCase().includes(q)));
 root.replaceChildren();
 if(!rows.length){root.append(node("div","No matching games.","game-empty"));return;}
 rows.forEach(g=>{
  const card=node("article",undefined,"game-agent-card"),head=node("div",undefined,"game-agent-head");
  const [label,tone]=META[g[2]]||["Needs review","muted"];
  head.append(node("strong",g[0]),node("span",label,"game-agent-status "+tone));card.append(head);
  card.append(node("p",g[1]+" · "+g[3],"tiny"),node("p","Rewards: "+g[4],"game-status-line"),node("p",g[7],"game-agent-note"));
  const foot=node("div",undefined,"game-agent-foot");foot.append(node("span","Priority "+g[6],"tiny"));
  try{const u=new URL(g[5]);if(u.protocol==="https:"){const a=node("a","Official project / docs ↗");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";foot.append(a);}}catch{}
  card.append(foot);root.append(card);
 });
 $("nxGameAutomationCount").textContent=rows.length+" shown / "+GAMES.length+" catalogued";
 $("nxGameAutomationTotal").textContent=String(GAMES.length);
 $("nxGameAutomationNative").textContent=String(GAMES.filter(g=>g[2]==="native").length);
 $("nxGameAutomationRead").textContent=String(GAMES.filter(g=>g[2]==="read").length);
 $("nxGameAutomationSummary").textContent="Only "+GAMES.filter(g=>["native","read","paid","agent","test"].includes(g[2])).length+" projects have a documented agent/read interface or benchmark path in this catalogue. This is not a live connection count. No external agent was registered, no wallet was connected and no transaction was signed.";
}

function addStyles(){
 if(document.getElementById("nxGameAutomationStyles"))return;
 const style=document.createElement("style");style.id="nxGameAutomationStyles";
 style.textContent=".game-agent-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;padding:0 13px 12px}.game-agent-card{min-width:0;border:1px solid var(--line);background:var(--panel2);border-radius:10px;padding:11px}.game-agent-head{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}.game-agent-head strong{font-size:11px;line-height:1.4}.game-agent-status{font-size:8px;border:1px solid var(--line);border-radius:30px;padding:4px 7px;white-space:normal;text-align:center}.game-agent-status.success{color:var(--green);border-color:color-mix(in srgb,var(--green) 35%,var(--line))}.game-agent-status.warn{color:var(--gold);border-color:color-mix(in srgb,var(--gold) 35%,var(--line))}.game-agent-status.danger{color:var(--red);border-color:color-mix(in srgb,var(--red) 35%,var(--line))}.game-agent-card p{line-height:1.5}.game-agent-note{font-size:9px;color:var(--muted);min-height:48px}.game-agent-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-top:8px}.game-agent-foot a{font-size:9px;font-weight:750}";
 document.head.append(style);
}
function init(){addStyles();if(!$("nxGameAutomationCatalog"))return;$("nxGameAutomationSearch")?.addEventListener("input",render);$("nxGameAutomationFilter")?.addEventListener("change",render);render();}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
window.addEventListener("nexus-auth-change",render);
