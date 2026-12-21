// A tiny store for the chapter flight, outside React. The scroll handler writes the progress; the 3D loop reads
// it every frame with getProgress(); React listens with subscribe() and re-renders only when the chapter changes.
//
//   chapterStore.setProgress(4.3); chapterStore.getIndex() -> 4;  chapterStore.subscribe(() => ...)
import { CHAPTER_COUNT, activeIndex, clamp } from "./chapterMath.js";

// Make a store (the page uses the shared one below; tests make their own).
export function createChapterStore(count = CHAPTER_COUNT) {
  let progress = 0;
  let index = 0;
  const listeners = new Set();
  return {
    getProgress: () => progress,
    getIndex: () => index,
    // Save the new progress; tell the listeners only when the chapter number changes.
    setProgress(value) {
      progress = clamp(Number(value) || 0, 0, count - 0.001);
      const next = activeIndex(progress, count);
      if (next === index) return;
      index = next;
      for (const listener of listeners) listener(index);
    },
    // Call `listener` whenever the chapter changes; returns the function that stops it.
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const chapterStore = createChapterStore();
