"use client";
// The "◈ Modules" dialog: the 12 module cards (number, nickname, name and group colour). Clicking one closes the
// dialog and flies to that module's chapter.
import { chapters, links } from "../content";
import GlassDialog from "./GlassDialog";

const MODULES = chapters.map((chapter, index) => ({ chapter, index })).filter(({ chapter }) => chapter.module != null);

export default function ModulesDialog({ open, onClose, goTo, returnFocus }) {
  // Jump to a module's chapter (the dialog closes first, so the focus goes back to the opener).
  const jump = (index) => {
    onClose();
    goTo(index);
  };
  return (
    <GlassDialog open={open} onClose={onClose} title="◈ The 12 modules" className="explore-dialog--wide" returnFocus={returnFocus}>
      <ul className="explore-modules">
        {MODULES.map(({ chapter, index }) => (
          <li key={chapter.id}>
            <button type="button" className="explore-module" style={{ "--module-colour": `var(--accent-${chapter.accent})` }}
              onClick={() => jump(index)}>
              <span className="explore-module-num">MOD-{String(chapter.module + 1).padStart(2, "0")} · {chapter.group}</span>
              <span className="explore-module-nick">{chapter.title.replace(/^Module \d+: /, "")}</span>
              <span className="explore-module-name">{chapter.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="explore-dialog-foot"><a className="explore-pill" href={links.dashboard}>Open the Modules page →</a></p>
    </GlassDialog>
  );
}
