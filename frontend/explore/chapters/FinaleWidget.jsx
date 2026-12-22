"use client";
// Chapter 20: the wide dashboard card, "All 12 Modules Working as One." It draws the whole card itself:
//   - the header (kicker, badge, title, lead)
//   - Paper / Live chips (a display only, a simulation), the gold Market Pulse Burst and the violet Rotate View
//   - the data highway bar
//   - 12 module cards, each with 8 dots that light up as pulses pass along its tentacle in the 3D scene
//   - the stats from content.js, a sample feed (a new line every 2 seconds, the newest 8 kept) and "Open the dashboard"
//   - under the card: the historical note and the disclaimer.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { chapters, disclaimer, historicalNote, links, finaleWidget as text } from "../content";
import data from "../data.json";
import { sceneBridge } from "../sceneBridge";
import { statText } from "./cardText";
import { litDots, moduleCards, pushLine } from "./finaleText";

const DOTS = 8;
const DOT_MS = 100;            // the dots follow the pulses 10 times a second
const PULSE_COUNT = 200;       // the same burst as the HUD's Market Pulse button
const CARDS = moduleCards(chapters, text.metrics);
const FIRST_LINES = 3;

// One module card: dot, name and nickname, Active pill, group, the 8 pulse dots and its metric.
function ModuleCard({ card }) {
  return (
    <li className="explore-mod" style={{ "--mod-colour": `var(--accent-${card.colour})` }}>
      <div className="explore-mod-head">
        <span className="explore-mod-dot" aria-hidden="true" />
        <span className="explore-mod-number">{card.number}</span>
        <span className="explore-mod-pill">{text.active}</span>
      </div>
      <p className="explore-mod-name">{card.name}</p>
      <p className="explore-mod-nick">{card.nickname} · {card.group}</p>
      <div className="explore-mod-dots" data-module={card.module} aria-hidden="true">
        {Array.from({ length: DOTS }, (_, i) => <span key={i} />)}
      </div>
      <p className="explore-mod-metric">
        <strong>{card.metric.value}</strong> {card.metric.label}
        {card.metric.sample && <span className="explore-mod-sample"> · {text.sample}</span>}
      </p>
    </li>
  );
}

export default function FinaleWidget({ chapter }) {
  const stage = useSyncExternalStore(sceneBridge.subscribe, sceneBridge.get, () => null);
  const [mode, setMode] = useState("paper");
  const [spinning, setSpinning] = useState(false);
  const [feed, setFeed] = useState(() => text.feed.slice(0, FIRST_LINES).map((line, i) => ({ id: i, line })));
  const grid = useRef(null);

  // A new sample feed line every 2 seconds (the newest 8 kept).
  useEffect(() => {
    let next = FIRST_LINES;
    const timer = setInterval(() => {
      const item = { id: next, line: text.feed[next % text.feed.length] };
      next += 1;
      setFeed((lines) => pushLine(lines, item, text.feedMax));
    }, text.feedMs);
    return () => clearInterval(timer);
  }, []);

  // Light each card's dots where pulses are on its tentacle (straight on the page, no React re-render).
  useEffect(() => {
    const pulse = stage?.connectome?.pulse;
    if (!pulse || !grid.current) return undefined;
    const rows = [...grid.current.querySelectorAll(".explore-mod-dots")];
    const timer = setInterval(() => {
      for (const row of rows) {
        const lit = litDots(pulse, Number(row.dataset.module), DOTS);
        [...row.children].forEach((dot, i) => dot.classList.toggle("is-lit", lit[i]));
      }
    }, DOT_MS);
    return () => clearInterval(timer);
  }, [stage]);

  // Rotate View: the camera turns slowly around the creature; it stops when the button is pressed again or the
  // chapter closes.
  useEffect(() => {
    const rig = stage?.rig;
    if (!rig) return undefined;
    rig.setSpin(spinning);
    return () => rig.setSpin(false);
  }, [stage, spinning]);

  const noScene = stage ? undefined : "The 3D scene is not available";
  return (
    <div className="explore-finale">
      <section className="explore-finale-panel">
        <header className="explore-finale-head">
          <p className="explore-kicker" style={{ color: `var(--accent-${chapter.accent})` }}>{chapter.kicker}</p>
          <span className="explore-finale-badge">{chapter.badge}</span>
          <h1 id="chapter-title" className="explore-title">{chapter.title}</h1>
          <p className="explore-lead">{chapter.lead}</p>
        </header>

        <div className="explore-finale-controls">
          <div className="explore-finale-modes" role="group" aria-label={`Trading mode (${text.simulation})`}>
            {[["paper", text.paper], ["live", text.live]].map(([key, label]) => (
              <button key={key} type="button" className={`explore-finale-mode is-${key}`}
                aria-pressed={mode === key} onClick={() => setMode(key)}>{label}</button>
            ))}
            <span className="explore-finale-sim">{text.simulation}</span>
          </div>
          <div className="explore-finale-actions">
            <button type="button" className="explore-finale-btn is-gold" disabled={!stage} title={noScene}
              onClick={() => stage?.connectome.burst(PULSE_COUNT)}>{text.burst}</button>
            <button type="button" className="explore-finale-btn is-violet" disabled={!stage?.rig} title={noScene}
              aria-pressed={spinning} onClick={() => setSpinning((on) => !on)}>{text.rotate}</button>
          </div>
        </div>
        {mode === "live" && <p className="explore-finale-live">{text.liveNote}</p>}

        <div className="explore-highway">
          <span>{text.highway}</span>
          <span className="explore-highway-bar" aria-hidden="true" />
          <span>{text.rate}</span>
        </div>

        <ul className="explore-mods" ref={grid}>
          {CARDS.map((card) => <ModuleCard key={card.module} card={card} />)}
        </ul>

        <div className="explore-finale-bottom">
          <div className="explore-finale-stats">
            {chapter.stats.map((s) => (
              <div key={s.label} className="explore-stat" style={{ "--stat-colour": `var(--accent-${s.color})` }}>
                <span className="explore-stat-value">{statText(s, data)}</span>
                <span className="explore-stat-label">{s.label}</span>
              </div>
            ))}
          </div>
          <div className="explore-feed">
            <p className="explore-feed-title">{text.feedTitle}</p>
            <ol className="explore-feed-lines" aria-live="off">
              {feed.map((item) => <li key={item.id}>{item.line}</li>)}
            </ol>
          </div>
          <a className="explore-finale-open" href={links.dashboard}>{text.dashboard}</a>
        </div>
      </section>
      <p className="explore-finale-notes">{historicalNote}<br />{disclaimer}</p>
    </div>
  );
}
