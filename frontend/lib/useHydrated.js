"use client";
// False on the server and in the browser's first paint, true after that. Use it before drawing anything that
// comes from the shared data cache: the browser may already hold an answer the server did not have, and drawing
// it in the first paint would not match the server's HTML (a hydration error).
//
//   const hydrated = useHydrated();   if (!hydrated) return <Loading />;
import { useSyncExternalStore } from "react";

// Nothing to listen to: the value only changes once, from the server's false to the browser's true.
function subscribe() {
  return () => {};
}

export default function useHydrated() {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
