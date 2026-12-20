"use client";
// Top of the page: the 5 index tiles, Nifty 50 breadth, and the top 5 gainers and losers.
// Data: GET /api/market/snapshot. Fetching it takes about 8 seconds, so the API does it as a background job:
// the page shows the last snapshot at once, and a progress bar (with Cancel) while a new one is fetched.
// It asks again every 60 seconds only while the market is Open and this browser tab is visible.
import { RefreshCw, TrendingDown, TrendingUp } from "lucide-react";
import { useCallback } from "react";

import DataTable from "@/components/DataTable";
import ErrorBox from "@/components/ErrorBox";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import ProgressBar from "@/components/ProgressBar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatPct, isEmpty } from "@/lib/format";
import { useApi } from "@/lib/queries";

const INDEX_NAMES = ["NIFTY 50", "BANK NIFTY", "FIN NIFTY", "SENSEX", "INDIA VIX"];
const MOVER_COLUMNS = [
  { key: "symbol", label: "Stock", kind: "text", render: (r) => <span title={r.name}>{r.symbol}</span> },
  { key: "last", label: "Price", kind: "number" },
  { key: "change", label: "Change", kind: "number", colorSign: true,
    render: (r) => `${r.change > 0 ? "+" : ""}${formatNumber(r.change)}` },
  { key: "pct_change", label: "% Change", kind: "pct_signed", colorSign: true },
];

// One index tile: the level, then the change in points and % (India VIX rising shows red: it is bad news).
function IndexTile({ card }) {
  if (isEmpty(card.last) || isEmpty(card.prev_close)) return <MetricCard label={card.name} value="no data" />;
  const sign = card.change > 0 ? "+" : "";
  return (
    <MetricCard label={card.name} value={formatNumber(card.last)} change={card.change} invert={card.inverse}
      changeText={`${sign}${formatNumber(card.change)} (${formatPct(card.pct_change, 2, true).replace(" ", " ")})`}
      help={card.inverse ? "India VIX is the market's fear gauge: a rise is shown in red." : undefined} />
  );
}

// Advances against declines as one bar split in three (green up, grey flat, red down), with the counts and ratio.
function BreadthBar({ breadth, total }) {
  const { advances, declines, unchanged, ad_ratio: ratio } = breadth;
  const parts = [
    { label: "Advances", count: advances, bar: "bg-profit", text: "text-profit" },
    { label: "Unchanged", count: unchanged, bar: "bg-muted-foreground/40", text: "text-muted-foreground" },
    { label: "Declines", count: declines, bar: "bg-loss", text: "text-loss" },
  ];
  const sum = advances + declines + unchanged || 1;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Market breadth</CardTitle>
        <CardDescription>Nifty 50, {total} stocks: how many rose and how many fell today</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex h-4 w-full overflow-hidden rounded-full bg-muted" role="img"
          aria-label={`${advances} advances, ${unchanged} unchanged, ${declines} declines`}>
          {parts.map((p) => p.count > 0 && (
            <div key={p.label} className={p.bar} style={{ width: `${(100 * p.count) / sum}%` }} />
          ))}
        </div>
        <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          {parts.map((p) => (
            <div key={p.label}>
              <dt className="text-xs text-muted-foreground">{p.label}</dt>
              <dd className={`num text-lg font-semibold ${p.text}`}>{p.count}</dd>
            </div>
          ))}
          <div>
            <dt className="text-xs text-muted-foreground">Advance / decline ratio</dt>
            <dd className="num text-lg font-semibold">{ratio ?? "all up"}</dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

// One movers table in its card (gainers or losers).
function MoversCard({ title, icon: Icon, tone, rows, emptyText }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className={`size-4 ${tone}`} aria-hidden="true" /> {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <DataTable columns={MOVER_COLUMNS} rows={rows} pageSize={5} rowKey={(r) => r.symbol} searchable={false}
          emptyText={emptyText} downloadName={title.toLowerCase().replaceAll(" ", "-")} />
      </CardContent>
    </Card>
  );
}

// Grey shapes as tall as the real tiles, breadth card and tables, so the page below does not jump when prices arrive.
export function LivePlaceholder() {
  return (
    <section className="space-y-4" role="status" aria-label="Fetching prices…">
      <MetricGrid columns={5}>
        {INDEX_NAMES.map((name) => <Skeleton key={name} className="h-[5.6rem] rounded-xl sm:h-26" />)}
      </MetricGrid>
      <Skeleton className="h-8 w-full sm:h-4" />
      <Skeleton className="h-[15.1rem] rounded-xl sm:h-[10.4rem]" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Skeleton className="h-[23rem] rounded-xl max-sm:h-[24.5rem]" /><Skeleton className="h-[23rem] rounded-xl max-sm:h-[24.5rem]" />
      </div>
    </section>
  );
}

export default function LiveSection({ open }) {
  const { data, isError, error, refresh, loading } = useApi("market/snapshot", { refreshSeconds: open ? 60 : 0 });
  const snap = data?.snapshot;

  // When the fetch job has finished, ask again: the API now has the new snapshot.
  const jobDone = useCallback((job) => {
    if (job.status === "done") refresh();
  }, [refresh]);

  if (isError && !data) return <ErrorBox error={error} onRetry={refresh} title="Prices not available" />;
  if (!data) return <LivePlaceholder />;

  return (
    <section className="space-y-4" aria-label="Indices, breadth and movers">
      {data.job_id && (
        <div className="space-y-2">
          <ProgressBar key={data.job_id} jobId={data.job_id} onDone={jobDone} />
          <Button variant="outline" size="sm" onClick={refresh} disabled={loading}>
            <RefreshCw className={loading ? "animate-spin" : ""} aria-hidden="true" /> Ask again
          </Button>
        </div>
      )}
      {!snap && !data.job_id && <ErrorBox message="No snapshot yet." onRetry={refresh} />}

      {!snap && data.job_id && <LivePlaceholder />}
      {snap && (
        <>
          <MetricGrid columns={5}>
            {snap.indices.map((card) => <IndexTile key={card.symbol} card={card} />)}
          </MetricGrid>
          <p className="text-xs text-muted-foreground">
            Source: {snap.source} · fetched {snap.as_of_text}.{snap.key_note ? ` ${snap.key_note}` : ""}
          </p>

          <BreadthBar breadth={snap.breadth} total={snap.stock_count} />

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <MoversCard title="Top 5 gainers (Nifty 50)" icon={TrendingUp} tone="text-profit" rows={snap.gainers}
              emptyText="No Nifty 50 stock is up." />
            <MoversCard title="Top 5 losers (Nifty 50)" icon={TrendingDown} tone="text-loss" rows={snap.losers}
              emptyText="No Nifty 50 stock is down." />
          </div>
        </>
      )}
    </section>
  );
}
