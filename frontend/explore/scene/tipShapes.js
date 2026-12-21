// The small particle sculptures at the end of each tentacle, one per module: plain numbers, no three.js.
// Every shape has exactly TIP_POINTS points (so one can change smoothly into another) and a group number per point
// (e.g. the strike ladder's rung 0..10, the ETF ring's orb 0..4) that flashPoint() can light up.
//
//   tipShape(1) -> { points: [[x, y, z], ...], groups: [0, 0, 1, ...] }     (module 2's ladder of strikes)
import seededRandom from "./random.js";

export const TIP_POINTS = 180;
export const LADDER_RUNGS = 11;               // strikes ATM-5 .. ATM+5
export const ETF_ORBS = 5;

// Points on the straight line from a to b.
function line(a, b, n, group = 0) {
  return Array.from({ length: n }, (_, i) => {
    const t = n === 1 ? 0.5 : i / (n - 1);
    return { p: a.map((v, j) => v + (b[j] - v) * t), group };
  });
}

// Points on a circle of radius r around c, flat in x-y (or in x-z with flat=true).
function circle(c, r, n, group = 0, flat = false) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const offset = flat ? [Math.cos(a) * r, 0, Math.sin(a) * r] : [Math.cos(a) * r, Math.sin(a) * r, 0];
    return { p: c.map((v, j) => v + offset[j]), group };
  });
}

// Points inside a small ball (seeded, so it looks the same every time).
function ball(c, r, n, group, random) {
  return Array.from({ length: n }, () => {
    const u = random() * 2 - 1;
    const a = random() * Math.PI * 2;
    const d = r * Math.cbrt(random());
    const s = Math.sqrt(1 - u * u);
    return { p: [c[0] + d * s * Math.cos(a), c[1] + d * u, c[2] + d * s * Math.sin(a)], group };
  });
}

// Exactly n points from any list: evenly picked when there are more, repeated when there are fewer.
export function resample(items, n = TIP_POINTS) {
  if (!items.length) return Array.from({ length: n }, () => ({ p: [0, 0, 0], group: 0 }));
  return Array.from({ length: n }, (_, i) => items[Math.floor((i * items.length) / n)]);
}

// The 12 shapes (index = module number - 1). Sizes are about 8 units across.
const SHAPES = [
  // MOD-01 candlesticks: 5 candles, each a wick and a body (group = candle)
  (random) => [0, 1, 2, 3, 4].flatMap((c) => {
    const x = (c - 2) * 1.8;
    const mid = (random() - 0.5) * 3;
    const body = 1 + random() * 1.8;
    return [...line([x, mid - body - 1.2, 0], [x, mid + body + 1.2, 0], 10, c),
      ...[-0.45, 0, 0.45].flatMap((dx) => line([x + dx, mid - body, 0], [x + dx, mid + body, 0], 8, c))];
  }),
  // MOD-02 a ladder of strikes: 11 rungs (group = rung, 0 = ATM-5 .. 10 = ATM+5) between two rails (group 99)
  () => [...Array.from({ length: LADDER_RUNGS }, (_, r) => line([-2.2, r * 0.8 - 4, 0], [2.2, r * 0.8 - 4, 0], 12, r))
    .flat(), ...line([-2.6, -4.4, 0], [-2.6, 4.4, 0], 12, 99), ...line([2.6, -4.4, 0], [2.6, 4.4, 0], 12, 99)],
  // MOD-03 stacked discs, like a database
  () => [-2.4, 0, 2.4].flatMap((y) => [...circle([0, y, 0], 3.2, 36, 0, true), ...circle([0, y, 0], 2, 18, 0, true)]),
  // MOD-04 a payoff curve: a short straddle's tent (the payoff widget changes it with morphTip)
  () => [...Array.from({ length: 120 }, (_, i) => {
    const x = (i / 119) * 8 - 4;
    return { p: [x, Math.max(2.5 - Math.abs(x) * 1.6, -3.2), 0], group: 0 };
  }), ...line([-4, 0, 0], [4, 0, 0], 40, 1)],
  // MOD-05 a rewind arrow: two triangles pointing left
  () => [-1.6, 1.6].flatMap((x) => [...line([x - 2, 0, 0], [x + 1.5, 2.6, 0], 20), ...line([x + 1.5, 2.6, 0],
    [x + 1.5, -2.6, 0], 20), ...line([x + 1.5, -2.6, 0], [x - 2, 0, 0], 20)]),
  // MOD-06 a target: three rings and the centre (group = ring)
  (random) => [...circle([0, 0, 0], 4, 60, 2), ...circle([0, 0, 0], 2.7, 44, 1), ...circle([0, 0, 0], 1.4, 30, 0),
    ...ball([0, 0, 0], 0.4, 16, 0, random)],
  // MOD-07 a price wave with two moving averages crossing it
  () => [...Array.from({ length: 90 }, (_, i) => {
    const x = (i / 89) * 8 - 4;
    return { p: [x, Math.sin(x * 1.5) * 2.2, 0], group: 0 };
  }), ...line([-4, -2.5, 0], [4, 2.5, 0], 45, 1), ...line([-4, 2, 0], [4, -1.6, 0], 45, 2)],
  // MOD-08 a rising stair
  () => [0, 1, 2, 3, 4].flatMap((s) => [...line([s * 1.6 - 4, s * 1.3 - 3, 0], [s * 1.6 - 2.4, s * 1.3 - 3, 0], 18),
    ...line([s * 1.6 - 2.4, s * 1.3 - 3, 0], [s * 1.6 - 2.4, s * 1.3 - 1.7, 0], 10)]),
  // MOD-09 a ring of 5 orbs (group = orb 0..4; the ETF widget makes the top 2 glow)
  (random) => Array.from({ length: ETF_ORBS }, (_, o) => {
    const a = (o / ETF_ORBS) * Math.PI * 2;
    return ball([Math.cos(a) * 3.4, Math.sin(a) * 3.4, 0], 0.9, 36, o, random);
  }).flat(),
  // MOD-10 a grid, like a ledger page
  () => [-3, -1, 1, 3].flatMap((v) => [...line([-3.6, v, 0], [3.6, v, 0], 22), ...line([v, -3.6, 0], [v, 3.6, 0], 22)]),
  // MOD-11 a gear: a ring with 8 teeth and a hub
  () => [...circle([0, 0, 0], 3, 64), ...circle([0, 0, 0], 1, 20),
    ...Array.from({ length: 8 }, (_, t) => {
      const a = (t / 8) * Math.PI * 2;
      return line([Math.cos(a) * 3, Math.sin(a) * 3, 0], [Math.cos(a) * 4.3, Math.sin(a) * 4.3, 0], 8);
    }).flat()],
  // MOD-12 a paper plane: the outline and the fold
  () => [...line([-4, -1.5, 0], [4, 0.5, 0], 40), ...line([4, 0.5, 0], [-2.5, 2.6, 0], 36),
    ...line([-2.5, 2.6, 0], [-4, -1.5, 0], 24), ...line([4, 0.5, 0], [-1.2, -0.2, 1.4], 30),
    ...line([-1.2, -0.2, 1.4], [-4, -1.5, 0], 20)],
];

// The shape of module `index` (0..11) with exactly TIP_POINTS points.
export function tipShape(index, seed = 21) {
  const items = resample(SHAPES[index](seededRandom(seed + index)));
  return { points: items.map((item) => item.p), groups: items.map((item) => item.group) };
}

// Any list of [x, y, z] points as exactly TIP_POINTS points (for morphTip).
export function fitPoints(points) {
  return resample(points.map((p) => ({ p, group: 0 }))).map((item) => item.p);
}
