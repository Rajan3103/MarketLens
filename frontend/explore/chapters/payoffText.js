// Plain helpers for the payoff widget's chart and labels (no React), so `npm test` can check them.
//
//   niceTicks(-12000, 25000, 4) -> [-10000, 0, 10000, 20000]     rupees(-1592.5) -> "−₹1,592.5"
//   legKey({ side: "SELL", type: "CE", offset: 0 }) -> "SELL-CE+0"   strikeLabel(-2, 24400) -> "ATM−2 · 24,400"
import { indian } from "./strikeText.js";

// Round numbers for an axis: about `count` steps of 1, 2 or 5 × 10^k between min and max.
export function niceTicks(min, max, count = 4) {
  if (!(max > min)) return [min];
  const raw = (max - min) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw);
  const ticks = [];
  for (let t = Math.ceil(min / step) * step; t <= max + step * 1e-9; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
  return ticks;
}

// Rupees with Indian grouping and the sign in front: "₹24,966.5", "−₹1,592.5"; null -> "Unlimited".
export function rupees(value, unlimited = "Unlimited") {
  if (value === null || value === undefined) return unlimited;
  return `${value < 0 ? "−" : ""}₹${indian(Math.abs(value))}`;
}

// The data.json key of a leg, e.g. "SELL-CE+0", "BUY-PE-4" (the same as leg_key in explore_data.py).
export function legKey({ side, type, offset }) {
  return `${side}-${type}${offset >= 0 ? "+" : ""}${offset}`;
}

// A leg key back to its parts.
export function parseLegKey(key) {
  const [, side, type, offset] = key.match(/^(BUY|SELL)-(CE|PE)([+-]\d+)$/);
  return { side, type, offset: Number(offset) };
}

// A strike as "ATM", "ATM+2 · 24,600" or "ATM−2 · 24,400".
export function strikeLabel(offset, strike) {
  if (offset === 0) return `ATM · ${indian(strike)}`;
  return `ATM${offset > 0 ? "+" : "−"}${Math.abs(offset)} · ${indian(strike)}`;
}
