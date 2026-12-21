"use client";
// The "</> Code" dialog: tabs Pine Script v6, Python API and Webhook JSON, each a coloured sample with a Copy
// button. The arrow keys move between the tabs (the chapter keys leave tabs and dialogs alone).
import { useRef, useState } from "react";

import { CODE_SAMPLES, highlight } from "./codeSamples";
import GlassDialog from "./GlassDialog";

// One sample, coloured with CSS classes (explore-code-<kind>).
function Code({ sample }) {
  return (
    <pre className="explore-code" tabIndex={0} aria-label={`${sample.label} sample`}>
      <code>
        {highlight(sample.code, sample.id).map((piece, i) => (
          piece.kind ? <span key={i} className={`explore-code-${piece.kind}`}>{piece.text}</span> : piece.text
        ))}
      </code>
    </pre>
  );
}

export default function CodeDialog({ open, onClose, returnFocus }) {
  const [tab, setTab] = useState(0);
  const [copied, setCopied] = useState("");
  const tabs = useRef([]);
  const sample = CODE_SAMPLES[tab];

  // Left / Right / Home / End move between the tabs, as in every tab row.
  const onKeyDown = (event) => {
    const last = CODE_SAMPLES.length - 1;
    const moves = { ArrowRight: tab === last ? 0 : tab + 1, ArrowLeft: tab === 0 ? last : tab - 1, Home: 0, End: last };
    if (!(event.key in moves)) return;
    event.preventDefault();
    setTab(moves[event.key]);
    tabs.current[moves[event.key]]?.focus();
  };

  // Copy the open sample and say so (screen readers hear it too).
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sample.code);
      setCopied(`${sample.label} copied`);
    } catch {
      setCopied("Could not copy. Select the text and press Ctrl+C.");
    }
    setTimeout(() => setCopied(""), 2000);
  };

  return (
    <GlassDialog open={open} onClose={onClose} title="</> Code" className="explore-dialog--wide" returnFocus={returnFocus}>
      <div role="tablist" aria-label="Code samples" className="explore-tabs" onKeyDown={onKeyDown}>
        {CODE_SAMPLES.map((s, i) => (
          <button key={s.id} ref={(el) => { tabs.current[i] = el; }} type="button" role="tab" id={`code-tab-${s.id}`}
            aria-selected={i === tab} aria-controls="code-panel" tabIndex={i === tab ? 0 : -1}
            className="explore-tab" onClick={() => setTab(i)}>
            {s.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" id="code-panel" aria-labelledby={`code-tab-${sample.id}`} className="explore-code-panel">
        <Code sample={sample} />
        <div className="explore-code-foot">
          <span aria-live="polite" className="explore-code-status">{copied}</span>
          <button type="button" className="explore-pill" onClick={copy}>Copy {sample.label}</button>
        </div>
      </div>
    </GlassDialog>
  );
}
