// How much the 3D scene draws on this device, decided once when the scene is built. Plain numbers, no three.js, so
// it can be tested with node --test.
//   - lite (phones below 768px, or 4 CPU cores or fewer): half the points, bloom at half resolution, at most 1.5
//     pixels per CSS pixel, no Free Orbit, no glass blur
//   - still (the visitor asked for reduced motion): no camera flight, no swaying, no automatic pulses

export const PHONE_WIDTH = 768;
export const WEAK_CORES = 4;

// The settings for a screen `width` px wide, with `cores` CPU cores (0 or undefined when the browser does not say)
// and the reduced-motion wish.
export function qualityFor({ width, cores, reducedMotion = false }) {
  const lite = width < PHONE_WIDTH || (cores > 0 && cores <= WEAK_CORES);
  return {
    lite,
    still: Boolean(reducedMotion),
    particleScale: lite ? 0.5 : 1,
    bloomScale: lite ? 0.5 : 1,
    maxPixelRatio: lite ? 1.5 : 2,
    orbit: !lite,
  };
}

// The settings for this browser (call it only in the browser).
export function browserQuality() {
  return qualityFor({
    width: window.innerWidth,
    cores: navigator.hardwareConcurrency,
    reducedMotion: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
  });
}
