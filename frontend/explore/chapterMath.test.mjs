// Tests for the chapter flight maths (chapterMath.js) and the chapter store (chapterStore.js). Run with: npm test
import assert from "node:assert/strict";
import test from "node:test";

import {
  CHAPTER_COUNT, activeIndex, blendAt, chapterForKey, keysBelongToWidget, progressFromScroll, scrollTopFor,
  smoothstep, viewAt,
} from "./chapterMath.js";
import { createChapterStore } from "./chapterStore.js";
import { chapters } from "./content.js";

const close = (a, b) => Math.abs(a - b) < 1e-9;

test("progress follows the scroll and stays between 0 and 19.999", () => {
  assert.equal(progressFromScroll(0, 1000), 0);
  assert.equal(progressFromScroll(1300, 1000), 1);
  assert.ok(close(progressFromScroll(650, 1000), 0.5));
  assert.equal(progressFromScroll(-200, 1000), 0);                  // bouncing past the top
  assert.equal(progressFromScroll(1e9, 1000), 19.999);              // past the bottom
  assert.equal(progressFromScroll(500, 0), 0);                       // no window size yet
});

test("the active chapter is the nearest whole chapter", () => {
  assert.equal(activeIndex(0), 0);
  assert.equal(activeIndex(1.49), 1);
  assert.equal(activeIndex(1.5), 2);
  assert.equal(activeIndex(19.999), CHAPTER_COUNT - 1);
});

test("each chapter has its scroll position, and it maps back to the same chapter", () => {
  assert.equal(scrollTopFor(0, 1000), 0);
  assert.equal(scrollTopFor(2, 1000), 2600);
  assert.equal(scrollTopFor(99, 1000), 19 * 1300);
  assert.equal(scrollTopFor(-3, 1000), 0);
  for (let i = 0; i < CHAPTER_COUNT; i++) assert.equal(activeIndex(progressFromScroll(scrollTopFor(i, 800), 800)), i);
});

test("smoothstep goes 0 to 1 with a slow start and end", () => {
  assert.equal(smoothstep(0), 0);
  assert.equal(smoothstep(1), 1);
  assert.equal(smoothstep(0.5), 0.5);
  assert.ok(smoothstep(0.1) < 0.1 && smoothstep(0.9) > 0.9);
  assert.equal(smoothstep(-1), 0);
  assert.equal(smoothstep(2), 1);
});

test("the blend is between this chapter and the next", () => {
  assert.deepEqual(blendAt(4), { from: 4, to: 5, amount: 0 });
  assert.deepEqual(blendAt(4.5), { from: 4, to: 5, amount: 0.5 });
  assert.deepEqual(blendAt(19.999), { from: 19, to: 19, amount: 0 });
});

test("the camera view on a chapter is that chapter's, and halfway is in the middle", () => {
  assert.deepEqual(viewAt(chapters, 0), { camera: chapters[0].camera, target: chapters[0].target });
  assert.deepEqual(viewAt(chapters, 19.999), { camera: chapters[19].camera, target: chapters[19].target });
  const half = viewAt(chapters, 4.5);
  half.camera.forEach((v, i) => assert.ok(close(v, (chapters[4].camera[i] + chapters[5].camera[i]) / 2)));
});

test("chapter keys", () => {
  for (const key of ["ArrowRight", "ArrowDown", "PageDown"]) assert.equal(chapterForKey(key, 3), 4);
  for (const key of ["ArrowLeft", "ArrowUp", "PageUp"]) assert.equal(chapterForKey(key, 3), 2);
  assert.equal(chapterForKey("Home", 7), 0);
  assert.equal(chapterForKey("End", 7), 19);
  assert.equal(chapterForKey("ArrowDown", 19), 19);
  assert.equal(chapterForKey("ArrowUp", 0), 0);
  assert.equal(chapterForKey("a", 3), null);
});

test("chapter keys are left to text boxes, sliders, tabs and dialogs", () => {
  const el = (tagName, inside = null, extra = {}) => ({ tagName, closest: (sel) => (inside && sel.includes(inside) ? {} : null), ...extra });
  for (const tag of ["INPUT", "SELECT", "TEXTAREA"]) assert.equal(keysBelongToWidget(el(tag)), true);
  assert.equal(keysBelongToWidget(el("DIV", null, { isContentEditable: true })), true);
  assert.equal(keysBelongToWidget(el("DIV", '[role="slider"]')), true);
  assert.equal(keysBelongToWidget(el("BUTTON", '[role="tablist"]')), true);
  assert.equal(keysBelongToWidget(el("BUTTON", '[role="dialog"]')), true);
  assert.equal(keysBelongToWidget(el("BUTTON")), false);
  assert.equal(keysBelongToWidget(el("BODY")), false);
  assert.equal(keysBelongToWidget(null), false);
});

test("the store tells listeners only when the chapter number changes", () => {
  const store = createChapterStore();
  const heard = [];
  const stop = store.subscribe((index) => heard.push(index));
  store.setProgress(0.2);
  store.setProgress(0.4);
  assert.deepEqual(heard, []);
  store.setProgress(0.6);
  store.setProgress(0.9);
  store.setProgress(3.1);
  assert.deepEqual(heard, [1, 3]);
  assert.ok(close(store.getProgress(), 3.1));
  stop();
  store.setProgress(10);
  assert.deepEqual(heard, [1, 3]);
  store.setProgress(500);
  assert.equal(store.getIndex(), 19);
});
