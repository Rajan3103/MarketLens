"use client";
// Tab "Stocks, ETFs & indices": free daily prices from Yahoo Finance (no key needed).
//   Single ticker (TickerSearch) / List (a text area: commas or new lines) / Whole universe (Nifty 50, Nifty 200,
//   ETFs), From date and To date, "Download and store" (a background job: indices, ETFs and shares are stored as their own
//   kinds), then the closes chart (every symbol starts at 100, first 10 shown), the last 200 rows and a CSV / Excel
//   file of the closes. Data: POST /api/downloader/prices (job), GET /api/downloader/prices.
import { useQueryClient } from "@tanstack/react-query";
import { Download } from "lucide-react";
import { useTheme } from "next-themes";
import { useMemo } from "react";

import DataTable from "@/components/DataTable";
import DateFromToField from "@/components/DateFromToField";
import DownloadButton from "@/components/DownloadButton";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import PlotlyChart from "@/components/PlotlyChart";
import SelectField from "@/components/SelectField";
import TickerSearch from "@/components/TickerSearch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { readChartTheme } from "@/lib/chartTheme";
import { useApi, useApiMutation } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

import { JobBlock, dayText, useDownloadJobs, useJobRunning } from "./shared";

const DEFAULT_LIST = "TCS, INFY, HDFCBANK\nNIFTYBEES\n^NSEI";
const UNIVERSE_LABELS = { nifty50: "Nifty 50", nifty200: "Nifty 200", etfs: "ETFs" };

// The closes chart: one line per symbol, each starting at 100 (the numbers come from the API).
function ClosesChart({ answer }) {
  const { resolvedTheme } = useTheme();
  const figure = useMemo(() => {
    readChartTheme();
    return {
      data: answer.lines.map((l) => ({ type: "scatter", mode: "lines", x: l.x, y: l.y, name: l.name,
        line: { width: 1.8 }, hovertemplate: `${l.name}: %{y:,.1f}<extra></extra>` })),
      layout: { title: answer.title, hovermode: "x unified", legend: { orientation: "h", y: -0.2 },
        margin: { t: 50, b: 40, l: 56, r: 10 }, yaxis: { title: "Growth of 100" } },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resolvedTheme: draw again in the new theme
  }, [answer, resolvedTheme]);
  return <PlotlyChart figure={figure} height={400} />;
}

export default function PricesTab({ choices, choose, status }) {
  const queryClient = useQueryClient();
  const jobs = useDownloadJobs();
  const running = useJobRunning(jobs.jobs.prices);
  const [listText, setListText] = useStoredState("marketlens:downloader-list", DEFAULT_LIST);
  const range = { from: choices.pfrom || dayText(-5 * 365), to: choices.pto || dayText(0) };
  const symbols = choices.pmode === "single" ? [choices.symbol]
    : choices.pmode === "list" ? listText.split(/[\s,]+/).filter(Boolean) : [];
  const universe = status.universes.find((u) => u.name === choices.universe);
  const query = { ...(choices.pmode === "universe" ? { universe: choices.universe } : { symbols: symbols.join(",") }),
    start: range.from, end: range.to };
  const ready = choices.pmode === "universe" || symbols.length > 0;
  const closes = useApi(ready ? `downloader/prices?${new URLSearchParams(query)}` : null);
  const c = closes.data;
  const start = useApiMutation("downloader/prices", { success: (a) => `Downloading ${a.count} symbols`,
    onSuccess: (a) => jobs.remember("prices", a.job_id) });

  // When the job ends: draw the chart again and refresh "What is stored".
  const done = () => {
    queryClient.invalidateQueries({ queryKey: ["api"], predicate: (q) => String(q.queryKey[1]).startsWith("downloader/prices")
      || q.queryKey[1] === "downloader/stored" });
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Download and store</CardTitle>
          <CardDescription>
            Free daily prices from Yahoo Finance: no key needed. Indices start with ^ (^NSEI = Nifty 50,
            ^NSEBANK = Nifty Bank). Days already stored are skipped.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <ToggleGroup type="single" variant="outline" value={choices.pmode} aria-label="What to download"
            onValueChange={(v) => v && choose({ pmode: v })}>
            <ToggleGroupItem value="single">Single ticker</ToggleGroupItem>
            <ToggleGroupItem value="list">List</ToggleGroupItem>
            <ToggleGroupItem value="universe">Whole universe</ToggleGroupItem>
          </ToggleGroup>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {choices.pmode === "single" && (
              <FormField label="NSE symbol, ETF or index" htmlFor="pr-symbol" hint="Pick a match: indices start with ^ (^NSEI = Nifty 50)">
                <TickerSearch id="pr-symbol" value={choices.symbol}
                  onChange={(m) => choose({ symbol: (m.yahoo || m.symbol).replace(/\.NS$/, "") })} />
              </FormField>
            )}
            {choices.pmode === "list" && (
              <FormField label="Symbols" htmlFor="pr-list" hint={`${symbols.length} symbols · commas or new lines`}>
                <Textarea id="pr-list" rows={4} value={listText} onChange={(e) => setListText(e.target.value)}
                  className="font-mono" />
              </FormField>
            )}
            {choices.pmode === "universe" && (
              <SelectField id="pr-universe" label="Universe" value={choices.universe}
                options={status.universes.map((u) => ({ value: u.name, label: UNIVERSE_LABELS[u.name] || u.name }))}
                onChange={(v) => choose({ universe: v })}
                hint={universe ? `${universe.count} symbols in ${UNIVERSE_LABELS[universe.name] || universe.name}` : undefined} />
            )}
            <DateFromToField id="pr-dates" value={range} max={dayText(0)} className="md:col-span-2"
              onChange={(r) => choose({ pfrom: r.from || "", pto: r.to || "" })}
              fromHint="The first day you need (default: 5 years ago)" toHint="The last day you need (default: today)" />
          </div>
          <Button disabled={!ready || running || start.isPending}
            onClick={() => start.mutate({ mode: choices.pmode, symbols, universe: choices.universe,
              start: range.from, end: range.to })}>
            <Download aria-hidden="true" /> {running ? "Downloading…" : "Download and store"}
          </Button>
          <JobBlock jobId={jobs.jobs.prices} onDone={done} onDismiss={() => jobs.forget("prices")}>
            {(r) => (
              <ul className="space-y-1 text-sm text-profit">
                {r.lines.map((line) => <li key={line}>{line}</li>)}
              </ul>
            )}
          </JobBlock>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stored close prices</CardTitle>
          <CardDescription>What the database has for this choice and these dates.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {closes.isError && <ErrorBox error={closes.error} onRetry={closes.refresh} />}
          {ready && !c && !closes.isError && <Loading variant="chart" text="Reading the stored prices…" />}
          {c?.empty && <EmptyState title="Nothing stored yet" text={c.text} />}
          {c && !c.empty && (
            <>
              <ClosesChart answer={c} />
              <p className="text-xs text-muted-foreground">{c.text}</p>
              <DataTable rows={c.rows} pageSize={25} rowKey={(r) => r.date} downloadName={`${c.file_name}_last_200`}
                initialSort={{ key: "date", dir: "desc" }} title="Last 200 trading days"
                columns={c.columns.map((key) => (key === "date" ? { key, label: "Date", kind: "date" }
                  : { key, label: key, kind: "number" }))} />
              <DownloadButton path="downloader/prices/download" params={query} formats={["csv", "xlsx"]} />
              <HistoricalNote className="mt-0" />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
