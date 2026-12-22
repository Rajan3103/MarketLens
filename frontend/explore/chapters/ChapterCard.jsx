"use client";
// The glass card with the active chapter: kicker, title, lead, body, the stats row, and the chapter's widget.
// When the chapter changes the old content fades out and slides up, then the new one fades in (about 450 ms in all,
// CSS transitions only; no movement for visitors who asked for reduced motion).
import { useEffect, useState } from "react";

import { hud } from "../content";
import data from "../data.json";
import { periodText, statText } from "./cardText";
import { FULL_WIDGETS, OWN_STATS, WIDE_WIDGETS, WIDGETS } from "./widgets";

const HALF = 225;              // ms: the fade out, then the same for the fade in

// One stat: a 2px line on the left in its colour, the value in that colour and the label in muted capitals.
function Stat({ stat }) {
  return (
    <div className="explore-stat" style={{ "--stat-colour": `var(--accent-${stat.color})` }}>
      <span className="explore-stat-value">{statText(stat, data)}</span>
      <span className="explore-stat-label">{stat.label}</span>
    </div>
  );
}

// The content of one chapter (what fades in and out).
function ChapterContent({ chapter }) {
  const Widget = WIDGETS[chapter.interactive];
  const period = periodText(chapter.period, data);
  const demo = chapter.interactive === "claim" && data.claim?.demo;
  if (FULL_WIDGETS.has(chapter.interactive)) return <Widget chapter={chapter} />;
  return (
    <>
      <p className="explore-kicker" style={{ color: `var(--accent-${chapter.accent})` }}>{chapter.kicker}</p>
      <h1 id="chapter-title" className="explore-title">{chapter.title}</h1>
      <p className="explore-lead">{chapter.lead}</p>
      <p className="explore-body">{chapter.body}</p>
      {chapter.rules && (
        <ol className="explore-rules">
          {chapter.rules.map((rule) => <li key={rule}>{rule}</li>)}
        </ol>
      )}
      {Widget && <div className="explore-widget"><Widget chapter={chapter} /></div>}
      {chapter.stats.length > 0 && !OWN_STATS.has(chapter.interactive) && (
        <div className="explore-stats">
          {chapter.stats.map((stat) => <Stat key={stat.label} stat={stat} />)}
        </div>
      )}
      {(period || demo) && !OWN_STATS.has(chapter.interactive) && (
        <p className="explore-period">{[period && `Period: ${period}`, demo && "DEMO data"].filter(Boolean).join(" · ")}</p>
      )}
      {chapter.id === 1 && <p className="explore-hint">{hud.scrollHint}</p>}
    </>
  );
}

// The card for `chapter`; it keeps showing the old chapter while that fades out.
export default function ChapterCard({ chapter }) {
  const [shown, setShown] = useState(chapter);
  const [entering, setEntering] = useState(false);
  const leaving = shown.id !== chapter.id;

  // After the fade out, swap in the new chapter, invisible and a little lower.
  useEffect(() => {
    if (!leaving) return undefined;
    const timer = setTimeout(() => {
      setShown(chapter);
      setEntering(true);
    }, HALF);
    return () => clearTimeout(timer);
  }, [leaving, chapter]);

  // Two frames later (so the browser has drawn it there), let it fade in.
  useEffect(() => {
    if (!entering) return undefined;
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => setEntering(false)); });
    return () => cancelAnimationFrame(frame);
  }, [entering]);

  const phase = leaving ? " is-leaving" : entering ? " is-entering" : "";
  const side = WIDE_WIDGETS.has(shown.interactive) ? " explore-card--side"
    : FULL_WIDGETS.has(shown.interactive) ? " explore-card--full" : "";
  return (
    <article className={`explore-card explore-chapter${side}`} aria-labelledby="chapter-title">
      <p className="sr-only" aria-live="polite">{`Chapter ${chapter.id} of 20: ${chapter.title}`}</p>
      <div className={`explore-chapter-inner${phase}`}>
        <ChapterContent chapter={shown} />
      </div>
    </article>
  );
}
