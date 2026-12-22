// Tests for the Module 08 momentum chart and Module 09 claim widget helpers (chapters/lineChart.js) and their numbers
// in data.json. Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { counted, easeOut, linePath, onMonths, ringSpot, yearTicks } from "./chapters/lineChart.js";
import { claimWidget, momentumWidget } from "./content.js";

const data = JSON.parse(readFileSync(new URL("./data.json", import.meta.url), "utf8"));

test("data.json has the three Top N lines and the Nifty 50 line, labelled illustrative", () => {
  const m = data.momentum;
  assert.deepEqual(Object.keys(m.lines), momentumWidget.choices);
  for (const line of Object.values(m.lines)) {
    assert.equal(line.values.length, m.months.length);
    assert.ok(line.values.every(Number.isFinite));
  }
  assert.ok(m.nifty.values.length > 12);
  assert.match(m.note, /illustrative/);
  if (m.demo) assert.match(m.note, /DEMO/);
});

test("the Nifty line is put on the momentum months", () => {
  assert.deepEqual(onMonths(["2016-01", "2016-02", "2016-03"], { months: ["2016-02", "2016-03"], values: [101, 99] }),
    [null, 101, 99]);
  const nifty = onMonths(data.momentum.months, data.momentum.nifty);
  assert.equal(nifty.length, data.momentum.months.length);
  assert.ok(nifty.filter((v) => v !== null).length > data.momentum.months.length * 0.9);
});

test("line paths skip missing values", () => {
  const x = (i) => i * 10;
  const y = (v) => 100 - v;
  assert.equal(linePath([1, 2], x, y), "M0.0,99.0L10.0,98.0");
  assert.equal(linePath([1, null, 3], x, y), "M0.0,99.0M20.0,97.0");
  assert.equal(linePath([], x, y), "");
});

test("year labels every 2 years", () => {
  const months = ["2016-01", "2016-02", "2017-01", "2018-01", "2018-06", "2019-01", "2020-01"];
  assert.deepEqual(yearTicks(months, 2), [{ index: 0, label: "2016" }, { index: 3, label: "2018" },
    { index: 6, label: "2020" }]);
  assert.equal(yearTicks(data.momentum.months, 2)[0].label, data.momentum.months[0].slice(0, 4));
});

test("counting up starts at 0 and ends on the number", () => {
  assert.equal(easeOut(0), 0);
  assert.equal(easeOut(1), 1);
  assert.equal(easeOut(0.5), 0.875);
  assert.equal(counted(370.2, 0), 0);
  assert.equal(counted(370.2, 1), 370.2);
  assert.equal(counted(555.29, 2), 555.3);
});

test("the ring: 5 chips on a circle, the first at the top", () => {
  assert.deepEqual(ringSpot(0, 5, 80), [0, -80]);
  for (let i = 0; i < 5; i++) assert.ok(Math.abs(Math.hypot(...ringSpot(i, 5, 80)) - 80) < 0.2);
});

test("the claim widget's numbers and ring come from data.json", () => {
  const c = data.claim;
  assert.equal(c.claimed_pct, 670);
  assert.ok(c.with_costs_pct < c.no_costs_pct);
  assert.equal(c.note, claimWidget.disclaimer);
  assert.deepEqual(c.ring.symbols, ["NIFTYBEES", "GOLDBEES", "BANKBEES", "JUNIORBEES", "ITBEES"]);
  assert.equal(c.ring.top.length, 2);
});
