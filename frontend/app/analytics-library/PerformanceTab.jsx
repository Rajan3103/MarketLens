"use client";
// Tab "Performance": the realised P&L of the picked sources together, against Nifty 50 (NIFTYBEES), with drawdown,
// monthly and daily heatmaps and a table by source. Sources and capital live in the address (?psource=, ?capital=).
// Data: GET /api/library/performance.
import { TrendingUp } from "lucide-react";
import { useSyncExternalStore } from "react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import EquityChart from "@/components/EquityChart";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import NumberInput, { numberProblem } from "@/components/NumberInput";
import PlotlyChart from "@/components/PlotlyChart";
import { formatDate, formatInt, formatNumber, formatPct, formatRs, pnlClass } from "@/lib/format";
import { useApi } from "@/lib/queries";
import useUrlChoices from "@/lib/useUrlChoices";

import MultiPick from "./MultiPick";
import useDelayed from "@/lib/useDelayed";

const NONE = "none";                                          // every source unticked
const DEFAULTS = { psource: "paper,forward,live", capital: 0 };          // capital 0 = PAPER_CAPITAL
const PHONE = "(max-width: 639px)";
const LIMITS = { min: 10000, max: 1e10 };
const SOURCE_COLUMNS = [{ key: "source", label: "Source" }, { key: "trades", label: "Trades", kind: "int" },
  { key: "net_pnl", label: "Net P&L", kind: "rs_signed", colorSign: true }];
const capitalOk = (n) => !numberProblem(n, LIMITS);

// Is the window phone-sized? (follows resizing; the server's answer is no)
function usePhone() {
  return useSyncExternalStore((tell) => {
    const media = window.matchMedia(PHONE);
    media.addEventListener("change", tell);
    return () => media.removeEventListener("change", tell);
  }, () => window.matchMedia(PHONE).matches, () => false);
}

// A heatmap for a phone: no numbers inside the narrow squares (a tap shows them) and a smaller title.
function phoneFigure(figure) {
  if (!figure) return null;
  const title = figure.layout.title;
  return { data: figure.data.map((trace) => ({ ...trace, texttemplate: undefined })),
    layout: { ...figure.layout, title: { ...(typeof title === "string" ? { text: title } : title), font: { size: 12 } } } };
}

// The tiles, charts and table of one answer.
function Result({ data }) {
  const m = data.metrics;
  const phone = usePhone();
  const tiles = [
    { label: "Realised P&L", value: formatRs(m.total_pnl, 0, true), tone: m.total_pnl, change: m.return_pct,
      changeText: `${formatPct(m.return_pct, 2, true)} of capital` },
    { label: "Win rate", value: formatPct(m.win_rate_pct, 1) },
    { label: "Closed trades", value: formatInt(m.trades) },
    { label: "Best day", value: formatRs(m.best_day, 0, true), tone: m.best_day },
    { label: "Worst day", value: formatRs(m.worst_day, 0, true), tone: m.worst_day },
    { label: "Max drawdown", value: formatRs(m.max_drawdown_rs, 0), tone: m.max_drawdown_rs, change: m.max_drawdown_pct },
    { label: "Profit factor", value: formatNumber(m.profit_factor), help: "Money won divided by money lost; above 1 is a profit" },
    { label: "Average win", value: formatRs(m.avg_win, 0, true), tone: m.avg_win },
    { label: "Average loss", value: formatRs(m.avg_loss, 0, true), tone: m.avg_loss },
    { label: "Costs paid", value: formatRs(m.costs, 0) },
    { label: "Trading days", value: formatInt(m.trading_days) },
  ];
  return (
    <div className="min-w-0 space-y-6">
      <p className="num text-sm text-muted-foreground">
        {formatDate(data.start)} to {formatDate(data.end)} · capital {formatRs(data.capital, 0)}
      </p>
      <MetricGrid columns={4}>
        {tiles.map(({ tone, ...t }) => <MetricCard key={t.label} {...t} valueClassName={tone === undefined ? "" : pnlClass(tone)} />)}
      </MetricGrid>
      {data.benchmark_note && <p className="text-sm text-muted-foreground">{data.benchmark_note}</p>}
      <EquityChart curves={[{ name: "Your trades", points: data.equity }, ...data.benchmarks]} drawdown={data.drawdown} />
      <PlotlyChart figure={phone ? phoneFigure(data.month_heatmap) : data.month_heatmap} />
      <PlotlyChart figure={phone ? phoneFigure(data.day_heatmap) : data.day_heatmap} />
      <DataTable title="By source" columns={SOURCE_COLUMNS} rows={data.by_source} rowKey={(r) => r.source} searchable={false}
        downloadName="performance-by-source" />
      <p className="text-xs text-muted-foreground">{data.text}</p>
    </div>
  );
}

export default function PerformanceTab({ options }) {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const [capital, setCapital] = useDelayed(choices.capital || options.capital,
    (n) => choose({ capital: n === options.capital ? 0 : n }), capitalOk);
  const picked = choices.psource === NONE ? [] : choices.psource.split(",");
  const query = useApi(`library/performance?${new URLSearchParams({ sources: picked.join(","), capital: choices.capital })}`);
  const data = query.data;
  return (
    <div className="min-w-0 space-y-6">
      <div className="grid grid-cols-1 items-start gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2">
        <MultiPick id="p-source" label="Include" placeholder="No source picked" options={options.sources} value={picked}
          help="Simulator trades are on replayed past days, so they are left out by default"
          onChange={(v) => choose({ psource: options.sources.map((s) => s.id).filter((s) => v.includes(s)).join(",") || NONE })} />
        <FormField label="Capital" unit="Rs" htmlFor="p-capital" error={numberProblem(capital, LIMITS)}
          hint="The money these trades started with; returns and drawdown are a % of it.">
          <NumberInput id="p-capital" value={capital} onChange={setCapital} min={LIMITS.min} max={LIMITS.max} step={10000} />
        </FormField>
      </div>
      {query.isError ? <ErrorBox error={query.error} title="Could not work out the performance" onRetry={query.refresh} />
        : !data ? <Loading variant="cards" />
          : data.empty ? <EmptyState icon={TrendingUp} title={data.text} /> : <Result data={data} />}
    </div>
  );
}
