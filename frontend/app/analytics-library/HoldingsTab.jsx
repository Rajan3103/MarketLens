"use client";
// Tab "Holdings & P&L": your Dhan account when its key is set (read in a background job), else your paper positions.
// Tiles, the holdings table, the allocation by sector, and the portfolio value over time. Opening the tab saves one
// snapshot a day for that chart. Data: POST /api/library/holdings.
import { RefreshCw, Wallet } from "lucide-react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import PlotlyChart from "@/components/PlotlyChart";
import ProgressBar from "@/components/ProgressBar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { apiPost } from "@/lib/api";
import { formatDate, formatPct, formatRs, formatTimeIST, pnlClass } from "@/lib/format";
import { useJob, useRequest } from "@/lib/queries";

const COLUMNS = [
  { key: "symbol", label: "Symbol" }, { key: "kind", label: "Kind" }, { key: "strategy", label: "Strategy" },
  { key: "qty", label: "Qty", kind: "int" }, { key: "avg_price", label: "Avg price", kind: "rs" },
  { key: "ltp", label: "Latest price", kind: "rs" }, { key: "invested", label: "Invested", kind: "rs", decimals: 0 },
  { key: "current_value", label: "Current value", kind: "rs", decimals: 0 },
  { key: "day_pnl", label: "Day P&L", kind: "rs_signed", colorSign: true },
  { key: "open_pnl", label: "Open P&L", kind: "rs_signed", colorSign: true },
  { key: "total_pnl", label: "Total P&L", kind: "rs_signed", colorSign: true },
  { key: "return_pct", label: "Return", kind: "pct_signed", colorSign: true },
  { key: "weight_pct", label: "Weight", kind: "pct" }, { key: "sector", label: "Sector" },
];
const SHARE_COLUMNS = [{ key: "sector", label: "Sector" }, { key: "value", label: "Value", kind: "rs", decimals: 0 },
  { key: "share_pct", label: "Share", kind: "pct" }];

// The answer: tiles, table, donut and the value chart.
function Holdings({ data }) {
  const t = data.totals;
  return (
    <div className="min-w-0 space-y-6">
      <p className="text-sm text-muted-foreground">
        Source: {data.source} Read {formatDate(data.as_of)} {formatTimeIST(data.as_of)}.
      </p>
      <MetricGrid columns={5}>
        <MetricCard label="Invested" value={formatRs(t.invested, 0)} />
        <MetricCard label="Current value" value={formatRs(t.current_value, 0)} />
        <MetricCard label="Day P&L" value={formatRs(t.day_pnl, 0, true)} valueClassName={pnlClass(t.day_pnl)} />
        <MetricCard label="Total P&L" value={formatRs(t.total_pnl, 0, true)} valueClassName={pnlClass(t.total_pnl)}
          help="Open P&L plus realised P&L after costs" />
        <MetricCard label="P&L %" value={formatPct(t.total_pnl_pct, 2, true)} valueClassName={pnlClass(t.total_pnl_pct)}
          help="Total P&L as a % of the money invested" />
      </MetricGrid>
      {data.warnings.map((w) => <p key={w} className="text-sm text-warning">{w}</p>)}
      {data.rows.length === 0 ? <EmptyState icon={Wallet} title="No open holdings or positions." /> : (
        <>
          <DataTable columns={COLUMNS} rows={data.rows} downloadName="holdings" rowKey={(r, i) => `${r.symbol}-${r.strategy}-${i}`} />
          <section className="space-y-2">
            <h2 className="text-base font-semibold">Allocation by sector</h2>
            <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <PlotlyChart figure={data.allocation_chart} />
              <div className="min-w-0">
                <DataTable columns={SHARE_COLUMNS} rows={data.allocation} rowKey={(r) => r.sector} searchable={false} downloadName="allocation" />
              </div>
            </div>
          </section>
        </>
      )}
      <section className="space-y-2">
        <h2 className="text-base font-semibold">Portfolio value over time</h2>
        <p className="text-sm text-muted-foreground">One snapshot a day, saved when this tab is opened.</p>
        {data.history_chart ? <PlotlyChart figure={data.history_chart} />
          : <EmptyState title="The chart appears once there are snapshots on two or more days." />}
      </section>
    </div>
  );
}

export default function HoldingsTab({ options }) {
  // not again on every return to the browser tab: with a Dhan key each call starts a job
  const ask = useRequest("library-holdings", () => apiPost("library/holdings"), { repeat: false, refocus: false, keepSeconds: 60 });
  const jobId = ask.data?.job_id || null;
  const { job } = useJob(jobId);
  const data = ask.data?.result || (job?.status === "done" ? job.result : null);
  const working = ask.isFetching || Boolean(jobId && !job?.finished);
  return (
    <div className="min-w-0 space-y-4">
      {options.key_note && (
        <Alert className="border-warning/50 bg-warning/10">
          <AlertTitle>Dhan key not set</AlertTitle>
          <AlertDescription className="text-foreground">{options.key_note}</AlertDescription>
        </Alert>
      )}
      <Button variant="outline" size="sm" onClick={() => ask.refresh()} disabled={working}>
        <RefreshCw aria-hidden="true" className={working ? "animate-spin" : ""} /> Refresh
      </Button>
      {jobId && job?.status !== "done" && <ProgressBar jobId={jobId} />}
      {ask.isError && <ErrorBox error={ask.error} title="Could not read the holdings" onRetry={ask.refresh} />}
      {data ? <Holdings data={data} /> : !jobId && !ask.isError && <Loading variant="cards" />}
    </div>
  );
}
