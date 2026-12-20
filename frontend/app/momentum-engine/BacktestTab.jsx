"use client";
// Backtest tab: the settings card, a sticky "Run backtest" bar, the price check (missing prices can be downloaded
// first, with a progress bar), the backtest job's progress bar, then the results against Nifty 50:
//   five stat tiles (CAGR, max drawdown, Sharpe, Sortino, final value), each with Nifty 50 and the difference;
//   portfolio vs Nifty 50 with the drawdown underneath; yearly returns as grouped bars; the full results in tabs
//   (BacktestResults plus Vs Nifty 50, Holdings, Rebalances, Tax by year); notes and repaired prices.
// Last: Save to Strategy Library. The job ids are kept in this browser, so a reload brings the results back.
// Data: POST /api/momentum/data-check, /backtest (job), /sync-prices (job), /strategies.
import { Download, Eraser, Play, Save, TriangleAlert, Wrench } from "lucide-react";
import { useState } from "react";

import BacktestResults from "@/components/BacktestResults";
import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import EquityChart from "@/components/EquityChart";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import MetricGrid from "@/components/MetricGrid";
import PlotlyChart from "@/components/PlotlyChart";
import ProgressBar from "@/components/ProgressBar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { apiPost } from "@/lib/api";
import { formatNumber, formatPct, formatRs, isEmpty } from "@/lib/format";
import { useApiMutation, useJob } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

import portfolioTabs from "./PortfolioTabs";
import SettingsForm from "./SettingsForm";

const PROBLEM_COLUMNS = [
  { key: "symbol", label: "Symbol" }, { key: "problem", label: "What is missing" },
  { key: "stored_from", label: "Stored from", kind: "date" }, { key: "stored_to", label: "Stored to", kind: "date" },
];
const FIX_COLUMNS = [
  { key: "symbol", label: "Symbol" }, { key: "date", label: "Date", kind: "date" },
  { key: "kind", label: "What was wrong" }, { key: "factor", label: "Factor", kind: "number" },
];

// A tile value in its unit.
function valueText(value, unit) {
  if (isEmpty(value)) return "–";
  if (unit === "%") return formatPct(value, 2);
  if (unit === "Rs") return formatRs(value, 0);
  return formatNumber(value, 2);
}

// A difference with its sign, in its unit ("+2.10 points", "−0.15", "+Rs 41,200").
function differenceText(value, unit) {
  if (isEmpty(value)) return "–";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  const size = Math.abs(value);
  if (unit === "%") return `${sign}${formatNumber(size, 2)} points`;
  if (unit === "Rs") return `${sign}${formatRs(size, 0)}`;
  return `${sign}${formatNumber(size, 2)}`;
}

// One stat tile: the portfolio's number, Nifty 50's, and the difference (green ▲ = better, red ▼ = worse).
function StatTile({ tile, benchmarkName }) {
  const tone = tile.better === null ? "text-muted-foreground" : tile.better ? "text-profit" : "text-loss";
  const mark = tile.better === null ? "" : tile.better ? "▲ better" : "▼ worse";
  return (
    <Card className="gap-1 p-3 sm:p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{tile.label}</p>
      <p className="num text-lg font-semibold leading-tight sm:text-2xl">{valueText(tile.strategy, tile.unit)}</p>
      <p className="num text-xs text-muted-foreground" title={benchmarkName}>Nifty 50: {valueText(tile.benchmark, tile.unit)}</p>
      <p className={`num text-xs font-medium ${tone}`}>{differenceText(tile.difference, tile.unit)} {mark}</p>
    </Card>
  );
}

// The results above the detailed tabs: tiles, value chart with drawdown, yearly bars.
function Headline({ result }) {
  const curves = [{ name: "Portfolio", points: result.equity }, ...(result.benchmarks || [])];
  return (
    <div className="min-w-0 space-y-4">
      <MetricGrid columns={5}>
        {(result.headline || []).map((t) => <StatTile key={t.key} tile={t} benchmarkName={result.benchmark_name} />)}
      </MetricGrid>
      <p className="text-xs text-muted-foreground">
        Nifty 50 = {result.benchmark_name || "no benchmark stored for this period"}; difference = portfolio minus Nifty 50.
      </p>
      <Card className="min-w-0">
        <CardHeader>
          <CardTitle>Portfolio vs Nifty 50</CardTitle>
          <CardDescription>Same starting capital; the red area underneath is the portfolio&apos;s fall from its high (%).</CardDescription>
        </CardHeader>
        <CardContent><EquityChart curves={curves} drawdown={result.drawdown} /></CardContent>
      </Card>
      {result.yearly_chart && (
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Yearly returns</CardTitle>
            <CardDescription>Each calendar year: the portfolio next to Nifty 50 (the first and last years are part years).</CardDescription>
          </CardHeader>
          <CardContent><PlotlyChart figure={result.yearly_chart} height={340} /></CardContent>
        </Card>
      )}
    </div>
  );
}

// The notes under the results and the price errors that were repaired, in a card that opens.
function NotesCard({ result }) {
  const [open, setOpen] = useState(false);
  const fixes = result.data_fixes || [];
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className="gap-0 py-0">
        <CollapsibleTrigger asChild>
          <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left sm:px-6">
            <Wrench className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="flex-1 font-medium">Notes and repaired prices ({fixes.length} repaired)</span>
            <span className="text-xs text-muted-foreground">{open ? "Hide" : "Show"}</span>
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="space-y-3 pb-4">
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              {(result.notes || []).map((n) => <li key={n}>{n}</li>)}
            </ul>
            {fixes.length > 0 && (
              <DataTable columns={FIX_COLUMNS} rows={fixes} pageSize={10} downloadName="repaired-prices"
                rowKey={(r, i) => `${r.symbol}-${r.date}-${i}`} />
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

// Save the settings under a name (same name = update).
function SaveCard({ settings, defaultName }) {
  const [name, setName] = useState(defaultName || "");
  const [notes, setNotes] = useState("");
  const save = useApiMutation("momentum/strategies", { success: (a) => a.message });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Save to Strategy Library</CardTitle>
        <CardDescription>Keeps these settings; the Strategy Library can open them here again. Same name = update.</CardDescription>
      </CardHeader>
      <CardContent>
        <form className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
          onSubmit={(e) => { e.preventDefault(); save.mutate({ name, notes, settings }); }}>
          <FormField label="Name" htmlFor="me-name">
            <Input id="me-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100}
              placeholder="e.g. Nifty 200 top 20 monthly" />
          </FormField>
          <FormField label="Notes" htmlFor="me-notes">
            <Input id="me-notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FormField>
          <Button type="submit" variant="outline" disabled={save.isPending || !name.trim()}>
            <Save aria-hidden="true" /> {save.isPending ? "Saving…" : "Save to Strategy Library"}
          </Button>
        </form>
        {save.data && <p className="pt-2 text-sm text-profit">{save.data.message}</p>}
      </CardContent>
    </Card>
  );
}

export default function BacktestTab({ settings, setSettings, options, opened, onForget }) {
  const [jobId, setJobId] = useStoredState("marketlens:momentum-job", "");
  const [syncJobId, setSyncJobId] = useStoredState("marketlens:momentum-sync-job", "");
  const [check, setCheck] = useState(null);           // the last price check: {ok, message, problems, warning}
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState(null);
  const { job } = useJob(jobId || null);
  const result = job?.status === "done" ? job.result : null;
  const running = Boolean(jobId) && job && !job.finished;

  // Start the backtest job (allowMissing: run without the symbols that have no prices).
  const start = async (allowMissing) => {
    const answer = await apiPost("momentum/backtest", { settings, allow_missing: allowMissing,
      strategy_id: opened?.strategy_id ?? null });
    setJobId(answer.job_id);
    setCheck((c) => (c ? { ...c, ok: true, problems: [] } : c));
  };

  // Check the stored prices first; run at once when nothing is missing.
  const run = async () => {
    setBusy(true);
    setProblem(null);
    try {
      const answer = await apiPost("momentum/data-check", { settings });
      setCheck(answer);
      if (answer.ok) await start(false);
    } catch (err) {
      setProblem(err);
    } finally {
      setBusy(false);
    }
  };

  // Download what is missing (sync_prices) in the background.
  const download = async () => {
    setProblem(null);
    try {
      setSyncJobId((await apiPost("momentum/sync-prices", { settings })).job_id);
    } catch (err) {
      setProblem(err);
    }
  };

  // The download finished: check the prices again.
  const syncDone = async (j) => {
    if (j.status !== "done") return;
    try {
      setCheck(await apiPost("momentum/data-check", { settings }));
    } catch (err) {
      setProblem(err);
    }
  };

  const missing = check && !check.ok;
  return (
    <div className="min-w-0 space-y-4">
      {opened && (
        <Alert className="border-primary/40 bg-primary/5">
          <AlertDescription className="flex flex-wrap items-center gap-2 text-foreground">
            <span>Opened <strong>{opened.name}</strong> from the Strategy Library (id {opened.strategy_id}).</span>
            <Button variant="ghost" size="sm" onClick={onForget}>Forget</Button>
          </AlertDescription>
        </Alert>
      )}
      <SettingsForm value={settings} onChange={setSettings} options={options} />

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 border-t bg-background/95 px-1 py-3 backdrop-blur">
        <Button size="lg" onClick={run} disabled={busy || running}>
          <Play aria-hidden="true" /> {busy ? "Checking prices…" : running ? "Running…" : "Run backtest"}
        </Button>
        <Button variant="outline" onClick={() => setSettings(options.defaults)} disabled={running}>Reset settings</Button>
        {jobId && !running && (
          <Button variant="ghost" onClick={() => setJobId("")}><Eraser aria-hidden="true" /> Clear results</Button>
        )}
      </div>
      {problem && <ErrorBox error={problem} />}

      {missing && (
        <Alert className="border-warning/50 bg-warning/10">
          <TriangleAlert aria-hidden="true" />
          <AlertTitle>Some prices are missing</AlertTitle>
          <AlertDescription className="space-y-3 text-foreground">
            <p>{check.message}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={download} disabled={Boolean(syncJobId)}><Download aria-hidden="true" /> Download missing prices</Button>
              <Button variant="outline" onClick={() => start(true).catch(setProblem)}>Run anyway without them</Button>
            </div>
            {syncJobId && <ProgressBar key={syncJobId} jobId={syncJobId} onDone={syncDone} />}
            <div className="w-full min-w-0"><DataTable columns={PROBLEM_COLUMNS} rows={check.problems} pageSize={10} rowKey={(r) => r.symbol} /></div>
          </AlertDescription>
        </Alert>
      )}
      {check?.warning && (
        <Alert className="border-warning/50 bg-warning/10">
          <TriangleAlert aria-hidden="true" />
          <AlertDescription className="space-y-2 text-foreground">
            <p>{check.warning}</p>
            {!missing && (
              <>
                <Button variant="outline" size="sm" onClick={download} disabled={Boolean(syncJobId)}>
                  <Download aria-hidden="true" /> Download missing prices (older history too)
                </Button>
                {syncJobId && <ProgressBar key={syncJobId} jobId={syncJobId} onDone={syncDone} />}
              </>
            )}
          </AlertDescription>
        </Alert>
      )}
      {!missing && !check?.warning && syncJobId && <ProgressBar key={syncJobId} jobId={syncJobId} />}

      {jobId && <ProgressBar key={jobId} jobId={jobId} />}
      {running && <p className="text-xs text-muted-foreground">You can switch tabs or reload; the backtest keeps running on the server.</p>}
      {result ? (
        <div className="min-w-0 space-y-4">
          <Headline result={result} />
          <BacktestResults result={result} extraTabs={portfolioTabs(result)} />
          <NotesCard result={result} />
        </div>
      ) : !jobId && (
        <EmptyState icon={Play} title="No backtest yet" text="Check the settings, then press Run backtest. Missing prices are offered for download first." />
      )}
      <SaveCard key={opened?.strategy_id ?? "new"} settings={settings} defaultName={opened?.name} />
    </div>
  );
}
