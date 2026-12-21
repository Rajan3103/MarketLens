// Tests for the Module 02 strike inspector's helpers (chapters/strikeText.js) and its numbers in data.json.
// Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { distanceText, indian, neighbours, signed } from "./chapters/strikeText.js";
import { chapters, strikeWidget } from "./content.js";

const data = JSON.parse(readFileSync(new URL("./data.json", import.meta.url), "utf8"));

test("numbers in Indian grouping, changes with their sign", () => {
  assert.equal(indian(1234500), "12,34,500");
  assert.equal(indian(24480), "24,480");
  assert.equal(indian(-15.91), "-15.91");
  assert.equal(signed(98800), "+98,800");
  assert.equal(signed(-6500), "−6,500");
  assert.equal(signed(0), "0");
});

test("distance from ATM", () => {
  assert.equal(distanceText(0, 50), "ATM");
  assert.equal(distanceText(1, 50), "+50 (1 strike above)");
  assert.equal(distanceText(-3, 50), "−150 (3 strikes below)");
});

test("the chips: the strike below, the selected one and the one above", () => {
  const rows = data.strikes.strikes;
  const mid = neighbours(rows, 0);
  assert.deepEqual([mid.below.strike, mid.selected.strike, mid.above.strike], [24450, 24500, 24550]);
  assert.equal(neighbours(rows, -5).below, null);
  assert.equal(neighbours(rows, 5).above, null);
});

test("data.json has the 11 sample strikes on ladder rungs 0..10, and the Module 02 chapter uses the widget", () => {
  const s = data.strikes;
  assert.equal(s.atm, 24500);
  assert.equal(strikeWidget.title(s.atm, s.type), "STRIKE 24500 CE");
  assert.equal(strikeWidget.badge(s.iv_pct), "IV: 14.2%");
  assert.deepEqual(s.strikes.map((r) => r.rung), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.match(s.note, /sample/);
  const chapter = chapters.find((c) => c.interactive === "strike");
  assert.equal(chapter.module, 1);                       // tentacle 1 = Module 02's ladder of strikes
});
