"use client";
// Tab "Expired options": 1-minute bars of expired options, ATM-10 .. ATM+10, for the Options Backtester and the
// Option Simulator.
//   1. Download and store: underlying, dates, weekly / monthly expiry, strikes around ATM, CE / PE, the preview
//      interval, an estimate of the work, then a background job (progress %, the day it is on, Cancel). Starting
//      it again resumes: days already stored are skipped.
//   2. Preview and export: a Day picker of the stored days, three cards, the chart (opening ATM strike's CE and PE
//      closes and the spot), the first 500 rows, that day as CSV / Excel, and "Prepare whole-range export" (a job
//      that makes one file of every stored day in the range).
// Data: /api/downloader/expired/... ; the job ids are kept in this browser (useDownloadJobs).
import { useQueryClient } from "@tanstack/react-query";
import { Download, FileDown } from "lucide-react";
import { useTheme } from "next-themes";
import { useMemo, useState } from "react";

import DataTable from "@/components/DataTable";
import DateFromToField from "@/components/DateFromToField";
import DownloadButton from "@/components/DownloadButton";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import PlotlyChart from "@/components/PlotlyChart";
import SelectField from "@/components/SelectField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { readChartTheme } from "@/lib/chartTheme";
import { formatDate, formatInt } from "@/lib/format";
import { useApi, useApiMutation } from "@/lib/queries";

import { JobBlock, KeyNotSet, SliderField, dayText, useDownloadJobs, useJobRunning } from "./shared";

// The day's chart: the opening ATM strike's CE and PE closes (Rs) and the spot (index points, dotted, right axis).
function DayChart({ chart }) {
  const { resolvedTheme } = useTheme();
  const figure = useMemo(() => {
    const t = readChartTheme();
    const colours = { CE: t.loss, PE: t.profit };
    return {
      data: [
        ...chart.lines.map((l) => ({ type: "scatter", mode: "lines", x: l.x, y: l.y, name: l.name,
          line: { color: colours[l.name.slice(-2)] || t.primary, width: 2 },
          hovertemplate: `${l.name}: Rs %{y:,.2f}<extra></extra>` })),
        { type: "scatter", mode: "lines", x: chart.spot.x, y: chart.spot.y, name: "Spot", yaxis: "y2",
          line: { color: t.mutedForeground, dash: "dot", width: 1.5 }, hovertemplate: "Spot %{y:,.2f}<extra></extra>" },
      ],
      layout: { title: chart.title, hovermode: "x unified", legend: { orientation: "h", y: -0.2 },
        margin: { t: 50, b: 40, l: 60, r: 64 }, yaxis: { title: "Option close (Rs)" },
        yaxis2: { title: "Spot (index points)", overlaying: "y", side: "right", showgrid: false } },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resolvedTheme: read the colours again
  }, [chart, resolvedTheme]);
  return <PlotlyChart figure={figure} height={400} />;
}

// 1. The download form and its job.
function DownloadCard({ choices, choose, status, range, info, jobs }) {
  const queryClient = useQueryClient();
  const running = useJobRunning(jobs.jobs.expired);
  const types = choices.types.split(",").filter((t) => t === "CE" || t === "PE");
  const start = useApiMutation("downloader/expired", { success: "Download started",
    onSuccess: (a) => jobs.remember("expired", a.job_id) });
  const blocked = !status.dhan;

  // When the job ends: ask again for the stored days and the "What is stored" table.
  const done = () => {
    queryClient.invalidateQueries({ queryKey: ["api"], predicate: (q) => String(q.queryKey[1]).startsWith("downloader/expired")
      || q.queryKey[1] === "downloader/stored" });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>1. Download and store</CardTitle>
        <CardDescription>{status.expired_info}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <KeyNotSet note={status.key_note} blocked={blocked} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <SelectField id="ex-underlying" label="Underlying" value={choices.underlying}
            options={status.underlyings.map((u) => ({ value: u.name, label: u.label }))}
            onChange={(v) => choose({ underlying: v, day: "" })} />
          <DateFromToField id="ex-dates" value={range} max={dayText(0)} className="sm:col-span-2"
            onChange={(r) => choose({ from: r.from || "", to: r.to || "", day: "" })}
            fromHint="Default: two weeks ago" toHint="Default: yesterday" />
          <FormField label="Expiry" help={status.weekly_help}>
            <ToggleGroup type="single" variant="outline" value={choices.flag} aria-label="Expiry"
              onValueChange={(v) => v && choose({ flag: v })}>
              <ToggleGroupItem value="weekly">Weekly</ToggleGroupItem>
              <ToggleGroupItem value="monthly">Monthly</ToggleGroupItem>
            </ToggleGroup>
          </FormField>
          <SliderField id="ex-strikes" label="Strikes around ATM (±)" value={choices.strikes} min={0} max={10}
            unit="strikes" onCommit={(v) => choose({ strikes: v })} />
          <FormField label="Option type">
            <ToggleGroup type="multiple" variant="outline" value={types} aria-label="Option type"
              onValueChange={(v) => choose({ types: ["CE", "PE"].filter((t) => v.includes(t)).join(",") || "-" })}>
              <ToggleGroupItem value="CE">CE (calls)</ToggleGroupItem>
              <ToggleGroupItem value="PE">PE (puts)</ToggleGroupItem>
            </ToggleGroup>
          </FormField>
          <SelectField id="ex-interval" label="Interval (preview and export)" value={String(choices.interval)}
            unit="minutes" options={status.intervals.map((m) => ({ value: String(m), label: `${m} min` }))}
            onChange={(v) => choose({ interval: Number(v) })} />
        </div>
        {!types.length && <p className="text-xs text-loss">Pick CE, PE or both.</p>}
        {info.data && types.length > 0 && <p className="text-xs text-muted-foreground">{info.data.text}</p>}
        {info.isError && <ErrorBox error={info.error} />}
        <Button disabled={blocked || !types.length || running || start.isPending || info.isError}
          onClick={() => start.mutate({ underlying: choices.underlying, start: range.from, end: range.to,
            expiry_flag: choices.flag, width: choices.strikes, option_types: types })}>
          <Download aria-hidden="true" /> {running ? "Downloading…" : "Download and store"}
        </Button>
        <JobBlock jobId={jobs.jobs.expired} onDone={done} onDismiss={() => jobs.forget("expired")}>
          {(r) => <p className="text-sm text-profit">{r.text}</p>}
        </JobBlock>
      </CardContent>
    </Card>
  );
}

// "Whole range": one file of every stored day in the dates above (a job), then a download button.
function WholeRange({ choices, range, info, jobs }) {
  const [format, setFormat] = useState("csv");
  const running = useJobRunning(jobs.jobs.export);
  const start = useApiMutation("downloader/expired/export", { success: "Preparing the file",
    onSuccess: (a) => jobs.remember("export", a.job_id) });
  const days = info.data?.days || [];
  return (
    <div className="space-y-3 rounded-xl border p-4">
      <p className="text-sm font-medium">Whole range</p>
      <p className="text-xs text-muted-foreground">
        {days.length ? `${formatDate(days[0].date)} – ${formatDate(days[days.length - 1].date)}, ${days.length} stored `
          + `days at ${choices.interval}-min bars.` : "No stored days in this range."}
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <ToggleGroup type="single" variant="outline" size="sm" value={format} aria-label="File format"
          onValueChange={(v) => v && setFormat(v)}>
          <ToggleGroupItem value="csv">CSV</ToggleGroupItem>
          <ToggleGroupItem value="xlsx">Excel</ToggleGroupItem>
        </ToggleGroup>
        <Button variant="outline" disabled={!days.length || running || start.isPending}
          onClick={() => start.mutate({ underlying: choices.underlying, start: range.from, end: range.to,
            interval: choices.interval, format })}>
          <FileDown aria-hidden="true" /> Prepare whole-range export
        </Button>
      </div>
      <JobBlock jobId={jobs.jobs.export} onDismiss={() => jobs.forget("export")}>
        {(r) => (
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm">{r.text}</span>
            <DownloadButton path={`downloader/exports/${r.file}`} formats={[r.file.split(".").pop()]} />
          </div>
        )}
      </JobBlock>
    </div>
  );
}

// 2. The stored days: Day picker, cards, chart, first 500 rows, files.
function PreviewCard({ choices, choose, range, info, jobs }) {
  const days = info.data?.days || [];
  const day = days.some((d) => d.date === choices.day) ? choices.day : days[days.length - 1]?.date || "";
  const params = { underlying: choices.underlying, day, interval: String(choices.interval) };
  const preview = useApi(day ? `downloader/expired/day?${new URLSearchParams(params)}` : null);
  const p = preview.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle>2. Preview and export</CardTitle>
        <CardDescription>The stored days of {choices.underlying} between the dates above.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {info.isLoading && <Loading text="Looking for stored days…" />}
        {info.data && !info.data.db && (
          <ErrorBox title="The database is not reachable" message="Stored days live in PostgreSQL. Start it and try again." />
        )}
        {info.data?.db && !days.length && (
          <EmptyState title="Nothing stored for these dates yet"
            text="Click Download and store above; the stored days appear here." />
        )}
        {days.length > 0 && (
          <>
            <SelectField id="ex-day" label="Day" value={day} className="w-full sm:w-72"
              options={[...days].reverse().map((d) => ({ value: d.date, label: d.label }))}
              onChange={(v) => choose({ day: v })} />
            {preview.isError && <ErrorBox error={preview.error} onRetry={preview.refresh} />}
            {!p && !preview.isError && <Loading variant="chart" text="Loading the day…" />}
            {p && (
              <>
                {p.demo && (
                  <Alert className="border-warning/50 bg-warning/10">
                    <AlertDescription className="text-foreground">These stored bars are DEMO data.</AlertDescription>
                  </Alert>
                )}
                <MetricGrid columns={3}>
                  <MetricCard label="Expiry" value={p.expiry ? formatDate(p.expiry) : "–"} />
                  <MetricCard label="Strikes" value={String(p.strikes)} />
                  <MetricCard label={`${p.interval}-min bars`} value={formatInt(p.bars)} />
                </MetricGrid>
                {p.chart && <DayChart chart={p.chart} />}
                <DataTable rows={p.rows} pageSize={50} downloadName={`${p.file_name}_first_${p.shown}`}
                  title={`First ${formatInt(p.shown)} of ${formatInt(p.bars)} rows`} columns={[
                    { key: "ts", label: "Time", kind: "time" }, { key: "strike", label: "Strike", kind: "number" },
                    { key: "option_type", label: "Type" }, { key: "open", label: "Open", kind: "rs" },
                    { key: "high", label: "High", kind: "rs" }, { key: "low", label: "Low", kind: "rs" },
                    { key: "close", label: "Close", kind: "rs" }, { key: "volume", label: "Volume", kind: "int" },
                    { key: "oi", label: "OI", kind: "int" }, { key: "iv", label: "IV %", kind: "number" },
                    { key: "spot", label: "Spot", kind: "number" }]} />
                <div className="space-y-2">
                  <p className="text-sm font-medium">This day</p>
                  <DownloadButton path="downloader/expired/day/download" params={params} formats={["csv", "xlsx"]} />
                </div>
                <WholeRange choices={choices} range={range} info={info} jobs={jobs} />
                <HistoricalNote className="mt-0" />
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function ExpiredTab({ choices, choose, status }) {
  const jobs = useDownloadJobs();
  const range = { from: choices.from || dayText(-14), to: choices.to || dayText(-1) };
  const types = choices.types.split(",").filter((t) => t === "CE" || t === "PE");
  const info = useApi(`downloader/expired/info?${new URLSearchParams({ underlying: choices.underlying,
    start: range.from, end: range.to, expiry_flag: choices.flag, width: String(choices.strikes),
    option_types: types.join(",") || "CE,PE" })}`);    // the stored days do not depend on the types
  const context = { choices, choose, status, range, info, jobs };
  return (
    <div className="space-y-4">
      <DownloadCard {...context} />
      <PreviewCard {...context} />
    </div>
  );
}
