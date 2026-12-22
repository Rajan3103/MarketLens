// Tests for the loading screen's helpers (bootText.js), its store (bootStore.js) and its words in content.js.
// Run with: npm test
import assert from "node:assert/strict";
import test from "node:test";

import { bootStore } from "./bootStore.js";
import { BOOT_STEPS, MIN_SHOW_MS, TYPE_MS, bootProgress, readyToHide, totalChars, typedLines } from "./bootText.js";
import { loader } from "./content.js";

const all = Object.fromEntries(BOOT_STEPS.map((s) => [s, true]));

test("the boot lines and brand are the ones asked for", () => {
  assert.equal(loader.brand, "MARKETLENS");
  assert.deepEqual(loader.lines, ["[BOOT] Market connectome v1", "[DATA] 12 modules ready", "[MODE] PAPER",
    "[LINK] NSE · BSE"]);
});

test("the bar fills one quarter per step", () => {
  assert.deepEqual(BOOT_STEPS, ["script", "fonts", "scene", "frame"]);
  assert.equal(bootProgress({}), 0);
  assert.equal(bootProgress({ script: true, fonts: true }), 0.5);
  assert.equal(bootProgress(all), 1);
});

test("it hides only when every step is done and 900 ms have passed", () => {
  assert.equal(MIN_SHOW_MS, 900);
  assert.equal(readyToHide(all, 899), false);
  assert.equal(readyToHide({ ...all, frame: false }, 5000), false);
  assert.equal(readyToHide(all, 900), true);
});

test("all the lines are typed before the 900 ms minimum is over", () => {
  assert.ok(totalChars(loader.lines) * TYPE_MS < MIN_SHOW_MS);
});

test("typing goes line by line", () => {
  const lines = ["abc", "de"];
  assert.deepEqual(typedLines(lines, 0), []);
  assert.deepEqual(typedLines(lines, 2), ["ab"]);
  assert.deepEqual(typedLines(lines, 3), ["abc"]);
  assert.deepEqual(typedLines(lines, 4), ["abc", "d"]);
  assert.deepEqual(typedLines(lines, totalChars(lines)), lines);
  assert.deepEqual(typedLines(lines, 99), lines);
});

test("the store marks steps, tells listeners and resets", () => {
  let calls = 0;
  const stop = bootStore.subscribe(() => { calls += 1; });
  bootStore.reset();
  bootStore.mark("script");
  bootStore.mark("script");
  assert.equal(bootStore.get().script, true);
  assert.equal(bootProgress(bootStore.get()), 0.25);
  assert.equal(calls, 2, "marking a done step again tells nobody");
  bootStore.reset();
  assert.equal(bootProgress(bootStore.get()), 0);
  stop();
});
