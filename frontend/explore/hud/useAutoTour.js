"use client";
// The Auto-Tour: while it plays, the next chapter comes every 7 seconds; it stops at the last chapter, and as soon
// as the visitor scrolls (wheel or touch) or presses a key (except on the Auto-Tour button itself).
//
//   const tour = useAutoTour({ index, count, next, goTo });  tour.playing; tour.toggle()
import { useCallback, useEffect, useState } from "react";

export const TOUR_MS = 7000;

export default function useAutoTour({ index, count, next, goTo }) {
  const [playing, setPlaying] = useState(false);

  // Next chapter after 7 seconds on this one; at the last chapter, stop.
  useEffect(() => {
    if (!playing) return undefined;
    const timer = setTimeout(() => {
      if (index >= count - 1) setPlaying(false);
      else next();
    }, TOUR_MS);
    return () => clearTimeout(timer);
  }, [playing, index, count, next]);

  // The visitor takes over: scrolling or a key press stops the tour.
  useEffect(() => {
    if (!playing) return undefined;
    const stop = (event) => {
      if (event.type === "keydown" && event.target?.closest?.("[data-tour-button]")) return;
      setPlaying(false);
    };
    window.addEventListener("wheel", stop, { passive: true });
    window.addEventListener("touchmove", stop, { passive: true });
    window.addEventListener("keydown", stop);
    return () => {
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
      window.removeEventListener("keydown", stop);
    };
  }, [playing]);

  // Play or pause; playing from the last chapter starts again at the first.
  const toggle = useCallback(() => {
    if (!playing && index >= count - 1) goTo(0);
    setPlaying(!playing);
  }, [playing, index, count, goTo]);

  return { playing, toggle, stop: useCallback(() => setPlaying(false), []) };
}
