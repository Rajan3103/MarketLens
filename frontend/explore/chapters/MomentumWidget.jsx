"use client";
// The Module 08 widget (chapter 12): "Momentum Top-N" (emerald) against "Nifty 50" (grey), growth of 100, one point a
// month, from explore/data.json (a past backtest worked out in Python). The lines draw themselves when the chapter
// opens (not with reduced motion). "Top N: 10 / 20 / 30" picks the line. Labelled illustrative, and DEMO data when
// data.json says so.
import { useMemo, useState } from "react";

import { momentumWidget as text } from "../content";
import data from "../data.json";
import ExploreNote from "./ExploreNote";
import { linePath, onMonths, yearTicks } from "./lineChart";
import { niceTicks } from "./payoffText";
import useReducedMotion from "./useReducedMotion";

const M = data.momentum;
const NIFTY = M.nifty ? onMonths(M.months, M.nifty) : [];
const W = 480;
const H = 190;
const PAD = { left: 40, right: 10, top: 12, bottom: 22 };
const fmt = (v) => Math.round(v).toLocaleString("en-IN");

export default function MomentumWidget() {
  const [topN, setTopN] = useState(text.choices[1]);
  const still = useReducedMotion();
  const line = M.lines[topN];

  // Scales for the chart (the same for all three lines, so switching shows the real difference).
  const { x, y, yTicks } = useMemo(() => {
    const all = [...Object.values(M.lines).flatMap((l) => l.values), ...NIFTY.filter((v) => v !== null)];
    const lo = Math.min(...all);
    const hi = Math.max(...all);
    const room = (hi - lo) * 0.06;
    const [y0, y1] = [lo - room, hi + room];
    return {
      x: (i) => PAD.left + (i / (M.months.length - 1)) * (W - PAD.left - PAD.right),
      y: (v) => PAD.top + ((y1 - v) / (y1 - y0)) * (H - PAD.top - PAD.bottom),
      yTicks: niceTicks(y0, y1, 4),
    };
  }, []);

  const end = line.values[line.values.length - 1];
  const niftyEnd = [...NIFTY].reverse().find((v) => v !== null);
  const tags = [text.illustrative, M.demo && text.demo].filter(Boolean).join(" · ");
  const label = `${line.label}: 100 to ${fmt(end)}; ${text.nifty}: 100 to ${fmt(niftyEnd)} (${tags})`;
  return (
    <div className="explore-momentum">
      <div className="explore-segmented" role="group" aria-label={text.topN}>
        <span className="explore-segmented-label">{text.topN}:</span>
        {text.choices.map((n) => (
          <button key={n} type="button" aria-pressed={n === topN} className="explore-segment" onClick={() => setTopN(n)}>
            {n}
          </button>
        ))}
        <span className="explore-tag">{tags}</span>
      </div>
      <svg className="explore-payoff-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {yTicks.map((t) => (
          <g key={`y${t}`}>
            <line x1={PAD.left} x2={W - PAD.right} y1={y(t)} y2={y(t)} className="explore-chart-grid" />
            <text x={PAD.left - 6} y={y(t) + 3} textAnchor="end" className="explore-chart-label">{fmt(t)}</text>
          </g>
        ))}
        {yearTicks(M.months, 2).map((t) => (
          <text key={t.label} x={x(t.index)} y={H - 6} textAnchor="middle" className="explore-chart-label">{t.label}</text>
        ))}
        <path key={`nifty-${topN}`} d={linePath(NIFTY, x, y)} pathLength="1"
          className={`explore-line explore-line--nifty${still ? "" : " is-drawing"}`} />
        <path key={`top-${topN}`} d={linePath(line.values, x, y)} pathLength="1"
          className={`explore-line explore-line--momentum${still ? "" : " is-drawing"}`} />
      </svg>
      <ul className="explore-legend">
        <li><span className="explore-swatch explore-swatch--momentum" />{line.label}: 100 → {fmt(end)}
          {" "}<span className="explore-legend-muted">({text.cagr} {line.cagr_pct}%)</span></li>
        <li><span className="explore-swatch explore-swatch--nifty" />{M.nifty?.label || text.nifty}: 100 → {fmt(niftyEnd)}</li>
      </ul>
      <p className="explore-sample-note">{M.note} · {text.growth}</p>
      <ExploreNote />
    </div>
  );
}
