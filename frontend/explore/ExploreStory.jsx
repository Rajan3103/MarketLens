"use client";
// The story on top of the 3D scene: a card that stays in the middle of the screen and shows the chapter you are on,
// and the empty tall div that gives the page its scroll (20 chapters × 130vh). The full glass chapter card, the
// top bar and the HUD come in the next steps; this card shows the chapter's kicker, title and lead.
import { brand, links } from "./content";
import useChapters, { SCROLL_HEIGHT } from "./useChapters";

// The fixed card with the current chapter, and the tall scroll space under it.
export default function ExploreStory() {
  const { chapter, count } = useChapters();
  return (
    <>
      <main id="main" className="explore-view">
        <div className="explore-card">
          <p className="explore-brand">{brand.name}</p>
          <p className="explore-sub">{brand.sub}</p>
          <div aria-live="polite" aria-atomic="true">
            <p className="explore-kicker" style={{ marginTop: "1.75rem", color: `var(--accent-${chapter.accent})` }}>
              {chapter.kicker}
            </p>
            <h1 className="explore-title">{chapter.title}</h1>
          </div>
          <p className="explore-lead">{chapter.lead}</p>
          <p className="explore-body">Chapter {chapter.id} of {count}. Scroll, or use the arrow keys.</p>
          <p style={{ marginTop: "1.5rem" }}>
            <a className="explore-pill" href={links.dashboard}>Open the dashboard →</a>
          </p>
        </div>
      </main>
      <div className="explore-scroll" style={{ height: SCROLL_HEIGHT }} aria-hidden="true" />
    </>
  );
}
