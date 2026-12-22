// Tests for explore/addCurves.js: adding leg curves from data.json gives the template curves exactly, and the
// stats read from a summed curve match the ones Python worked out. Run with: npm test
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { addCurves, curvePoints, curveStats, tipShape } from "./addCurves.js";

const { payoff } = JSON.parse(readFileSync(new URL("./data.json", import.meta.url), "utf8"));

test("adding the legs gives each template's curve exactly", () => {
  for (const [name, template] of Object.entries(payoff.templates)) {
    assert.deepEqual(addCurves(template.legs, payoff.legs), template.curve, name);
    assert.deepEqual(addCurves(template.legs, payoff.legs, "at_strikes"), template.at_strikes, name);
  }
  assert.deepEqual(addCurves([], payoff.legs), []);
});

test("max profit, max loss and breakevens read from the summed curve match data.json", () => {
  for (const [name, template] of Object.entries(payoff.templates)) {
    const stats = curveStats(curvePoints(payoff, template.legs));
    assert.equal(stats.maxProfit, template.max_profit, `${name} max profit`);
    assert.equal(stats.maxLoss, template.max_loss, `${name} max loss`);
    assert.equal(stats.breakevens.length, template.breakevens.length, `${name} breakevens`);
    stats.breakevens.forEach((b, i) => assert.ok(Math.abs(b - template.breakevens[i]) <= 0.01, `${name} ${b}`));
  }
});

test("a bought call has unlimited profit and loses its premium at most", () => {
  const leg = payoff.legs["BUY-CE+0"];
  const stats = curveStats(curvePoints(payoff, ["BUY-CE+0"]));
  assert.equal(stats.maxProfit, null);
  assert.equal(stats.maxLoss, -Math.round(leg.premium * payoff.lot_size * 100) / 100);
  assert.deepEqual(stats.breakevens, [payoff.atm + leg.premium]);
});

test("a bought put's best case is the spot falling to 0", () => {
  const leg = payoff.legs["BUY-PE+0"];
  const stats = curveStats(curvePoints(payoff, ["BUY-PE+0"]));
  assert.equal(stats.maxProfit, Math.round((payoff.atm - leg.premium) * payoff.lot_size * 100) / 100);
});

test("the tip shape follows the curve: 180 points, 8 wide, at most 3.2 high, with a zero line", () => {
  const shape = tipShape(payoff.templates.short_straddle.curve);
  assert.equal(shape.length, 180);
  assert.ok(shape.every((p) => p.length === 3 && p.every(Number.isFinite)));
  assert.ok(Math.max(...shape.map((p) => Math.abs(p[1]))) <= 3.2 + 1e-9);
  assert.equal(shape[0][0], -4);
  assert.equal(shape[139][0], 4);
  const peak = shape.slice(0, 140).reduce((a, b) => (b[1] > a[1] ? b : a));
  assert.ok(Math.abs(peak[0]) < 0.5, "the straddle's peak is in the middle");
  // [spot, pnl] points with uneven spacing: the peak sits at the ATM strike's place across the view
  const points = curvePoints(payoff, payoff.templates.short_straddle.legs);
  const fromPoints = tipShape(points).slice(0, 140);
  const top = fromPoints.reduce((a, b) => (b[1] > a[1] ? b : a));
  const [lo, hi] = [points[0][0], points[points.length - 1][0]];
  assert.ok(Math.abs(top[0] - (((payoff.atm - lo) / (hi - lo)) * 8 - 4)) < 0.1);
  assert.ok(top[1] > 0 && Math.abs(Math.min(...fromPoints.map((p) => p[1])) + 3.2) < 0.05);   // the deep loss sets the scale
});

test("chart and label helpers", async () => {
  const { legKey, niceTicks, parseLegKey, rupees, strikeLabel } = await import("./chapters/payoffText.js");
  assert.deepEqual(niceTicks(-12000, 25000, 4), [-10000, 0, 10000, 20000]);
  assert.deepEqual(niceTicks(22521.6, 26438.4, 5), [23000, 24000, 25000, 26000]);
  assert.deepEqual(niceTicks(5, 5), [5]);
  assert.equal(rupees(24966.5), "₹24,966.5");
  assert.equal(rupees(-1592.5), "−₹1,592.5");
  assert.equal(rupees(123456), "₹1,23,456");
  assert.equal(rupees(null), "Unlimited");
  for (const key of Object.keys(payoff.legs)) assert.equal(legKey(parseLegKey(key)), key);
  assert.equal(strikeLabel(0, 24500), "ATM · 24,500");
  assert.equal(strikeLabel(-2, 24400), "ATM−2 · 24,400");
});
