// Plain helpers for the momentum chart and the claim widget (no React), so `npm test` can check them.
//
//   onMonths(["2016-01", "2016-02"], { months: ["2016-02"], values: [101] }) -> [null, 101]
//   linePath([1, null, 3], x, y) -> "M..L.." (a gap where a value is missing)
//   yearTicks(["2016-01", ..., "2026-10"], 2) -> [{ index: 0, label: "2016" }, { index: 24, label: "2018" }, ...]
//   easeOut(0.5) -> 0.875          counted(370.2, 0.5) -> 323.9 (on its way up)
//   ringSpot(i, 5, 80) -> [x, y] around a circle, the first at the top

// Another line's values put on these months (null where it has no value).
export function onMonths(months, line) {
  const byMonth = new Map(line.months.map((m, i) => [m, line.values[i]]));
  return months.map((m) => (byMonth.has(m) ? byMonth.get(m) : null));
}

// An SVG path through the values; a missing value starts a new piece.
export function linePath(values, x, y) {
  let path = "";
  let pen = false;
  values.forEach((v, i) => {
    if (v === null || v === undefined) {
      pen = false;
      return;
    }
    path += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
    pen = true;
  });
  return path;
}

// One label every `every` years, at January (or the first month shown).
export function yearTicks(months, every = 2) {
  const firstYear = Number(months[0].slice(0, 4));
  return months
    .map((m, index) => ({ index, year: Number(m.slice(0, 4)), month: m.slice(5) }))
    .filter((t, i) => (t.month === "01" || i === 0) && (t.year - firstYear) % every === 0)
    .filter((t, i, all) => i === 0 || t.year !== all[i - 1].year)
    .map((t) => ({ index: t.index, label: String(t.year) }));
}

// Fast at first, slow at the end (for counting up).
export function easeOut(t) {
  const x = Math.min(Math.max(t, 0), 1);
  return 1 - (1 - x) ** 3;
}

// A number counted up from 0: where it is after fraction t of the time (to 0.1).
export function counted(value, t) {
  return Math.round(value * easeOut(t) * 10) / 10;
}

// The place of chip i of n on a circle of radius r (the first at the top, going clockwise).
export function ringSpot(i, n, r) {
  const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
  return [Math.round(Math.cos(angle) * r * 10) / 10, Math.round(Math.sin(angle) * r * 10) / 10];
}
