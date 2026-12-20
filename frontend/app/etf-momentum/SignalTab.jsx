"use client";
// Tab "Current signal": what the rules hold at the last stored close, labelled historical model output, not advice.
// Shows the ranking day and the last month-end close, the hold list with weight %, and every ETF's score.
// Asked again when the settings stop changing. Data: POST /api/etf/signal.
import DataTable from "@/components/DataTable";
import ErrorBox from "@/components/ErrorBox";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiPost } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { useRequest } from "@/lib/queries";

const HOLD_COLUMNS = [{ key: "symbol", label: "Hold" }, { key: "weight_pct", label: "Weight", kind: "pct", decimals: 1 }];
const SCORE_COLUMNS = [
  { key: "rank", label: "Rank", kind: "int" }, { key: "symbol", label: "ETF" },
  { key: "score", label: "Score", kind: "number", decimals: 4 },
  { key: "abs_return_pct", label: "Return over lookbacks", kind: "pct_signed", colorSign: true },
  { key: "passed", label: "Passed", render: (r) => (r.passed ? "✓" : "✗") }, { key: "reason", label: "Why not" },
];

export default function SignalTab({ settled, ok }) {
  const signal = useRequest(["etf-signal", settled, ok],
    () => (ok ? apiPost("etf/signal", { settings: JSON.parse(settled) }) : null), { repeat: false });
  const s = signal.data;
  return (
    <div className="min-w-0 space-y-4">
      <Alert className="border-warning/50 bg-warning/10">
        <AlertTitle>Historical model output, not advice</AlertTitle>
        <AlertDescription className="text-foreground">This is what the rules say from past prices; it is not advice to buy or sell.</AlertDescription>
      </Alert>
      {!ok && <p className="text-sm text-muted-foreground">Fix the settings above first.</p>}
      {signal.isError && <ErrorBox error={signal.error} onRetry={signal.refresh} />}
      {ok && !s && !signal.isError && <Loading text="Ranking the ETFs…" />}
      {s && (
        <>
          <MetricGrid columns={3}>
            <MetricCard label="Ranked at the close of" value={formatDate(s.as_of)} help="The last stored day" />
            <MetricCard label="Last month-end close" value={formatDate(s.last_month_end)}
              help="When a monthly strategy last ranked" />
            <MetricCard label="Next rebalance" value={s.rebalance === "weekly" ? "Weekly" : "Monthly"} />
          </MetricGrid>
          <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
            <Card className="min-w-0">
              <CardHeader><CardTitle className="text-base">Would hold</CardTitle></CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm text-muted-foreground">{s.text}</p>
                <DataTable columns={HOLD_COLUMNS} rows={s.hold} searchable={false} rowKey={(r) => r.symbol} downloadName="etf-hold-list" />
              </CardContent>
            </Card>
            <Card className="min-w-0">
              <CardHeader><CardTitle className="text-base">Scores of every ETF</CardTitle></CardHeader>
              <CardContent>
                <DataTable columns={SCORE_COLUMNS} rows={s.rows} rowKey={(r) => r.symbol} downloadName="etf-scores"
                  highlightRow={(r) => s.hold.some((h) => h.symbol === r.symbol)} />
              </CardContent>
            </Card>
          </div>
          <p className="text-xs text-muted-foreground">{s.update_text} {s.note}</p>
          <HistoricalNote />
        </>
      )}
    </div>
  );
}
