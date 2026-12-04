export const NEXUS_INTEGRATIONS = [
  {id:"nextjs",number:1,category:"Website development",name:"Next.js",url:"https://github.com/vercel/next.js",role:"Frontend, dashboard and user interface.",state:"candidate",deployment:"Frontend migration",next:"Evaluate only if NEXUS is ready to move from its current static Cloudflare Assets frontend to a Next.js build."},
  {id:"fastapi",number:2,category:"Website development",name:"FastAPI",url:"https://github.com/fastapi/fastapi",role:"Python backend API and website-server communication.",state:"external",deployment:"Separate Python service",next:"Requires a separately hosted Python API. Keep current authenticated Supabase Edge Functions until a real Python-only workload justifies it."},
  {id:"langgraph",number:3,category:"AI agent frameworks",name:"LangGraph",url:"https://github.com/langchain-ai/langgraph",role:"Agent workflows, planning, state and recovery.",state:"external",deployment:"Python/Node agent runtime",next:"Preferred orchestration candidate for a future long-running agent service; not installed in Cloudflare Workers."},
  {id:"pydantic-ai",number:4,category:"AI agent frameworks",name:"Pydantic AI",url:"https://github.com/pydantic/pydantic-ai",role:"Structured AI agents and typed tool calling.",state:"external",deployment:"Python runtime",next:"Evaluate as a lighter typed-agent alternative when a dedicated Python worker is available."},
  {id:"crewai",number:5,category:"AI agent frameworks",name:"CrewAI",url:"https://github.com/crewAIInc/crewAI",role:"Specialised multi-agent teams.",state:"external",deployment:"Python runtime",next:"Alternative to LangGraph/Pydantic AI; do not run multiple competing agent orchestrators without a measured need."},
  {id:"agno",number:6,category:"AI agent frameworks",name:"Agno",url:"https://github.com/agno-agi/agno",role:"Agent creation, tools and memory.",state:"external",deployment:"Python runtime",next:"Evaluate as another agent framework alternative; not part of the live worker bundle."},
  {id:"elizaos",number:7,category:"AI agent frameworks",name:"ElizaOS",url:"https://github.com/elizaOS/eliza",role:"Web3 and crypto-focused AI agents.",state:"external",deployment:"Node service",next:"Review only for a specific Web3 agent use case and its security model."},
  {id:"temporal",number:8,category:"24/7 task management and failover",name:"Temporal",url:"https://github.com/temporalio/temporal",role:"Durable workflows, retries and recovery.",state:"external",deployment:"Dedicated Temporal service",next:"Strong long-running workflow candidate, but it needs its own service/worker deployment. Current NEXUS uses Supabase Cron plus a PostgreSQL task queue."},
  {id:"hatchet",number:9,category:"24/7 task management and failover",name:"Hatchet",url:"https://github.com/hatchet-dev/hatchet",role:"Background jobs, workers and retries.",state:"external",deployment:"Dedicated Hatchet service",next:"Alternative to Temporal; compare operational cost and worker support before choosing one."},
  {id:"prefect",number:10,category:"24/7 task management and failover",name:"Prefect",url:"https://github.com/PrefectHQ/prefect",role:"Workflow scheduling and monitoring.",state:"external",deployment:"Prefect server/cloud plus workers",next:"Best considered for data/research pipelines; not currently deployed."},
  {id:"n8n",number:11,category:"24/7 task management and failover",name:"n8n",url:"https://github.com/n8n-io/n8n",role:"Automated workflows and app integrations.",state:"external",deployment:"Persistent n8n host",next:"Requires a persistent host and safe credential store; no hosted n8n instance is configured."},
  {id:"apscheduler",number:12,category:"24/7 task management and failover",name:"APScheduler",url:"https://github.com/agronholm/apscheduler",role:"Python scheduled tasks.",state:"deferred",deployment:"Python process",next:"Not a fit for the current Cloudflare Worker runtime; use the existing Supabase Cron schedule unless Python hosting is added."},
  {id:"litellm",number:13,category:"AI model provider backup",name:"LiteLLM",url:"https://github.com/BerriAI/litellm",role:"Multiple AI providers, routing and fallback.",state:"candidate",deployment:"Gateway service",next:"Preferred gateway candidate to assess against NEXUS server-side provider adapters; it is not yet deployed or receiving requests."},
  {id:"portkey",number:14,category:"AI model provider backup",name:"Portkey Gateway",url:"https://github.com/Portkey-AI/gateway",role:"AI routing, fallbacks and gateway management.",state:"external",deployment:"Gateway service",next:"Alternative to LiteLLM; select one gateway after cost, logging and data-retention review."},
  {id:"ollama",number:15,category:"AI model provider backup",name:"Ollama",url:"https://github.com/ollama/ollama",role:"Run supported models on a local machine.",state:"local",deployment:"User-owned local machine",next:"Optional offline/local backup only; it does not provide free always-on cloud inference."},
  {id:"vllm",number:16,category:"AI model provider backup",name:"vLLM",url:"https://github.com/vllm-project/vllm",role:"Self-hosted model inference and serving.",state:"local",deployment:"GPU server",next:"Requires a suitably provisioned GPU host; not available in the current free Cloudflare/Supabase deployment."},
  {id:"playwright",number:17,category:"Game and browser automation",name:"Playwright",url:"https://github.com/microsoft/playwright",role:"Browser automation and supported website testing.",state:"ci",deployment:"GitHub Actions test runner",next:"Already used for browser validation in CI. It is not a live 24×7 gameplay bot and must remain within publisher rules."},
  {id:"puppeteer",number:18,category:"Game and browser automation",name:"Puppeteer",url:"https://github.com/puppeteer/puppeteer",role:"Chromium browser automation.",state:"candidate",deployment:"Node worker/browser host",next:"Alternative to Playwright; avoid adding a second browser automation stack without a concrete compatibility need."},
  {id:"selenium",number:19,category:"Game and browser automation",name:"Selenium",url:"https://github.com/SeleniumHQ/selenium",role:"Browser automation and testing.",state:"external",deployment:"WebDriver/grid infrastructure",next:"Requires browser drivers or a grid; not needed while Playwright CI covers current testing."},
  {id:"browser-use",number:20,category:"Game and browser automation",name:"Browser Use",url:"https://github.com/browser-use/browser-use",role:"AI-assisted browser interactions.",state:"external",deployment:"Python agent plus browser host",next:"Requires a separate Python/browser runtime and strict site permission controls."},
  {id:"browserless",number:21,category:"Game and browser automation",name:"Browserless",url:"https://github.com/browserless/browserless",role:"Remote browser infrastructure.",state:"external",deployment:"Persistent browser service",next:"Remote browser service is not configured; free always-on availability is not assumed."},
  {id:"nats",number:22,category:"Task queue and messaging",name:"NATS",url:"https://github.com/nats-io/nats-server",role:"Messaging and distributed worker communication.",state:"external",deployment:"Persistent message broker",next:"Not needed for current task volume; PostgreSQL queue is already present. Reassess only when independent workers require a broker."},
  {id:"rabbitmq",number:23,category:"Task queue and messaging",name:"RabbitMQ",url:"https://github.com/rabbitmq/rabbitmq-server",role:"Background task queues and message delivery.",state:"external",deployment:"Persistent broker cluster",next:"Alternative to NATS; do not deploy both without separate workloads."},
  {id:"redis",number:24,category:"Task queue and messaging",name:"Redis",url:"https://github.com/redis/redis",role:"Queue, cache, locks and temporary data.",state:"external",deployment:"Persistent cache/queue service",next:"No Redis endpoint is configured; PostgreSQL remains the current durable state store."},
  {id:"valkey",number:25,category:"Task queue and messaging",name:"Valkey",url:"https://github.com/valkey-io/valkey",role:"Redis-compatible cache and data store.",state:"external",deployment:"Persistent cache/queue service",next:"Open alternative to assess if a Redis-compatible cache becomes necessary; not currently connected."},
  {id:"supabase",number:26,category:"Database and AI memory",name:"Supabase",url:"https://github.com/supabase/supabase",role:"Database, authentication, Edge Functions and Realtime.",state:"connected",deployment:"Production Supabase project",next:"Connected to NEXUS Auth, Postgres, Edge Functions and scheduled jobs. Existing project remains the primary backend."},
  {id:"postgresql",number:27,category:"Database and AI memory",name:"PostgreSQL",url:"https://github.com/postgres/postgres",role:"Main permanent relational database.",state:"connected",deployment:"Supabase-managed PostgreSQL",next:"Connected as the primary data store, including user data, task queue, policies and scheduled-task state."},
  {id:"sqlite",number:28,category:"Database and AI memory",name:"SQLite",url:"https://github.com/sqlite/sqlite",role:"Local storage and temporary offline buffer.",state:"deferred",deployment:"Local/offline application storage",next:"Not needed for the current browser plus cloud database architecture; browser-local storage is already used for small preferences."},
  {id:"qdrant",number:29,category:"Database and AI memory",name:"Qdrant",url:"https://github.com/qdrant/qdrant",role:"Vector database and semantic AI memory search.",state:"external",deployment:"Qdrant service/cloud",next:"Not configured. Add only after measuring a real semantic-memory workload and confirming a free/affordable host."},
  {id:"goat",number:30,category:"Blockchain and Web3",name:"GOAT SDK",url:"https://github.com/goat-sdk/goat",role:"Connect agents to blockchain tools.",state:"candidate",deployment:"Game/action-specific SDK integration",next:"Review only for documented, permitted, read-only use first; never grant blanket transaction authority."},
  {id:"viem",number:31,category:"Blockchain and Web3",name:"viem",url:"https://github.com/wevm/viem",role:"Ethereum RPC and smart contract interactions.",state:"connected",deployment:"Supabase Edge Function · read-only Web3 gateway",next:"Connected in production through the NEXUS Web3 Read-only Gateway. Ethereum and Polygon chain IDs and latest blocks are verified live; balance reads are authenticated and read-only."},
  {id:"ethers",number:32,category:"Blockchain and Web3",name:"ethers.js",url:"https://github.com/ethers-io/ethers.js",role:"Wallets, blockchain queries and smart contract clients.",state:"connected",deployment:"Supabase Edge Function · read-only Web3 gateway",next:"Connected alongside viem for independent Ethereum and Polygon RPC verification. Private keys, signers and transaction submission are not enabled."},
  {id:"foundry",number:33,category:"Blockchain and Web3",name:"Foundry",url:"https://github.com/foundry-rs/foundry",role:"Smart contract development, simulation and testing.",state:"candidate",deployment:"Developer/test toolchain",next:"Development/test tooling only; it is not a production transaction runner."},
  {id:"mcp",number:34,category:"Blockchain and Web3",name:"Model Context Protocol (MCP)",url:"https://github.com/modelcontextprotocol",role:"Standard connection between AI agents and tools.",state:"connected",deployment:"Supabase Edge Function · read-only MCP server",next:"NEXUS MCP server is deployed for public integration-skill discovery and runtime capability metadata. It exposes read-only catalogue tools only; no user data or privileged actions."},
  {id:"prometheus",number:35,category:"Monitoring and error tracking",name:"Prometheus",url:"https://github.com/prometheus/prometheus",role:"Worker health, metrics and performance monitoring.",state:"external",deployment:"Metrics server",next:"No Prometheus scrape endpoint or server is provisioned; current health checks use Cloudflare, Supabase and CI signals."},
  {id:"grafana",number:36,category:"Monitoring and error tracking",name:"Grafana",url:"https://github.com/grafana/grafana",role:"Monitoring dashboard and alerts.",state:"external",deployment:"Grafana service",next:"Requires a metrics source and persistent dashboard service; not currently connected."},
  {id:"otel",number:37,category:"Monitoring and error tracking",name:"OpenTelemetry Collector",url:"https://github.com/open-telemetry/opentelemetry-collector",role:"Collect logs, metrics and traces.",state:"external",deployment:"Collector service/exporters",next:"Requires a collector/export target; avoid sending sensitive prompts, tokens or account data to telemetry."},
  {id:"sentry",number:38,category:"Monitoring and error tracking",name:"Sentry",url:"https://github.com/getsentry/sentry",role:"Software errors and crash tracking.",state:"external",deployment:"Sentry service or self-hosted stack",next:"Not configured. Add only after privacy, retention and cost review."},
  {id:"docker",number:39,category:"Deployment and security",name:"Docker",url:"https://github.com/docker",role:"Isolated containers for agents and workers.",state:"external",deployment:"Container host",next:"The supplied URL is Docker's GitHub organisation. Current Cloudflare Workers/Supabase services are not deployed as user-managed Docker containers."},
  {id:"openbao",number:40,category:"Deployment and security",name:"OpenBao",url:"https://github.com/openbao/openbao",role:"Secure API key, password and secret management.",state:"external",deployment:"OpenBao server/cluster",next:"No OpenBao service is configured. Existing credentials stay in platform-managed secrets, never in browser code or this catalogue."}
];

export const NEXUS_CURRENT_RUNTIME = Object.freeze([
  "Cloudflare Workers static assets serve the current website.",
  "Supabase Auth, Edge Functions and managed PostgreSQL provide the current backend.",
  "Supabase Cron plus PostgreSQL-backed task tables handle the current scheduled queue; PGMQ is enabled with a dedicated integration queue and verified send/read/delete smoke test.",
  "pgvector is enabled in the Supabase Postgres extensions schema; vector distance operations were tested. It provides a native Qdrant-style alternative, not a Qdrant server.",
  "The NEXUS Web3 Read-only Gateway uses pinned viem and ethers libraries against PublicNode Ethereum and Polygon RPC endpoints; both SDKs reported matching chain IDs and latest blocks.",
  "A read-only NEXUS MCP server exposes vetted integration-skill discovery tools; it does not expose user records or privileged actions.",
  "Playwright runs in GitHub Actions for browser validation; it is not a production gameplay automation service."
]);

export const NEXUS_ARCHITECTURE_GUIDANCE = Object.freeze([
  {layer:"Website",primary:"Keep the current Cloudflare Assets frontend",choice:"Next.js is a future migration option, not an automatic add-on to the existing static site."},
  {layer:"Backend",primary:"Supabase Edge Functions",choice:"Add FastAPI only when a specific Python-only service is required and a separately hosted runtime is available."},
  {layer:"AI agents",primary:"Evaluate one framework first: LangGraph or Pydantic AI",choice:"CrewAI, Agno and ElizaOS are alternatives/specialised runtimes, not a reason to install every framework."},
  {layer:"24/7 workflows",primary:"Keep Supabase Cron + PostgreSQL queue plus PGMQ for durable message delivery",choice:"Choose Temporal or Hatchet only when durable external workers are justified; Prefect/n8n solve different workflow needs."},
  {layer:"Model routing",primary:"Assess LiteLLM first",choice:"Portkey is an alternative gateway; Ollama needs a local machine and vLLM needs GPU infrastructure."},
  {layer:"Browser",primary:"Playwright for CI testing",choice:"Do not enable game interactions unless the publisher explicitly permits the exact mode and action."},
  {layer:"Messaging",primary:"PostgreSQL task queue for current scale",choice:"NATS or RabbitMQ are alternatives; Redis or Valkey are optional caches, not automatic database replacements."},
  {layer:"Database and memory",primary:"Supabase-managed PostgreSQL",choice:"pgvector is enabled in Supabase PostgreSQL; Qdrant remains a separate, not-yet-deployed server option."},
  {layer:"Web3",primary:"Use the live viem/ethers read-only gateway by default",choice:"GOAT, viem and ethers require per-tool scopes and approval; Foundry is for contract development/testing."},
  {layer:"Observability and security",primary:"Platform logs, CI checks and managed secrets",choice:"Prometheus/Grafana/OTel/Sentry and Docker/OpenBao require external service operations and cost/security review."}
]);

export function integrationStats(items=NEXUS_INTEGRATIONS) {
  const states=Object.fromEntries(["connected","ci","candidate","external","local","deferred"].map(state=>[state,0]));
  for(const item of items) states[item.state]=(states[item.state]||0)+1;
  return {total:items.length,...states};
}

export function filterIntegrations({query="",category="all",state="all"}={}) {
  const q=String(query).trim().toLowerCase();
  return NEXUS_INTEGRATIONS.filter(item=>
    (category==="all"||item.category===category) &&
    (state==="all"||item.state===state) &&
    (!q||[item.name,item.category,item.role,item.next,item.deployment].some(value=>String(value).toLowerCase().includes(q)))
  );
}

export function validateIntegrationCatalog(items=NEXUS_INTEGRATIONS) {
  const errors=[];
  const ids=new Set(),numbers=new Set();
  for(const item of items) {
    if(!item.id||ids.has(item.id)) errors.push("missing or duplicate integration id");
    ids.add(item.id);
    if(!Number.isInteger(item.number)||numbers.has(item.number)) errors.push("missing or duplicate repository number");
    numbers.add(item.number);
    if(!item.name||!item.category||!item.role||!item.next) errors.push("integration metadata is incomplete");
    try {
      const url=new URL(item.url);
      if(url.protocol!=="https:"||url.hostname!=="github.com") errors.push("repository URL is not an HTTPS GitHub URL: "+item.id);
    } catch { errors.push("invalid repository URL: "+item.id); }
    if(!["connected","ci","candidate","external","local","deferred"].includes(item.state)) errors.push("unknown integration state: "+item.id);
  }
  if(items.length!==40) errors.push("expected exactly 40 repositories");
  if(new Set(items.map(item=>item.category)).size!==10) errors.push("expected exactly 10 categories");
  return errors;
}

const stateLabels={
  connected:"Connected to NEXUS",
  ci:"CI testing only",
  candidate:"Candidate · not connected",
  external:"Needs separate server",
  local:"Local/GPU host only",
  deferred:"Deferred · not required now"
};

function makeElement(tag,text,className) {
  const element=document.createElement(tag);
  if(text!==undefined) element.textContent=text;
  if(className) element.className=className;
  return element;
}

export function mountIntegrationHub(root=globalThis.document?.getElementById("nxIntegrationResults")) {
  if(!root||!globalThis.document) return false;
  const search=document.getElementById("nxIntegrationSearch");
  const categorySelect=document.getElementById("nxIntegrationCategory");
  const stateSelect=document.getElementById("nxIntegrationState");
  const summary=document.getElementById("nxIntegrationSummary");
  const count=document.getElementById("nxIntegrationCount");
  if(!search||!categorySelect||!stateSelect||!summary||!count) return false;
  const totals=integrationStats();
  const connectedNode=document.getElementById("nxIntegrationConnected");
  const ciNode=document.getElementById("nxIntegrationCi");
  const pendingNode=document.getElementById("nxIntegrationPending");
  const groupsNode=document.getElementById("nxIntegrationGroups");
  if(connectedNode) connectedNode.textContent=String(totals.connected);
  if(ciNode) ciNode.textContent=String(totals.ci);
  if(pendingNode) pendingNode.textContent=String(totals.candidate+totals.external+totals.local+totals.deferred);
  if(groupsNode) groupsNode.textContent=String(new Set(NEXUS_INTEGRATIONS.map(item=>item.category)).size);
  const guidanceRoot=document.getElementById("nxIntegrationGuidance");
  if(guidanceRoot) {
    guidanceRoot.replaceChildren();
    for(const guide of NEXUS_ARCHITECTURE_GUIDANCE) {
      const card=makeElement("div");
      card.append(makeElement("b",guide.layer));
      card.append(makeElement("span",guide.primary+". "+guide.choice));
      guidanceRoot.append(card);
    }
  }

  const categories=[...new Set(NEXUS_INTEGRATIONS.map(item=>item.category))];
  categorySelect.replaceChildren(makeElement("option","All categories"));
  categorySelect.firstElementChild.value="all";
  for(const category of categories) {
    const option=makeElement("option",category);
    option.value=category;
    categorySelect.append(option);
  }

  function render() {
    const filtered=filterIntegrations({query:search.value,category:categorySelect.value,state:stateSelect.value});
    const stats=integrationStats(filtered);
    count.textContent=filtered.length+" of "+NEXUS_INTEGRATIONS.length+" repositories";
    summary.textContent=stats.connected+" connected · "+stats.ci+" CI only · "+(stats.candidate+stats.external+stats.local+stats.deferred)+" not connected";
    root.replaceChildren();
    if(!filtered.length) {
      root.append(makeElement("div","No repositories match the current search.","integration-empty"));
      return;
    }
    for(const item of filtered) {
      const card=makeElement("article",undefined,"integration-card");
      const top=makeElement("div",undefined,"integration-card-top");
      top.append(makeElement("span",String(item.number).padStart(2,"0"),"integration-number"));
      top.append(makeElement("span",stateLabels[item.state],"integration-state state-"+item.state));
      card.append(top);
      card.append(makeElement("div",item.category,"integration-category"));
      card.append(makeElement("h3",item.name));
      card.append(makeElement("p",item.role,"integration-role"));
      card.append(makeElement("div","Deployment: "+item.deployment,"integration-deployment"));
      card.append(makeElement("p",item.next,"integration-next"));
      const link=makeElement("a","Open upstream GitHub repository ↗","integration-link");
      link.href=item.url;
      link.target="_blank";
      link.rel="noopener noreferrer";
      link.referrerPolicy="no-referrer";
      card.append(link);
      root.append(card);
    }
  }

  search.addEventListener("input",render);
  categorySelect.addEventListener("change",render);
  stateSelect.addEventListener("change",render);
  render();
  return true;
}

if(typeof document!=="undefined") {
  const boot=()=>mountIntegrationHub();
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",boot,{once:true});
  else boot();
}
