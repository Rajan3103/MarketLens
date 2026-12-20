"use client";
// Options Backtester (module 4), the web version of dashboards/options_backtester.py.
//   Left (on wide screens): ready templates, the "Use these legs" card for a Strategy-builder strategy, cards
//   1. Underlying, dates and timing (TimingCard), 2. Legs (LegsCard), 3. Strategy settings (SettingsCard), the
//   strategy in words (POST /api/backtest/describe) and a Run button that stays at the bottom of the screen.
//   Right: the progress bar (a background job with Cancel), then the results (Results).
// The form lives in this browser (useBacktestForm); ?strategy=<id> opens a saved strategy, ?result= is the open
// result tab. The running job's id is kept in this browser too, so leaving the page and coming back is fine.
import { Download, FlaskConical, Play, RotateCcw, Wand2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import DemoBanner from "@/components/DemoBanner";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import ProgressBar from "@/components/ProgressBar";
import SelectField from "@/components/SelectField";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet, apiPost } from "@/lib/api";
import { useApi, useJob, useRequest } from "@/lib/queries";
import useHydrated from "@/lib/useHydrated";
import useStoredState from "@/lib/useStoredState";
import useUrlChoices from "@/lib/useUrlChoices";

import LegsCard from "./LegsCard";
import Results from "./Results";
import SettingsCard from "./SettingsCard";
import TimingCard from "./TimingCard";
import useBacktestForm from "./useBacktestForm";

const DEFAULTS = { strategy: 0 };
const HELP = {
  what: "Tests a multi-leg option strategy minute by minute on stored option data (like AlgoTest), with leg stop "
    + "loss / target, trailing, re-entry, range breakout and overall M2M rules, after costs.",
  how: "Times are IST. SL / target are in the unit you choose (% of premium, points or Rs on the whole leg); P&L is "
    + "in Rs after costs; equity and drawdown are in Rs and % of the capital you enter. The data comes from 3. "
    + "Historical Data Downloader (Expired options).",
};

// The value, but only after it has stopped changing for `ms` milliseconds.
function useSettled(value, ms = 400) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

// Ready templates: pick one and load it (keeps the underlying and dates).
function Templates({ form, setForm, options }) {
  const [chosen, setChosen] = useState(options.templates[0].id);
  const load = async () => {
    try {
      const answer = await apiPost("backtest/template", { template: chosen, underlying: form.underlying,
        start: form.start, end: form.end });
      setForm(answer.form);
      toast.success(answer.text);
    } catch (err) {
      toast.error(err.message);
    }
  };
  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-3">
        <SelectField id="bt-template" label="Ready templates" value={chosen} className="min-w-0 flex-1"
          options={options.templates.map((t) => ({ value: t.id, label: t.label }))} onChange={setChosen} />
        <Button variant="outline" onClick={load}><Wand2 aria-hidden="true" /> Load template</Button>
      </CardContent>
    </Card>
  );
}

// A strategy from the Strategy builder: its legs become ATM ± N rules when you press "Use these legs".
function BuilderLegs({ opened, form, setForm, builderHelp, onUsed }) {
  return (
    <Alert className="border-primary/40 bg-primary/10">
      <AlertTitle>{opened.text}</AlertTitle>
      <AlertDescription className="space-y-2 text-foreground">
        <p>{builderHelp}</p>
        <Button size="sm" onClick={() => {
          setForm({ ...form, underlying: opened.underlying, quick_kind: opened.quick_kind, legs: opened.legs,
            ce_offset: opened.ce_offset, pe_offset: opened.pe_offset, ce_premium: opened.ce_premium,
            pe_premium: opened.pe_premium, name: opened.name });
          onUsed();
        }}>Use these legs</Button>
      </AlertDescription>
    </Alert>
  );
}

// The strategy in words before running (or what to fix); answer = POST /api/backtest/describe.
function Summary({ answer }) {
  const d = answer.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle>The strategy in words</CardTitle>
        {d?.ok && <CardDescription className="break-words">{d.name}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {!d && !answer.isError && <Loading text="Reading the form…" />}
        {answer.isError && <ErrorBox error={answer.error} onRetry={answer.refresh} />}
        {d && !d.ok && <p className="text-loss">{d.problem}</p>}
        {d?.ok && (
          <>
            <ul className="list-disc space-y-1 pl-5">{d.legs.map((leg, i) => <li key={i} className="num">{leg}</li>)}</ul>
            {d.lines.map((line) => <p key={line} className="text-muted-foreground">{line}</p>)}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function OptionsBacktester() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const hydrated = useHydrated();
  const info = useApi("backtest/options");
  const options = info.data;
  const formState = useBacktestForm(options?.form);
  const { form, setForm } = formState;
  const [jobId, setJobId] = useStoredState("marketlens:backtest-job", "");
  const [openedId, setOpenedId] = useStoredState("marketlens:backtest-opened", 0);
  const { job } = useJob(jobId || null);
  const [problem, setProblem] = useState(null);          // {status, message} from POST /run
  const [starting, setStarting] = useState(false);
  const settledText = useSettled(JSON.stringify(form || null));
  const check = useRequest(["backtest-describe", settledText],
    () => (settledText !== "null" ? apiPost("backtest/describe", { form: JSON.parse(settledText) }) : null),
    { repeat: false });

  // ?strategy=<id>: a backtester strategy opens at once (once); a Strategy-builder one waits for "Use these legs".
  const opened = useRequest(["backtest-open", choices.strategy],
    () => (choices.strategy ? apiGet(`backtest/strategies/${choices.strategy}`) : null), { repeat: false });
  useEffect(() => {
    const o = opened.data;
    if (o?.kind === "backtester" && openedId !== o.strategy_id && options) {
      setForm(o.form);
      setOpenedId(o.strategy_id);
      toast.success(o.text);
    }
  }, [opened.data, openedId, options, setForm, setOpenedId]);

  // Run: start the job, or show why it cannot run (409 = no stored data -> the downloader).
  const run = async () => {
    setProblem(null);
    setStarting(true);
    try {
      const answer = await apiPost("backtest/run", { form, strategy_id: choices.strategy || null });
      setJobId(answer.job_id);
    } catch (err) {
      setProblem({ status: err.status, message: err.message });
    } finally {
      setStarting(false);
    }
  };

  // "Load it again": the saved strategy as it is now (a refresh keeps your own changes, so it never reloads alone).
  const loadAgain = async () => {
    const { data: o } = await opened.refresh();
    if (o?.kind === "backtester") {
      setForm(o.form);
      toast.success(o.text);
    } else if (o) setOpenedId(0);                          // builder legs: show the "Use these legs" card again
  };

  const running = Boolean(jobId) && !job?.finished;
  const result = job?.status === "done" ? job.result : null;
  const builder = opened.data?.kind === "builder" && openedId !== opened.data.strategy_id ? opened.data : null;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={FlaskConical} number={4} title="Options Backtester" help={HELP}
        description="Test an option strategy minute by minute on stored expired-options data (like AlgoTest)." />
      {!hydrated || (!options && !info.isError) ? <Loading variant="cards" /> : info.isError ? (
        <ErrorBox error={info.error} title="The backtester is not available" onRetry={info.refresh} />
      ) : (
        <>
          <DemoBanner demo={options.demo} />
          {options.key_note && (
            <Alert className="border-warning/50 bg-warning/10">
              <AlertTitle>Dhan key not set</AlertTitle>
              <AlertDescription className="text-foreground">{options.key_note}</AlertDescription>
            </Alert>
          )}
          {!options.db && (
            <ErrorBox title="Could not read the database"
              message="The backtester runs on option minutes stored in PostgreSQL. Start it, then reload this page." />
          )}
          {opened.isError && <ErrorBox error={opened.error} title="Could not open that strategy"
            onRetry={() => choose({ strategy: 0 })} />}
          <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,40rem)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4">
              {builder && <BuilderLegs opened={builder} form={form} setForm={setForm} builderHelp={options.builder_help}
                onUsed={() => setOpenedId(builder.strategy_id)} />}
              {choices.strategy > 0 && opened.data?.strategy_id === choices.strategy && openedId === choices.strategy && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-4 py-2 text-sm">
                  <span className="min-w-0 flex-1 break-words">Opened <strong>{opened.data.name}</strong> (id {choices.strategy})</span>
                  <Button variant="outline" size="sm" onClick={loadAgain} disabled={opened.loading}>
                    <RotateCcw aria-hidden="true" /> Load it again
                  </Button>
                </div>
              )}
              <Templates form={form} setForm={setForm} options={options} />
              <TimingCard form={form} patch={formState.patch} options={options} />
              <LegsCard form={form} patch={formState.patch} options={options} legs={formState} />
              <SettingsCard form={form} patch={formState.patch} options={options} />
              <Summary answer={check} />
              <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-3 border-t bg-background/95 px-1 py-3
                backdrop-blur">
                <Button size="lg" onClick={run} disabled={starting || running || check.data?.ok === false}>
                  <Play aria-hidden="true" /> {running ? "Running…" : starting ? "Starting…" : "Run backtest"}
                </Button>
                {check.data?.ok === false && <span className="min-w-0 text-sm text-loss">{check.data.problem}</span>}
              </div>
            </div>
            <div className="min-w-0 space-y-4">
              {problem?.status === 409 && (
                <EmptyState icon={Download} title="No option data stored for these dates" text={problem.message}
                  action={<Button asChild><Link href="/options-downloader?tab=expired">Open the Historical Data Downloader</Link></Button>} />
              )}
              {problem && problem.status !== 409 && <ErrorBox message={problem.message} title="The backtest did not start" />}
              {jobId && (
                <ProgressBar jobId={jobId} />
              )}
              {result && <Results r={result} />}
              {!jobId && !problem && (
                <EmptyState icon={FlaskConical} title="No results yet"
                  text="Set up the strategy, check it in words, then press Run backtest." />
              )}
              {!result && <HistoricalNote className="mt-0" />}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
