"use client";
// The payoff chart of option legs (Plotly, the theme's colours): the P&L at expiry (solid), the P&L now (dashed),
// the profit area green and the loss area red, the breakevens and the current spot marked. All numbers come from
// the API (Python); this only draws them.
//
//   <PayoffChart payoff={{ prices, expiry, today, profit, loss, spot, today_at_spot, x_title }}
//     breakevens={[24850, 25150]} todayLabel="Today" height={460} />
import { useTheme } from "next-themes";
import { useMemo } from "react";

import PlotlyChart from "@/components/PlotlyChart";
import { readChartTheme, withAlpha } from "@/lib/chartTheme";
import { formatNumber } from "@/lib/format";

export default function PayoffChart({ payoff, breakevens = [], todayLabel = "Today", height = 460 }) {
  const { resolvedTheme } = useTheme();
  const figure = useMemo(() => {
    const t = readChartTheme();
    const x = payoff.prices;
    const now = todayLabel.toLowerCase();
    // the spot's label sits a line above the breakevens' labels, so close lines do not print over each other
    const vline = (at, color, dash, text, level) => ({
      shape: { type: "line", x0: at, x1: at, xref: "x", y0: 0, y1: 1, yref: "paper", line: { color, dash, width: 1.5 } },
      note: { x: at, xref: "x", y: 1, yref: "paper", yshift: level * 15, text, showarrow: false, yanchor: "bottom",
        font: { color, size: 11 } },
    });
    const lines = [vline(payoff.spot, t.foreground, "solid", `Spot ${formatNumber(payoff.spot, 0)}`, 1),
      ...breakevens.map((b) => vline(b, t.warning, "dot", formatNumber(b, 0), 0))];
    return {
      data: [
        { type: "scatter", x, y: payoff.profit, fill: "tozeroy", name: "Profit", line: { width: 0 },
          fillcolor: withAlpha(t.profit, 0.25), hoverinfo: "skip" },
        { type: "scatter", x, y: payoff.loss, fill: "tozeroy", name: "Loss", line: { width: 0 },
          fillcolor: withAlpha(t.loss, 0.25), hoverinfo: "skip" },
        { type: "scatter", x, y: payoff.expiry, name: "At expiry", line: { color: t.primary, width: 2.5 },
          hovertemplate: "%{x:,.0f}: Rs %{y:,.0f} at expiry<extra></extra>" },
        { type: "scatter", x, y: payoff.today, name: todayLabel, line: { color: t.warning, dash: "dash", width: 2 },
          hovertemplate: `%{x:,.0f}: Rs %{y:,.0f} ${now}<extra></extra>` },
        { type: "scatter", x: [payoff.spot], y: [payoff.today_at_spot], mode: "markers", name: `Spot ${formatNumber(payoff.spot, 0)}`,
          marker: { size: 11, color: t.foreground, symbol: "diamond" },
          hovertemplate: `Spot %{x:,.0f}: Rs %{y:,.0f} ${now}<extra></extra>` },
      ],
      layout: { legend: { orientation: "h", y: height < 400 ? -0.38 : -0.2 }, margin: { t: 46, b: height < 400 ? 70 : 40, l: 64, r: 10 }, hovermode: "x unified",
        xaxis: { title: payoff.x_title }, yaxis: { title: "Profit / loss (Rs)", zeroline: true, zerolinewidth: 1.5 },
        shapes: lines.map((l) => l.shape), annotations: lines.map((l) => l.note) },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resolvedTheme: read the colours again
  }, [payoff, breakevens, todayLabel, height, resolvedTheme]);
  return <PlotlyChart figure={figure} height={height} />;
}
