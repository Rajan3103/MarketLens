// The maths of the chapter flight: plain functions, no React and no three.js, so `npm test` can check them.
// Chapters are counted from 0 here (index 0 = chapter 01). Each chapter gets CHAPTER_VH screens of scrolling.
//
//   progressFromScroll(1300, 1000) -> 1          (one chapter of 1.3 screens scrolled)
//   activeIndex(1.6) -> 2;  scrollTopFor(2, 1000) -> 2600
//   blendAt(4.25) -> { from: 4, to: 5, amount: smoothstep(0.25) }
//   viewAt(chapters, 4.25) -> the camera and target between chapter 05 and chapter 06

export const CHAPTER_COUNT = 20;
export const CHAPTER_VH = 1.3;                 // each chapter is 130vh of scrolling
const LAST_PROGRESS = CHAPTER_COUNT - 0.001;   // 19.999

// Keep a number between lo and hi.
export function clamp(value, lo, hi) {
  return Math.min(Math.max(value, lo), hi);
}

// How far through the story the page is: 0 at the top, 1 at chapter 02 ... never below 0 or above 19.999.
export function progressFromScroll(scrollY, viewportHeight, count = CHAPTER_COUNT) {
  if (!(viewportHeight > 0)) return 0;
  return clamp(scrollY / (viewportHeight * CHAPTER_VH), 0, count - 0.001);
}

// The chapter on screen: the nearest whole chapter, 0 .. count-1.
export function activeIndex(progress, count = CHAPTER_COUNT) {
  return clamp(Math.round(progress), 0, count - 1);
}

// The scroll position (pixels from the top) where chapter `index` sits exactly.
export function scrollTopFor(index, viewportHeight, count = CHAPTER_COUNT) {
  return clamp(Math.round(index), 0, count - 1) * viewportHeight * CHAPTER_VH;
}

// The smooth S-curve from 0 to 1: slow at both ends, quick in the middle.
export function smoothstep(t) {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

// Between which two chapters the page is, and how far (smoothed) from the first to the second.
export function blendAt(progress, count = CHAPTER_COUNT) {
  const p = clamp(progress, 0, LAST_PROGRESS);
  const from = Math.min(Math.floor(p), count - 1);
  const to = Math.min(from + 1, count - 1);
  return { from, to, amount: to === from ? 0 : smoothstep(p - from) };
}

// The point `amount` of the way from a to b ([x, y, z]).
export function mixPoints(a, b, amount) {
  return a.map((v, i) => v + (b[i] - v) * amount);
}

// Where the camera should be and what it should look at for this progress (from the chapters' camera/target).
export function viewAt(chapters, progress) {
  const { from, to, amount } = blendAt(progress, chapters.length);
  return {
    camera: mixPoints(chapters[from].camera, chapters[to].camera, amount),
    target: mixPoints(chapters[from].target, chapters[to].target, amount),
  };
}

// The chapter a key goes to from chapter `current`, or null when the key is not a chapter key.
export function chapterForKey(key, current, count = CHAPTER_COUNT) {
  switch (key) {
    case "ArrowRight": case "ArrowDown": case "PageDown": return Math.min(current + 1, count - 1);
    case "ArrowLeft": case "ArrowUp": case "PageUp": return Math.max(current - 1, 0);
    case "Home": return 0;
    case "End": return count - 1;
    default: return null;
  }
}

// True when the keyboard focus is somewhere that needs the arrow keys itself: a text box, a list, a slider,
// a row of tabs or a dialog. Then the chapter keys do nothing, so widgets keep working.
export function keysBelongToWidget(element) {
  if (!element || typeof element.closest !== "function") return false;
  const tag = String(element.tagName || "").toUpperCase();
  if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || element.isContentEditable) return true;
  return Boolean(element.closest('[role="slider"], [role="tablist"], [role="dialog"], [aria-modal="true"], dialog'));
}
