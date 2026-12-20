"use client";
// Tab "Build & backtest": load a saved strategy; instrument (TickerSearch), timeframe, From – To, direction; the entry
// and exit condition groups (Conditions.jsx); SL %, target %, quantity, capital and the trading costs; the rule in
// plain English (POST /api/signals/describe); Run backtest (a background job with a progress bar and Cancel); the
// results: where the data came from, the price chart with the indicator lines and buy / sell markers (plus a panel
// for RSI / MACD / ATR / volume rules), BacktestResults; and "Save to Strategy Library" (with "Auto" webhook orders).
import { FolderOpen, Play, Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import BacktestResults from "@/components/BacktestResults";
import CostFields from "@/components/CostFields";
import DateRangeField from "@/components/DateRangeField";
import DownloadButton from "@/components/DownloadButton";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import NumberInput from "@/components/NumberInput";
import PriceChart from "@/components/PriceChart";
import ProgressBar from "@/components/ProgressBar";
import SelectField from "@/components/SelectField";
import SwitchField from "@/components/SwitchField";
import TickerSearch from "@/components/TickerSearch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { apiGet, apiPost } from "@/lib/api";
import { formatInt } from "@/lib/format";
import { useApi, useApiMutation, useJob } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

import ConditionGroup from "./Conditions";

// "Load a saved strategy": pick one and put its rules in the form.
function LoadSaved({ saved, setForm }) {
  const rows = saved.data?.rows || [];
  const [chosen, setChosen] = useState(null);
  const id = rows.some((r) => r.id === chosen) ? chosen : rows[0]?.id;
  if (!rows.length) return null;
  const load = async () => {
    try {
      const answer = await apiGet(`signals/strategies/${id}`);
      setForm(answer.form);
      toast.success(`Loaded ${answer.name}`);
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-3">
        <SelectField id="sb-saved" label="Load a saved strategy" value={id} className="min-w-0 flex-1 basis-64"
          options={rows.map((r) => ({ value: r.id, label: r.name }))} onChange={(v) => setChosen(Number(v))} />
        <Button variant="outline" onClick={load}><FolderOpen aria-hidden="true" /> Load</Button>
      </CardContent>
    </Card>
  );
}

// The price chart with the rules' indicator lines and the entry / exit markers, plus a panel for the other indicators.
function SignalChart({ r }) {
  const c = r.chart;
  const lower = c.below[0];
  return (
    <div className="space-y-3">
      <PriceChart candles={c.candles} overlays={c.on_price} markers={c.markers} height={460} />
      {lower && (
        <div className="space-y-1">
          <p className="text-sm font-medium">{c.below.map((l) => l.name).join(", ")} (indicator value)</p>
          <PriceChart mode="line" showVolume={false} height={220} valueLabel={lower.name}
            candles={lower.data.map((p) => ({ time: p.time, close: p.value }))} overlays={c.below.slice(1)} />
        </div>
      )}
    </div>
  );
}

// "Save to Strategy Library": name, the Auto switch, Save (the run above is linked when it used these rules).
function SaveCard({ form, check, result, sameRules, options, onSaved }) {
  const [name, setName] = useState(null);
  const [auto, setAuto] = useState(false);
  const shown = name ?? (check.data?.ok ? check.data.name.slice(0, 80) : "");
  const save = useApiMutation("signals/strategies", { success: (a) => a.text, onSuccess: (a) => onSaved?.(a) });
  return (
    <Card>
      <CardHeader>
        <CardTitle>Save to Strategy Library</CardTitle>
        <CardDescription>The backtest above is saved with it as its last run when it used these rules.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <FormField label="Name" htmlFor="sb-name" className="min-w-0 flex-1 basis-64">
            <Input id="sb-name" value={shown} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <Button onClick={() => save.mutate({ name: shown, form, auto, run_id: sameRules ? result?.run_id : null })}
            disabled={save.isPending || !shown.trim() || check.data?.ok === false}>
            <Save aria-hidden="true" /> Save to Strategy Library
          </Button>
        </div>
        <SwitchField id="sb-auto" label="Auto: webhook alerts naming this strategy place paper orders by themselves"
          help={options.auto_help} checked={auto} onChange={setAuto} />
      </CardContent>
    </Card>
  );
}

export default function BuildTab({ options, edit, check }) {
  const { form, patch } = edit;
  const [jobId, setJobId] = useStoredState("marketlens:signals-job", "");
  const [ranForm, setRanForm] = useStoredState("marketlens:signals-ran", "");     // the rules of that run
  const { job } = useJob(jobId || null);
  const [starting, setStarting] = useState(false);
  const running = Boolean(jobId) && !job?.finished;
  const result = job?.status === "done" ? job.result : null;
  const strategies = useApi("signals/strategies");                 // asked again after a save

  // Run: start the backtest job (a 400 says what to fix).
  const run = async () => {
    setStarting(true);
    try {
      const answer = await apiPost("signals/run", { form });
      setJobId(answer.job_id);
      setRanForm(JSON.stringify(form));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="space-y-4">
      <LoadSaved saved={strategies} setForm={edit.setForm} />
      <Card>
        <CardHeader><CardTitle>Instrument and period</CardTitle></CardHeader>
        <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          <FormField label="Instrument (NSE symbol)" htmlFor="sb-symbol" hint={`Now: ${form.symbol} · e.g. RELIANCE, NIFTYBEES, NIFTY`}>
            <TickerSearch id="sb-symbol" value={form.symbol} onChange={(m) => patch({ symbol: m.symbol })} />
          </FormField>
          <SelectField id="sb-tf" label="Timeframe" value={form.timeframe} options={options.timeframes}
            onChange={(v) => patch({ timeframe: v })} />
          <DateRangeField id="sb-dates" label="From – To" value={{ from: form.start, to: form.end }}
            onChange={(r) => patch({ start: r.from || form.start, end: r.to || r.from || form.end })} />
          <FormField label="Direction" htmlFor="sb-side">
            <ToggleGroup id="sb-side" type="single" variant="outline" value={form.side} aria-label="Direction"
              onValueChange={(v) => v && patch({ side: v })}>
              <ToggleGroupItem value="long" className="data-[state=on]:text-profit">Buy (long)</ToggleGroupItem>
              <ToggleGroupItem value="short" className="data-[state=on]:text-loss">Sell (short)</ToggleGroupItem>
            </ToggleGroup>
          </FormField>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Rules</CardTitle>
          <CardDescription>Indicator lengths are in candles of the chosen timeframe.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <ConditionGroup group="entry" title="Entry: when to enter" hint="Checked at each candle close." options={options}
            form={form} edit={edit} />
          <ConditionGroup group="exit" title="Exit: when to leave" hint="Optional; the SL / target also exit." options={options}
            form={form} edit={edit} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Risk, size and costs</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <FormField label="Stop loss" htmlFor="sb-sl" hint="0 = off · % of the entry price">
              <NumberInput id="sb-sl" value={form.sl_pct} onChange={(v) => patch({ sl_pct: v })} min={0} max={100} step={0.5} unit="%" />
            </FormField>
            <FormField label="Target" htmlFor="sb-tg" hint="0 = off · % of the entry price">
              <NumberInput id="sb-tg" value={form.target_pct} onChange={(v) => patch({ target_pct: v })} min={0} max={1000} step={0.5} unit="%" />
            </FormField>
            <FormField label="Quantity" htmlFor="sb-qty">
              <NumberInput id="sb-qty" value={form.qty} onChange={(v) => patch({ qty: v })} min={1} max={1000000} unit="shares" />
            </FormField>
            <FormField label="Capital" htmlFor="sb-cap">
              <NumberInput id="sb-cap" value={form.capital} onChange={(v) => patch({ capital: v })} min={10000} step={50000} unit="Rs" />
            </FormField>
          </div>
          <CostFields value={form.costs || {}} onChange={(costs) => patch({ costs })} />
          <p className="text-xs text-muted-foreground">{options.cost_note}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>What the rule means</CardTitle></CardHeader>
        <CardContent className="space-y-2 text-sm">
          {!check.data && !check.isError && <Loading text="Reading the rules…" />}
          {check.isError && <ErrorBox error={check.error} onRetry={check.refresh} />}
          {check.data && !check.data.ok && <p className="text-loss">{check.data.problem}</p>}
          {check.data?.ok && (
            <>
              <p className="text-base">{check.data.sentence}</p>
              {check.data.lines.map((l) => <p key={l} className="text-muted-foreground">{l}</p>)}
            </>
          )}
        </CardContent>
      </Card>

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 border-t bg-background/95 px-1 py-3 backdrop-blur">
        <Button size="lg" onClick={run} disabled={starting || running || check.data?.ok === false}>
          <Play aria-hidden="true" /> {running ? "Running…" : starting ? "Starting…" : "Run backtest"}
        </Button>
        {check.data?.ok === false && <span className="min-w-0 text-sm text-loss">{check.data.problem}</span>}
      </div>

      {jobId && <ProgressBar jobId={jobId} />}
      {result ? (
        <div className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 text-sm text-muted-foreground">
              Data: {result.source || "?"} · {formatInt(result.candle_count)} candles · rules: {result.rules}
            </p>
            {result.report_file && <DownloadButton path={`signals/reports/${result.report_file}`} formats={["xlsx"]} />}
          </div>
          <SignalChart r={result} />
          <p className="text-xs text-muted-foreground">▲ below the candle = buy, ▼ above = sell; “In” opens the trade, “Out” closes it (and why); the
            lines are the indicators the rules use.</p>
          <BacktestResults result={result} />
        </div>
      ) : !jobId && (
        <EmptyState icon={Play} title="No backtest yet" text="Build the rules, read them in plain English, then press Run backtest." />
      )}
      <SaveCard form={form} check={check} result={result} sameRules={ranForm === JSON.stringify(form)} options={options} onSaved={() => strategies.refetch()} />
    </div>
  );
}
