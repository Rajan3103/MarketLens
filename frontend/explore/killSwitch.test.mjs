// Tests for the chapter 17 kill switch simulation (chapters/killSwitchState.js and its words in content.js).
// Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { dimmedTentacles, killAll, startState, stopOne, tentacleOf } from "./chapters/killSwitchState.js";
import { chapters, killSwitchWidget as text } from "./content.js";

test("chapter 17 uses the kill switch widget, and the widget is registered", () => {
  assert.equal(chapters[16].id, 17);
  assert.equal(chapters[16].interactive, "killSwitch");
  const widgets = readFileSync(new URL("./chapters/widgets.js", import.meta.url), "utf8");
  assert.match(widgets, /killSwitch: KillSwitchWidget/);
});

test("6 sample strategies, each on a real module chapter, and the word simulation is visible", () => {
  assert.equal(text.strategies.length, 6);
  const modules = new Set(chapters.filter((c) => Number.isInteger(c.module)).map((c) => c.module));
  for (const s of text.strategies) assert.ok(modules.has(tentacleOf(s)), `${s.name}: module ${s.module}`);
  assert.match(text.hint, /\(SIMULATION\)/);
  assert.match(text.done, /\(simulation\)/);
  assert.match(text.sample, /simulation/);
});

test("the widget never calls the API", () => {
  const source = readFileSync(new URL("./chapters/KillSwitchWidget.jsx", import.meta.url), "utf8");
  assert.doesNotMatch(source, /fetch\(|lib\/api|axios|XMLHttpRequest/);
});

test("clicking a chip stops only that strategy, and its tentacle dims", () => {
  let s = startState(6);
  assert.deepEqual(dimmedTentacles(s, text.strategies), []);
  s = stopOne(s, 0);
  assert.deepEqual(s.stopped, [true, false, false, false, false, false]);
  assert.equal(s.killed, false);
  assert.deepEqual(dimmedTentacles(s, text.strategies), [tentacleOf(text.strategies[0])]);
  assert.equal(stopOne(s, 0), s, "stopping a stopped strategy changes nothing");
});

test("the kill switch works only when I understand is ticked", () => {
  const s = startState(6);
  assert.equal(killAll(s, false), s);
  const killed = killAll(stopOne(s, 2), true);
  assert.equal(killed.killed, true);
  assert.ok(killed.stopped.every(Boolean));
});
