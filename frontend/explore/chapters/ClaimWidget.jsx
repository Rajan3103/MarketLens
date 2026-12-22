"use client";
// The Module 09 widget (chapter 13): "Check a claim". Three numbers count up from 0 when the chapter opens: what was
// claimed, what the same rules made without costs, and with costs and tax (from explore/data.json, worked out in
// Python with the ETF page's own claim check), with the period. A ring of 5 ETF chips turns slowly; the best 2 by
// momentum score glow emerald, and the creature's ring of 5 orbs lights the same two. Reduced motion: the final
// numbers at once, nothing turns.
import { useEffect, useState, useSyncExternalStore } from "react";

import { claimWidget as text } from "../content";
import data from "../data.json";
import { sceneBridge } from "../sceneBridge";
import { formatDate, formatPct, periodText } from "./cardText";
import ExploreNote from "./ExploreNote";
import { counted, ringSpot } from "./lineChart";
import useReducedMotion from "./useReducedMotion";

const C = data.claim;
const COUNT_MS = 1600;
const GLOW_MS = 1400;
const NUMBERS = [
  { label: text.claimed, value: C.claimed_pct, colour: "gold" },
  { label: text.noCosts, value: C.no_costs_pct, colour: "cyan" },
  { label: text.withCosts, value: C.with_costs_pct, colour: "emerald" },
];

export default function ClaimWidget({ chapter }) {
  const still = useReducedMotion();
  const stage = useSyncExternalStore(sceneBridge.subscribe, sceneBridge.get, () => null);
  const [t, setT] = useState(0);
  const shown = still ? 1 : t;

  // Count up over 1.6 s (one state update per frame, only while counting).
  useEffect(() => {
    if (still) return undefined;
    let frame = 0;
    const start = performance.now();
    const step = (now) => {
      const next = Math.min((now - start) / COUNT_MS, 1);
      setT(next);
      if (next < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [still]);

  // The same two ETFs glow on the creature's ring of 5 orbs (again and again, or once with reduced motion).
  useEffect(() => {
    const connectome = stage?.connectome;
    if (!connectome) return undefined;
    const glow = () => C.ring.top.forEach((symbol) => connectome.flashPoint(chapter.module, C.ring.symbols.indexOf(symbol)));
    glow();
    if (still) return undefined;
    const timer = setInterval(glow, GLOW_MS);
    return () => clearInterval(timer);
  }, [stage, still, chapter.module]);

  const period = periodText({ data: "claim.period" }, data);
  return (
    <div className="explore-claim">
      <div className="explore-claim-grid">
        <div>
          <p className="explore-claim-title">{text.title}</p>
          <dl className="explore-claim-numbers">
            {NUMBERS.map((n) => (
              <div key={n.label} style={{ "--stat-colour": `var(--accent-${n.colour})` }}>
                <dt>{n.label}</dt>
                <dd>
                  <span aria-hidden="true">{formatPct(counted(n.value, shown))}</span>
                  <span className="sr-only">{formatPct(n.value)}</span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <div className={`explore-ring${still ? "" : " is-turning"}`} role="img"
          aria-label={`${C.ring.symbols.join(", ")}. Glowing: ${C.ring.top.join(" and ")}.`}>
          {C.ring.symbols.map((symbol, i) => {
            const [cx, cy] = ringSpot(i, C.ring.symbols.length, 76);
            const top = C.ring.top.includes(symbol);
            return (
              <span key={symbol} className={`explore-ring-chip${top ? " is-top" : ""}`}
                style={{ "--x": `${cx}px`, "--y": `${cy}px` }}>
                <span>{symbol}</span>
              </span>
            );
          })}
        </div>
      </div>
      <p className="explore-claim-disclaimer">{text.disclaimer}</p>
      <p className="explore-sample-note">
        {text.period}: {period}{C.demo ? ` · ${text.demo}` : ""} · {text.ring(formatDate(C.ring.as_of))}
      </p>
      <ExploreNote />
    </div>
  );
}
