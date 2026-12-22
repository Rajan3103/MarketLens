"use client";
// The loading screen of /explore: dark, "MARKETLENS" in the middle, a thin cyan bar and four boot lines that type out.
// The scene is built in code, so the bar follows four steps (bootStore): the 3D script loaded, the fonts ready, the
// scene built, the first frame drawn. When all are done it fades out, but it always stays at least 900 ms so it
// never just flashes. With reduced motion the lines appear at once (no typing). If something never finishes (a
// broken download), it goes away after 10 seconds anyway, so the story stays readable.
import { useEffect, useState, useSyncExternalStore } from "react";

import { bootStore } from "./bootStore";
import { MIN_SHOW_MS, TYPE_MS, bootProgress, readyToHide, totalChars, typedLines } from "./bootText";
import useReducedMotion from "./chapters/useReducedMotion";
import { loader as text } from "./content";

const FADE_MS = 450;
const MAX_SHOW_MS = 10000;
const TOTAL = totalChars(text.lines);

export default function LoadingScreen() {
  const done = useSyncExternalStore(bootStore.subscribe, bootStore.get, bootStore.get);
  const still = useReducedMotion();
  const [minPassed, setMinPassed] = useState(false);
  const [giveUp, setGiveUp] = useState(false);
  const [chars, setChars] = useState(0);
  const [gone, setGone] = useState(false);
  const hiding = giveUp || readyToHide(done, minPassed ? MIN_SHOW_MS : 0);

  // On opening: wait for the fonts, start the 900 ms minimum and the 10 s fallback.
  useEffect(() => {
    let open = true;
    if (document.fonts?.ready) document.fonts.ready.then(() => open && bootStore.mark("fonts"));
    else bootStore.mark("fonts");
    const min = setTimeout(() => setMinPassed(true), MIN_SHOW_MS);
    const max = setTimeout(() => setGiveUp(true), MAX_SHOW_MS);
    return () => {
      open = false;
      clearTimeout(min);
      clearTimeout(max);
    };
  }, []);

  // Type the boot lines (not with reduced motion: then they are all shown at once). The count comes from the time
  // passed, so the typing keeps up even when building the scene keeps the browser busy for a moment.
  useEffect(() => {
    if (still) return undefined;
    const start = performance.now();
    let timer = 0;
    const tick = () => {
      const next = Math.min(TOTAL, Math.floor((performance.now() - start) / TYPE_MS));
      setChars(next);
      if (next < TOTAL) timer = setTimeout(tick, TYPE_MS);
    };
    timer = setTimeout(tick, TYPE_MS);
    return () => clearTimeout(timer);
  }, [still]);

  // After the fade, take the screen away completely.
  useEffect(() => {
    if (!hiding) return undefined;
    const timer = setTimeout(() => setGone(true), still ? 0 : FADE_MS);
    return () => clearTimeout(timer);
  }, [hiding, still]);

  if (gone) return null;
  const shownChars = still ? TOTAL : chars;
  const lines = typedLines(text.lines, shownChars);
  const percent = Math.round(bootProgress(done) * 100);
  return (
    <div className={`explore-loader${hiding ? " is-hiding" : ""}`}>
      <p className="explore-loader-brand">{text.brand}</p>
      <div className="explore-loader-bar" role="progressbar" aria-label={text.label} aria-valuemin={0}
        aria-valuemax={100} aria-valuenow={percent}>
        <span style={{ transform: `scaleX(${percent / 100})` }} />
      </div>
      <ol className="explore-loader-lines" aria-hidden="true">
        {lines.map((line, i) => (
          <li key={text.lines[i]}>
            {line}
            {i === lines.length - 1 && shownChars < TOTAL && <span className="explore-loader-caret">▍</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}
