"use client";
// Draws a chart the Python code made (Plotly figure JSON from the API: {data, layout}) in the app's theme:
// see-through background, the app's font, grid and text colours from the theme, and red - grey - green colour
// scales centred at 0 for heatmaps (so a loss is always red and a profit green). No Plotly logo bar; it fills
// the width of its card and redraws when the theme changes.
//
//   <PlotlyChart figure={answer.chart} height={520} />
//
// Plotly only works in the browser, so it is loaded with next/dynamic and ssr: false (only on pages that use it).
import dynamic from "next/dynamic";
import { useTheme } from "next-themes";
import { useMemo } from "react";

import { Skeleton } from "@/components/ui/skeleton";
import WhenVisible from "@/components/WhenVisible";
import { readChartTheme } from "@/lib/chartTheme";
import useMediaQuery from "@/lib/useMediaQuery";

const Plot = dynamic(async () => {
  const [{ default: Plotly }, { default: createPlotlyComponent }] = await Promise.all([
    import("plotly.js-dist-min"),
    import("react-plotly.js/factory"),
  ]);
  return createPlotlyComponent(Plotly);
}, { ssr: false, loading: () => <Skeleton role="status" aria-label="Loading the chart" className="absolute inset-0 rounded-lg" /> });

const SCALED = new Set(["heatmap", "treemap"]);

// Numbers on axes and in hover boxes the Indian way: 1,50,000 instead of Plotly's 150k.
const LOCALE = { locale: "en-IN", locales: { "en-IN": { format: { grouping: [3, 2, 2, 2, 2, 2], thousands: ",", decimal: "." } } } };
// Dates on axes: 05-Dec when zoomed in, Dec 2026 when zoomed out.
const DATE_TICKS = [
  { dtickrange: [null, 86400000], value: "%H:%M" }, { dtickrange: [86400000, "M1"], value: "%d-%b" },
  { dtickrange: ["M1", "M12"], value: "%b %Y" }, { dtickrange: ["M12", null], value: "%Y" },
];
const DAY = /^\d{4}-\d{2}-\d{2}/;

// What an axis shows ("date", "big" numbers or neither), from the values of its traces.
function axisKind(data, key) {
  const letter = key[0];
  const name = key.replace("axis", "");
  const values = data.filter((d) => (d[`${letter}axis`] || letter) === name).flatMap((d) => (Array.isArray(d[letter]) ? d[letter] : []));
  if (values.some((v) => typeof v === "string")) return values.every((v) => v === null || DAY.test(v)) ? "date" : "";
  return values.some((v) => Math.abs(v) >= (letter === "x" ? 10_000 : 1000)) ? "big" : "";      // years stay 2026
}

// The theme's look for one axis (keeps whatever the figure set itself, e.g. tick format or range).
function themedAxis(axis = {}, t, kind = "") {
  const ticks = kind === "date" && axis.type !== "category" ? { tickformatstops: DATE_TICKS, hoverformat: "%d-%b-%Y" }
    : kind === "big" ? { tickformat: "," } : {};
  return { ...ticks, gridcolor: t.border, zerolinecolor: t.border, linecolor: t.border, ...axis,
    tickfont: { color: t.mutedForeground, ...(axis.tickfont || {}) },
    title: typeof axis.title === "string" ? { text: axis.title, font: { color: t.mutedForeground } }
      : { ...(axis.title || {}), font: { color: t.mutedForeground, ...(axis.title?.font || {}) } } };
}

// "#rrggbb" or "#rgb" (browsers shorten #ffffff to #fff) as [r, g, b], or null for any other format.
function rgbOf(colour) {
  let h = String(colour).trim().replace("#", "");
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/i.test(h) ? [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) : null;
}

// A solid colour `amount` of the way from `base` to `colour`; other formats: the colour itself.
function mix(colour, base, amount) {
  const a = rgbOf(colour);
  const b = rgbOf(base);
  if (!a || !b) return colour;
  return `#${b.map((v, i) => Math.round(v + (a[i] - v) * amount).toString(16).padStart(2, "0")).join("")}`;
}

// Is this the dark theme? (its background is darker than its text)
function isDark(t) {
  const light = (colour) => {
    const rgb = rgbOf(colour);
    return rgb ? (rgb[0] + rgb[1] + rgb[2]) / 765 : 0.5;
  };
  return light(t.background) < light(t.foreground);
}

// A red - grey - green scale centred at 0 for heatmaps and treemaps of profit / loss.
function themedTrace(trace, t, zero) {
  if (!SCALED.has(trace.type)) return trace;
  const scale = [[0, t.loss], [0.5, zero], [1, t.profit]];
  if (trace.type === "treemap") {
    // the ends are mixed with the card colour, so a tile is dark in the dark theme and pale in the light one and
    // the theme's text colour reads on every tile; no padding and card-coloured borders hide the root tile
    const strength = isDark(t) ? 0.7 : 0.45;            // light theme: paler tiles, so dark text reads on them
    const soft = [[0, mix(t.loss, t.card, strength)], [0.5, zero], [1, mix(t.profit, t.card, strength)]];
    return { ...trace, marker: { ...(trace.marker || {}), colorscale: soft, cmid: trace.marker?.cmid ?? 0,
      pad: { t: 0, l: 0, r: 0, b: 0 }, line: { color: t.card, width: 2 } },
      root: { color: "rgba(0,0,0,0)", ...(trace.root || {}) },
      textfont: { color: t.foreground, ...(trace.textfont || {}) }, insidetextfont: { color: t.foreground } };
  }
  // a heatmap with numbers in its cells gets softer colours, so the numbers read on every cell in both themes
  const strength = isDark(t) ? 0.6 : 0.45;
  const cells = trace.texttemplate ? [[0, mix(t.loss, t.card, strength)], [0.5, zero], [1, mix(t.profit, t.card, strength)]] : scale;
  return { ...trace, colorscale: cells, zmid: trace.zmid ?? 0, textfont: { color: t.foreground, ...(trace.textfont || {}) },
    colorbar: { tickformat: ",", ...(trace.colorbar || {}), tickfont: { color: t.mutedForeground },
      title: { ...(trace.colorbar?.title || {}), font: { color: t.mutedForeground } } } };
}

// The whole figure in the current theme.
export function themeFigure(figure, t) {
  const zero = t.input;
  const layout = { ...figure.layout };
  Object.keys(layout).filter((k) => /^[xy]axis\d*$/.test(k)).forEach((k) => { layout[k] = themedAxis(layout[k], t, axisKind(figure.data || [], k)); });
  if (!layout.xaxis) layout.xaxis = themedAxis({}, t, axisKind(figure.data || [], "xaxis"));
  if (!layout.yaxis) layout.yaxis = themedAxis({}, t, axisKind(figure.data || [], "yaxis"));
  const title = typeof layout.title === "string" ? { text: layout.title } : layout.title;
  return {
    data: (figure.data || []).map((trace) => themedTrace(trace, t, zero)),
    layout: {
      ...layout,
      ...(title ? { title: { ...title, font: { color: t.foreground, size: 15, ...(title.font || {}) } } } : {}),
      paper_bgcolor: "rgba(0,0,0,0)",
      plot_bgcolor: "rgba(0,0,0,0)",
      font: { ...(layout.font || {}), family: t.font, color: t.foreground },
      legend: { ...(layout.legend || {}), font: { color: t.mutedForeground } },
      hoverlabel: { bgcolor: t.popover, bordercolor: t.border, font: { color: t.foreground, family: t.font } },
    },
  };
}

// On a phone a heatmap gives its room to the cells: no colour bar or side title (the numbers are in the cells or the
// tap box), and "3 months + 6 months" becomes "3m + 6m".
function forPhone({ data, layout }) {
  if (!data.some((d) => d.type === "heatmap")) return { data, layout };
  const short = (v) => (typeof v === "string" ? v.replace(/ months?/g, "m") : v);
  return { data: data.map((d) => ({ ...d, showscale: false, y: Array.isArray(d.y) ? d.y.map(short) : d.y })),
    layout: { ...layout, yaxis: { ...layout.yaxis, title: undefined }, margin: { ...(layout.margin || {}), l: 10, r: 10 } } };
}

export default function PlotlyChart({ figure, height, className = "" }) {
  const { resolvedTheme } = useTheme();
  // read the theme again whenever it changes (the colours live in CSS variables)
  const phone = useMediaQuery("(max-width: 639px)");
  const themed = useMemo(() => {
    if (!figure?.data) return null;
    const full = themeFigure(figure, readChartTheme());
    return phone ? forPhone(full) : full;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resolvedTheme is the signal to read the colours again
  }, [figure, resolvedTheme, phone]);
  if (!themed) return null;
  const layout = { ...themed.layout, autosize: true, ...(height ? { height } : {}) };
  const shownHeight = layout.height || 450;
  return (
    <div className={`w-full overflow-hidden rounded-xl border bg-card p-2 ${className}`}>
      <WhenVisible height={shownHeight}>{() => (
      <div className="relative" style={{ height: shownHeight }}><Plot
        data={themed.data}
        layout={layout}
        config={{ ...LOCALE, responsive: true, displaylogo: false, displayModeBar: false }}
        useResizeHandler
        style={{ width: "100%", height: shownHeight }}
      /></div>)}</WhenVisible>
    </div>
  );
}
