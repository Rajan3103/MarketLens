"use client";
// Seconds that keep counting between two answers of the API, for "20 s ago" and "4:12 left".
//
//   const since = useElapsed(query.dataUpdatedAt);      // seconds since that answer arrived (updates every second)
//   agoText(75)  -> "1 min ago"        leftText(75) -> "1:15"
import { useSyncExternalStore } from "react";

// Ask React to read the time again every second.
function subscribe(onChange) {
  const timer = setInterval(onChange, 1000);
  return () => clearInterval(timer);
}

// The time now in whole seconds (0 on the server, so the first paint always matches).
export function useSeconds() {
  return useSyncExternalStore(subscribe, () => Math.floor(Date.now() / 1000), () => 0);
}

// Whole seconds since a moment in milliseconds (never below 0).
export function useElapsed(since) {
  const now = useSeconds();
  return now && since ? Math.max(0, now - Math.floor(since / 1000)) : 0;
}

// 20 -> "20 s ago", 300 -> "5 min ago", 7200 -> "2 h ago", 200000 -> "2 days ago".
export function agoText(seconds) {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} s ago`;
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  const days = Math.floor(s / 86400);
  return `${days} ${days === 1 ? "day" : "days"} ago`;
}

// 75 -> "1:15", 3700 -> "61:40".
export function leftText(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
