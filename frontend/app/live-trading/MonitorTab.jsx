"use client";
// Tab "Monitor": orders waiting for your Confirm as cards with a countdown, one card per deployed strategy (status,
// Start / Pause / Stop, today's P&L and its line), open positions and today's orders. Asked again every 10 s while the
// page is visible. Data: GET /api/live/monitor and /api/live/deployments.
import { Check, Pause, Play, Rocket, Square, Timer, X } from "lucide-react";

import DangerButton from "@/components/DangerButton";
import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import MetricCard, { Sparkline } from "@/components/MetricCard";
import StatusDot from "@/components/StatusDot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRs, pnlClass } from "@/lib/format";
import { useApi, useApiMutation } from "@/lib/queries";
import { leftText, useElapsed } from "@/lib/useAgo";

const STATUS = { running: ["ok", "Running"], paused: ["warn", "Paused"], stopping: ["warn", "Stopping"], stopped: ["off", "Stopped"] };
const CHANGED = ["live/deployments", "live/monitor", "live/status", "live/limits"];
const POSITION_COLUMNS = [
  { key: "strategy", label: "Strategy" }, { key: "symbol", label: "Symbol" }, { key: "product", label: "Product" },
  { key: "qty", label: "Qty", kind: "int" }, { key: "avg_price", label: "Avg price", kind: "rs" },
  { key: "ltp", label: "Last price", kind: "rs" },
  { key: "unrealized_pnl", label: "Open P&L", kind: "rs_signed", colorSign: true },
  { key: "realized_pnl", label: "Booked P&L", kind: "rs_signed", colorSign: true },
];
const ORDER_COLUMNS = [
  { key: "placed_at", label: "Time (IST)" }, { key: "strategy", label: "Strategy" }, { key: "symbol", label: "Symbol" },
  { key: "side", label: "Side" }, { key: "qty", label: "Qty", kind: "int" }, { key: "status", label: "Status" },
  { key: "avg_fill_price", label: "Fill price", kind: "rs" }, { key: "reason", label: "Reason" },
  { key: "message", label: "Message" }, { key: "broker_order_id", label: "Broker order id" },
  { key: "order_type", label: "Order type", hidden: true }, { key: "signal_id", label: "Signal", kind: "text", hidden: true },
];

// One waiting signal: its orders, the time left, Confirm (asks once more, it sends real orders) and Reject.
function WaitingCard({ signal, updatedAt }) {
  const left = Math.max(0, signal.seconds_left - useElapsed(updatedAt));
  const options = { success: (a) => `${a.status}: ${a.message}`, invalidate: CHANGED };
  const confirm = useApiMutation(`live/signals/${signal.signal_id}/confirm`, options);
  const reject = useApiMutation(`live/signals/${signal.signal_id}/reject`, options);
  const busy = confirm.isPending || reject.isPending;
  const tone = left === 0 ? "text-loss" : left < 60 ? "text-warning" : "text-foreground";
  return (
    <Card className="min-w-0 border-warning/50">
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle className="wrap-anywhere">{signal.strategy}</CardTitle>
        <span role="timer" className={`num inline-flex items-center gap-1.5 text-sm font-semibold ${tone}`}>
          <Timer className="size-4" aria-hidden="true" /> {left ? `${leftText(left)} left` : "Expired"}
        </span>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="num space-y-1 text-sm font-medium">{signal.legs.split("; ").map((leg, i) => <li key={`${leg}-${i}`}>{leg}</li>)}</ul>
        <p className="text-xs text-muted-foreground">
          Signal {signal.signal_id} · placed {signal.placed_at} IST{signal.reason ? ` · ${signal.reason}` : ""}
        </p>
        {left === 0 && <p className="text-xs">Too late to send: prices have moved. Press Reject to clear it.</p>}
        <div className="flex flex-wrap gap-2">
          <DangerButton label="Confirm" icon={Check} variant="default" size="sm" disabled={busy || left === 0}
            title={`Send signal ${signal.signal_id}?`} tick={`This sends to Dhan now, with real money: ${signal.legs}.`}
            onConfirm={() => confirm.mutateAsync({}).catch(() => {})} />
          <Button variant="outline" size="sm" disabled={busy} onClick={() => reject.mutate({})}><X aria-hidden="true" /> Reject</Button>
        </div>
      </CardContent>
    </Card>
  );
}

// One deployed strategy: status, today's P&L with its line, its settings, and Start / Pause / Stop.
function StrategyCard({ d, live }) {
  const change = useApiMutation(`live/deployments/${d.strategy_id}/status`, { success: (a) => a.message, invalidate: CHANGED });
  const [dot, word] = STATUS[d.status] || ["off", d.status];
  // Ask for a new status (a problem is shown as a message).
  const set = (status) => change.mutateAsync({ status }).catch(() => {});
  const startOff = d.status === "running" || change.isPending;
  return (
    <Card className="min-w-0">
      <CardHeader className="space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <CardTitle className="min-w-0 wrap-anywhere">{d.name}</CardTitle>
          <StatusDot status={dot} label={word} pulse={d.status === "running"} />
        </div>
        <div className="flex flex-wrap gap-1">
          <Badge variant={d.mode === "live" ? "destructive" : "secondary"}>{d.mode.toUpperCase()}</Badge>
          <Badge variant="outline" className="num">lots × {d.lots_multiplier}</Badge>
          <Badge variant="outline">{d.confirm ? "confirm" : "auto"}</Badge>
          <Badge variant="outline" className="num">max loss {d.max_loss_rs ? formatRs(d.max_loss_rs, 0) : "none"}</Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <MetricCard label="Today's P&L" value={formatRs(d.today_pnl, 0, true)} valueClassName={pnlClass(d.today_pnl)}
          help="After costs. The line shows the booked P&L after each trade closed today, ending at the P&L now." />
        <div role="img" aria-label={`P&L through the day, now ${formatRs(d.today_pnl, 0, true)}`}>
          <Sparkline values={d.pnl_line.map((p) => p.value)} width={320} height={48} className={`h-12 w-full ${pnlClass(d.today_pnl)}`} />
        </div>
        <p className="text-sm text-muted-foreground wrap-anywhere">State: {d.state || "–"}{d.message ? ` · ${d.message}` : ""}</p>
        <div className="flex flex-wrap gap-2">
          {live ? (
            <DangerButton label="Start" icon={Play} variant="outline" size="sm" disabled={startOff} onConfirm={() => set("running")}
              title={`Start '${d.name}'?`} tick="It can send REAL orders to Dhan from the live runner's next minute." />
          ) : <Button variant="outline" size="sm" disabled={startOff} onClick={() => set("running")}><Play aria-hidden="true" /> Start</Button>}
          <DangerButton label="Pause" icon={Pause} variant="outline" size="sm" disabled={d.status !== "running" || change.isPending}
            title={`Pause '${d.name}'?`} tick="No new orders. Open positions stay open, and its stop-loss and target rules do not run while it is paused."
            onConfirm={() => set("paused")} />
          <DangerButton label="Stop" icon={Square} size="sm" disabled={["stopping", "stopped"].includes(d.status) || change.isPending}
            title={`Stop '${d.name}'?`} tick="Its positions are closed at the live runner's next minute, then it stops."
            onConfirm={() => set("stopping")} />
        </div>
      </CardContent>
    </Card>
  );
}

// A heading with its content.
function Section({ title, children }) {
  return <section className="min-w-0 space-y-3"><h2 className="text-lg font-semibold">{title}</h2>{children}</section>;
}

export default function MonitorTab({ status }) {
  const monitor = useApi("live/monitor", { refreshSeconds: 10 });
  const deployed = useApi("live/deployments", { refreshSeconds: 10 });
  const data = monitor.data;
  const problem = monitor.error || deployed.error;
  // Ask both again.
  const retry = () => { monitor.refresh(); deployed.refresh(); };
  if (!data || !deployed.data) return problem ? <ErrorBox error={problem} title="Could not read the monitor" onRetry={retry} /> : <Loading variant="cards" />;
  const strategies = deployed.data.deployments;
  return (
    <div className="min-w-0 space-y-8">
      {problem && <ErrorBox error={problem} title="These numbers are old: the API did not answer" onRetry={retry} />}
      <Section title="Orders waiting for your confirmation">
        {data.waiting.length === 0 ? <p className="text-sm text-muted-foreground">None.</p> : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {data.waiting.map((s) => <WaitingCard key={s.signal_id} signal={s} updatedAt={monitor.dataUpdatedAt} />)}
          </div>
        )}
      </Section>
      <Section title="Deployed strategies">
        {strategies.length === 0 ? <EmptyState icon={Rocket} title="No strategy is deployed yet" text="Deploy one on the Deploy tab." /> : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {strategies.map((d) => <StrategyCard key={d.strategy_id} d={d} live={status.live} />)}
          </div>
        )}
        <p className="text-xs text-muted-foreground">
          Pause: no new orders, open positions stay. Stop: this strategy&apos;s positions are closed at the runner&apos;s next
          minute, then it stops.
        </p>
      </Section>
      <Section title="Open positions">
        <p className="text-sm text-muted-foreground">{data.positions_note}</p>
        <DataTable columns={POSITION_COLUMNS} rows={data.positions} rowKey={(r, i) => `${r.strategy}-${r.symbol}-${i}`}
          downloadName="open-positions" emptyText="No open positions." />
      </Section>
      <Section title="Today's orders">
        <DataTable columns={ORDER_COLUMNS} rows={data.orders} rowKey={(r, i) => `${r.placed_at}-${r.symbol}-${i}`}
          downloadName="orders-today" emptyText="No orders today." />
      </Section>
    </div>
  );
}
