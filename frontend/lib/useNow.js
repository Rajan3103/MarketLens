"use client";
// The current time, rounded to the minute, that updates by itself (for clocks and greetings).
// It is null on the server and in the very first browser paint, so the page never shows a time that does not
// match the browser's (no hydration error); show a placeholder while it is null.
//
//   const now = useNow();          // milliseconds since 1970, or null
import { useSyncExternalStore } from "react";

// Ask React to read the time again every 15 seconds (the minute changes at most that late).
function subscribe(onChange) {
  const timer = setInterval(onChange, 15_000);
  return () => clearInterval(timer);
}

// The time rounded down to the minute: the same number for a whole minute, as React needs.
function minuteNow() {
  return Math.floor(Date.now() / 60_000) * 60_000;
}

export default function useNow() {
  return useSyncExternalStore(subscribe, minuteNow, () => null);
}

// The hour (0-23) in India for a moment.
export function istHour(ms) {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", hourCycle: "h23" })
    .format(ms));
}

// "Saturday" in India for a moment.
export function istWeekday(ms) {
  return new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", weekday: "long" }).format(ms);
}
