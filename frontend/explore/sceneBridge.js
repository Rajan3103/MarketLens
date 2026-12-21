// Hands the 3D stage to the HUD. ExploreCanvas puts the stage here once three.js has loaded (and null when the page
// closes); the HUD buttons read it, or show themselves disabled while it is null (no WebGL, or still loading).
//
//   sceneBridge.get()?.connectome.burst(200);   const stop = sceneBridge.subscribe(() => ...)
let stage = null;
const listeners = new Set();

export const sceneBridge = {
  get: () => stage,
  // Store the stage (or null) and tell the listeners.
  set(next) {
    stage = next;
    for (const listener of listeners) listener(stage);
  },
  // Call `listener` when the stage arrives or goes; returns the function that stops it.
  subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
