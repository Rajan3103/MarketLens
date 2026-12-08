"use client";
// Tab "Run": pick a saved strategy (?strategy=<id>), the virtual capital, Start and Stop (Stop asks first), the
// command to run it from a terminal, and the status panel that asks again every 10 s while the tab is visible:
// tiles (running or stopped, started at, today's P&L, trades today, market time, last check-in), the runner's
// message, a warning when the process stopped checking in, the open legs and today's trades.
// With no DEMO strategy yet: "Add the DEMO practice strategy". With no strategy at all: what to do first.
// Data: GET /api/forward/status/{id}; POST /api/forward/start/{id}, /stop/{id}, /demo.
import { Play, Plus } from "lucide-react";
import { toast } from "sonner";

import CodeBlock from "@/components/CodeBlock";
import DangerButton from "@/components/DangerButton";
import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import NumberInput from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import StatusDot from "@/components/StatusDot";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiPost } from "@/lib/api";
import { formatDate, formatInt, formatRs, pnlClass } from "@/lib/format";
import { useApi } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

const LEGS = [
  { key: "leg", label: "Leg", kind: "int" }, { key: "symbol", label: "Symbol" }, { key: "side", label: "Side" },
  { key: "qty", label: "Qty", kind: "int" }, { key: "entry_time", label: "Entry" },
  { key: "paper_entry", label: "Paper entry", kind: "number" }, { key: "rule_entry", label: "Rule entry", kind: "number" },
  { key: "ltp", label: "LTP", kind: "number" }, { key: "sl", label: "SL", kind: "number" },
  { key: "target", label: "Target", kind: "number" }, { key: "pnl", label: "P&L", kind: "rs_signed", colorSign: true },
];
// Options legs and indicator orders have different fields: show every field the runner wrote, labelled.
const TRADE_LABELS = {
  leg: ["Leg", "int"], time: ["Time", "text"], candle: ["Candle", "text"], symbol: ["Symbol", "text"],
  side: ["Side", "text"], qty: ["Qty", "int"], entry_time: ["Entry", "text"], exit_time: ["Exit", "text"],
  paper_entry: ["Paper entry", "number"], paper_exit: ["Paper exit", "number"], paper_fill: ["Paper fill", "number"],
  rule_entry: ["Rule entry", "number"], rule_exit: ["Rule exit", "number"], status: ["Status", "text"],
  exit_reason: ["Why", "text"], note: ["Note", "text"], paper_pnl: ["Paper P&L", "rs_signed"],
  rule_pnl: ["Rule P&L", "rs_signed"],
};

// The columns of today's trades: the fields present in the rows, in a fixed order.
function tradeColumns(rows) {
  const present = new Set(rows.flatMap((r) => Object.keys(r)));
  const known = Object.keys(TRADE_LABELS).filter((k) => present.has(k));
  const other = [...present].filter((k) => !TRADE_LABELS[k]);
  return [...known, ...other].map((key) => {
    const [label, kind] = TRADE_LABELS[key] || [key, "text"];
    return { key, label, kind, colorSign: kind === "rs_signed" };
  });
}

// The status panel of one strategy (asks again every 10 s; TanStack Query pauses in a hidden tab).
function Status({ status }) {
  if (status.isLoading) return <Loading text="Reading the status…" />;
  if (status.isError) return <ErrorBox error={status.error} title="Could not read the status" onRetry={status.refresh} />;
  const s = status.data;
  if (!s) return null;
  if (!s.found) return <EmptyState title="Not started yet." text="Press Start to run it with virtual money." />;
  const dot = s.running ? "ok" : s.state === "error" ? "error" : "off";
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-6">
        <Card className="gap-2 p-4">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Status</p>
          <StatusDot status={dot} label={s.running ? "Running" : s.status === "error" ? "Stopped (error)" : "Stopped"} pulse={s.running}
            className="text-base font-semibold" />
          <p className="text-xs text-muted-foreground">{s.state_text}</p>
        </Card>
        <MetricCard label="Started at" value={s.started_at || "–"} />
        <MetricCard label="Today's P&L (after costs)" value={formatRs(s.pnl, 0, true)} valueClassName={pnlClass(s.pnl)} />
        <MetricCard label="Trades today" value={formatInt(s.trades_count)} />
        <MetricCard label={s.day ? `Market time, ${formatDate(s.day)}` : "Market time"} value={s.market_time || "–"} />
        <MetricCard label="Last check-in" value={s.heartbeat_age === null ? "–" : `${formatInt(s.heartbeat_age)} s ago`} />
      </div>
      {s.message && (s.message_level === "error"
        ? <ErrorBox title="The runner reported a problem" message={s.message} />
        : <Alert><AlertDescription className="text-foreground">{s.message}</AlertDescription></Alert>)}
      {s.stale && (
        <Alert className="border-warning/50 bg-warning/10"><AlertDescription className="text-foreground">{s.stale}</AlertDescription></Alert>
      )}
      <h3 className="text-base font-semibold">Open legs</h3>
      <DataTable columns={LEGS} rows={s.legs} emptyText="None." searchable={false}
        downloadName="forward_open_legs" rowKey={(r, i) => i} />
      <div className="space-y-1">
        <h3 className="text-base font-semibold">Today&apos;s trades</h3>
        <p className="text-sm text-muted-foreground">Paper fills next to the backtest rule&apos;s prices.</p>
        <DataTable columns={tradeColumns(s.trades)} rows={s.trades} emptyText="None yet."
          downloadName="forward_trades_today" rowKey={(r, i) => i} />
      </div>
    </div>
  );
}

export default function RunTab({ options, strategies, choices, choose, refreshStrategies }) {
  const rows = strategies.data?.rows || [];
  const ids = rows.map((r) => r.id);
  const id = ids.includes(choices.strategy) ? choices.strategy : ids[0] || 0;
  const [capital, setCapital] = useStoredState("marketlens:forward-capital", options.capital);
  const status = useApi(id ? `forward/status/${id}` : null, { refreshSeconds: 10 });
  const running = Boolean(status.data?.running);

  // Add the built-in practice strategy and select it.
  const addDemo = async () => {
    try {
      const answer = await apiPost("forward/demo");
      toast.success(answer.text);
      await refreshStrategies();
      choose({ strategy: answer.id });
    } catch (err) {
      toast.error(`Could not add it: ${err.message}`);
    }
  };
  // Start the background process (it keeps going when the browser is closed).
  const start = async () => {
    try {
      const answer = await apiPost(`forward/start/${id}`, { capital });
      toast.success(answer.text);
      status.refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };
  // Ask it to stop (called by the confirm dialog).
  const stop = async () => {
    try {
      const answer = await apiPost(`forward/stop/${id}`);
      toast.warning(answer.text);
      status.refresh();
    } catch (err) {
      toast.error(err.message);
    }
  };

  if (strategies.isLoading) return <Loading text="Reading the Strategy Library…" />;
  if (strategies.isError) return <ErrorBox error={strategies.error} onRetry={strategies.refresh} />;
  return (
    <div className="space-y-4">
      {strategies.data && !strategies.data.db && <ErrorBox title="Could not read the Strategy Library" message={strategies.data.text} />}
      {strategies.data?.db && !strategies.data.has_demo && (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 basis-72 text-sm text-muted-foreground">{options.demo_help}</p>
            <Button variant="outline" onClick={addDemo}><Plus aria-hidden="true" /> Add the DEMO practice strategy</Button>
          </CardContent>
        </Card>
      )}
      {strategies.data?.db && !rows.length && <EmptyState title="No strategies to run yet" text={options.empty_help} />}
      {rows.length > 0 && (
        <>
          <Card>
            <CardHeader>
              <CardTitle>Run a strategy</CardTitle>
              <CardDescription>It runs as a background process every minute, so it keeps going when you close this page.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <SelectField id="fw-strategy" label="Strategy" value={id} className="min-w-0 flex-1 basis-72"
                  options={rows.map((r) => ({ value: r.id, label: r.label }))} onChange={(v) => choose({ strategy: Number(v) })} />
                <FormField label="Virtual capital" htmlFor="fw-capital" className="w-48">
                  <NumberInput id="fw-capital" value={capital} onChange={setCapital} min={10000} step={50000} unit="Rs" />
                </FormField>
                <Button onClick={start} disabled={running || !(capital >= 10000)}><Play aria-hidden="true" /> Start</Button>
                <DangerButton label="Stop" title="Stop this forward test?" disabled={!running} onConfirm={stop}
                  tick="The background process stops at the next minute and closes its open (virtual) positions." />
              </div>
              <div className="space-y-1">
                <p className="text-sm text-muted-foreground">Strategy id {id}. From a terminal (add --once for a single cycle):</p>
                <CodeBlock code={status.data?.cli || `python -m marketlens.trading.forward --strategy ${id}`} />
              </div>
            </CardContent>
          </Card>
          <Status status={status} />
        </>
      )}
    </div>
  );
}
