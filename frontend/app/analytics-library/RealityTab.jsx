"use client";
// Tab "Backtest vs reality": every saved strategy that ran as a forward test (paper) or live, next to its last
// backtest. One row per strategy and real source, with a verdict: On track, Drifting (with the reasons) or Too early.
// Days are compared, not single trades. Data: GET /api/library/reality (maths in marketlens/analytics.py).
import { Scale } from "lucide-react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import { Badge } from "@/components/ui/badge";
import { formatInt, formatNumber, formatPct, formatRs } from "@/lib/format";
import { useApi } from "@/lib/queries";

// Badge colour of each verdict (theme tokens only).
const TONES = {
  on_track: "border-profit/50 text-profit",
  drifting: "border-loss/50 text-loss",
  too_early: "border-warning/50 text-warning",
  no_backtest: "border-border text-muted-foreground",
};

// "backtest → real" for one measure, e.g. "75.0 % → 50.0 %".
function pair(backtest, real, format) {
  return `${backtest === undefined ? "–" : format(backtest)} → ${format(real)}`;
}

// The verdict badge with its reasons under it.
function Verdict({ verdict }) {
  return (
    <div className="min-w-48 space-y-1 whitespace-normal">
      <Badge variant="outline" className={TONES[verdict.status]}>{verdict.label}</Badge>
      {verdict.reasons.map((r) => <p key={r} className="text-xs text-muted-foreground">{r}</p>)}
    </div>
  );
}

// One table row per strategy and real source, flat so the table can sort and search it.
function flatRows(rows) {
  return rows.map((r) => ({
    key: `${r.strategy_id}-${r.reality}`, name: r.name, type: r.type, reality: r.reality_label,
    status: r.verdict.label, verdict: r.verdict, days: r.real.days, bt_days: r.backtest?.days ?? null,
    bt: r.backtest || {}, real: r.real, real_total: r.real.total, real_worst: r.real.worst_day, real_dd: r.real.max_dd,
  }));
}

const COLUMNS = [
  { key: "name", label: "Strategy" }, { key: "type", label: "Type" }, { key: "reality", label: "Compared with" },
  { key: "status", label: "Verdict", render: (r) => <Verdict verdict={r.verdict} /> },
  { key: "days", label: "Real days", render: (r) => <span className="num">{formatInt(r.days)} (backtest {formatInt(r.bt_days)})</span> },
  { key: "win", label: "Winning days", render: (r) => (
    <span className="num">{pair(r.bt.win_rate_pct, r.real.win_rate_pct, (v) => formatPct(v, 1))}</span>) },
  { key: "pf", label: "Profit factor", render: (r) => (
    <span className="num">{pair(r.bt.profit_factor, r.real.profit_factor, formatNumber)}</span>) },
  { key: "wl", label: "Avg win ÷ avg loss", render: (r) => (
    <span className="num">{pair(r.bt.win_loss_ratio, r.real.win_loss_ratio, formatNumber)}</span>) },
  { key: "avg", label: "Average day", render: (r) => (
    <span className="num">{pair(r.bt.avg_day, r.real.avg_day, (v) => formatRs(v, 0, true))}</span>) },
  { key: "real_total", label: "Real total", kind: "rs_signed", colorSign: true, decimals: 0 },
  { key: "real_worst", label: "Real worst day", kind: "rs_signed", colorSign: true, decimals: 0 },
  { key: "real_dd", label: "Real max drawdown", kind: "rs_signed", colorSign: true, decimals: 0 },
];

export default function RealityTab() {
  const query = useApi("library/reality");
  const data = query.data;
  if (query.isError && !data) return <ErrorBox error={query.error} title="Could not compare with the backtests" onRetry={query.refresh} />;
  if (!data) return <Loading variant="cards" />;
  const s = data.summary;
  return (
    <div className="min-w-0 space-y-6">
      <p className="text-sm text-muted-foreground">
        Does a strategy behave on paper or live the way its backtest said? Each arrow shows backtest → reality.
      </p>
      <MetricGrid columns={4}>
        <MetricCard label="Compared" value={formatInt(s.compared)} help="Strategy and source pairs with real days" />
        <MetricCard label="On track" value={formatInt(s.on_track)} valueClassName={s.on_track ? "text-profit" : ""} />
        <MetricCard label="Drifting" value={formatInt(s.drifting)} valueClassName={s.drifting ? "text-loss" : ""}
          help="Real results clearly worse than the backtest" />
        <MetricCard label="Too early" value={formatInt(s.too_early)}
          help={`Fewer than ${data.rules.min_days} real days, or no backtest to compare with`} />
      </MetricGrid>
      {data.rows.length === 0 ? (
        <EmptyState icon={Scale} title="No strategy has forward-test or live days yet."
          text={s.waiting ? `${s.waiting} backtested ${s.waiting === 1 ? "strategy is" : "strategies are"} waiting: `
            + "start a forward test to compare." : "Backtest a strategy, then forward-test it to compare."} />
      ) : (
        <DataTable columns={COLUMNS} rows={flatRows(data.rows)} rowKey={(r) => r.key} downloadName="backtest-vs-reality" />
      )}
      <div className="space-y-1 text-xs text-muted-foreground">
        <p>{data.text}</p>
        <p>
          Drifting when, after {data.rules.min_days} days: winning days are {data.rules.win_rate_gap} or more points lower,
          the profit factor is below {Math.round(data.rules.profit_factor_share * 100)} % of the backtest&apos;s, or the
          average day loses money where the backtest made money.
        </p>
      </div>
    </div>
  );
}
