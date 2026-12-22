// The only payoff work the page does: add leg curves together (for the Custom tab) and read the result. The leg
// curves themselves are worked out in Python (marketlens/explore_data.py, payoff_data) and stored in data.json.
//
//   addCurves(["SELL-CE+0", "SELL-PE+0"], payoff.legs)                 -> the short straddle's curve, exactly
//   curvePoints(payoff, keys) -> [[spot, pnl], ...]  (the grid and the strikes, in order)
//   curveStats(points) -> { maxProfit, maxLoss, breakevens }   (null = unlimited)
//   tipShape(curve) -> about 180 [x, y, z] points for the creature's Module 04 tip (connectome.morphTip)

// Rupees to whole paise and back, so sums of curves are exact (every stored value is a whole number of paise).
const toPaise = (rupees) => Math.round(rupees * 100);
const toRupees = (paise) => paise / 100;

// The sum of the legs' curves (field "curve" on the spot grid, or "at_strikes" at the 11 strikes).
export function addCurves(keys, legs, field = "curve") {
  if (!keys.length) return [];
  const length = legs[keys[0]][field].length;
  return Array.from({ length }, (_, i) => toRupees(keys.reduce((sum, key) => sum + toPaise(legs[key][field][i]), 0)));
}

// The summed payoff as [spot, pnl] points: the spot grid and the strikes together, sorted. The payoff only bends at
// strikes, so straight lines between these points are the exact payoff.
export function curvePoints(payoff, keys) {
  const onGrid = addCurves(keys, payoff.legs, "curve");
  const atStrikes = addCurves(keys, payoff.legs, "at_strikes");
  const points = [...payoff.grid.map((x, i) => [x, onGrid[i]]), ...payoff.strikes.map((x, i) => [x, atStrikes[i]])];
  points.sort((a, b) => a[0] - b[0]);
  return points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0]);
}

// Max profit, max loss (null when unlimited) and breakevens, read from the points like the Python side does:
// beyond the last point the payoff goes on in a straight line (rising = unlimited profit, falling = unlimited loss),
// and below the first point it goes on straight down to spot 0.
export function curveStats(points) {
  if (points.length < 2) return { maxProfit: null, maxLoss: null, breakevens: [] };
  const [[x0, y0], [x1, y1]] = points;
  const [[xa, ya], [xb, yb]] = points.slice(-2);
  const atZero = toRupees(Math.round(toPaise(y0 - ((y1 - y0) / (x1 - x0)) * x0)));
  const values = [atZero, ...points.map((p) => p[1])];
  const rightSlope = yb - ya;
  const breakevens = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[i + 1];
    if (yi === 0) breakevens.push(xi);
    else if (yi * yj < 0) breakevens.push(xi - (yi * (xj - xi)) / (yj - yi));
  }
  if (points[points.length - 1][1] === 0) breakevens.push(xb);
  return {
    maxProfit: rightSlope > 0 ? null : Math.max(...values),
    maxLoss: rightSlope < 0 ? null : Math.min(...values),
    breakevens: [...new Set(breakevens.map((b) => Math.round(b * 100) / 100))].sort((a, b) => a - b),
  };
}

// The tip shape for a payoff: the curve (140 points, 8 units wide, at most 3.2 high) and its zero line (40 points).
// Takes [spot, pnl] points (any spacing) or a plain list of values (evenly spaced).
export function tipShape(curve, width = 8, height = 3.2) {
  const points = typeof curve[0] === "number" ? curve.map((v, i) => [i, v]) : curve;
  const most = Math.max(1, ...points.map((p) => Math.abs(p[1])));
  const [first, last] = [points[0][0], points[points.length - 1][0]];
  const along = (n, f) => Array.from({ length: n }, (_, i) => f(i / (n - 1)));
  // The pnl at a spot, on the straight line between the two points around it.
  const at = (x) => {
    let i = 0;
    while (i < points.length - 2 && points[i + 1][0] < x) i += 1;
    const [[xa, ya], [xb, yb]] = [points[i], points[i + 1]];
    return xb === xa ? ya : ya + ((yb - ya) * (x - xa)) / (xb - xa);
  };
  const line = along(140, (t) => [t * width - width / 2, (at(first + t * (last - first)) / most) * height, 0]);
  const zero = along(40, (t) => [t * width - width / 2, 0, 0]);
  return [...line, ...zero];
}
