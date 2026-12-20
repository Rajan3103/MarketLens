"use client";
// Tab "Backtest": Run (a background job with a progress bar and Cancel), then the result:
//   period and orders, a late-start warning, nine tiles (final value, CAGR vs Nifty 50, max drawdown with Nifty 50's,
//   Sharpe, value if all sold, costs, slippage, tax paid, tax still due), the Strategy vs Nifty 50 table, the value
//   chart with the drawdown underneath, yearly returns as bars and as a table, then two sub-tabs (Holdings now and
//   rebalances; Tax by year and trades), the Excel report, and Save to Strategy Library.
// Data: POST /api/etf/backtest (job), GET /api/etf/reports/{file}, POST /api/etf/strategies.
import { Briefcase, Eraser, Play, Receipt, Save, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import DataTable from "@/components/DataTable";
import DemoBanner from "@/components/DemoBanner";
import DownloadButton from "@/components/DownloadButton";
import EmptyState from "@/components/EmptyState";
import EquityChart from "@/components/EquityChart";
import FormField from "@/components/FormField";
import HistoricalNote from "@/components/HistoricalNote";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import PlotlyChart from "@/components/PlotlyChart";
import ProgressBar from "@/components/ProgressBar";
import Tabs from "@/components/Tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiPost } from "@/lib/api";
import { formatDate, formatNumber, formatPct, formatRs, isEmpty } from "@/lib/format";
import { useApiMutation, useJob } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

// Columns for a table from the engine, in the order the API gives (numbers right-aligned, the rest as text).
function autoColumns(rows, order) {
  if (!rows?.length) return [];
  return (order?.length ? order : Object.keys(rows[0])).map((key, i) => {
    if (i === 0) return { key, label: key, kind: /^\d{4}-\d{2}-\d{2}$/.test(rows[0][key]) ? "date" : "text" };              // the row name (Measure, Year, ETF, …) as plain text
    const sample = rows.find((r) => r[key] !== null && r[key] !== undefined)?.[key];
    const kind = typeof sample === "number" ? "number" : /^\d{4}-\d{2}-\d{2}$/.test(sample) ? "date" : "text";
    return { key, label: key, kind };
  });
}

// "+2.10 points vs Nifty 50" for the CAGR tile.
function pointsText(value) {
  if (isEmpty(value)) return undefined;
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatNumber(Math.abs(value), 2)} pts vs Nifty 50`;
}

// The tiles.
function Tiles({ s }) {
  return (
    <div className="space-y-3">
      <MetricGrid columns={5}>
        <MetricCard label="Final value" value={formatRs(s.final_value, 0)} change={s.total_return_pct} />
        <MetricCard label="CAGR" value={formatPct(s.cagr_pct)} change={s.cagr_vs_benchmark ?? undefined}
          changeText={pointsText(s.cagr_vs_benchmark)} />
        <MetricCard label="Max drawdown" value={formatPct(s.max_drawdown_pct)}
          help={isEmpty(s.benchmark_max_drawdown_pct) ? undefined : `Nifty 50: ${formatPct(s.benchmark_max_drawdown_pct)}`} />
        <MetricCard label="Sharpe" value={isEmpty(s.sharpe) ? "–" : formatNumber(s.sharpe, 2)} />
        <MetricCard label="If all sold at the end" value={formatRs(s.liquidation_value, 0)}
          help="After the exit costs and the capital gains tax on selling everything on the last day" />
      </MetricGrid>
      {!isEmpty(s.benchmark_max_drawdown_pct) && (
        <p className="num text-xs text-muted-foreground">Nifty 50 max drawdown over the same days: {formatPct(s.benchmark_max_drawdown_pct)}</p>
      )}
      <MetricGrid columns={4}>
        <MetricCard label="Brokerage, taxes and DP" value={formatRs(s.charges, 0)} />
        <MetricCard label="Slippage" value={formatRs(s.slippage, 0)} />
        <MetricCard label="Capital gains tax paid" value={formatRs(s.tax_paid, 0)} />
        <MetricCard label="Tax still due if sold" value={formatRs(s.exit_tax, 0)} />
      </MetricGrid>
    </div>
  );
}

// Save to Strategy Library (links this backtest's run when the settings are the ones it ran).
function SaveCard({ settings, result, sameSettings, defaultName }) {
  const [name, setName] = useState(defaultName || `ETF momentum top ${result.settings.top_k} ${result.settings.rebalance}`);
  const save = useApiMutation("etf/strategies", { success: (a) => a.text });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Save to Strategy Library</CardTitle>
        <CardDescription>
          Keeps the settings above{sameSettings && result.run_id ? " and this backtest as its last run" : ""}. Same name = update.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form className="flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={(e) => { e.preventDefault(); save.mutate({ name, settings, run_id: sameSettings ? result.run_id : null }); }}>
          <FormField label="Name" htmlFor="etf-save-name" className="min-w-0 flex-1">
            <Input id="etf-save-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
          </FormField>
          <Button type="submit" variant="outline" disabled={save.isPending || !name.trim()}>
            <Save aria-hidden="true" /> {save.isPending ? "Saving…" : "Save to Strategy Library"}
          </Button>
        </form>
        {save.data && <p className="pt-2 text-sm text-profit">{save.data.text}</p>}
      </CardContent>
    </Card>
  );
}

// Everything a finished backtest shows.
function Result({ r, settings, sameSettings, ranKnown, openedName }) {
  const curves = [{ name: "Strategy", points: r.equity }, ...(r.benchmarks || [])];
  return (
    <div className="min-w-0 space-y-4">
      {r.is_demo && <DemoBanner demo />}
      <div>
        <h2 className="text-lg font-semibold">{r.name}</h2>
        <p className="num text-sm text-muted-foreground">{r.period_text}{r.run_id ? ` · saved as run ${r.run_id}` : ""}</p>
      </div>
      {ranKnown && !sameSettings && (
        <Alert className="border-warning/50 bg-warning/10">
          <AlertDescription className="text-foreground">The settings have changed since this backtest: press Run again to see the new result.</AlertDescription>
        </Alert>
      )}
      {r.late_note && (
        <Alert className="border-warning/50 bg-warning/10">
          <TriangleAlert aria-hidden="true" />
          <AlertDescription className="text-foreground">{r.late_note}</AlertDescription>
        </Alert>
      )}
      <Tiles s={r.summary} />
      <DataTable title="Strategy vs Nifty 50" columns={autoColumns(r.comparison, r.columns?.comparison)} rows={r.comparison}
        searchable={false} downloadName="etf-strategy-vs-nifty" rowKey={(row) => row.Measure} />
      <p className="text-xs text-muted-foreground">{r.benchmark_text}</p>
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Value and drawdown</CardTitle>
          <CardDescription>Same starting capital; the red area underneath is the strategy&apos;s fall from its high (%).</CardDescription>
        </CardHeader>
        <CardContent><EquityChart curves={curves} drawdown={r.drawdown} /></CardContent>
      </Card>
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Yearly returns</CardTitle>
          <CardDescription>The first and last years are part-years (from the start date / to the last stored day).</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <PlotlyChart figure={r.yearly_chart} height={330} />
          <DataTable columns={autoColumns(r.yearly, r.columns?.yearly)} rows={r.yearly} searchable={false} downloadName="etf-yearly-returns"
            rowKey={(row) => row.Year} />
        </CardContent>
      </Card>
      <Tabs param="view" tabs={[
        { id: "holdings", label: "Holdings now and rebalances", icon: Briefcase, content: (
          <div className="space-y-4">
            <DataTable title={`Holdings on ${formatDate(r.end)}`} columns={autoColumns(r.holdings, r.columns?.holdings)} rows={r.holdings}
              searchable={false} downloadName="etf-holdings" rowKey={(row) => row.ETF} />
            <DataTable title="Every rebalance (signal = ranking day, trade = next day's close)" columns={autoColumns(r.rebalances, r.columns?.rebalances)}
              rows={[...r.rebalances].reverse()} downloadName="etf-rebalances" rowKey={(row, i) => i}
              emptyText="No rebalances in this period." />
          </div>) },
        { id: "tax", label: "Tax by year and trades", icon: Receipt, content: (
          <div className="space-y-4">
            <DataTable title="Tax by financial year" columns={autoColumns(r.tax_by_year, r.columns?.tax_by_year)} rows={r.tax_by_year}
              searchable={false} downloadName="etf-tax-by-year" rowKey={(row, i) => i} emptyText="No tax in this period." />
            <DataTable title={`Sold lots (${r.lots_total})`} columns={autoColumns(r.lots, r.columns?.lots)} rows={r.lots}
              downloadName="etf-sold-lots" rowKey={(row, i) => i} emptyText="Nothing was sold." />
            {r.lots_total > r.lots.length && (
              <p className="text-xs text-muted-foreground">The first {r.lots.length} of {r.lots_total} lots are shown; the Excel report has all.</p>
            )}
          </div>) },
      ]} />
      <div className="flex flex-wrap items-center gap-3">
        {r.report_file ? <DownloadButton path={`etf/reports/${r.report_file}`} formats={["xlsx"]} />
          : <p className="text-sm text-warning">The Excel report could not be written this time.</p>}
        <span className="text-xs text-muted-foreground">Excel report: every trade, rebalance and metric.</span>
      </div>
      <SaveCard key={r.run_id ?? "run"} settings={settings} result={r} sameSettings={sameSettings} defaultName={openedName} />
      <p className="text-xs text-muted-foreground">{r.future_note}</p>
      <HistoricalNote />
    </div>
  );
}

export default function BacktestTab({ settings, ok, openedName }) {
  const [jobId, setJobId] = useStoredState("marketlens:etf-job", "");
  const [ran, setRan] = useStoredState("marketlens:etf-ran", "");          // the settings of that run (JSON)
  const [starting, setStarting] = useState(false);
  const { job } = useJob(jobId || null);
  const result = job?.status === "done" ? job.result : null;
  const running = Boolean(jobId) && job && !job.finished;

  // Start the backtest job.
  const run = async () => {
    setStarting(true);
    try {
      const answer = await apiPost("etf/backtest", { settings });
      setRan(JSON.stringify(settings));
      setJobId(answer.job_id);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" onClick={run} disabled={!ok || starting || running}>
          <Play aria-hidden="true" /> {running ? "Running…" : starting ? "Starting…" : "Run backtest"}
        </Button>
        {jobId && !running && <Button variant="ghost" onClick={() => setJobId("")}><Eraser aria-hidden="true" /> Clear result</Button>}
        {!ok && <span className="text-sm text-muted-foreground">Fix the settings above first.</span>}
      </div>
      {jobId && <ProgressBar key={jobId} jobId={jobId} />}
      {result ? <Result r={result} settings={settings} sameSettings={ran === JSON.stringify(settings)}
        ranKnown={Boolean(ran)} openedName={openedName} />
        : !jobId && <EmptyState icon={Play} title="No backtest yet" text="Pick the settings above and press Run backtest." />}
    </div>
  );
}
