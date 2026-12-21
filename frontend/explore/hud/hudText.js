// Plain helpers for the bottom HUD (no React), so `npm test` can check them.
//
//   scrollPercent(500, 2000, 1000) -> 50        locusText([12.44, 3.1, -48]) -> "X: 12.4 • Y: 3.1 • Z: -48.0"

// How far down the page is, 0 to 100 (whole numbers).
export function scrollPercent(scrollY, scrollHeight, viewportHeight) {
  const room = scrollHeight - viewportHeight;
  if (!(room > 0)) return 0;
  return Math.round(Math.min(Math.max(scrollY / room, 0), 1) * 100);
}

// The camera position for the LOCUS line, one decimal each ("-0.0" shown as "0.0").
export function locusText([x, y, z]) {
  const one = (v) => {
    const text = (Math.round(v * 10) / 10).toFixed(1);
    return text === "-0.0" ? "0.0" : text;
  };
  return `X: ${one(x)} • Y: ${one(y)} • Z: ${one(z)}`;
}
