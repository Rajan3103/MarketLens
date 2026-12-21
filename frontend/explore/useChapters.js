"use client";
// The chapter flight for React: scrolling the page (20 × 130vh tall) moves the progress in the chapter store,
// the arrow keys / Page Up / Page Down / Home / End scroll smoothly to a chapter, and the component re-renders
// only when the chapter number changes (the 3D camera reads the progress itself, every frame).
//
//   const { index, chapter, goTo, next, previous } = useChapters();
import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

import { CHAPTER_COUNT, CHAPTER_VH, chapterForKey, keysBelongToWidget, progressFromScroll, scrollTopFor }
  from "./chapterMath";
import { chapterStore } from "./chapterStore";
import { chapters } from "./content";

export const SCROLL_HEIGHT = `${CHAPTER_COUNT * CHAPTER_VH * 100}vh`;   // the empty tall div: 2600vh

const AIM_MS = 900;            // a key pressed during a smooth scroll counts from where that scroll is going

// Smooth scrolling, unless the visitor asked their system for less motion.
function scrollBehaviour() {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

// The chapter number now, and ways to move to another chapter.
export default function useChapters(store = chapterStore) {
  const index = useSyncExternalStore(store.subscribe, store.getIndex, () => 0);
  const aim = useRef({ index: null, at: 0 });

  // Scroll smoothly to chapter `target` (0 = chapter 01).
  const goTo = useCallback((target) => {
    const clamped = Math.min(Math.max(target, 0), CHAPTER_COUNT - 1);
    aim.current = { index: clamped, at: performance.now() };
    window.scrollTo({ top: scrollTopFor(clamped, window.innerHeight), behavior: scrollBehaviour() });
  }, []);

  // The chapter the next key press starts from: where a smooth scroll still under way is going, else the current.
  const from = useCallback(() => {
    const { index: aimed, at } = aim.current;
    return aimed !== null && performance.now() - at < AIM_MS ? aimed : store.getIndex();
  }, [store]);

  const next = useCallback(() => goTo(from() + 1), [goTo, from]);
  const previous = useCallback(() => goTo(from() - 1), [goTo, from]);

  // Scrolling and resizing set the progress; the chapter keys move between chapters.
  useEffect(() => {
    const read = () => store.setProgress(progressFromScroll(window.scrollY, window.innerHeight));
    const onKey = (event) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      if (keysBelongToWidget(event.target) || keysBelongToWidget(document.activeElement)) return;
      const target = chapterForKey(event.key, from());
      if (target === null) return;
      event.preventDefault();                    // no ordinary page scroll on top of ours
      goTo(target);
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", read);
      window.removeEventListener("resize", read);
      window.removeEventListener("keydown", onKey);
    };
  }, [store, goTo, from]);

  return { index, chapter: chapters[index], count: CHAPTER_COUNT, goTo, next, previous };
}
