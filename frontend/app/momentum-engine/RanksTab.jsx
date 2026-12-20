"use client";
// Current ranks: every stock of the chosen list ranked at the last stored close with the Backtest tab's settings,
// the change in rank since a month earlier (▲ moved up, ▼ moved down), and whether it is in the model portfolio
// (the top N). Historical model output for learning, not advice. Data: GET /api/momentum/ranks?settings=…
import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { useEffect, useState } from "react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { formatDate, formatInt, formatNumber } from "@/lib/format";
import { useApi } from "@/lib/queries";

// The change in rank: ▲ 3 (up three places), ▼ 2, – no change, "new" when it had no rank a month ago.
function RankChange({ row }) {
  const c = row.rank_change;
  if (row.rank === null || row.rank === undefined) return <span className="text-muted-foreground">–</span>;
  if (c === null || c === undefined) return <span className="text-xs text-muted-foreground">new</span>;
  if (c === 0) return <span className="inline-flex items-center gap-1 text-muted-foreground"><Minus className="size-3" aria-hidden="true" /> 0</span>;
  const up = c > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span className={`num inline-flex items-center gap-1 ${up ? "text-profit" : "text-loss"}`}
      title={`Rank ${row.rank_before} a month ago`}>
      <Icon className="size-3.5" aria-hidden="true" /> {formatInt(Math.abs(c))}
      <span className="sr-only">{up ? "places up" : "places down"}</span>
    </span>
  );
}

const COLUMNS = [
  { key: "rank", label: "Rank", kind: "int" },
  { key: "symbol", label: "Symbol", render: (r) => <span className="font-medium">{r.symbol}</span> },
  { key: "in_top_n", label: "Portfolio", render: (r) => (r.in_top_n
    ? <Badge>In</Badge> : <Badge variant="outline" className="text-muted-foreground">Out</Badge>) },
  { key: "score_pct", label: "Momentum score", kind: "pct_signed", colorSign: true },
  { key: "rank_change", label: "Change since last month", render: (r) => <RankChange row={r} /> },
  { key: "name", label: "Name" },
  { key: "sector", label: "Sector" },
  { key: "passed", label: "Filters", render: (r) => (r.passed ? "✓ passed" : "✗") },
  { key: "reason", label: "Why not" },
];

// The value, but only after it has stopped changing for `ms` milliseconds (typing in the settings).
function useSettled(value, ms = 600) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export default function RanksTab({ settings }) {
  const settled = useSettled(JSON.stringify(settings));
  const ranks = useApi(`momentum/ranks?${new URLSearchParams({ settings: settled })}`);
  const data = ranks.data;
  return (
    <div className="min-w-0 space-y-4">
      <Alert className="border-warning/50 bg-warning/10">
        <AlertTitle>Historical model output, not advice</AlertTitle>
        <AlertDescription className="text-foreground">
          These ranks are worked out from past prices with the settings on the Backtest tab. They are not a
          recommendation to buy or sell anything.
        </AlertDescription>
      </Alert>
      {ranks.isError && !data && <ErrorBox error={ranks.error} onRetry={ranks.refresh} />}
      {!data && !ranks.isError && <Loading text="Ranking the stocks…" />}
      {data?.empty && <EmptyState title="No ranks yet" text={data.empty} />}
      {data && !data.empty && (
        <>
          {ranks.loading && <p className="text-xs text-muted-foreground">Updating with the new settings…</p>}
          <MetricGrid columns={4}>
            <MetricCard label="Ranked at the close of" value={formatDate(data.as_of)}
              help={data.before_as_of ? `Change compared with the ranks of ${formatDate(data.before_as_of)}` : "No ranking a month earlier"} />
            <MetricCard label="Passed the filters" value={`${data.rows.filter((r) => r.passed).length} of ${data.rows.length}`} />
            <MetricCard label="In the portfolio (top N)" value={formatInt(data.top_n)} />
            <MetricCard label="Nifty 50 filter" value={!data.index_filter ? "Off"
              : data.market_ok ? "✓ Above" : `✗ Below: ${data.hold === "CASH" ? "cash" : data.hold}`}
              help={data.index_filter ? `Nifty 50 ${formatNumber(data.index_close)} vs its average ${formatNumber(data.index_average)}; `
                + (data.market_ok ? "above it, so the model may buy stocks" : `below it, so the model holds ${data.hold === "CASH" ? "cash" : data.hold}`) : undefined} />
          </MetricGrid>
          <DataTable columns={COLUMNS} rows={data.rows} pageSize={25} rowKey={(r) => r.symbol} downloadName="momentum-ranks"
            highlightRow={(r) => r.in_top_n} />
          <p className="text-xs text-muted-foreground">
            {data.note} Change = rank a month earlier ({data.before_as_of ? formatDate(data.before_as_of) : "–"}) minus rank now.
          </p>
        </>
      )}
    </div>
  );
}
