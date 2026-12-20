import { useEffect, useRef, useState } from "react";
import { FarmIcon } from "./FarmIcon";
import {
  getFarmingFishingState,
  submitFarmingFishingAction,
  type FarmingFishingState
} from "./game/auth";
import { FISH_HABITAT_LABELS, NOVARA_FISH_CATALOGUE } from "./fishCatalog";

type FishingPhase = "idle" | "waiting" | "bite" | "caught" | "missed";
type Habitat = "pond" | "river" | "woodland-water";

export function getFishingBiteDelay(randomValue: number): number {
  const safeValue = Number.isFinite(randomValue) ? Math.min(0.999999, Math.max(0, randomValue)) : 0;
  return 1200 + Math.floor(safeValue * 1800);
}

/**
 * Keeps a local timing-practice mode, while live fishing is driven only by
 * the signed-session Worker API and server-owned Supabase cast windows.
 * No client-side catch, inventory, XP or NOVARA reward is authoritative.
 */
export function FishingPractice({ sessionToken = "" }: { sessionToken?: string }) {
  const [phase, setPhase] = useState<FishingPhase>("idle");
  const [casts, setCasts] = useState(0);
  const [practiceCatches, setPracticeCatches] = useState(0);
  const [message, setMessage] = useState("Cast your line and watch for the bobber to dip.");
  const [fishingState, setFishingState] = useState<FarmingFishingState["fishing"] | null>(null);
  const [serverMessage, setServerMessage] = useState("Secure fishing service is checking your farm.");
  const [serverPending, setServerPending] = useState("");
  const [serverNow, setServerNow] = useState(Date.now());
  const biteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const expiryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = () => {
    if (biteTimer.current) clearTimeout(biteTimer.current);
    if (expiryTimer.current) clearTimeout(expiryTimer.current);
    biteTimer.current = null;
    expiryTimer.current = null;
  };

  useEffect(() => clearTimers, []);

  const refreshFishing = async () => {
    if (!sessionToken) return;
    try {
      const result = await getFarmingFishingState(sessionToken);
      setFishingState(result.fishing);
      setServerMessage("Fishing state synced securely with NOVARA.");
    } catch {
      setFishingState(null);
      setServerMessage("Secure fishing is waiting for its reviewed Supabase migration to be applied.");
    }
  };

  useEffect(() => {
    if (!sessionToken) {
      setFishingState(null);
      setServerMessage("Open NOVARA in Telegram to connect secure fishing.");
      return;
    }
    let active = true;
    getFarmingFishingState(sessionToken).then(result => {
      if (!active) return;
      setFishingState(result.fishing);
      setServerMessage("Fishing state synced securely with NOVARA.");
    }).catch(() => {
      if (!active) return;
      setFishingState(null);
      setServerMessage("Secure fishing is waiting for its reviewed Supabase migration to be applied.");
    });
    return () => { active = false; };
  }, [sessionToken]);

  const activeCast = fishingState?.activeCast || null;
  useEffect(() => {
    setServerNow(Date.now());
    if (!activeCast || !sessionToken) return;
    const biteDelay = Math.max(0, Date.parse(activeCast.biteAt) - Date.now());
    const expiryDelay = Math.max(0, Date.parse(activeCast.expiresAt) - Date.now());
    const bite = setTimeout(() => setServerNow(Date.now()), biteDelay);
    const expiry = setTimeout(() => {
      setServerNow(Date.now());
      void refreshFishing();
    }, expiryDelay + 50);
    return () => { clearTimeout(bite); clearTimeout(expiry); };
  }, [activeCast?.castId, activeCast?.biteAt, activeCast?.expiresAt, sessionToken]);

  const cast = () => {
    clearTimers();
    setPhase("waiting");
    setCasts(value => value + 1);
    setMessage("Line in the water… stay alert.");
    const delay = getFishingBiteDelay(Math.random());
    biteTimer.current = setTimeout(() => {
      setPhase("bite");
      setMessage("A fish is nibbling! Reel in now.");
      expiryTimer.current = setTimeout(() => {
        setPhase(current => {
          if (current !== "bite") return current;
          setMessage("The fish got away. Try another cast.");
          return "missed";
        });
      }, 1150);
    }, delay);
  };

  const reel = () => {
    if (phase !== "bite") return;
    clearTimers();
    setPhase("caught");
    setPracticeCatches(value => value + 1);
    setMessage("Nice timing! Practice catch — no item or reward was added.");
  };

  const reset = () => {
    clearTimers();
    setPhase("idle");
    setMessage("Cast your line and watch for the bobber to dip.");
  };

  const runFishingAction = async (action: "buy_rod"|"repair_rod"|"buy_bait"|"cast"|"reel", details: Record<string, unknown> = {}) => {
    if (!sessionToken || serverPending) return;
    setServerPending(action);
    try {
      const result = await submitFarmingFishingAction(sessionToken, action, details);
      if (result.fishing) setFishingState(result.fishing);
      else await refreshFishing();
      const actionResult = result.actionResult || {};
      if (action === "cast") setServerMessage("Cast saved by the server. Watch the bite window.");
      else if (action === "reel") {
        const fishId = typeof actionResult.fishId === "string" ? actionResult.fishId.replaceAll("_", "-") : "";
        const fish = NOVARA_FISH_CATALOGUE.find(item => item.id === fishId);
        setServerMessage(fish ? `Caught ${fish.name}! Fish inventory and XP were updated by the server.` : "The fish escaped. No fish or XP was awarded.");
      } else if (action === "buy_rod") setServerMessage("Fishing rod purchased with NOVARA.");
      else if (action === "repair_rod") setServerMessage("Fishing rod repaired with NOVARA.");
      else setServerMessage("Five bait added to your inventory.");
    } catch (error) {
      setServerMessage(error instanceof Error ? error.message : "Fishing action failed. Please retry.");
      void refreshFishing();
    } finally {
      setServerPending("");
    }
  };

  const biteReady = !!activeCast && serverNow >= Date.parse(activeCast.biteAt);
  const biteOpen = !!activeCast && serverNow <= Date.parse(activeCast.expiresAt);
  const rodOwned = fishingState?.rodOwned === true;
  const rodDurability = fishingState?.rodDurability || 0;
  const bait = fishingState?.bait || 0;

  return <section className="side-card fishing-practice" id="fishing-practice" aria-labelledby="fishing-title">
    <div className="side-heading"><div><span className="eyebrow">MEADOWBROOK PIER</span><h3 id="fishing-title">Fishing & Angling</h3></div><span aria-hidden="true"><FarmIcon name="fishing-rod" /></span></div>
    <p className="side-intro">Buy your gear with NOVARA, cast at a local habitat and reel in only during the server's bite window.</p>
    {sessionToken && <div className="fishing-live-controls">
      <div className="fishing-live-stats">
        <span>Rod <b>{rodOwned ? `${rodDurability}/${fishingState?.rodMaxDurability || 30}` : "Not owned"}</b></span>
        <span>Bait <b>{bait}</b></span>
      </div>
      <p className="fishing-message" role="status" aria-live="polite">{serverMessage}</p>
      {!fishingState ? <button onClick={()=>void refreshFishing()} disabled={!!serverPending}>Retry secure fishing connection</button> : <>
        <div className="action-row">
          {!rodOwned ? <button className="action-primary" onClick={()=>void runFishingAction("buy_rod")} disabled={!!serverPending}>Buy rod · 20 NOVARA</button>
            : <button onClick={()=>void runFishingAction("repair_rod")} disabled={!!serverPending||rodDurability>=30}>Repair rod · 5 NOVARA</button>}
          <button onClick={()=>void runFishingAction("buy_bait",{quantity:5})} disabled={!!serverPending}>Buy 5 bait · 5 NOVARA</button>
        </div>
        {activeCast ? <div className="fishing-server-cast">
          <b>{FISH_HABITAT_LABELS[activeCast.habitat]}</b>
          <small>{!biteReady ? "Waiting for a bite…" : biteOpen ? "A bite! Reel in before the window closes." : "The bite window has closed."}</small>
          <button className="action-harvest" onClick={()=>void runFishingAction("reel",{castId:activeCast.castId})}
            disabled={!!serverPending||!biteReady||!biteOpen}>{serverPending==="reel"?"Reeling…":"Reel in · Server timed"}</button>
        </div> : <div className="fishing-habitat-list">
          {(["pond","river","woodland-water"] as Habitat[]).map(habitat=><button key={habitat}
            onClick={()=>void runFishingAction("cast",{habitat})}
            disabled={!!serverPending||!rodOwned||rodDurability<=0||bait<=0}>
            <FarmIcon name="fishing-rod" aria-hidden="true"/> Cast at {FISH_HABITAT_LABELS[habitat]}
          </button>)}
        </div>}
        <small className="fishing-disclaimer">Live catches, bait consumption, rod durability and XP are validated by the server. NOVARA fishing migration must be applied before this service becomes active.</small>
      </>}
    </div>}
    <details className="fishing-practice-disclosure">
      <summary>Timing practice (no rewards)</summary>
      <div className={`fishing-water fishing-water--${phase}`} aria-hidden="true"><span className="fishing-bobber"><span className="fishing-bobber-core"/></span><span className="fishing-ripple"/></div>
      <p className="fishing-message" role="status" aria-live="polite">{message}</p>
      <div className="fishing-stats"><span>Practice casts <b>{casts}</b></span><span>Good timing <b>{practiceCatches}</b></span></div>
      <div className="action-row">
        <button className="action-primary" onClick={cast} disabled={phase === "waiting" || phase === "bite"}><FarmIcon name="fishing-rod" aria-hidden="true"/> Cast line</button>
        <button className="action-harvest" onClick={reel} disabled={phase !== "bite"}>Reel in!</button>
      </div>
      {(phase === "caught" || phase === "missed") && <button className="fishing-reset" onClick={reset}>Practice again</button>}
    </details>
    <details className="fishing-field-guide">
      <summary>Fisherman's field guide <span>{NOVARA_FISH_CATALOGUE.length} species planned</span></summary>
      <ul aria-label="NOVARA fish species catalogue">
        {NOVARA_FISH_CATALOGUE.map(fish => <li key={fish.id}>
          <span className="fishing-guide-art" aria-hidden="true"><FarmIcon name={fish.iconKey} aria-hidden="true"/></span>
          <span className="fishing-guide-copy"><b>{fish.name}</b><small>{FISH_HABITAT_LABELS[fish.habitat]} · {fish.rarity}</small><small>{fish.note}</small></span>
        </li>)}
      </ul>
      <p>Fish availability and catch probabilities are decided by the database, not this display catalogue.</p>
    </details>
  </section>;
}
