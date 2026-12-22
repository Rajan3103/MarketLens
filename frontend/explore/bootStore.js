// Remembers which loading steps are done, for the loading screen (LoadingScreen.jsx). Kept outside React so
// ExploreCanvas can mark steps without re-rendering; React reads it with useSyncExternalStore.
//
//   bootStore.mark("scene");   const done = bootStore.get();   // { script: true, fonts: false, ... }
import { BOOT_STEPS } from "./bootText.js";

const NONE = Object.fromEntries(BOOT_STEPS.map((step) => [step, false]));
let done = NONE;
const listeners = new Set();

export const bootStore = {
  get: () => done,
  // Mark one step done (a new object, so React sees the change) and tell the listeners.
  mark(step) {
    if (done[step]) return;
    done = { ...done, [step]: true };
    for (const listener of listeners) listener();
  },
  // Start again with no step done (the page opened again).
  reset() {
    done = NONE;
    for (const listener of listeners) listener();
  },
  // Call `listener` after every change; returns the function that stops it.
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
