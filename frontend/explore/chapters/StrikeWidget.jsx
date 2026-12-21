"use client";
// The Module 02 strike inspector (chapter 06), like Octoflow's "Sucker Receptor": an inner glass card for one
// sample NIFTY call with its numbers, three chips (the strike below, the selected one, the one above), and
// "↯ Send Tick to Core", which lights that strike's rung on the creature's ladder and sends a bright pulse from the
// tip back to the core. All numbers come from explore/data.json (worked out in Python) and are labelled sample.
import { useState, useSyncExternalStore } from "react";

import { strikeWidget as text } from "../content";
import data from "../data.json";
import { sceneBridge } from "../sceneBridge";
import { distanceText, indian, neighbours, signed } from "./strikeText";

const STRIKES = data.strikes;

// One chip: a strike to pick (the selected one has the gold border); an empty slot at the end of the ladder.
function Chip({ row, selected, onPick }) {
  if (!row) return <span className="explore-chip explore-chip--empty" aria-hidden="true">—</span>;
  return (
    <button type="button" className={`explore-chip${selected ? " is-selected" : ""}`} aria-pressed={selected}
      onClick={() => onPick(row.offset)}>
      {row.strike}
    </button>
  );
}

export default function StrikeWidget({ chapter }) {
  const stage = useSyncExternalStore(sceneBridge.subscribe, sceneBridge.get, () => null);
  const [offset, setOffset] = useState(0);
  const [status, setStatus] = useState("");
  const { below, selected, above } = neighbours(STRIKES.strikes, offset);
  const tentacle = chapter.module;

  // Pick a strike: its numbers show, and its rung on the ladder lights up.
  const pick = (next) => {
    setOffset(next);
    setStatus("");
    const row = neighbours(STRIKES.strikes, next).selected;
    stage?.connectome.flashPoint(tentacle, row.rung);
  };

  // Light the rung, then send a bright pulse from the tip back to the core.
  const send = () => {
    stage.connectome.flashPoint(tentacle, selected.rung);
    stage.connectome.firePulse(tentacle, { reverse: true, color: "#ffffff", speed: 0.7 });
    setStatus(text.sent(selected.strike));
  };

  const rows = [
    [text.labels.spot, indian(STRIKES.spot)],
    [text.labels.distance, distanceText(selected.offset, STRIKES.step)],
    [text.labels.delta, selected.delta.toFixed(2)],
    [text.labels.theta, `${selected.theta.toFixed(2)} / day`],
    [text.labels.oi, indian(selected.oi)],
    [text.labels.oiChange, signed(selected.oi_change)],
  ];
  return (
    <div className="explore-strike">
      <div className="explore-inner-card">
        <div className="explore-strike-head">
          <span className="explore-strike-title">{text.title(selected.strike, STRIKES.type)}</span>
          <span className="explore-badge">{text.badge(STRIKES.iv_pct)}</span>
          <span className="explore-sample">{text.sample}</span>
        </div>
        <dl className="explore-strike-rows" aria-live="polite">
          {rows.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}
        </dl>
        <p className="explore-sample-note">{STRIKES.note}</p>
      </div>
      <div className="explore-strike-actions">
        <div className="explore-chips" role="group" aria-label={text.chips}>
          <Chip row={below} onPick={pick} />
          <Chip row={selected} selected onPick={pick} />
          <Chip row={above} onPick={pick} />
        </div>
        <button type="button" className="explore-pill-white" onClick={send} disabled={!stage}
          title={stage ? undefined : "The 3D scene is not available"}>
          {text.send}
        </button>
      </div>
      <p className="explore-strike-status" aria-live="polite">{status}</p>
    </div>
  );
}
