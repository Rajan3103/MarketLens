"use client";
// The period strip above the price chart (like TradingView's): 1 day, 5 days, 1 month, 3 months, 6 months, Year to
// date, 1 year, 5 years, 10 years and All time, each with the ticker's % change over that time (green up, red
// down). Clicking one shows that period on the chart. Data: GET /api/market/performance (worked out in Python).
//
//   <PeriodStrip symbol="TCS.NS" period="1y" onPick={(period) => choose({ period })} />
import { formatPctShort, pnlClass } from "@/lib/format";
import { useApi } from "@/lib/queries";

// The ten windows, shown at once (the numbers fill in when the answer comes).
export const WINDOWS = [["1d", "1 day"], ["5d", "5 days"], ["1mo", "1 month"], ["3mo", "3 months"], ["6mo", "6 months"],
  ["ytd", "Year to date"], ["1y", "1 year"], ["5y", "5 years"], ["10y", "10 years"], ["max", "All time"]];

export default function PeriodStrip({ symbol, period, onPick }) {
  const { data } = useApi(symbol ? `market/performance?${new URLSearchParams({ symbol })}` : null);
  const pct = Object.fromEntries((data?.symbol === symbol ? data.windows : []).map((w) => [w.period, w.pct]));
  return (
    <div className="-mx-1 overflow-x-auto pb-1">
      <div className="flex min-w-max gap-1 px-1" role="group" aria-label="Period">
        {WINDOWS.map(([value, label]) => {
          const on = value === period;
          const change = pct[value];
          return (
            <button key={value} type="button" aria-pressed={on} onClick={() => onPick(value)}
              className={`flex min-w-24 flex-col items-center gap-0.5 rounded-lg px-3 py-2 text-sm outline-none
                transition-colors focus-visible:ring-3 focus-visible:ring-ring/50
                ${on ? "bg-secondary font-semibold text-foreground" : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"}`}>
              <span>{label}</span>
              <span className={`num text-xs font-medium ${change === undefined || change === null ? "text-muted-foreground" : pnlClass(change)}`}>
                {change === undefined ? "…" : formatPctShort(change)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
