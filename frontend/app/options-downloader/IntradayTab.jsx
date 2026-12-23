"use client";
// Tab "Intraday candles (Dhan)": candles of an index, an index futures contract or an NSE stock.
//   Index / Index futures / Stock; the index, the futures contract (Current / Next / Far month) or a stock search
//   (Dhan's own list); the instrument's Security ID, segment and type; From – To, timeframe, download folder,
//   "Also save to database"; Download (a background job: candles -> a CSV in the folder -> the database for real
//   data); then the file as CSV and the candles in PriceChart.
// Data: /api/downloader/dhan/... Without Dhan keys the candles are DEMO data (and never saved to the database).
import { Download } from "lucide-react";
import { useState } from "react";

import DateFromToField from "@/components/DateFromToField";
import DownloadButton from "@/components/DownloadButton";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import PriceChart from "@/components/PriceChart";
import SelectField from "@/components/SelectField";
import SwitchField from "@/components/SwitchField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatInt } from "@/lib/format";
import { useApi, useApiMutation } from "@/lib/queries";

import { JobBlock, KeyNotSet, dayText, useDownloadJobs, useJobRunning } from "./shared";

// The instrument's Security ID, segment and type (and the expiry note for futures).
function SecurityCards({ sec }) {
  return (
    <div className="space-y-2">
      <MetricGrid columns={3}>
        <MetricCard label="Security ID" value={sec.security_id} help={sec.name || sec.symbol} />
        <MetricCard label="Segment" value={sec.segment} />
        <MetricCard label="Instrument" value={sec.instrument} />
      </MetricGrid>
      {sec.note && <p className="text-xs text-muted-foreground">{sec.note}</p>}
    </div>
  );
}

// Index / Index futures / Stock and the instrument itself; returns the security answer to the parent.
function Instrument({ choices, choose, status }) {
  const [search, setSearch] = useState(choices.stock);
  const kind = choices.ikind;
  const futures = useApi(kind === "future" ? `downloader/dhan/futures?index=${choices.futof}` : null);
  const contracts = futures.data?.contracts || [];
  const contract = contracts.some((c) => c.symbol === choices.fut) ? choices.fut : contracts[0]?.symbol || "";
  const stocks = useApi(kind === "stock" && search.trim() ? `downloader/dhan/stocks?q=${encodeURIComponent(search.trim())}` : null);
  const name = kind === "index" ? choices.index : kind === "future" ? contract : choices.stock;
  const security = useApi(name ? `downloader/dhan/security?${new URLSearchParams({ kind, name,
    ...(kind === "future" ? { index: choices.futof } : {}) })}` : null);
  const indexOptions = status.underlyings.map((u) => ({ value: u.name, label: u.label }));

  return (
    <div className="space-y-4">
      <ToggleGroup type="single" variant="outline" value={kind} aria-label="Instrument type"
        onValueChange={(v) => v && choose({ ikind: v })}>
        <ToggleGroupItem value="index">Index</ToggleGroupItem>
        <ToggleGroupItem value="future">Index futures</ToggleGroupItem>
        <ToggleGroupItem value="stock">Stock</ToggleGroupItem>
      </ToggleGroup>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {kind === "index" && (
          <SelectField id="in-index" label="Index" value={choices.index} options={indexOptions}
            onChange={(v) => choose({ index: v })} />
        )}
        {kind === "future" && (
          <>
            <SelectField id="in-futof" label="Futures of" value={choices.futof} options={indexOptions}
              onChange={(v) => choose({ futof: v, fut: "" })} />
            <SelectField id="in-fut" label="Contract" value={contract} placeholder={futures.isLoading ? "Loading…" : "No contracts"}
              options={contracts.map((c) => ({ value: c.symbol, label: c.title }))} onChange={(v) => choose({ fut: v })} />
          </>
        )}
        {kind === "stock" && (
          <>
            <FormField label="Search a stock (symbol or name)" htmlFor="in-search">
              <Input id="in-search" value={search} onChange={(e) => setSearch(e.target.value)} maxLength={40} />
            </FormField>
            <SelectField id="in-stock" label="Stock" value={choices.stock}
              options={(stocks.data?.matches || []).map((m) => ({ value: m, label: m }))}
              placeholder={stocks.isLoading ? "Searching…" : "No match"} onChange={(v) => choose({ stock: v })}
              hint={stocks.data?.text || undefined} />
          </>
        )}
      </div>
      {futures.isError && <ErrorBox error={futures.error} title="Could not load Dhan's instrument list" onRetry={futures.refresh} />}
      {stocks.isError && <ErrorBox error={stocks.error} title="Could not load Dhan's instrument list" onRetry={stocks.refresh} />}
      {security.isError && <ErrorBox error={security.error} />}
      {security.data && <SecurityCards sec={security.data} />}
      {name && !security.data && !security.isError && <Loading text="Looking up the instrument…" />}
      <DownloadForm choices={choices} choose={choose} status={status} sec={security.data} kind={kind} />
    </div>
  );
}

// The download form and its job (dates, timeframe, folder, database switch, Download).
function DownloadForm({ choices, choose, status, sec, kind }) {
  const jobs = useDownloadJobs();
  const running = useJobRunning(jobs.jobs.candles);
  const [folder, setFolder] = useState(status.download_dir);
  const [toDb, setToDb] = useState(true);
  const range = { from: choices.ifrom || dayText(-30), to: choices.ito || dayText(0) };
  const start = useApiMutation("downloader/dhan/candles", { success: "Download started",
    onSuccess: (a) => jobs.remember("candles", a.job_id) });
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 md:items-start">
        <DateFromToField id="in-dates" value={range} max={dayText(0)} className="md:col-span-2"
          onChange={(r) => choose({ ifrom: r.from || "", ito: r.to || "" })}
          fromHint="Default: 30 days ago" toHint="Default: today" />
        <SelectField id="in-tf" label="Timeframe" value={choices.tf} options={status.timeframes}
          onChange={(v) => choose({ tf: v })} />
        <FormField label="Download folder" htmlFor="in-folder" help={status.folder_help}>
          <Input id="in-folder" value={folder} onChange={(e) => setFolder(e.target.value)} />
        </FormField>
        <SwitchField id="in-db" label="Also save to database" checked={toDb} onChange={setToDb}
          hint="Only real Dhan data is saved; DEMO candles never are." />
      </div>
      <p className="text-xs text-muted-foreground">{status.intraday_note}</p>
      <Button disabled={!sec || !status.dhan || running || start.isPending}
        onClick={() => start.mutate({ kind, name: sec.symbol, index: kind === "future" ? choices.futof : null,
          start: range.from, end: range.to, timeframe: choices.tf, folder, to_db: toDb })}>
        <Download aria-hidden="true" /> {running ? "Downloading…" : "Download"}
      </Button>
      <JobBlock jobId={jobs.jobs.candles} onDismiss={() => jobs.forget("candles")}>
        {(r) => <CandlesResult r={r} />}
      </JobBlock>
    </div>
  );
}

// What the download made: messages, the file and the chart.
function CandlesResult({ r }) {
  if (!r.rows) {
    return (
      <Alert className="border-warning/50 bg-warning/10">
        <AlertDescription className="text-foreground">{r.text}</AlertDescription>
      </Alert>
    );
  }
  return (
    <div className="space-y-3">
      {r.demo && (
        <Alert className="border-warning/50 bg-warning/10">
          <AlertDescription className="text-foreground">
            DEMO candles (made up for practice, not real prices): the file name starts with DEMO_ and nothing was
            saved to the database.
          </AlertDescription>
        </Alert>
      )}
      <p className="text-sm text-profit">{r.text}</p>
      {r.db_text && <p className="text-sm text-muted-foreground">{r.db_text}</p>}
      <DownloadButton path={`downloader/exports/${r.file}`} formats={["csv"]} />
      {r.shown < r.rows && (
        <p className="text-xs text-muted-foreground">The chart shows the last {formatInt(r.shown)} of {formatInt(r.rows)} candles; the file has them all.</p>
      )}
      <PriceChart candles={r.candles} title={r.title} />
      <HistoricalNote className="mt-0" />
    </div>
  );
}

export default function IntradayTab({ choices, choose, status }) {
  return (
    <div className="space-y-4">
      <KeyNotSet note={status.key_note} blocked={!status.dhan} />
      <Card>
        <CardHeader>
          <CardTitle>Intraday candles</CardTitle>
          <CardDescription>
            Candles from Dhan for an index, an index futures contract or an NSE stock, saved as a CSV file in the
            folder you choose (and in the database for real data).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Instrument choices={choices} choose={choose} status={status} />
        </CardContent>
      </Card>
    </div>
  );
}
