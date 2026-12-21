"use client";
// The story on top of the 3D scene: the top bar, the bottom HUD, the glass chapter card for the chapter you are on, the empty
// tall div that gives the page its scroll (20 chapters × 130vh), and the print-only book of all chapters.
// useChapters() is called once here (it owns the scroll and key listeners) and handed to the top bar.
import ChapterCard from "./chapters/ChapterCard";
import BottomHud from "./hud/BottomHud";
import TopBar from "./hud/TopBar";
import PrintBook from "./hud/PrintBook";
import useChapters, { SCROLL_HEIGHT } from "./useChapters";

// The top bar, the fixed chapter card, the bottom HUD, the tall scroll space and the print book.
export default function ExploreStory() {
  const nav = useChapters();
  return (
    <>
      <TopBar nav={nav} />
      <main id="main" className="explore-view">
        <ChapterCard chapter={nav.chapter} />
      </main>
      <BottomHud index={nav.index} count={nav.count} />
      <div className="explore-scroll" style={{ height: SCROLL_HEIGHT }} aria-hidden="true" />
      <PrintBook />
    </>
  );
}
