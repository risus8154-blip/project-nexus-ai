import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const oauthSource = readFileSync("supabase/functions/nexus-game-account-link/index.ts", "utf8");
const eligibilityResearch = readFileSync("supabase/functions/nexus-game-strategy/eligibility-research.ts", "utf8");
const strategySource = readFileSync("supabase/functions/nexus-game-strategy/index.ts", "utf8");
const sourceResearch = readFileSync("supabase/functions/nexus-game-strategy/source-research.ts", "utf8");
const start = html.indexOf("/* Web3 Game Operations Center");
assert.notEqual(start, -1, "Web3 Games Center module exists");
const source = html.slice(start);
const adapterStart = source.indexOf('<script id="nexusSunflowerReadOnlyAdapter">');
const adapterEnd = adapterStart >= 0 ? source.indexOf("</script>", adapterStart) : -1;
const sunflowerAdapter = adapterStart >= 0 && adapterEnd > adapterStart ? source.slice(adapterStart, adapterEnd) : "";

const checks = [
  ["browser-local storage key", /nexus_web3_game_tracker_v1/.test(source)],
  ["reviewed-leads storage is separate", /nexus_web3_game_reviewed_leads_v1/.test(source)],
  ["HTTPS-only URL validation", /u\.protocol==='https:'/.test(source)],
  ["tracker input is capped at 200 games", /games=games\.slice\(0,200\)/.test(source)],
  ["add form prevents accidental navigation", /nxGameAddForm'\)\.addEventListener\('submit',event=>\{\s*event\.preventDefault\(\)/.test(source)],
  ["duplicate official URLs are rejected", /games\.some\(g=>g\.url===url\)/.test(source)],
  ["search and stage filters are wired", /nxGameSearch'\)\.addEventListener\('input',render\)/.test(source) && /nxGameFilter'\)\.addEventListener\('change',render\)/.test(source)],
  ["remove action is wired", /data-remove-game/.test(source) && /games=games\.filter\(g=>g\.id!==remove\.dataset\.removeGame\)/.test(source)],
  ["strategy notes save locally", /data-save-game-plan/.test(source) && /item\.plan=input\.value;save\(\)/.test(source)],
  ["strategy prompt is prepared for user review", /Prepare AI strategy prompt/.test(source) && /Review it and press Send/.test(source)],
  ["strategy prompt does not auto-submit chat", !/chatForm\.requestSubmit\(|chatForm\.submit\(/.test(source)],
  ["official source research button exists", /id="nxStrategyResearch"/.test(html)],
  ["strategy panel defaults to the registered crypto AI-autoplay game", /value="Fractal Arena"/.test(html) && /value="fractal-arena-agent"/.test(html)],
  ["strategy panel excludes the read-only SDK review feature", !/id="nxStrategyCodeReview"/.test(html) && !/reviewLicensedSdk/.test(source)],
  ["strategy panel clearly scopes research to officially permitted AI-autoplay games", /OFFICIAL PERMISSION GATED/.test(html) && /current AI-agent gameplay permission verified/.test(html)],
  ["selected candidate research uses the authenticated NEXUS endpoint", /request\(\{action:\x27research_candidate\x27,game_slug:gameSlug\}\)/.test(source) && /request\(\{action:\x27research_candidates\x27\}\)/.test(source)],
  ["official source research prefills traceable evidence but preserves manual mechanic review", /knowledge\.evidence=data\.evidence/.test(source) && /Mechanics abhi manually verify karke add karo/.test(source)],
  ["official source excerpts render as text rather than executable HTML", /node\(\x27pre\x27,source\.excerpt/.test(source)],
  ["cloud sync requires an authenticated user session", /NEXUS_AUTH\.getValidSession\(\)/.test(source) && /session\?\.user\?\.id/.test(source)],
  ["cloud deletion is explicitly scoped to the authenticated user", /new URLSearchParams\(\{user_id:\x27eq\.\x27\+session\.user\.id,official_url:\x27eq\.\x27\+url\}\)/.test(source)],
  ["game cover URLs are HTTPS-only", /function safeImageUrl\(value\)\{return safeUrl\(/.test(source)],
  ["official page cover lookup uses free Microlink metadata", /https:\/\/api\.microlink\.io\//.test(source) && /data\.image/.test(source)],
  ["automatic cover lookup has a local daily request cap", /COVER_LOOKUP_DAILY_LIMIT=8/.test(source)],
  ["game cards render matching cover images with safe loading", /g\.name\+' game cover'/.test(source) && /image\.loading='lazy'/.test(source) && /image\.referrerPolicy='no-referrer'/.test(source)],
  ["broken cover images fall back without breaking game cards", /Cover image unavailable/.test(source)],
  ["users can manually save a game-specific cover URL", /data-save-game-cover/.test(source) && /item\.imageUrl=imageUrl/.test(source)],
  ["cover image URL is included in authenticated cloud sync", /cover_image_url:safeImageUrl\(g\.imageUrl\)/.test(source) && /cover_image_url,tracking_status/.test(source)],
  ["cover metadata request has a hard timeout", /AbortSignal\.timeout\(15000\)/.test(source)],
  ["official game covers are saved into the existing local tracker", /current\.imageUrl=imageUrl/.test(source) && /save\(\);render\(\)/.test(source)],
  ["cover image lookup sends no account credentials", /credentials:'omit'/.test(source)],
  ["discovery uses authenticated NEXUS fetch", /NEXUS_AUTH\.fetch\(DISCOVERY_ENDPOINT/.test(source)],
  ["Sunflower Land adapter uses the fixed official HTTPS API host", /https:\/\/api\.sunflower-land\.com/.test(source)],
  ["Sunflower Land adapter sends GET only and rejects redirects", /method: 'GET'/.test(source) && /redirect: 'error'/.test(source)],
  ["Sunflower Land API key is never persisted or sent to NEXUS services", !/localStorage|sessionStorage|indexedDB|NEXUS_AUTH|NEXUS_DB|nexus-ai-engine/i.test(sunflowerAdapter)],
  ["Sunflower Land API key field is password-type and key is memory-only", /id="nxSflApiKey" type="password"/.test(html) && /memoryApiKey/.test(source)],
  ["Sunflower Land connector handles 429 with manual backoff", /THROTTLE_BACKOFF_MS = 10000/.test(source) && /No automatic retry was made/.test(source)],
  ["Sunflower Land connector clears key on disconnect and pagehide", /clearConnection/.test(source) && /pagehide/.test(source)],
  ["cloud monitor task counter is derived from the user's own active read-only tasks", /agentTasks\.filter\(t=>t\.enabled&&\['queued','leased'\]\.includes\(t\.status\)\)\.length/.test(source)],
  ["cloud monitor UI explicitly describes read-only behavior", /Cloud game monitor · 5-minute scheduler/.test(html) && /do not create accounts or perform gameplay/.test(html)],
  ["monitor creation requires an authenticated NEXUS user", /async function startGameAgentMonitor/.test(source) && /NEXUS_AUTH\.getValidSession\(\)/.test(source) && /user_id:userId/.test(source)],
  ["monitor creation only inserts the read_status action", /game_slug:'splinterlands-readonly',[\s\S]{0,120}action:'read_status'/.test(source)],
  ["monitor username is validated before insertion", /\^\[a-z0-9\]\[a-z0-9\.\-\]\{2,15\}\$/.test(source)],
  ["monitor status reads are scoped to the signed-in user", /NEXUS_DB\.select\('nexus_game_agent_tasks'[\s\S]{0,300}user_id:'eq\.'\+userId/.test(source)],
  ["monitor pause and resume are limited to read-only tasks", /action:'eq\.read_status'/.test(source) && /status:nextStatus,enabled:nextStatus==='queued'/.test(source)],
  ["one-time setup explicitly explains future automatic restoration", /Read-only public monitors:/.test(html) && /future sign-ins/.test(html)],
  ["monitor preference is saved only after the signed-in user submits setup", /NEXUS_DB\.upsert\('nexus_game_agent_preferences'/.test(source) && /consented_at:new Date\(\)\.toISOString\(\)/.test(source)],
  ["future sign-ins automatically restore an enabled monitor", /window\.addEventListener\('nexus-auth-change'/.test(source) && /if\s*\(\s*localStorage\.getItem\('nexus_auth_session'\)\s*\)\s*\{\s*void\s+loadGameAgentTasks\(\);/.test(source) && /if\(preference\?\.enabled===true\)/.test(source)],
  ["automatic restoration only creates read-only monitoring tasks", /createGameAgentTask\(userId,username\)/.test(source) && /action:'read_status'/.test(source)],
  ["pause disables the saved auto-monitor preference", /enabled:false,updated_at:new Date\(\)\.toISOString\(\)/.test(source)],
  ["monitor preferences are queried by the signed-in owner", /nexus_game_agent_preferences'[\s\S]{0,220}user_id:'eq.'\+userId/.test(source)],
  ["monitor UI does not collect passwords, keys or wallet signing material", !/nxGameAgent.*(password|private.?key|seed phrase)/i.test(html)],

  ["discovery leads display publication freshness labels", source.includes('function leadFreshness(item)') && /Published today/.test(source)],
  ["discovery includes a persistent official-source intake queue counter", html.includes('id="nxGameIntakeCount"') && source.includes("discoveryIntakeCount=Math.max(0,Number(data.candidate_intake_count)||0)")],
  ["each discovery lead displays its non-authorizing intake state", source.includes("candidate_intake_status") && source.includes("Queued for official publisher Terms, API, rewards and signup/login verification") && source.includes("A queue entry is not permission to register or play")],
  ["discovery status reports persistent candidate intake", source.includes("in official-source queue") && source.includes("data.candidate_intake_count")],
  ["game discovery is restricted to crypto/Web3 AI-autoplay candidates", /Crypto\/Web3 AI-autoplay game discovery/.test(html) && /Non-crypto games and ordinary crypto news are excluded/.test(html) && /Official Terms\/API permission must still be verified/.test(html)],

  ["old discovery leads are clearly marked for official re-verification", /Older lead · /.test(source) && /re-check official status/.test(source)],
  ["unknown, invalid and future publication dates fail to a warning label", /Publication date unknown/.test(source) && /Publication date invalid/.test(source) && /Publication date is in the future/.test(source)],
  ["cached discovery responses are not misreported as zero healthy sources", source.includes('data.cached===true') && /Cached results · /.test(source)],
  ["discovery status reports newly stored leads", /new leads stored/.test(source) && source.includes('data.items_upserted')],
  ["automatic monitor creation uses a stable per-user and per-username idempotency key", source.includes("const idempotencyKey='spl-monitor-'+userId+'-'+username")],
  ["parallel monitor setup retries ignore duplicate task inserts", /resolution=ignore-duplicates,return=representation/.test(source)],
  ["multi-game monitor button requires a signed-in owner", /id="nxGameAgentPublicStart"/.test(html) && /async function startPublicGameMonitors/.test(source) && /NEXUS_AUTH\.getValidSession\(\)/.test(source)],
  ["multi-game monitors require an active unexpired read-only registry row and matching adapter version", /automation_status:\x27eq\.read_only\x27/.test(source) && /game\.active===true&&game\.automation_status===\x27read_only\x27/.test(source) && /publicGameAdapterVersions\[game\.game_slug\]===game\.adapter_version/.test(source) && /Date\.parse\(game\.evidence_expires_at\)>Date\.now\(\)/.test(source)],
  ["multi-game task creation is limited to the read_status action and owner-scoped idempotency", /public-monitor-\x27\+userId\+\x27-\x27\+game\.game_slug/.test(source) && /game_slug:game\.game_slug,action:\x27read_status\x27/.test(source) && /user_id:userId/.test(source)],
  ["multi-game monitor controls do not request game credentials or wallet access", /Enable available public game monitors/.test(html) && !/nxGameAgentPublicStart[\s\S]{0,600}(password|private.?key|seed phrase)/i.test(html)],
  ["completed, failed and cancelled monitors can be safely re-queued on future sign-in", source.includes("['completed','failed','cancelled'].includes(t.status)") && source.includes("attempts:0,next_run_at:new Date().toISOString(),last_error:''")],
  ["wallet connect is only a user-click handoff", /nxGameWalletConnect'\)\.addEventListener\('click',connectWallet\)/.test(source)],
  ["Fractal Arena free-play button is a separate explicit user opt-in", /id="nxFractalArenaFreeAutoplay"/.test(html) && /free daily Fosse autoplay/i.test(html)],
  ["Fractal Arena free-play requires a signed-in owner", /async function startFractalArenaFreeAutoplay/.test(source) && /NEXUS_AUTH\.getValidSession\(\)/.test(source) && /user_id:userId/.test(source)],
  ["Fractal Arena free-play requires the current official adapter permission and unexpired evidence", /game\.adapter_version!==\x27fractal-arena-agent-actions-v2\x27/.test(source) && /game\.permitted_actions\.includes\(\x27gameplay\x27\)/.test(source) && /Date\.parse\(game\.evidence_expires_at\)<=Date\.now\(\)/.test(source)],
  ["Fractal Arena free-play requires a completed registration and private balance snapshot", /registration\.status!==\x27completed\x27/.test(source) && /credential_stored!==true/.test(source) && /account_status_read_only/.test(source)],
  ["Fractal Arena task is explicitly approved and capped at five free fights per UTC day", /action:\x27gameplay\x27/.test(source) && /user_approved:true/.test(source) && /max_fights_per_utc_day:5/.test(source) && /is_free:true/.test(source) && /max_attempts:1/.test(source)],
  ["Fractal Arena autoplay uses an owner-scoped stable idempotency key", /fractal-free-fosse-daily-\x27\+userId/.test(source) && /user_id:userId/.test(source)],
  ["gameplay tasks are included in the private monitor list and have separate pause controls", /\[\x27read_status\x27,\x27account_registration\x27,\x27gameplay\x27\]/.test(source) && /action:\x27eq\.\x27\+selectedTask\.action/.test(source) && /Pause autoplay/.test(source) && /Resume autoplay/.test(source)],
  ["Fractal Arena registration retry is limited to the prior known wrong-host 404", /existing\.last_error!==\x27Fractal Arena registration returned HTTP 404\.\x27/.test(source) && /fractal-register-v2-\x27\+userId/.test(source)],
  ["free-only autoplay UI excludes paid matches, wallet actions and withdrawal", /never supplies a stake tier/.test(html) && /wallet actions are excluded/.test(html) && /Paid matches, wallet actions, purchases, claims and withdrawals stay disabled/.test(html)],
];


checks.push(
  ["crypto/Web3 autoplay candidate research button and selected-candidate action are wired", html.includes('id="nxStrategyResearchAll"') && html.includes("request({action:'research_candidates'})") && html.includes("request({action:'research_candidate',game_slug:gameSlug})")],
  ["candidate research never grants gameplay or creates accounts", strategySource.includes("researchAutoplayCandidates") && strategySource.includes("ai_autoplay_candidate === true") && strategySource.includes("It does not create accounts")],
  ["research API returns provider-specific signup adapter and OAuth client readiness", strategySource.includes("registration_adapter_status: report.registration_adapter_status") && strategySource.includes("oauth_client_status: report.oauth_client_status")],
  ["Games Center renders provider-specific signup and OAuth readiness", html.includes("Installed adapter:") && html.includes("Client status:")],
  ["formal Terms are not inferred from an agent guide", strategySource.includes("previousEvidence.official_terms_verified === false") && strategySource.includes("const formalTermsUrl")],
  ["only formal Terms prohibition can revoke gameplay permission", strategySource.includes("assessment.prohibition_confirmed_in_terms === true")],
  ["active gameplay research remains restricted to current permitted registry entries", strategySource.includes('.contains("permitted_actions", ["gameplay"])') && strategySource.includes('.eq("automation_status", "permitted")') && strategySource.includes("evidence_expires_at")],
  ["reward triage is sentence scoped and reports payout/withdrawability separately", eligibilityResearch.includes("rewardEvidence.some(sentence => NO_PAYOUT.test(sentence))") && eligibilityResearch.includes("reward_withdrawability: rewardWithdrawability")],
  ["publisher free-Fosse payout conflict is explicitly detected and surfaced", eligibilityResearch.includes("free_fosse_reward_source_conflict") && html.includes("REWARD SOURCE CONFLICT") && html.includes("official_agent_skill")],
  ["unrelated no-human-loop wording cannot be classified as bot prohibition", eligibilityResearch.includes("AUTOMATION_TERM.test(sentence)") && eligibilityResearch.includes("PROHIBITION.test(sentence)")],
  ["Fractal API OpenAPI alternate host is explicit allowlist-only", strategySource.includes("official_source_domains") && strategySource.includes("isApprovedOfficialSourceUrl(urlValue, officialDomain, additionalDomains, additionalPathRules)")],
  ["publisher GitHub docs are allowed only on exact owner/repository paths", sourceResearch.includes("additionalPathRules") && sourceResearch.includes("url.pathname.startsWith(allowedPath + \"/\")")],
  ["publisher Markdown skills and bounded OpenAPI media types are supported", sourceResearch.includes("isSupportedOfficialSourceContentType") && sourceResearch.includes("markdown|x-markdown") && sourceResearch.includes("application/octet-stream") && strategySource.includes("MAX_SOURCE_BYTES = 1024 * 1024") && strategySource.includes("isLikelyTextDocument(raw)")],
  ["raw publisher Markdown sources remain exact-repository scoped", readFileSync("supabase/changes/nexus-game-source-endpoint-fixes.sql","utf8").includes("raw.githubusercontent.com/Arthefacte/fractal-arena-skill") && readFileSync("supabase/changes/nexus-game-source-endpoint-fixes.sql","utf8").includes("raw.githubusercontent.com/projectcpu/project-cpu-mcp") && readFileSync("supabase/changes/nexus-game-source-endpoint-fixes.sql","utf8").includes("raw.githubusercontent.com/lucille-protocol/lucille-mcp-server")],
  ["Agent Skill Markdown and OpenAPI octet-stream are allowed only by source-kind/path", sourceResearch.includes("isSupportedOfficialSourceContentType") && sourceResearch.includes("markdown|x-markdown") && sourceResearch.includes("kind === \"official_api\"") && strategySource.includes("MAX_SOURCE_BYTES = 1024 * 1024")],
  ["Fractal, Project CPU and Lucille use publisher-owned raw Markdown paths", readFileSync("supabase/changes/nexus-game-source-endpoint-fixes.sql","utf8").includes("raw.githubusercontent.com/Arthefacte/fractal-arena-skill") && readFileSync("supabase/changes/nexus-game-source-endpoint-fixes.sql","utf8").includes("raw.githubusercontent.com/projectcpu/project-cpu-mcp") && readFileSync("supabase/changes/nexus-game-source-endpoint-fixes.sql","utf8").includes("raw.githubusercontent.com/lucille-protocol/lucille-mcp-server")],
  ["Project CPU and Lucille are seeded as research-only candidates with no Terms placeholders", readFileSync("supabase/changes/nexus-game-autoplay-research-candidates.sql","utf8").includes("'project-cpu'") && readFileSync("supabase/changes/nexus-game-autoplay-research-candidates.sql","utf8").includes("'lucille-protocol'") && readFileSync("supabase/changes/nexus-game-autoplay-research-candidates.sql","utf8").includes("alter column official_terms_url drop not null")],
  ["Project CPU and Lucille candidates receive no gameplay or OAuth auto-enable", readFileSync("supabase/changes/nexus-game-autoplay-research-candidates.sql","utf8").includes("'paybox_browser_authorization_requires_user_action_no_nexus_adapter'") && readFileSync("supabase/changes/nexus-game-autoplay-research-candidates.sql","utf8").includes("'manual_link_code_from_app_or_farcaster_required_no_auto_signup'") && readFileSync("supabase/changes/nexus-game-autoplay-research-candidates.sql","utf8").includes("'unverified', array[]::text[]")],
  ["candidate research Cron targets read-only research_candidates action", html.includes("Research all crypto/Web3 AI-autoplay candidates") && strategySource.includes('body.action === "research_candidates"')],
  ["OAuth account panel exists and connection requires a click", html.includes('id="nxGameAccountOAuthCard"') && html.includes("data-game-oauth-connect") && html.includes("window.location.assign(target.href)")],
  ["OAuth target hostname is checked against publisher allowlist", html.includes("hostMatches(target.hostname,provider.official_domains)")],
  ["OAuth provider discovery is limited to currently permitted AI-autoplay games", oauthSource.includes('registry.automation_status !== "permitted"') && oauthSource.includes('registry.permitted_actions.includes("gameplay")')],
  ["OAuth callback rechecks AI-autoplay permission before token storage", oauthSource.includes("async function handleCallback") && oauthSource.includes('automation_status !== "permitted"')],
  ["OAuth callback binds authorization code to state and PKCE", oauthSource.includes("state_hash") && oauthSource.includes("code_challenge_method") && oauthSource.includes("code_verifier")],
  ["OAuth UI explains manual CAPTCHA OTP KYC and wallet-signature steps", html.includes("NEXUS never silently signs in") && html.includes("OTP, KYC or wallet-signature steps")],
  ["OAuth provider configuration absence is represented honestly", html.includes("No official OAuth provider is configured") && html.includes("official OAuth client and callback configuration")],
  ["Fractal research seed records distinct agent, OpenAPI and reward URLs and leaves gameplay read-only", readFileSync("supabase/changes/nexus-game-autoplay-research-candidates.sql","utf8").includes("'official_terms_verified', false") && readFileSync("supabase/changes/nexus-game-autoplay-research-candidates.sql","utf8").includes("automation_status = 'read_only'") && readFileSync("supabase/changes/nexus-game-autoplay-research-candidates.sql","utf8").includes("permitted_actions = array['read_status']::text[]")]
);
for (const [name, passed] of checks) {
  console.log((passed ? "PASS " : "FAIL ") + name);
  assert.ok(passed, name);
}
console.log(`Passed ${checks.length} static Web3 Games Center UI safety checks. This is source-level verification, not browser E2E or hosted Supabase verification.`);
