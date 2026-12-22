"use client";
// The Module 04 payoff widget (chapter 08): tabs Straddle | Strangle | Iron Condor | Custom, a payoff-at-expiry
// chart (emerald above zero, rose below), the legs, and max profit, max loss and breakevens. Every curve comes from
// explore/data.json (worked out in Python); Custom only adds leg curves together (explore/addCurves.js). The
// creature's Module 04 tip changes into the same shape (connectome.morphTip).
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";

import { curvePoints, curveStats, tipShape } from "../addCurves";
import { payoffWidget as text } from "../content";
import data from "../data.json";
import { sceneBridge } from "../sceneBridge";
import ExploreNote from "./ExploreNote";
import { legKey, niceTicks, parseLegKey, rupees, strikeLabel } from "./payoffText";
import { indian } from "./strikeText";

const PAYOFF = data.payoff;
const OFFSETS = PAYOFF.strikes.map((strike) => Math.round((strike - PAYOFF.atm) / PAYOFF.step));
const W = 480;
const H = 180;
const VIEW_PCT = 3;                // the chart and the 3D tip show spot ± 3% (all strikes and breakevens are inside)
const LOW = PAYOFF.spot * (1 - VIEW_PCT / 100);
const HIGH = PAYOFF.spot * (1 + VIEW_PCT / 100);

// Only the points inside the view.
const inView = (points) => points.filter(([x]) => x >= LOW && x <= HIGH);
const PAD = { left: 62, right: 10, top: 10, bottom: 24 };

// The payoff chart: zero line, profit area in emerald, loss area in rose, spot and breakevens marked.
function PayoffChart({ points, breakevens, label }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const [xMin, xMax] = [Math.min(...xs), Math.max(...xs)];
  const lo = Math.min(0, ...ys);
  const hi = Math.max(0, ...ys);
  const room = (hi - lo || 1) * 0.08;
  const [yMin, yMax] = [lo - room, hi + room];
  const x = (v) => PAD.left + ((v - xMin) / (xMax - xMin)) * (W - PAD.left - PAD.right);
  const y = (v) => PAD.top + ((yMax - v) / (yMax - yMin)) * (H - PAD.top - PAD.bottom);
  const line = points.map(([px, py], i) => `${i ? "L" : "M"}${x(px).toFixed(1)},${y(py).toFixed(1)}`).join("");
  const area = `${line}L${x(xMax).toFixed(1)},${y(0).toFixed(1)}L${x(xMin).toFixed(1)},${y(0).toFixed(1)}Z`;
  const zero = y(0);
  return (
    <svg className="explore-payoff-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <defs>
        <clipPath id={`${id}up`}><rect x="0" y="0" width={W} height={zero} /></clipPath>
        <clipPath id={`${id}down`}><rect x="0" y={zero} width={W} height={H - zero} /></clipPath>
      </defs>
      {niceTicks(yMin, yMax, 4).map((t) => (
        <g key={`y${t}`}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="explore-chart-grid" />
          <text x={PAD.left - 6} y={y(t) + 3} textAnchor="end" className="explore-chart-label">{rupees(t)}</text>
        </g>
      ))}
      {niceTicks(xMin, xMax, 4).map((t) => (
        <text key={`x${t}`} x={x(t)} y={H - 6} textAnchor="middle" className="explore-chart-label">{indian(t)}</text>
      ))}
      <path d={area} clipPath={`url(#${id}up)`} className="explore-chart-profit" />
      <path d={area} clipPath={`url(#${id}down)`} className="explore-chart-loss" />
      <line x1={PAD.left} x2={W - PAD.right} y1={zero} y2={zero} className="explore-chart-zero" />
      <line x1={x(PAYOFF.spot)} x2={x(PAYOFF.spot)} y1={PAD.top} y2={H - PAD.bottom} className="explore-chart-spot" />
      <text x={x(PAYOFF.spot) + 4} y={PAD.top + 10} className="explore-chart-label">{text.spot} {indian(PAYOFF.spot)}</text>
      <path d={line} className="explore-chart-line" />
      {breakevens.filter((b) => b >= xMin && b <= xMax).map((b) => (
        <circle key={b} cx={x(b)} cy={zero} r="3.5" className="explore-chart-even" />
      ))}
    </svg>
  );
}

// One leg: read-only for the templates; for Custom, BUY/SELL, CE/PE and the strike can be changed.
function LegRow({ legKeyName, editable, onChange, onRemove, canRemove }) {
  const leg = PAYOFF.legs[legKeyName];
  const parts = parseLegKey(legKeyName);
  const set = (change) => onChange(legKey({ ...parts, ...change }));
  return (
    <li className="explore-leg">
      {editable ? (
        <>
          <select aria-label="Buy or sell" value={parts.side} onChange={(e) => set({ side: e.target.value })}>
            <option>BUY</option><option>SELL</option>
          </select>
          <select aria-label="Call or put" value={parts.type} onChange={(e) => set({ type: e.target.value })}>
            <option>CE</option><option>PE</option>
          </select>
          <select aria-label="Strike" value={parts.offset} onChange={(e) => set({ offset: Number(e.target.value) })}>
            {OFFSETS.map((o, i) => <option key={o} value={o}>{strikeLabel(o, PAYOFF.strikes[i])}</option>)}
          </select>
        </>
      ) : (
        <span className={`explore-leg-fixed ${parts.side === "BUY" ? "is-buy" : "is-sell"}`}>
          {parts.side} {parts.type} {strikeLabel(parts.offset, leg.strike)}
        </span>
      )}
      <span className="explore-leg-premium">₹{leg.premium.toFixed(2)} <span>{text.premium}</span></span>
      {editable && (
        <button type="button" className="explore-leg-remove" onClick={onRemove} disabled={!canRemove}
          aria-label={`${text.removeLeg} ${parts.side} ${parts.type} ${strikeLabel(parts.offset, leg.strike)}`}>✕</button>
      )}
    </li>
  );
}

export default function PayoffWidget({ chapter }) {
  const stage = useSyncExternalStore(sceneBridge.subscribe, sceneBridge.get, () => null);
  const [tab, setTab] = useState(text.tabs[0].id);
  const [custom, setCustom] = useState(PAYOFF.templates.short_straddle.legs);
  const tabRefs = useRef([]);
  const isCustom = tab === "custom";
  const template = PAYOFF.templates[tab];
  const keys = isCustom ? custom : template.legs;
  const all = useMemo(() => curvePoints(PAYOFF, keys), [keys]);
  const points = useMemo(() => inView(all), [all]);
  const stats = isCustom ? curveStats(all)
    : { maxProfit: template.max_profit, maxLoss: template.max_loss, breakevens: template.breakevens };

  // The creature's Module 04 tip takes the new payoff shape (the same view as the chart).
  const shape = useMemo(() => tipShape(points), [points]);
  useEffect(() => {
    stage?.connectome.morphTip(chapter.module, shape, 600);
  }, [stage, shape, chapter.module]);

  // Custom starts from the strategy that was showing.
  const pickTab = (id) => {
    if (id === "custom" && !isCustom) setCustom(template.legs);
    setTab(id);
  };

  // Left / Right / Home / End move between the tabs.
  const onTabKey = (event) => {
    const at = text.tabs.findIndex((t) => t.id === tab);
    const last = text.tabs.length - 1;
    const moves = { ArrowRight: at === last ? 0 : at + 1, ArrowLeft: at === 0 ? last : at - 1, Home: 0, End: last };
    if (!(event.key in moves)) return;
    event.preventDefault();
    pickTab(text.tabs[moves[event.key]].id);
    tabRefs.current[moves[event.key]]?.focus();
  };

  const evens = stats.breakevens.length ? stats.breakevens.map((b) => indian(b)).join(" · ") : text.none;
  const label = `${text.chart}: ${text.stats.maxProfit} ${rupees(stats.maxProfit, text.unlimited)}, `
    + `${text.stats.maxLoss} ${rupees(stats.maxLoss, text.unlimited)}, ${text.stats.breakevens} ${evens}`;
  return (
    <div className="explore-payoff">
      <div role="tablist" aria-label="Strategy" className="explore-tabs" onKeyDown={onTabKey}>
        {text.tabs.map((t, i) => (
          <button key={t.id} ref={(el) => { tabRefs.current[i] = el; }} type="button" role="tab" id={`payoff-tab-${t.id}`}
            aria-selected={t.id === tab} aria-controls="payoff-panel" tabIndex={t.id === tab ? 0 : -1}
            className="explore-tab" onClick={() => pickTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="payoff-panel" aria-labelledby={`payoff-tab-${tab}`}>
        <PayoffChart points={points} breakevens={stats.breakevens} label={label} />
        <ul className="explore-legs" aria-label={text.legs}>
          {keys.map((key, i) => (
            <LegRow key={`${i}-${isCustom}`} legKeyName={key} editable={isCustom} canRemove={keys.length > 1}
              onChange={(next) => setCustom(custom.map((k, j) => (j === i ? next : k)))}
              onRemove={() => setCustom(custom.filter((_, j) => j !== i))} />
          ))}
        </ul>
        {isCustom && custom.length < text.maxLegs && (
          <button type="button" className="explore-pill" onClick={() => setCustom([...custom, "BUY-CE+0"])}>
            {text.addLeg}
          </button>
        )}
        <div className="explore-stats explore-payoff-stats" aria-live="polite">
          <div className="explore-stat" style={{ "--stat-colour": "var(--accent-emerald)" }}>
            <span className="explore-stat-value">{rupees(stats.maxProfit, text.unlimited)}</span>
            <span className="explore-stat-label">{text.stats.maxProfit}</span>
          </div>
          <div className="explore-stat" style={{ "--stat-colour": "var(--accent-rose)" }}>
            <span className="explore-stat-value">{rupees(stats.maxLoss, text.unlimited)}</span>
            <span className="explore-stat-label">{text.stats.maxLoss}</span>
          </div>
          <div className="explore-stat" style={{ "--stat-colour": "var(--accent-gold)" }}>
            <span className="explore-stat-value explore-stat-value--small">{evens}</span>
            <span className="explore-stat-label">{text.stats.breakevens}</span>
          </div>
        </div>
      </div>
      <p className="explore-sample-note">{PAYOFF.note} · NIFTY, 1 lot = {PAYOFF.lot_size}</p>
      <ExploreNote />
    </div>
  );
}
