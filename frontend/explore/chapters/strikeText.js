// Plain helpers for the strike inspector (no React), so `npm test` can check them.
//
//   indian(1234500) -> "12,34,500"     signed(-6500) -> "−6,500"     distanceText(2, 50) -> "+100 (2 strikes above)"
//   neighbours(strikes, 0) -> { below: row at -1, selected: row at 0, above: row at +1 }

// A number in Indian grouping (lakhs and crores), up to 2 decimals.
export function indian(value) {
  return Number(value).toLocaleString("en-IN", { maximumFractionDigits: 2 });
}

// A change with its sign: "+98,800", "−6,500", "0".
export function signed(value) {
  if (value === 0) return "0";
  return `${value > 0 ? "+" : "−"}${indian(Math.abs(value))}`;
}

// How far a strike is from ATM, in points and strikes.
export function distanceText(offset, step) {
  if (offset === 0) return "ATM";
  const n = Math.abs(offset);
  return `${offset > 0 ? "+" : "−"}${indian(n * step)} (${n} strike${n === 1 ? "" : "s"} ${offset > 0 ? "above" : "below"})`;
}

// The selected strike and the ones just below and above it (null at the ends of the ladder).
export function neighbours(strikes, offset) {
  const at = (o) => strikes.find((row) => row.offset === o) || null;
  return { below: at(offset - 1), selected: at(offset), above: at(offset + 1) };
}
