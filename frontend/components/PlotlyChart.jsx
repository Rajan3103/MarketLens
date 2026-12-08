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

import Loading from "@/components/Loading";
import { readChartTheme } from "@/lib/chartTheme";

const Plot = dynamic(async () => {
  const [{ default: Plotly }, { default: createPlotlyComponent }] = await Promise.all([
    import("plotly.js-dist-min"),
    import("react-plotly.js/factory"),
  ]);
  return createPlotlyComponent(Plotly);
}, { ssr: false, loading: () => <Loading text="Loading the chart…" variant="chart" /> });

const SCALED = new Set(["heatmap", "treemap"]);

// The theme's look for one axis (keeps whatever the figure set itself, e.g. tick format or range).
function themedAxis(axis = {}, t) {
  return { gridcolor: t.border, zerolinecolor: t.border, linecolor: t.border, ...axis,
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
  return { ...trace, colorscale: scale, zmid: trace.zmid ?? 0, textfont: { color: t.foreground, ...(trace.textfont || {}) },
    colorbar: { ...(trace.colorbar || {}), tickfont: { color: t.mutedForeground },
      title: { ...(trace.colorbar?.title || {}), font: { color: t.mutedForeground } } } };
}

// The whole figure in the current theme.
export function themeFigure(figure, t) {
  const zero = t.input;
  const layout = { ...figure.layout };
  Object.keys(layout).filter((k) => /^[xy]axis\d*$/.test(k)).forEach((k) => { layout[k] = themedAxis(layout[k], t); });
  if (!layout.xaxis) layout.xaxis = themedAxis({}, t);
  if (!layout.yaxis) layout.yaxis = themedAxis({}, t);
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

export default function PlotlyChart({ figure, height, className = "" }) {
  const { resolvedTheme } = useTheme();
  // read the theme again whenever it changes (the colours live in CSS variables)
  const themed = useMemo(() => (figure?.data ? themeFigure(figure, readChartTheme()) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resolvedTheme is the signal to read the colours again
    [figure, resolvedTheme]);
  if (!themed) return null;
  const layout = { ...themed.layout, autosize: true, ...(height ? { height } : {}) };
  return (
    <div className={`w-full overflow-hidden rounded-xl border bg-card p-2 ${className}`}>
      <Plot
        data={themed.data}
        layout={layout}
        config={{ responsive: true, displaylogo: false, displayModeBar: false }}
        useResizeHandler
        style={{ width: "100%", height: layout.height || 450 }}
      />
    </div>
  );
}
