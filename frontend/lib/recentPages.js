"use client";
// The last pages you opened, remembered in this browser (for Home's "Continue where you left off").
//
//   const { recent, remember } = useRecentPages();    remember("/momentum-engine")    recent -> [{ href, at }]
import { useCallback } from "react";

import useStoredState from "@/lib/useStoredState";

const KEY = "marketlens:recent-pages";
const KEEP = 10;
const SKIP = new Set(["/", "/login", "/ui-kit"]);         // not worth "continuing"

export default function useRecentPages() {
  const [recent, setRecent] = useStoredState(KEY, []);
  // Put a page first in the list (once), keeping the newest KEEP.
  const remember = useCallback((href) => {
    if (!href || SKIP.has(href)) return;
    setRecent((old) => [{ href, at: Date.now() }, ...(Array.isArray(old) ? old : []).filter((p) => p.href !== href)]
      .slice(0, KEEP));
  }, [setRecent]);
  return { recent: Array.isArray(recent) ? recent : [], remember };
}
