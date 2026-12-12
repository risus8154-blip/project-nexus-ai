const tg = window.Telegram?.WebApp;
const byId = (id) => document.getElementById(id);
const gate = byId("gate");
const profileGate = byId("profileGate");
const adConsentGate = byId("adConsentGate");
const enableAdsButton = byId("enableAdsButton");
const continueWithoutAdsButton = byId("continueWithoutAdsButton");
const profileForm = byId("profileForm");
const game = byId("game");
const humanCheck = byId("humanCheck");
const startButton = byId("startButton");
const saveProfileButton = byId("saveProfileButton");
const applyReferralButton = byId("applyReferralButton");
const mineButton = byId("tapButton");
const gateNotice = byId("gateNotice");
const profileNotice = byId("profileNotice");
const referralApplyNotice = byId("referralApplyNotice");
const gameNotice = byId("gameNotice");
const miningTimer = byId("miningTimer");
const challengePrompt = byId("challengePrompt");
const challengeChoices = byId("challengeChoices");
const challengeNotice = byId("challengeNotice");
const retryChallengeButton = byId("retryChallengeButton");

const MONETAG_ZONE_ID = "12478231";
const MONETAG_PRODUCTION_HOST = "novara-telegram-mini-game.risus8154.workers.dev";
let monetagSetupPromise = null;

let sessionToken = "";
let busy = false;
let currentChallenge = null;
let turnstileWidgetId = null;
let turnstileScriptPromise = null;
let nextMiningAtMs = null;
let miningAvailable = false;
let latestStats = null;
let countdownTimer = null;
let refreshAfterCountdown = false;

function notice(node, message, type = "") {
  node.textContent = message;
  node.className = "notice" + (type ? " " + type : "");
}
function showGate(message, type = "") {
  gate.hidden = false;
  profileGate.hidden = true;
  adConsentGate.hidden = true;
  game.hidden = true;
  humanCheck.hidden = true;
  notice(gateNotice, message, type);
}
function showProfileGate(message = "Your player name and age confirmation are required. Only players aged 18 or older may continue.", type = "") {
  gate.hidden = true;
  profileGate.hidden = false;
  adConsentGate.hidden = true;
  game.hidden = true;
  humanCheck.hidden = true;
  notice(profileNotice, message, type);
}
function showAdConsent() {
  gate.hidden = true;
  profileGate.hidden = true;
  adConsentGate.hidden = false;
  game.hidden = true;
  humanCheck.hidden = true;
}

function showGame() {
  gate.hidden = true;
  profileGate.hidden = true;
  adConsentGate.hidden = true;
  game.hidden = false;
  humanCheck.hidden = true;
  byId("statusText").textContent = "Secure";
}

function startMonetagInAppInterstitial() {
  // The supplied live zone is never loaded on Staging, Preview or other hosts.
  if (window.location.hostname !== MONETAG_PRODUCTION_HOST) return Promise.resolve(false);
  if (monetagSetupPromise) return monetagSetupPromise;

  monetagSetupPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://libtl.com/sdk.js";
    script.async = true;
    script.dataset.zone = MONETAG_ZONE_ID;
    script.dataset.sdk = "show_" + MONETAG_ZONE_ID;

    script.onload = () => {
      const configureAds = window["show_" + MONETAG_ZONE_ID];
      if (typeof configureAds !== "function") {
        console.warn("NOVARA Monetag SDK loaded without its expected zone function.");
        resolve(false);
        return;
      }
      try {
        const setup = configureAds({
          type: "inApp",
          inAppSettings: {
            frequency: 2,
            capping: 1,
            interval: 1800,
            timeout: 60,
            everyPage: false
          }
        });
        Promise.resolve(setup).then(
          () => resolve(true),
          (error) => {
            console.warn("NOVARA Monetag ad schedule could not be enabled.", error);
            resolve(false);
          }
        );
      } catch (error) {
        console.warn("NOVARA Monetag ad setup failed.", error);
        resolve(false);
      }
    };

    script.onerror = () => {
      console.warn("NOVARA Monetag SDK could not be loaded.");
      resolve(false);
    };
    document.head.append(script);
  });
  return monetagSetupPromise;
}

function continueWithAds() {
  showGame();
  void startMonetagInAppInterstitial();
}

function continueWithoutAds() {
  showGame();
}
async function api(path, body = {}, token = "") {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "content-type": "application/json", ...(token ? { authorization: "Bearer " + token } : {}) },
    body: JSON.stringify(body)
  });
  let data;
  try { data = await response.json(); }
  catch { throw new Error("Server returned an invalid response."); }
  if (!response.ok) {
    const error = new Error(typeof data?.error === "string" ? data.error : "Request could not be completed.");
    error.status = response.status;
    error.code = data?.code;
    throw error;
  }
  return data;
}
function formatAmount(value, maximumFractionDigits = 8) {
  const amount = Number(value || 0);
  return Number.isFinite(amount)
    ? amount.toLocaleString(undefined, { maximumFractionDigits, minimumFractionDigits: 0 })
    : "0";
}
function formatDuration(milliseconds) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remaining = seconds % 60;
  return [hours, minutes, remaining].map((part) => String(part).padStart(2, "0")).join(":");
}
function setMiningState(message = "") {
  if (!sessionToken || currentChallenge || busy) {
    mineButton.disabled = true;
    return;
  }
  if (miningAvailable) {
    mineButton.disabled = false;
    mineButton.innerHTML = "COLLECT<br>1 TOKEN";
    notice(miningTimer, message || "Your next hourly mining claim is ready.", "ok");
    return;
  }
  mineButton.disabled = true;
  mineButton.innerHTML = "MINING<br>LOCKED";
  if (nextMiningAtMs !== null) {
    const remaining = nextMiningAtMs - Date.now();
    if (remaining <= 0) {
      notice(miningTimer, "Checking your next mining claim…");
      if (!refreshAfterCountdown) {
        refreshAfterCountdown = true;
        void refreshStats().catch((error) => notice(gameNotice, error.message, "error"))
          .finally(() => { refreshAfterCountdown = false; });
      }
    } else {
      notice(miningTimer, "Next token in " + formatDuration(remaining) + ".");
    }
  } else if (Number(latestStats?.dailyMiningCount || 0) >= 12) {
    notice(miningTimer, "Daily mining limit reached. Your 24-hour window will refresh automatically.");
  } else {
    notice(miningTimer, "Mining pool is exhausted. New claims are paused.");
  }
}
function startCountdown() {
  if (countdownTimer !== null) clearInterval(countdownTimer);
  countdownTimer = setInterval(() => setMiningState(), 1000);
}
function renderReferralLevels(stats) {
  const body = byId("referralLevels");
  body.replaceChildren();
  const rates = Array.isArray(stats.referralRates) ? stats.referralRates : [];
  const network = new Map((Array.isArray(stats.referralNetworkByLevel) ? stats.referralNetworkByLevel : [])
    .map((item) => [Number(item.level), Number(item.users || 0)]));
  const earned = new Map((Array.isArray(stats.referralByLevel) ? stats.referralByLevel : [])
    .map((item) => [Number(item.level), Number(item.earned || 0)]));
  for (const item of rates) {
    const row = document.createElement("tr");
    const level = document.createElement("td");
    const users = document.createElement("td");
    const commission = document.createElement("td");
    const reward = document.createElement("td");
    level.textContent = String(item.level);
    users.textContent = formatAmount(network.get(Number(item.level)) || 0, 0);
    commission.textContent = formatAmount(item.percent, 4) + "%";
    reward.textContent = formatAmount(earned.get(Number(item.level)) || 0);
    row.append(level, users, commission, reward);
    body.append(row);
  }
}
function renderSupplyStats(stats) {
  if (!stats || stats.ok !== true) return;
  byId("referralPayoutStatus").textContent = stats.referralPayoutsEnabled === true
    ? "Referral payouts are enabled under an approved policy."
    : "Six-level referral links and network tracking are active. Commission payouts remain disabled pending Indian legal review; no commission is currently paid.";
  const updated = stats.snapshotAt ? new Date(stats.snapshotAt) : new Date();
  byId("supplyUpdatedAt").textContent = "Live aggregate snapshot · updated " + updated.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" }) + " IST";
}
async function refreshPublicSupply() {
  try {
    const response = await fetch("/api/public-stats", {
      method: "GET", credentials: "same-origin", cache: "no-store",
      headers: { accept: "application/json" }
    });
    if (!response.ok) return;
    const stats = await response.json();
    if (stats?.ok === true) renderSupplyStats(stats);
  } catch {
    // Keep the last verified snapshot visible if the aggregate endpoint is temporarily unavailable.
  }
}
function renderStats(stats) {
  latestStats = stats;
  const balance = Number(stats.tokenBalance ?? stats.points ?? 0);
  byId("balance").textContent = formatAmount(balance);
  byId("todayPoints").textContent =
    String(Number(stats.dailyMiningCount || 0)) + " / " + String(Number(stats.dailyMiningLimit || 12));
  byId("minedByYou").textContent = formatAmount(stats.minedByYou);
  byId("referralEarnedMini").textContent = formatAmount(stats.referralRewards);
  byId("directReferrals").textContent = formatAmount(stats.directReferrals, 0);
  byId("networkReferrals").textContent = formatAmount(stats.networkReferrals, 0);
  byId("referralRewards").textContent = formatAmount(stats.referralRewards);
  byId("referralCodeDisplay").textContent = stats.referralCode || "—";

  const botUrl = "https://t.me/NovaraTapGameBot";
  const referralUrl = stats.referralCode
    ? botUrl + "?start=" + encodeURIComponent("ref_" + stats.referralCode)
    : botUrl;
  byId("referralLink").value = referralUrl;
  byId("shareReferralLink").href =
    "https://t.me/share/url?url=" + encodeURIComponent(referralUrl) +
    "&text=" + encodeURIComponent("Join me on NOVARA and collect tokens every hour!");

  byId("totalSupply").textContent = formatAmount(stats.totalSupply, 0);
  byId("gamePool").textContent = formatAmount(stats.gamePool, 0);
  byId("poolUsed").textContent = formatAmount(stats.poolUsed);
  byId("remainingPool").textContent = formatAmount(stats.remainingPool);
  byId("minedTotal").textContent = formatAmount(stats.minedTotal);
  byId("referralDistributed").textContent = formatAmount(stats.referralDistributed);
  const pool = Number(stats.gamePool || 0);
  const used = Number(stats.poolUsed || 0);
  const percent = pool > 0 ? Math.min(100, Math.max(0, used / pool * 100)) : 0;
  byId("poolProgress").style.width = percent.toFixed(4) + "%";
  byId("poolProgressLabel").textContent = percent.toFixed(4) + "% of the proposed game allocation issued";

  const hasInviter = stats.hasInviter === true;
  byId("manualReferralBox").hidden = hasInviter;
  byId("referralLockedNotice").hidden = !hasInviter;

  miningAvailable = stats.miningAvailable === true;
  nextMiningAtMs = stats.nextMiningAt ? Date.parse(stats.nextMiningAt) : null;
  if (nextMiningAtMs !== null && !Number.isFinite(nextMiningAtMs)) nextMiningAtMs = null;
  setMiningState();
  renderReferralLevels(stats);
}
async function startSession() {
  if (busy) return;
  busy = true;
  startButton.disabled = true;
  startButton.textContent = "Connecting…";
  try {
    if (!tg || typeof tg.initData !== "string" || !tg.initData) {
      throw new Error("Telegram session data is missing. Open NOVARA from its bot menu.");
    }
    tg.ready();
    tg.expand();
    const result = await api("/api/session", { initData: tg.initData });
    if (!result?.ok || typeof result.sessionToken !== "string") {
      throw new Error("NOVARA could not establish a secure Telegram session.");
    }
    sessionToken = result.sessionToken;
    const stats = await api("/api/me", {}, sessionToken);
    if (!stats?.ok) throw new Error("NOVARA could not load your account.");
    if (stats.profileComplete !== true) {
      showProfileGate();
      return;
    }
    showAdConsent();
    renderStats(stats);
    if (result.referralStatus === "linked") {
      notice(gameNotice, "Telegram account connected. Your referral invite was linked successfully.", "ok");
    } else if (result.referralStatus === "existing_account_not_reassigned") {
      notice(gameNotice, "Telegram account connected. This account was registered earlier, so a new inviter cannot be added.", "ok");
    } else {
      notice(gameNotice, "Telegram account connected. Your mining and referral network are server-controlled.", "ok");
    }
    startCountdown();
  } catch (error) {
    sessionToken = "";
    showGate(error.message || "Telegram sign-in failed.", "error");
  } finally {
    busy = false;
    startButton.disabled = false;
    startButton.textContent = "Continue with Telegram";
    if (!game.hidden) setMiningState();
  }
}
async function refreshStats() {
  if (!sessionToken) return null;
  const result = await api("/api/me", {}, sessionToken);
  if (!result?.ok) throw new Error("NOVARA could not load your account.");
  renderStats(result);
  return result;
}

async function savePlayerProfile(event) {
  event.preventDefault();
  if (busy || !sessionToken) return;
  const playerName = byId("playerName").value.trim();
  const ageYears = Number(byId("playerAge").value);
  const adultAttested = byId("adultAttestation").checked;
  if (playerName.length < 2 || playerName.length > 60) {
    notice(profileNotice, "Enter a player name between 2 and 60 characters.", "error");
    return;
  }
  if (!Number.isSafeInteger(ageYears) || ageYears < 1 || ageYears > 120) {
    notice(profileNotice, "Enter your age as a whole number.", "error");
    return;
  }
  if (ageYears < 18 || !adultAttested) {
    notice(profileNotice, "NOVARA is available only to players aged 18 or older. Confirm the 18+ declaration to continue.", "error");
    return;
  }
  busy = true;
  saveProfileButton.disabled = true;
  saveProfileButton.textContent = "Saving profile…";
  try {
    await api("/api/profile", { playerName, ageYears, adultAttested }, sessionToken);
    const stats = await refreshStats();
    if (stats?.profileComplete !== true) throw new Error("Your 18+ profile could not be completed. Please retry.");
    showAdConsent();
    notice(gameNotice, "18+ profile saved. Welcome to NOVARA.", "ok");
    startCountdown();
  } catch (error) {
    if (error.code === "age_restriction" || ageYears < 18) {
      showProfileGate("NOVARA is available only to players aged 18 or older.", "error");
    } else {
      notice(profileNotice, error.message || "Profile could not be saved. Please retry.", "error");
    }
  } finally {
    busy = false;
    saveProfileButton.disabled = false;
    saveProfileButton.textContent = "Confirm 18+ and continue";
    if (!game.hidden) setMiningState();
  }
}

async function submitReferralCode(event) {
  event.preventDefault();
  if (busy || !sessionToken || latestStats?.hasInviter === true) return;
  const referralCode = byId("manualReferralCode").value.trim();
  if (!/^(?:ref_)?[a-f0-9]{16}$/i.test(referralCode)) {
    notice(referralApplyNotice, "Enter a valid NOVARA referral code (16 hexadecimal characters, with or without ref_).", "error");
    return;
  }
  busy = true;
  applyReferralButton.disabled = true;
  applyReferralButton.textContent = "Adding…";
  try {
    const result = await api("/api/referral/apply", { referralCode }, sessionToken);
    if (result.referralStatus === "linked") {
      notice(referralApplyNotice, "Referral code added successfully. Your inviter is now locked and cannot be changed.", "ok");
      byId("manualReferralCode").value = "";
    } else if (result.referralStatus === "already_attributed") {
      notice(referralApplyNotice, "A referral code is already attached to this account.", "error");
    } else {
      notice(referralApplyNotice, "Referral code could not be applied.", "error");
    }
    await refreshStats();
  } catch (error) {
    notice(referralApplyNotice, error.message || "Referral code could not be applied.", "error");
  } finally {
    busy = false;
    applyReferralButton.disabled = latestStats?.hasInviter === true;
    applyReferralButton.textContent = "Add code";
    if (!game.hidden) setMiningState();
  }
}
async function loadTurnstile() {
  if (window.turnstile) return window.turnstile;
  if (!turnstileScriptPromise) {
    turnstileScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = () => window.turnstile
        ? resolve(window.turnstile)
        : reject(new Error("Cloudflare security check did not initialize."));
      script.onerror = () => reject(new Error("Cloudflare security check could not load."));
      document.head.append(script);
    });
  }
  return turnstileScriptPromise;
}
function clearTurnstileWidget() {
  if (turnstileWidgetId !== null && window.turnstile) {
    try { window.turnstile.remove(turnstileWidgetId); } catch {}
  }
  turnstileWidgetId = null;
}
async function showChallenge(challenge) {
  if (!challenge || typeof challenge.id !== "string") {
    notice(gameNotice, "A security check could not be loaded. Please retry.", "error");
    setMiningState();
    return;
  }
  currentChallenge = challenge;
  setMiningState();
  retryChallengeButton.hidden = true;
  clearTurnstileWidget();
  humanCheck.hidden = false;
  challengePrompt.textContent = "Complete Cloudflare's security check to continue mining.";
  challengeChoices.replaceChildren();
  notice(challengeNotice, "Loading secure human verification…");
  try {
    const configResponse = await fetch("/api/config", {
      method: "GET", credentials: "same-origin", cache: "no-store"
    });
    const config = await configResponse.json();
    if (!configResponse.ok || typeof config.turnstileSiteKey !== "string" || !config.turnstileSiteKey) {
      throw new Error("Cloudflare security verification is not configured.");
    }
    const turnstile = await loadTurnstile();
    turnstileWidgetId = turnstile.render(challengeChoices, {
      sitekey: config.turnstileSiteKey,
      action: "novara_game",
      callback: (token) => solveChallenge(token),
      "expired-callback": () => {
        notice(challengeNotice, "Verification expired. Retry the security check.", "error");
        retryChallengeButton.hidden = false;
      },
      "error-callback": () => {
        notice(challengeNotice, "Verification could not load. Retry the security check.", "error");
        retryChallengeButton.hidden = false;
      }
    });
    notice(challengeNotice, "Complete the check to continue mining.");
  } catch (error) {
    notice(challengeNotice, error.message || "Security check could not be loaded.", "error");
    retryChallengeButton.hidden = false;
  }
}
async function solveChallenge(token) {
  if (!currentChallenge || busy || typeof token !== "string" || !token) return;
  busy = true;
  try {
    const result = await api("/api/challenge/solve", {
      challengeId: currentChallenge.id,
      token
    }, sessionToken);
    if (result.ok && result.solved) {
      currentChallenge = null;
      clearTurnstileWidget();
      retryChallengeButton.hidden = true;
      challengeChoices.replaceChildren();
      humanCheck.hidden = true;
      notice(gameNotice, "Security check passed. Your hourly mining claim is ready to retry.", "ok");
      await refreshStats();
    } else if (result.code === "challenge_expired") {
      currentChallenge = null;
      clearTurnstileWidget();
      retryChallengeButton.hidden = true;
      challengeChoices.replaceChildren();
      humanCheck.hidden = true;
      notice(gameNotice, "Challenge expired. Check mining availability and retry.", "error");
      await refreshStats();
    } else {
      notice(challengeNotice, "Security check was not accepted. Complete a fresh check.", "error");
      if (turnstileWidgetId !== null && window.turnstile) window.turnstile.reset(turnstileWidgetId);
      retryChallengeButton.hidden = false;
    }
  } catch (error) {
    notice(challengeNotice, error.message || "Security check could not be verified.", "error");
    if (turnstileWidgetId !== null && window.turnstile) window.turnstile.reset(turnstileWidgetId);
    retryChallengeButton.hidden = false;
  } finally {
    busy = false;
    setMiningState();
  }
}
async function collectMiningToken() {
  if (!sessionToken || busy || currentChallenge || !miningAvailable) return;
  busy = true;
  mineButton.disabled = true;
  mineButton.textContent = "VERIFYING…";
  try {
    const result = await api("/api/mine", { claimId: crypto.randomUUID() }, sessionToken);
    if (result.code === "challenge_required") {
      await showChallenge(result.challenge);
      notice(gameNotice, "Complete the security check, then collect your hourly token.", "ok");
    } else if (result.ok && result.awarded === 1) {
      renderStats(result);
      notice(gameNotice, "+1 NOVARA in-game token verified by the server.", "ok");
      tg?.HapticFeedback?.impactOccurred?.("light");
    } else if (result.code === "cooldown") {
      notice(gameNotice, "Your next token is not ready yet.", "error");
      await refreshStats();
    } else if (result.code === "daily_limit") {
      notice(gameNotice, "Your 12-token rolling 24-hour mining limit has been reached.");
      await refreshStats();
    } else if (result.code === "pool_exhausted") {
      miningAvailable = false;
      nextMiningAtMs = null;
      notice(gameNotice, "The 3-billion game pool is exhausted. New mining claims are paused.", "error");
      await refreshStats();
    } else {
      notice(gameNotice, "Mining claim was not accepted. Refresh your account and retry.", "error");
      await refreshStats();
    }
  } catch (error) {
    notice(gameNotice, error.message || "Mining claim could not be verified.", "error");
    if (error.status === 401) {
      sessionToken = "";
      showGate("Your secure session expired. Reopen NOVARA from Telegram.");
    }
  } finally {
    busy = false;
    setMiningState();
  }
}
async function copyReferralLink() {
  const input = byId("referralLink");
  const value = input.value;
  if (!value || value === "Loading referral link…") return;
  try {
    await navigator.clipboard.writeText(value);
    notice(gameNotice, "Referral link copied.", "ok");
  } catch {
    input.focus();
    input.select();
    const copied = document.execCommand("copy");
    notice(gameNotice, copied ? "Referral link copied." : "Select and copy your referral link.", copied ? "ok" : "error");
  }
}
function setActiveTab(name) {
  for (const button of document.querySelectorAll("[data-tab]")) {
    const active = button.dataset.tab === name;
    button.setAttribute("aria-selected", active ? "true" : "false");
  }
  for (const panel of document.querySelectorAll(".tab-panel")) {
    panel.classList.toggle("active", panel.id === "panel-" + name);
  }
}
for (const button of document.querySelectorAll("[data-tab]")) {
  button.addEventListener("click", () => setActiveTab(button.dataset.tab));
}
startButton.addEventListener("click", startSession);
enableAdsButton.addEventListener("click", continueWithAds);
continueWithoutAdsButton.addEventListener("click", continueWithoutAds);
profileForm.addEventListener("submit", savePlayerProfile);
byId("referralCodeForm").addEventListener("submit", submitReferralCode);
mineButton.addEventListener("click", collectMiningToken);
byId("copyReferralButton").addEventListener("click", copyReferralLink);
byId("shareReferralLink").addEventListener("click", (event) => {
  if (tg?.openTelegramLink) {
    event.preventDefault();
    tg.openTelegramLink(event.currentTarget.href);
  }
});
retryChallengeButton.addEventListener("click", () => {
  if (currentChallenge && !busy) void showChallenge(currentChallenge);
});
void refreshPublicSupply();
setInterval(() => { void refreshPublicSupply(); }, 60_000);
if (tg) {
  tg.ready();
  tg.expand();
  showGate("Connect your verified Telegram account to start mining.");
} else {
  showGate("This game runs only as a Telegram Mini App. Open it from your NOVARA bot.");
}
