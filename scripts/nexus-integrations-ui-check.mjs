import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html=readFileSync("index.html","utf8");
const moduleSource=readFileSync("scripts/nexus-integrations-hub.mjs","utf8");
const assetsIgnore=readFileSync(".assetsignore","utf8");
const checks=[
  ["Integrations Hub navigation button",/<button data-page="integrations">/.test(html)],
  ["Integrations Hub page section",/<section class="page" id="page-integrations">/.test(html)],
  ["Upstream catalogue module is loaded as a same-origin module",/<script type="module" src="\/scripts\/nexus-integrations-hub\.mjs"><\/script>/.test(html)],
  ["Cloudflare asset ignore rules publish the hub module",assetsIgnore.includes("!/scripts/")&&assetsIgnore.includes("!scripts/nexus-integrations-hub.mjs")],
  ["Repository search input exists",/id="nxIntegrationSearch"/.test(html)],
  ["Category and status filters exist",/id="nxIntegrationCategory"/.test(html)&&/id="nxIntegrationState"/.test(html)],
  ["Repository cards are rendered into the hub",/id="nxIntegrationResults"/.test(html)&&/root\.append\(card\)/.test(moduleSource)],
  ["External repository links use a new tab and noreferrer",/link\.target="_blank"/.test(moduleSource)&&/link\.rel="noopener noreferrer"/.test(moduleSource)],
  ["Repository names and metadata are rendered with textContent",/element\.textContent=text/.test(moduleSource)],
  ["No token handling, external fetch or auto-install code exists in catalogue",!/service_role|api[_-]?key\s*[:=]|fetch\(|npm install|docker run/i.test(moduleSource)]
];
for(const [name,passed] of checks){console.log((passed?"PASS ":"FAIL ")+name);assert.ok(passed,name);}
console.log("Passed "+checks.length+" NEXUS Integrations Hub source checks.");
