"use client";
// The top bar of /explore. Left: the glowing dot and the MARKETLENS logo (a link back to the first chapter).
// Right: one glass pill with ← Prev, the counter "05 / 20", Next →, ▶ Auto-Tour, ◈ Modules (the 12 cards inside the
// tour), </> Code, Project PDF and "Open Modules →" (a link to the real Modules page, /modules). On phones (below 768px) only the logo, the counter and a ☰ button that opens the others in a sheet.
//
//   <TopBar nav={useChapters()} />      (nav: index, count, goTo, next, previous)
import { useRef, useState } from "react";

import { brand, hud, links } from "../content";
import CodeDialog from "./CodeDialog";
import GlassDialog from "./GlassDialog";
import ModulesDialog from "./ModulesDialog";
import useAutoTour from "./useAutoTour";

const two = (n) => String(n).padStart(2, "0");

// "05 / 20": the number white, the total muted; screen readers hear "Chapter 5 of 20".
function Counter({ index, count }) {
  return (
    <span className="explore-counter">
      <span aria-hidden="true"><span className="explore-counter-now">{two(index + 1)}</span> / {two(count)}</span>
      <span className="sr-only">Chapter {index + 1} of {count}</span>
    </span>
  );
}

// The buttons after the counter (in the pill on wide screens, in the sheet on phones; `done` closes the sheet).
function Actions({ tour, openModules, openCode, done = () => {} }) {
  return (
    <>
      <button type="button" className="explore-hud-btn explore-hud-btn--gold" data-tour-button aria-pressed={tour.playing}
        onClick={() => { done(); tour.toggle(); }}>
        {tour.playing ? hud.pause : hud.autoTour}
      </button>
      <button type="button" className="explore-hud-btn" onClick={openModules}>{hud.modules}</button>
      <button type="button" className="explore-hud-btn" onClick={openCode}>{hud.code}</button>
      <button type="button" className="explore-hud-btn" onClick={() => { done(); window.print(); }}>{hud.pdf}</button>
      <a className="explore-hud-btn explore-hud-btn--gold" href={links.dashboard} data-modules-link>{hud.openModules}</a>
    </>
  );
}

export default function TopBar({ nav }) {
  const { index, count, goTo, next, previous } = nav;
  const tour = useAutoTour({ index, count, next, goTo });
  const [dialog, setDialog] = useState(null);           // "modules", "code", "sheet" or null
  const [viaSheet, setViaSheet] = useState(false);      // opened from the phone sheet: focus returns to ☰
  const menu = useRef(null);
  const closeDialog = () => setDialog(null);
  const open = (name) => () => { setViaSheet(dialog === "sheet"); setDialog(name); };

  return (
    <header className="explore-topbar">
      <a className="explore-logo" href="/explore" onClick={(event) => { event.preventDefault(); tour.stop(); goTo(0); }}>
        <span className="explore-logo-dot" aria-hidden="true" />
        <span>
          <span className="explore-brand">{brand.name}</span>
          <span className="explore-sub">{brand.sub}</span>
        </span>
      </a>

      <nav className="explore-hud-pill" aria-label="Chapters">
        <button type="button" className="explore-hud-btn explore-wide-only" onClick={previous} disabled={index === 0}>
          {hud.prev}
        </button>
        <Counter index={index} count={count} />
        <button type="button" className="explore-hud-btn explore-wide-only" onClick={next} disabled={index === count - 1}>
          {hud.next}
        </button>
        <span className="explore-wide-only explore-hud-group">
          <Actions tour={tour} openModules={open("modules")} openCode={open("code")} />
        </span>
        <button ref={menu} type="button" className="explore-hud-btn explore-phone-only" aria-label="Menu"
          aria-haspopup="dialog" aria-expanded={dialog === "sheet"} onClick={() => setDialog("sheet")}>
          ☰
        </button>
      </nav>

      <GlassDialog open={dialog === "sheet"} onClose={() => setDialog((d) => (d === "sheet" ? null : d))} title="Menu"
        className="explore-sheet">
        <div className="explore-sheet-grid">
          <button type="button" className="explore-hud-btn" onClick={() => { closeDialog(); previous(); }}
            disabled={index === 0}>{hud.prev}</button>
          <button type="button" className="explore-hud-btn" onClick={() => { closeDialog(); next(); }}
            disabled={index === count - 1}>{hud.next}</button>
          <Actions tour={tour} openModules={open("modules")} openCode={open("code")} done={closeDialog} />
        </div>
      </GlassDialog>
      <ModulesDialog open={dialog === "modules"} onClose={closeDialog} goTo={goTo} returnFocus={viaSheet ? menu : null} />
      <CodeDialog open={dialog === "code"} onClose={closeDialog} returnFocus={viaSheet ? menu : null} />
    </header>
  );
}
