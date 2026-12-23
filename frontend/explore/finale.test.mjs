// Tests for chapter 20's dashboard card (chapters/finaleText.js, its words in content.js) and the Rotate View math
// (scene/spin.js). Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { litDots, moduleCards, pushLine } from "./chapters/finaleText.js";
import { GROUPS, chapters, facts, finaleWidget as text, links } from "./content.js";
import { orbitAround, wrapAngle } from "./scene/spin.js";

const close = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 1e-9);

test("chapter 20 is the finale with its badge, title and README stats", () => {
  const c = chapters[19];
  assert.equal(c.kicker, "20 // THE LIVING MARKET CONNECTOME");
  assert.equal(c.badge, "12 MODULES SYNCHRONIZED");
  assert.equal(c.title, "All 12 Modules Working as One.");
  assert.equal(c.interactive, "finale");
  assert.deepEqual(c.stats.map((s) => s.label), ["Tests passed", "Tables", "Scheduled jobs"]);
  assert.equal(c.stats[1].value, String(facts.tables));
  assert.equal(c.stats[2].value, String(facts.schedulerJobs));
  assert.equal(links.dashboard, "/modules");
  const widgets = readFileSync(new URL("./chapters/widgets.js", import.meta.url), "utf8");
  assert.match(widgets, /finale: FinaleWidget/);
});

test("12 module cards in order, each with a name, nickname, group colour and metric", () => {
  const cards = moduleCards(chapters, text.metrics);
  assert.equal(cards.length, 12);
  cards.forEach((card, i) => {
    assert.equal(card.module, i);
    assert.equal(card.number, String(i + 1).padStart(2, "0"));
    assert.ok(card.name && card.nickname);
    assert.equal(card.colour, GROUPS[card.group]);
    assert.ok(card.metric.value && card.metric.label);
  });
});

test("illustrations are labelled sample or simulation", () => {
  assert.match(text.rate, /sample/);
  assert.match(text.feedTitle, /sample/);
  assert.equal(text.simulation, "simulation");
  assert.match(text.live, /needs confirm/);
  assert.ok(text.metrics.some((m) => m.sample));
  assert.ok(text.feed.some((line) => line.includes("waiting for Confirm")));
});

test("the feed keeps the newest 8 lines", () => {
  let lines = [];
  for (let i = 0; i < 11; i++) lines = pushLine(lines, i, text.feedMax);
  assert.deepEqual(lines, [3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(pushLine([1], 2, 8), [1, 2]);
});

test("pulse dots light where pulses are on that tentacle", () => {
  const pulse = {
    alive: Uint8Array.from([1, 1, 0, 1]),
    tentacle: Uint8Array.from([3, 3, 3, 5]),
    progress: Float32Array.from([0.05, 1, 0.5, 0.5]),
  };
  assert.deepEqual(litDots(pulse, 3, 8), [true, false, false, false, false, false, false, true]);
  assert.deepEqual(litDots(pulse, 5, 8).indexOf(true), 4);
  assert.ok(litDots(pulse, 0, 8).every((v) => !v));
});

test("Rotate View turns the camera around its target at the same height and distance", () => {
  const cam = [10, 4, 0];
  const target = [0, 0, 0];
  assert.ok(close(orbitAround(cam, target, 0), cam));
  assert.ok(close(orbitAround(cam, target, Math.PI), [-10, 4, 0]));
  const turned = orbitAround([12, 3, 5], [2, 1, 5], 1.1);
  assert.equal(turned[1], 3);
  assert.ok(Math.abs(Math.hypot(turned[0] - 2, turned[2] - 5) - 10) < 1e-9);
  assert.ok(Math.abs(wrapAngle(3 * Math.PI) - Math.PI) < 1e-9 || Math.abs(wrapAngle(3 * Math.PI) + Math.PI) < 1e-9);
  assert.ok(Math.abs(wrapAngle(0.5 + 4 * Math.PI) - 0.5) < 1e-9);
});
