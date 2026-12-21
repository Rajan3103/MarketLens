// Plain helpers for the chapter card (no React), so `npm test` can check them.
//
//   statText({ value: "12" }, data) -> "12"
//   statText({ data: "claim.with_costs_pct", format: "pct" }, data) -> "370.2%"
//   periodText({ data: "claim.period" }, data) -> "1 Nov 2016 – 18 Dec 2026"
//   contrast("#94a3b8", "#0a0f1c") -> about 7.1 (WCAG contrast ratio)

// The value at a dotted path in data.json ("claim.no_costs_pct"), or undefined.
export function lookup(data, path) {
  return String(path || "").split(".").reduce((node, key) => (node == null ? undefined : node[key]), data);
}

// A number as a percentage in Indian style: 670 -> "670%", 555.29 -> "555.3%", 1234.5 -> "1,234.5%".
export function formatPct(value) {
  return `${Number(value).toLocaleString("en-IN", { maximumFractionDigits: 1 })}%`;
}

// What a stat shows: its fixed value, or the number from data.json; "—" when data.json does not have it.
export function statText(stat, data) {
  if (stat.value != null) return String(stat.value);
  const value = lookup(data, stat.data);
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return stat.format === "pct" ? formatPct(value) : String(value);
}

// A date "2016-11-01" as "1 Nov 2016" (the same on the server and in the browser: no time zones involved).
export function formatDate(iso) {
  const [year, month, day] = String(iso).split("-").map(Number);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  if (!year || !month || !day) return String(iso);
  return `${day} ${months[month - 1]} ${year}`;
}

// A chapter's period ({ data: "claim.period" } -> ["from", "to"]) as "1 Nov 2016 – 18 Dec 2026", or "".
export function periodText(period, data) {
  const value = period ? lookup(data, period.data) : null;
  return Array.isArray(value) && value.length === 2 ? `${formatDate(value[0])} – ${formatDate(value[1])}` : "";
}

// "#rrggbb" -> [r, g, b] (0-255).
function rgb(hex) {
  const h = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

// A see-through colour [r, g, b, alpha] laid over a solid one, as "#rrggbb".
export function over([r, g, b, alpha], below) {
  const base = rgb(below);
  return `#${[r, g, b].map((v, i) => Math.round(v * alpha + base[i] * (1 - alpha)).toString(16).padStart(2, "0"))
    .join("")}`;
}

// The WCAG contrast ratio between two "#rrggbb" colours (1 to 21; readable text needs at least 4.5).
export function contrast(a, b) {
  const lum = (hex) => {
    const [r, g, b2] = rgb(hex).map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b2;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
