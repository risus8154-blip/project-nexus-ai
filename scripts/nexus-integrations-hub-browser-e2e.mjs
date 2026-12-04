import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const require=createRequire(import.meta.url);
const playwrightPath=process.env.PLAYWRIGHT_CORE_PATH||"playwright-core";
const {chromium}=require(playwrightPath);
const html=await readFile(new URL("../index.html",import.meta.url));
const moduleSource=await readFile(new URL("./nexus-integrations-hub.mjs",import.meta.url));
function chromeExecutable(){
  if(process.env.CHROME_PATH)return process.env.CHROME_PATH;
  for(const name of ["google-chrome","google-chrome-stable","chromium","chromium-browser"]){
    const result=spawnSync("which",[name],{encoding:"utf8"});
    if(result.status===0&&result.stdout.trim())return result.stdout.trim();
  }
  throw new Error("No Chromium executable found.");
}
const server=createServer((request,response)=>{
  if(request.url==="/"||request.url==="/index.html"){
    response.writeHead(200,{"content-type":"text/html; charset=utf-8","cache-control":"no-store"});
    response.end(html);return;
  }
  if(request.url==="/scripts/nexus-integrations-hub.mjs"){
    response.writeHead(200,{"content-type":"text/javascript; charset=utf-8","cache-control":"no-store"});
    response.end(moduleSource);return;
  }
  response.writeHead(404,{"content-type":"text/plain"});response.end("Not found");
});
await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(0,"127.0.0.1",resolve);});
let browser;
try{
  browser=await chromium.launch({headless:true,executablePath:chromeExecutable(),args:["--no-sandbox","--disable-dev-shm-usage"]});
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  const errors=[];
  page.on("pageerror",error=>{errors.push(error.message);console.error("PAGE ERROR:",error.message);});
  const address=server.address();
  await page.goto("http://127.0.0.1:"+address.port+"/",{waitUntil:"domcontentloaded"});
  await page.waitForFunction(() =>
    document.getElementById("accountSession")?.textContent === "Signed out"
  ,{timeout:10000}).catch(async error=>{
    console.error("AUTH INIT DIAGNOSTIC:",JSON.stringify({accountSession:await page.locator("#accountSession").textContent().catch(()=>null),loginOverlay:await page.locator("#nexus-login").evaluate(el=>({display:getComputedStyle(el).display,text:el.innerText.slice(0,200)})).catch(()=>null),pageErrors:errors}));
    throw error;
  });
  await page.evaluate(() => {
    localStorage.clear();
    sessionStorage.clear();
    // The catalogue is public/static; hide the account gate only in this isolated UI test.
    document.getElementById("nexus-login").style.display = "none";
  });
  await page.locator('#nav button[data-page="integrations"]').click();
  await page.locator("#page-integrations.active").waitFor();
  await page.waitForFunction(()=>document.querySelectorAll("#nxIntegrationResults .integration-card").length===40,{timeout:10000});
  assert.equal(await page.locator("#nxIntegrationResults .integration-card").count(),40);
  assert.equal(await page.locator("#nxIntegrationConnected").innerText(),"5");
  assert.equal(await page.locator("#nxIntegrationCi").innerText(),"1");
  assert.equal(await page.locator("#nxIntegrationPending").innerText(),"34");
  console.log("PASS 40 repository cards and connected/CI/pending totals render");

  await page.locator("#nxIntegrationSearch").fill("LangGraph");
  await page.waitForFunction(()=>Array.from(document.querySelectorAll("#nxIntegrationResults h3")).some(node=>node.textContent==="LangGraph"));
  assert.ok(await page.locator("#nxIntegrationResults h3").filter({hasText:"LangGraph"}).count()>=1);
  assert.ok(await page.locator("#nxIntegrationResults .integration-card").count()<40);
  console.log("PASS repository search filters the live cards");

  await page.locator("#nxIntegrationSearch").fill("");
  await page.locator("#nxIntegrationCategory").selectOption({label:"Blockchain and Web3"});
  assert.equal(await page.locator("#nxIntegrationResults .integration-card").count(),5);
  console.log("PASS category filter returns the five Web3 repositories");

  await page.locator("#nxIntegrationCategory").selectOption("all");
  await page.locator("#nxIntegrationState").selectOption("connected");
  assert.equal(await page.locator("#nxIntegrationResults .integration-card").count(),5);
  const activeNames=await page.locator("#nxIntegrationResults h3").allTextContents();
  assert.deepEqual(activeNames.sort(),["Model Context Protocol (MCP)","PostgreSQL","Supabase","ethers.js","viem"]);
  console.log("PASS status filter displays only verified connected integrations");

  await page.locator("#nxIntegrationState").selectOption("all");
  assert.equal(await page.locator("#nxIntegrationGuidance > div").count(),10);
  const links=await page.locator("#nxIntegrationResults a.integration-link").evaluateAll(anchors=>anchors.map(a=>({href:a.href,target:a.target,rel:a.rel})));
  assert.equal(links.length,40);
  assert.ok(links.every(link=>link.href.startsWith("https://github.com/")&&link.target==="_blank"&&link.rel.includes("noopener")));
  assert.deepEqual(errors,[]);
  console.log("PASS 10 architecture layers, 40 safe upstream links and no browser exceptions");
} finally {
  if(browser)await browser.close();
  await new Promise(resolve=>server.close(resolve));
}
