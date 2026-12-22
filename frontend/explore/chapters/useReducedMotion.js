"use client";
// True when the visitor asked their system for less motion: no counting, no rotating, no drawing lines.
import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

// Follow the setting (it can change while the page is open).
function subscribe(onChange) {
  const media = window.matchMedia?.(QUERY);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

export default function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => Boolean(window.matchMedia?.(QUERY).matches), () => false);
}
