"use client";
// The story on top of the 3D scene: the glass chapter card for the chapter you are on, and the empty tall div that
// gives the page its scroll (20 chapters × 130vh). Until the top bar arrives (Prompt 7), a small corner link leads
// back to the dashboard.
import ChapterCard from "./chapters/ChapterCard";
import { brand, links } from "./content";
import useChapters, { SCROLL_HEIGHT } from "./useChapters";

// The fixed chapter card, the corner link and the tall scroll space under them.
export default function ExploreStory() {
  const { chapter } = useChapters();
  return (
    <>
      <main id="main" className="explore-view">
        <ChapterCard chapter={chapter} />
      </main>
      <a className="explore-pill explore-corner" href={links.dashboard}>{brand.name} · Open the dashboard →</a>
      <div className="explore-scroll" style={{ height: SCROLL_HEIGHT }} aria-hidden="true" />
    </>
  );
}
