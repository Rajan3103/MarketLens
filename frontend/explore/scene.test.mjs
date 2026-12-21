// Checks for the creature's layout and tip shapes (plain numbers, no three.js) and the chapter cameras.
// Run with: npm test
import assert from "node:assert/strict";
import test from "node:test";

import { chapters } from "./content.js";
import { TENTACLES, sway, tentacleLayout, tipView } from "./scene/layout.js";
import { ETF_ORBS, LADDER_RUNGS, TIP_POINTS, fitPoints, tipShape } from "./scene/tipShapes.js";

const isPoint = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite);

test("12 tentacles with 4 control points each and tips far apart", () => {
  const layout = tentacleLayout();
  assert.equal(layout.length, TENTACLES);
  for (const t of layout) {
    assert.equal(t.controls.length, 4);
    assert.ok(t.controls.every(isPoint) && isPoint(t.tip));
  }
  for (let a = 0; a < TENTACLES; a++) {
    for (let b = a + 1; b < TENTACLES; b++) {
      const gap = Math.hypot(...layout[a].tip.map((v, i) => v - layout[b].tip[i]));
      assert.ok(gap > 15, `tips ${a} and ${b} are only ${gap.toFixed(1)} apart`);
    }
  }
});

test("the same seed gives the same creature", () => {
  assert.deepEqual(tentacleLayout(), tentacleLayout());
  assert.notDeepEqual(tentacleLayout(7), tentacleLayout(8));
});

test("sway is zero at the core and small at the tip", () => {
  assert.deepEqual(sway(0, 1.2, 5).map(Math.abs), [0, 0, 0]);
  assert.ok(sway(1, 1.2, 5).every((v) => Math.abs(v) <= 3.2));
});

test("every chapter has a camera and a target", () => {
  for (const chapter of chapters) {
    assert.ok(isPoint(chapter.camera), `chapter ${chapter.id} camera`);
    assert.ok(isPoint(chapter.target), `chapter ${chapter.id} target`);
  }
});

test("module chapters look at their own tentacle tip", () => {
  const layout = tentacleLayout();
  for (const chapter of chapters.filter((c) => c.module != null)) {
    assert.deepEqual({ camera: chapter.camera, target: chapter.target }, tipView(layout[chapter.module]),
      `chapter ${chapter.id}`);
  }
});

test("12 tip shapes of TIP_POINTS finite points", () => {
  for (let k = 0; k < TENTACLES; k++) {
    const { points, groups } = tipShape(k);
    assert.equal(points.length, TIP_POINTS);
    assert.equal(groups.length, TIP_POINTS);
    assert.ok(points.every(isPoint), `shape ${k}`);
    assert.ok(points.every((p) => p.every((v) => Math.abs(v) < 6)), `shape ${k} fits the tip`);
  }
});

test("the strike ladder has 11 rungs and the ETF ring 5 orbs", () => {
  const rungs = new Set(tipShape(1).groups.filter((g) => g !== 99));
  assert.equal(rungs.size, LADDER_RUNGS);
  assert.equal(new Set(tipShape(8).groups).size, ETF_ORBS);
});

test("fitPoints always returns TIP_POINTS points", () => {
  assert.equal(fitPoints([[0, 0, 0], [1, 1, 1]]).length, TIP_POINTS);
  assert.equal(fitPoints(Array.from({ length: 500 }, (_, i) => [i, 0, 0])).length, TIP_POINTS);
});
