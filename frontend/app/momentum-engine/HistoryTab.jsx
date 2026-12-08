"use client";
// Rebalance history: a timeline of a saved run, one row per rebalance date (newest first) with how many stocks were
// bought, sold and held. A row opens to show the buys, the sells and the holdings with their weights.
// The run is picked from a list (kept in the address as ?run=). Each trade is at the close of the day after the
// signal. Data: GET /api/momentum/runs and GET /api/momentum/runs/{run_id}/rebalances.
import { ChevronDown, History } from "lucide-react";
import { useState } from "react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import SelectField from "@/components/SelectField";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatDate, formatInt, formatPct, formatRs } from "@/lib/format";
import { useApi } from "@/lib/queries";

const PAGE = 24;
const HOLDING_COLUMNS = [
  { key: "symbol", label: "Holding" }, { key: "weight_pct", label: "Weight", kind: "pct" },
  { key: "qty", label: "Shares", kind: "int" }, { key: "price", label: "Price", kind: "rs" },
  { key: "value", label: "Value", kind: "rs", decimals: 0 },
];

// One list of trades: "TCS 12 @ Rs 3,512.00" per line (bought in green, sold in red), or a dash.
function Moves({ title, moves, tone }) {
  return (
    <div className="min-w-0 space-y-1">
      <p className="text-sm font-medium">{title} ({moves.length})</p>
      {moves.length === 0 ? <p className="text-sm text-muted-foreground">–</p> : (
        <ul className="num space-y-0.5 text-sm">
          {moves.map((m) => (
            <li key={m.symbol} className={tone}>
              {m.symbol} {formatInt(m.qty)}{m.price ? ` @ ${formatRs(m.price)}` : ""}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// One point on the timeline: the date and counts; opens to the buys, sells and holdings with weights.
function Step({ step, last }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="relative pl-6">
      {!last && <span className="absolute top-4 bottom-0 left-[5px] w-px bg-border" aria-hidden="true" />}
      <span className="absolute top-2.5 left-0 size-3 rounded-full border-2 border-primary bg-background" aria-hidden="true" />
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger asChild>
          <button type="button" className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-md px-2 py-1.5 text-left hover:bg-muted/60">
            <span className="num font-medium">{formatDate(step.date)}</span>
            {step.buys.length + step.sells.length === 0 ? <Badge variant="outline" className="text-muted-foreground">no trades</Badge> : (
              <>
                {step.buys.length > 0 && <Badge variant="outline" className="text-profit">+{step.buys.length} bought</Badge>}
                {step.sells.length > 0 && <Badge variant="outline" className="text-loss">−{step.sells.length} sold</Badge>}
              </>
            )}
            <span className="text-sm text-muted-foreground">{formatInt(step.holdings)} held · {formatRs(step.value, 0)}</span>
            <ChevronDown className={`ml-auto size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="space-y-3 px-2 pt-2 pb-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Moves title="Bought" moves={step.buys} tone="text-profit" />
              <Moves title="Sold" moves={step.sells} tone="text-loss" />
            </div>
            <DataTable columns={HOLDING_COLUMNS} rows={step.positions || []} pageSize={50} searchable={false}
              rowKey={(r) => r.symbol} emptyText="No holdings saved for this day." />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

// The rebalances of one run as a timeline, newest first, PAGE at a time.
function Timeline({ runId }) {
  const [shown, setShown] = useState(PAGE);
  const history = useApi(`momentum/runs/${runId}/rebalances`);
  if (history.isError) return <ErrorBox error={history.error} onRetry={history.refresh} />;
  if (!history.data || history.data.run_id !== runId) return <Loading text="Reading the rebalances…" />;
  const steps = [...history.data.rebalances].reverse();
  if (!steps.length) return <EmptyState icon={History} title="This run has no saved holdings" />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        {steps.length} rebalances, newest first. Open a date to see the trades and the holdings with weights; each
        trade is at the close of the day after the signal.
      </p>
      <ol className="space-y-1">
        {steps.slice(0, shown).map((s, i) => <Step key={s.date} step={s} last={i === Math.min(shown, steps.length) - 1} />)}
      </ol>
      {shown < steps.length && (
        <Button variant="outline" onClick={() => setShown((n) => n + PAGE)}>Show {Math.min(PAGE, steps.length - shown)} older</Button>
      )}
    </div>
  );
}

export default function HistoryTab({ runId: picked, onPick }) {
  const list = useApi("momentum/runs");
  const runs = list.data?.runs || [];
  const runId = runs.some((r) => r.run_id === picked) ? picked : runs[0]?.run_id ?? null;
  if (list.isError) return <ErrorBox error={list.error} onRetry={list.refresh} />;
  if (!list.data) return <Loading text="Reading the saved runs…" />;
  if (!runs.length) {
    return <EmptyState icon={History} title="No saved momentum runs yet" text="Run a backtest on the Backtest tab first." />;
  }
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <SelectField id="me-run" label="Run" value={runId} onChange={(v) => onPick(Number(v))} className="min-w-0 flex-1 sm:max-w-xl"
          options={runs.map((r) => ({ value: r.run_id, label: `Run ${r.run_id}: ${r.name || "momentum"} · ${formatDate(r.start)} to ${formatDate(r.end)} · CAGR ${formatPct(r.cagr_pct)}` }))} />
        <Button variant="outline" onClick={list.refresh}>Refresh list</Button>
      </div>
      {runId && <Timeline key={runId} runId={runId} />}
    </div>
  );
}
