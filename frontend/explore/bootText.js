// Pure helpers for the loading screen (no React), tested with node --test.

// The four steps that fill the bar: the 3D script loaded, the fonts ready, the scene built, the first frame drawn.
export const BOOT_STEPS = ["script", "fonts", "scene", "frame"];

// The loading screen stays at least this long, so it never just flashes (ms).
export const MIN_SHOW_MS = 900;

// How long the typing takes per character (ms): all four lines in about 0.8 s, inside the 900 ms minimum.
export const TYPE_MS = 11;

// The bar's fill, 0 to 1: the share of steps done.
export function bootProgress(done) {
  return BOOT_STEPS.filter((step) => done[step]).length / BOOT_STEPS.length;
}

// True when every step is done and the screen has been shown for at least MIN_SHOW_MS.
export function readyToHide(done, shownMs) {
  return bootProgress(done) === 1 && shownMs >= MIN_SHOW_MS;
}

// The boot lines as far as `chars` characters have been typed, line after line (unfinished lines are cut, lines not
// reached yet are left out).
export function typedLines(lines, chars) {
  const out = [];
  let left = Math.max(0, chars);
  for (const line of lines) {
    if (left <= 0) break;
    out.push(line.slice(0, left));
    left -= line.length;
  }
  return out;
}

// How many characters all the lines have together.
export function totalChars(lines) {
  return lines.reduce((sum, line) => sum + line.length, 0);
}
