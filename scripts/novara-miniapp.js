const tg = window.Telegram?.WebApp;
const byId = (id) => document.getElementById(id);
const gate = byId("gate");
const profileGate = byId("profileGate");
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
let selectedLudoStake = 1;
let activeLudoMatchId = "";
let currentLudoState = null;
let ludoPollingTimer = null;
let ludoBusy = false;
let ludoFinishedMatchId = "";
let countdownTimer = null;
let refreshAfterCountdown = false;

function notice(node, message, type = "") {
  node.textContent = message;
  node.className = "notice" + (type ? " " + type : "");
}
function showGate(message, type = "") {
  gate.hidden = false;
  profileGate.hidden = true;
  game.hidden = true;
  humanCheck.hidden = true;
  notice(gateNotice, message, type);
}
function showProfileGate(message = "Your player name and age confirmation are required. Only players aged 18 or older may continue.", type = "") {
  gate.hidden = true;
  profileGate.hidden = false;
  game.hidden = true;
  humanCheck.hidden = true;
  notice(profileNotice, message, type);
}
function showGame() {
  gate.hidden = true;
  profileGate.hidden = true;
  game.hidden = false;
  humanCheck.hidden = true;
  byId("statusText").textContent = "Secure";
  // Automatically configure non-rewarded interstitials when a player enters the game.
  void startMonetagInAppInterstitial();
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
    showGame();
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
    showGame();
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
function updateLudoStakePreview(stake) {
  selectedLudoStake = stake;
  const pot = stake * 2;
  byId("ludoPrizePreview").textContent = formatAmount(pot * 0.9, 2);
  byId("ludoPoolPreview").textContent = formatAmount(pot * 0.1, 2);
  for (const button of document.querySelectorAll("[data-ludo-stake]")) {
    const active = Number(button.dataset.ludoStake) === stake;
    button.classList.toggle("selected", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  }
}
const LUDO_TRACK = [
  [6,1],[6,2],[6,3],[6,4],[6,5],[5,6],[4,6],[3,6],[2,6],[1,6],
  [0,6],[0,7],[0,8],[1,8],[2,8],[3,8],[4,8],[5,8],[6,9],[6,10],
  [6,11],[6,12],[6,13],[6,14],[7,14],[8,14],[8,13],[8,12],[8,11],[8,10],
  [8,9],[9,8],[10,8],[11,8],[12,8],[13,8],[14,8],[14,7],[14,6],[13,6],
  [12,6],[11,6],[10,6],[9,6],[8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
  [7,0],[6,0]
];
const LUDO_SAFE_TRACK = new Set([0,8,13,21,26,34,39,47]);
function ludoBoardCoordinate(color, progress) {
  if (progress < 0) {
    const yard = color === "red"
      ? [[1,1],[1,4],[4,1],[4,4]]
      : [[10,10],[10,13],[13,10],[13,13]];
    return yard;
  }
  if (progress >= 57) return [[7,7]];
  if (progress >= 52) {
    const offset = progress - 52;
    return [[7, color === "red" ? 1 + offset : 13 - offset]];
  }
  const global = ((color === "red" ? 0 : 26) + progress) % 52;
  return [LUDO_TRACK[global]];
}
function renderLudoBoard(myColor, yourPieces, opponentPieces) {
  const board = byId("ludoBoardGrid");
  if (!board) return;
  board.replaceChildren();
  const cells = [];
  for (let row = 0; row < 15; row++) {
    for (let column = 0; column < 15; column++) {
      const cell = document.createElement("div");
      cell.className = "ludo-cell";
      const isRedHome = row <= 5 && column <= 5;
      const isBlueHome = row >= 9 && column >= 9;
      if (isRedHome) cell.classList.add("red-home");
      else if (isBlueHome) cell.classList.add("blue-home");
      if (row === 7 && column === 7) {
        cell.classList.add("centre");
        cell.textContent = "★";
      }
      cells.push(cell);
      board.append(cell);
    }
  }
  for (let i = 0; i < LUDO_TRACK.length; i++) {
    const [row,column] = LUDO_TRACK[i];
    const cell = cells[row * 15 + column];
    cell.classList.add("track");
    if (LUDO_SAFE_TRACK.has(i)) cell.classList.add("safe");
    const number = document.createElement("small");
    number.textContent = String(i + 1);
    cell.append(number);
  }
  for (let i = 0; i < 6; i++) {
    const red = cells[7 * 15 + (i + 1)];
    red.classList.add("red-lane");
    const blue = cells[7 * 15 + (13 - i)];
    blue.classList.add("blue-lane");
  }
  const pieces = [
    {color:myColor === "blue" ? "blue" : "red", values:Array.isArray(yourPieces)?yourPieces:[]},
    {color:myColor === "blue" ? "red" : "blue", values:Array.isArray(opponentPieces)?opponentPieces:[]}
  ];
  for (const group of pieces) {
    const yard = group.color === "red"
      ? [[1,1],[1,4],[4,1],[4,4]]
      : [[10,10],[10,13],[13,10],[13,13]];
    for (let i = 0; i < 4; i++) {
      const progress = Number(group.values[i] ?? -1);
      const coordinate = progress < 0 ? [yard[i]] : ludoBoardCoordinate(group.color, progress);
      for (const [row,column] of coordinate) {
        const cell = cells[row * 15 + column];
        cell.classList.add("pawn-stacked");
        const mark = document.createElement("span");
        mark.className = "ludo-pawn-mark" + (group.color === "blue" ? " blue" : "");
        mark.textContent = (group.color === "red" ? "R" : "B") + String(i + 1);
        cell.append(mark);
      }
    }
  }
}
function ludoPiecePosition(value) {
  const position = Number(value);
  if (position < 0) return "Yard";
  if (position >= 57) return "Home";
  return "Space " + String(position + 1);
}
function renderLudoPieces(container, pieces, legal = []) {
  container.replaceChildren();
  const positions = Array.isArray(pieces) ? pieces : [-1, -1, -1, -1];
  for (let i = 0; i < 4; i++) {
    const piece = document.createElement("div");
    piece.className = "ludo-piece";
    piece.textContent = "Pawn " + String(i + 1) + "\n" + ludoPiecePosition(positions[i] ?? -1);
    if (legal.includes(i)) piece.classList.add("legal");
    container.append(piece);
  }
}
function renderLudoState(state) {
  currentLudoState = state;
  byId("ludoMatchArea").hidden = false;
  byId("ludoYouName").textContent = state.youName || "You";
  byId("ludoOpponentName").textContent = state.opponentName || "Opponent";
  const yourColor = state.myColor === "blue" ? "BLUE" : "RED";
  const opponentColor = state.myColor === "blue" ? "RED" : "BLUE";
  byId("ludoYourColor").textContent = yourColor;
  byId("ludoOpponentColor").textContent = opponentColor;
  byId("ludoYourColor").className = "ludo-color " + (state.myColor === "blue" ? "blue" : "red");
  byId("ludoOpponentColor").className = "ludo-color " + (state.myColor === "blue" ? "red" : "blue");
  byId("ludoYourSideTitle").textContent = "Your pawns";
  byId("ludoOpponentSideTitle").textContent = (state.opponentName || "Opponent") + " pawns";
  const legal = Array.isArray(state.legalTokenIndices)
    ? state.legalTokenIndices.map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n <= 3)
    : [];
  renderLudoPieces(byId("ludoYourPieces"), state.yourPieces, legal);
  renderLudoPieces(byId("ludoOpponentPieces"), state.opponentPieces);
  renderLudoBoard(state.myColor, state.yourPieces, state.opponentPieces);
  byId("ludoDiceFace").textContent = state.dice ? ["⚀", "⚁", "⚂", "⚃", "⚄", "⚅"][Number(state.dice) - 1] || "🎲" : "🎲";

  const waiting = state.status === "waiting";
  const active = state.status === "active";
  const completed = state.status === "completed";
  const cancelled = state.status === "cancelled";
  byId("ludoCancelButton").hidden = !waiting;
  byId("ludoRollButton").disabled = !(active && state.isYourTurn === true && !state.dice);
  byId("ludoRollButton").textContent = active && state.isYourTurn ? "Roll dice" : "Waiting…";
  byId("ludoFindButton").disabled = waiting || active;
  byId("ludoFindButton").textContent = completed || cancelled ? "Find another match" : "Find an opponent";
  byId("ludoTokenChoices").replaceChildren();
  byId("ludoTokenChoices").hidden = !(active && state.isYourTurn && state.dice && legal.length);

  if (active && state.isYourTurn && state.dice && legal.length) {
    notice(byId("ludoMoveNotice"), "Dice: " + state.dice + ". Choose one of the highlighted pawns.", "ok");
    for (const index of legal) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ludo-token-choice";
      button.textContent = "Move pawn " + String(index + 1);
      button.addEventListener("click", () => void moveLudoPawn(index));
      byId("ludoTokenChoices").append(button);
    }
  } else if (waiting) {
    notice(byId("ludoStatus"), "Entry reserved. Waiting for another player to choose " + formatAmount(state.stake, 0) + " token(s). A 5-minute timeout refunds your entry.");
    notice(byId("ludoTurnNotice"), "Waiting for opponent to join…");
    notice(byId("ludoMoveNotice"), "Your entry is held safely while matchmaking runs.");
  } else if (active && state.isYourTurn) {
    notice(byId("ludoStatus"), "Match started. Your turn is highlighted below.", "ok");
    notice(byId("ludoTurnNotice"), "YOUR TURN · " + yourColor);
    notice(byId("ludoMoveNotice"), "Roll the server-verified dice.");
  } else if (active) {
    notice(byId("ludoStatus"), "Match in progress. The board refreshes automatically.");
    notice(byId("ludoTurnNotice"), "OPPONENT'S TURN · " + (state.currentTurnColor === "blue" ? "BLUE" : "RED"));
    notice(byId("ludoMoveNotice"), "Waiting for your opponent's move…");
  } else if (completed) {
    if (state.winnerIsYou) {
      const reason = state.cancelReason === "turn_timeout_forfeit"
        ? "Your opponent's turn timed out. You won "
        : "You won! ";
      notice(byId("ludoStatus"), reason + formatAmount(state.prize, 2) + " tokens have been credited.", "ok");
      notice(byId("ludoMoveNotice"), "10% (" + formatAmount(state.poolCut, 2) + ") returned to the NOVARA game pool.");
    } else {
      const reason = state.cancelReason === "turn_timeout_forfeit"
        ? "Your turn timed out. Your opponent won this match."
        : "Match completed. Your opponent won this game.";
      notice(byId("ludoStatus"), reason);
      notice(byId("ludoMoveNotice"), "The 10% pool contribution was " + formatAmount(state.poolCut, 2) + " tokens.");
    }
    byId("ludoTurnNotice").textContent = "MATCH FINISHED";
  } else if (cancelled) {
    notice(byId("ludoStatus"), state.cancelReason === "queue_timeout"
      ? "No opponent joined in time. Your entry has been refunded."
      : "Match search cancelled. Your entry has been refunded.", "ok");
    notice(byId("ludoTurnNotice"), "SEARCH ENDED");
    notice(byId("ludoMoveNotice"), "Choose an entry and find another match.");
  }
}
async function pollLudoState() {
  if (!sessionToken || !activeLudoMatchId || ludoBusy) return;
  try {
    const result = await api("/api/ludo/state", { matchId: activeLudoMatchId }, sessionToken);
    if (!result?.ok) throw new Error("Ludo match could not be loaded.");
    renderLudoState(result);
    if (["completed", "cancelled"].includes(result.status) && ludoFinishedMatchId !== activeLudoMatchId) {
      ludoFinishedMatchId = activeLudoMatchId;
      if (ludoPollingTimer !== null) clearInterval(ludoPollingTimer);
      ludoPollingTimer = null;
      await refreshStats();
    }
  } catch (error) {
    notice(byId("ludoStatus"), error.message || "Ludo connection interrupted. Retrying…", "error");
  }
}
function startLudoPolling() {
  if (ludoPollingTimer !== null) clearInterval(ludoPollingTimer);
  void pollLudoState();
  ludoPollingTimer = setInterval(() => { void pollLudoState(); }, 2500);
}
async function findLudoOpponent() {
  if (!sessionToken || ludoBusy) return;
  ludoBusy = true;
  byId("ludoFindButton").disabled = true;
  byId("ludoFindButton").textContent = "Finding…";
  try {
    const result = await api("/api/ludo/queue", { stake: selectedLudoStake }, sessionToken);
    if (!result?.ok || !result.matchId) {
      throw new Error(result?.code === "insufficient_balance"
        ? "Your token balance is too low for this entry."
        : result?.error || "Could not enter Ludo matchmaking.");
    }
    activeLudoMatchId = result.matchId;
    selectedLudoStake = Number(result.stake || selectedLudoStake);
    updateLudoStakePreview(selectedLudoStake);
    ludoFinishedMatchId = "";
    byId("ludoMatchArea").hidden = false;
    notice(byId("ludoStatus"), result.status === "active"
      ? "Opponent found. Starting your match…"
      : "Entry reserved. Looking for an opponent…", "ok");
    await refreshStats();
  } catch (error) {
    notice(byId("ludoStatus"), error.message || "Ludo matchmaking failed.", "error");
  } finally {
    ludoBusy = false;
    if (activeLudoMatchId) startLudoPolling();
    else byId("ludoFindButton").disabled = false;
  }
}
async function rollLudoDice() {
  if (!sessionToken || !activeLudoMatchId || ludoBusy) return;
  ludoBusy = true;
  byId("ludoRollButton").disabled = true;
  byId("ludoRollButton").textContent = "Rolling…";
  try {
    const result = await api("/api/ludo/roll", {
      matchId: activeLudoMatchId,
      actionId: crypto.randomUUID()
    }, sessionToken);
    if (!result?.ok) throw new Error(result?.code === "not_your_turn"
      ? "It is not your turn yet."
      : "Dice roll was not accepted. Refreshing match…");
    if (result.noLegalMove) {
      notice(byId("ludoMoveNotice"), "No legal pawn can move. Turn passed to your opponent.");
    } else {
      notice(byId("ludoMoveNotice"), "You rolled " + result.dice + ". Choose a highlighted pawn.", "ok");
    }
    await pollLudoState();
  } catch (error) {
    notice(byId("ludoMoveNotice"), error.message || "Dice roll failed.", "error");
  } finally {
    ludoBusy = false;
    await pollLudoState();
  }
}
async function moveLudoPawn(tokenIndex) {
  if (!sessionToken || !activeLudoMatchId || ludoBusy) return;
  ludoBusy = true;
  try {
    const result = await api("/api/ludo/move", {
      matchId: activeLudoMatchId,
      tokenIndex,
      actionId: crypto.randomUUID()
    }, sessionToken);
    if (!result?.ok) throw new Error("That pawn move was not accepted. Refreshing match…");
    if (result.status === "completed") {
      notice(byId("ludoMoveNotice"), "You won " + formatAmount(result.prize, 2) + " tokens!", "ok");
    }
    await pollLudoState();
    await refreshStats();
  } catch (error) {
    notice(byId("ludoMoveNotice"), error.message || "Pawn move failed.", "error");
  } finally {
    ludoBusy = false;
    await pollLudoState();
  }
}
async function cancelLudoSearch() {
  if (!sessionToken || !activeLudoMatchId || ludoBusy) return;
  ludoBusy = true;
  byId("ludoCancelButton").disabled = true;
  try {
    const result = await api("/api/ludo/cancel", { matchId: activeLudoMatchId }, sessionToken);
    if (!result?.ok) throw new Error("This search can no longer be cancelled.");
    await refreshStats();
    await pollLudoState();
  } catch (error) {
    notice(byId("ludoStatus"), error.message || "Ludo search could not be cancelled.", "error");
  } finally {
    ludoBusy = false;
    byId("ludoCancelButton").disabled = false;
    await pollLudoState();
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
profileForm.addEventListener("submit", savePlayerProfile);
byId("referralCodeForm").addEventListener("submit", submitReferralCode);
mineButton.addEventListener("click", collectMiningToken);
byId("copyReferralButton").addEventListener("click", copyReferralLink);
for (const button of document.querySelectorAll("[data-ludo-stake]")) {
  button.addEventListener("click", () => {
    if (activeLudoMatchId && currentLudoState && ["waiting", "active"].includes(currentLudoState.status)) return;
    updateLudoStakePreview(Number(button.dataset.ludoStake));
  });
}
byId("ludoFindButton").addEventListener("click", findLudoOpponent);
byId("ludoRollButton").addEventListener("click", rollLudoDice);
byId("ludoCancelButton").addEventListener("click", cancelLudoSearch);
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
