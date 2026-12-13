import { useEffect, useRef, useState } from "react";

type FishingPhase = "idle" | "waiting" | "bite" | "caught" | "missed";

export function getFishingBiteDelay(randomValue: number): number {
  const safeValue = Number.isFinite(randomValue) ? Math.min(0.999999, Math.max(0, randomValue)) : 0;
  return 1200 + Math.floor(safeValue * 1800);
}

/**
 * A self-contained timing practice loop for the Meadowbrook fishing pier.
 * It intentionally grants no fish, XP, inventory or NOVARA Tokens: those
 * outcomes must be added only after a server-authoritative fishing endpoint exists.
 */
export function FishingPractice() {
  const [phase, setPhase] = useState<FishingPhase>("idle");
  const [casts, setCasts] = useState(0);
  const [practiceCatches, setPracticeCatches] = useState(0);
  const [message, setMessage] = useState("Cast your line and watch for the bobber to dip.");
  const biteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const expiryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = () => {
    if (biteTimer.current) clearTimeout(biteTimer.current);
    if (expiryTimer.current) clearTimeout(expiryTimer.current);
    biteTimer.current = null;
    expiryTimer.current = null;
  };

  useEffect(() => clearTimers, []);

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

  return <section className="side-card fishing-practice" id="fishing-practice" aria-labelledby="fishing-title">
    <div className="side-heading"><div><span className="eyebrow">MEADOWBROOK PIER</span><h3 id="fishing-title">Fishing Practice</h3></div><span aria-hidden="true">🎣</span></div>
    <p className="side-intro">Learn the bite timing before the full fishing economy is connected.</p>
    <div className={`fishing-water fishing-water--${phase}`} aria-hidden="true"><span className="fishing-bobber">🔴</span><span className="fishing-ripple">〰</span></div>
    <p className="fishing-message" role="status" aria-live="polite">{message}</p>
    <div className="fishing-stats"><span>Practice casts <b>{casts}</b></span><span>Good timing <b>{practiceCatches}</b></span></div>
    <div className="action-row">
      <button className="action-primary" onClick={cast} disabled={phase === "waiting" || phase === "bite"}>🎣 Cast line</button>
      <button className="action-harvest" onClick={reel} disabled={phase !== "bite"}>Reel in!</button>
    </div>
    {(phase === "caught" || phase === "missed") && <button className="fishing-reset" onClick={reset}>Practice again</button>}
    <small className="fishing-disclaimer">Practice only: no fish inventory, XP or NOVARA Tokens are awarded.</small>
  </section>;
}
