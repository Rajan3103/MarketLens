"use client";
// Card "1. Choose a day to replay": underlying, a calendar where only stored days can be picked (the others are
// greyed out), the expiry of that day, the start time (IST), capital, lot size and trading costs, then "Load this
// day" (or "Start a new session with this day" once a session is running). With no stored day: a button to the
// Historical Data Downloader. It folds away once a session is running.
// Also here: Handoff, the card for a strategy sent from the Options Backtester or the Strategy Library.
// Data: GET /api/simulator/days, GET /api/simulator/expiries (the session itself starts in OptionSimulator.jsx).
import { ChevronDown, Download, Play, RotateCcw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import CostFields from "@/components/CostFields";
import DataTable from "@/components/DataTable";
import { toDate, toText } from "@/components/DateRangeField";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import NumberInput from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { useApi } from "@/lib/queries";

const TRADES = [
  { key: "leg_no", label: "Leg", kind: "int" }, { key: "symbol", label: "Symbol" }, { key: "side", label: "Side" },
  { key: "qty", label: "Qty", kind: "int" }, { key: "entry_time", label: "Entry" },
  { key: "entry_price", label: "Entry price", kind: "number" }, { key: "exit_time", label: "Exit" },
  { key: "exit_price", label: "Exit price", kind: "number" }, { key: "exit_reason", label: "Why it exited" },
  { key: "pnl", label: "P&L (after costs)", kind: "rs_signed", colorSign: true }, { key: "note", label: "Note" },
];

// The card for a strategy sent here: the backtest's trades on that day (folded), or "pick a day".
export function Handoff({ handoff }) {
  const [open, setOpen] = useState(false);
  if (handoff.isError) return <ErrorBox error={handoff.error} title="Could not open that strategy" />;
  const h = handoff.data;
  if (!h) return null;
  if (!h.day) {
    return <Alert className="border-primary/40 bg-primary/10"><AlertDescription className="text-foreground">{h.text}</AlertDescription></Alert>;
  }
  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className="gap-0 py-0">
        <CollapsibleTrigger asChild>
          <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left font-medium sm:px-6">
            <span className="min-w-0 flex-1 break-words">{h.text}</span>
            <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="space-y-3 pb-4">
            <p className="text-sm text-muted-foreground">The backtest&apos;s trades on that day (compare them with your own):</p>
            {h.trades.length
              ? <DataTable columns={TRADES} rows={h.trades} rowKey={(r, i) => i} downloadName="backtest_trades_that_day" />
              : <EmptyState title="No backtest trades on that day"
                  text={h.run_id ? "The strategy's last backtest did not trade that day." : "This strategy has no saved backtest yet."} />}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

// A time box (IST).
function TimeBox({ id, label, value, onChange, min, max }) {
  return (
    <FormField label={label} unit="IST" htmlFor={id}>
      <Input id={id} type="time" step={60} min={min} max={max} value={value} onChange={(e) => onChange(e.target.value)}
        className="num" />
    </FormField>
  );
}

export default function DayCard({ options, choices, choose, setup, patchSetup, running, busy, onLoad, problem }) {
  const [open, setOpen] = useState(!running);
  const [wasRunning, setWasRunning] = useState(running);
  if (wasRunning !== running) {                       // fold away when a session starts, open when it is gone
    setWasRunning(running);
    setOpen(!running);
  }
  const days = useApi(`simulator/days?underlying=${choices.underlying}`);
  const stored = days.data?.days || [];
  const storedSet = new Set(stored);
  const day = storedSet.has(choices.day) ? choices.day : stored.at(-1) || "";
  const expiries = useApi(`simulator/expiries?underlying=${choices.underlying}&day=${day}`, { enabled: Boolean(day) });
  const expiryList = expiries.data?.expiries || [];
  const expiry = expiryList.some((e) => e.value === setup.expiry) ? setup.expiry : expiryList[0]?.value || "";

  const load = () => onLoad({ underlying: choices.underlying, day, expiry: expiry || null, start: setup.start,
    capital: setup.capital, lot_size: setup.lot_size, costs: setup.costs });

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card>
        <CardHeader>
          <CollapsibleTrigger asChild>
            <button type="button" className="flex w-full items-center gap-2 text-left">
              <CardTitle className="flex-1">1. Choose a day to replay</CardTitle>
              <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
            </button>
          </CollapsibleTrigger>
          {days.data && <CardDescription>{days.data.text}</CardDescription>}
        </CardHeader>
        <CollapsibleContent>
          <CardContent className="space-y-4">
            <SelectField id="sim-underlying" label="Underlying" value={choices.underlying} options={options.underlyings}
              onChange={(v) => choose({ underlying: v, day: "" })} className="max-w-xs" />
            {days.isLoading && <Loading text="Reading the stored days…" />}
            {days.isError && <ErrorBox error={days.error} onRetry={days.refresh} />}
            {days.data && !days.data.db && <ErrorBox title="Could not read the database" message={days.data.text} />}
            {days.data?.db && !stored.length && (
              <EmptyState icon={Download} title={`No ${choices.underlying} days stored yet`} text={days.data.text}
                action={<Button asChild><Link href="/options-downloader?tab=expired">Open the Historical Data Downloader</Link></Button>} />
            )}
            {stored.length > 0 && (
              <div className="flex flex-wrap gap-6">
                <div>
                  <p className="mb-1 text-sm font-medium">Day <span className="font-normal text-muted-foreground">(only stored days can be picked)</span></p>
                  <Calendar mode="single" className="rounded-lg border" selected={toDate(day)} defaultMonth={toDate(day)}
                    captionLayout="dropdown" startMonth={toDate(stored[0])} endMonth={toDate(stored.at(-1))}
                    disabled={(date) => !storedSet.has(toText(date))}
                    onSelect={(date) => date && choose({ day: toText(date) })} />
                </div>
                <div className="grid min-w-0 flex-1 grid-cols-1 content-start gap-4 sm:grid-cols-2">
                  <p className="text-sm sm:col-span-2">Day: <span className="num font-medium">{formatDate(day)}</span></p>
                  <SelectField id="sim-expiry" label="Expiry" value={expiry} placeholder="Reading…"
                    options={expiryList} onChange={(v) => patchSetup({ expiry: v })} />
                  <TimeBox id="sim-start" label="Start at" value={setup.start} min={options.first} max={options.last}
                    onChange={(v) => patchSetup({ start: v })} />
                  <FormField label="Capital" htmlFor="sim-capital">
                    <NumberInput id="sim-capital" value={setup.capital} onChange={(v) => patchSetup({ capital: v })}
                      min={10000} step={50000} unit="Rs" />
                  </FormField>
                  <FormField label="Lot size" htmlFor="sim-lot" hint={`0 = today's ${choices.underlying} lot`}>
                    <NumberInput id="sim-lot" value={setup.lot_size} onChange={(v) => patchSetup({ lot_size: v })} min={0}
                      max={10000} unit="units" />
                  </FormField>
                </div>
              </div>
            )}
            {stored.length > 0 && <CostFields value={setup.costs} onChange={(costs) => patchSetup({ costs })} />}
            {problem?.status === 409 && (
              <EmptyState icon={Download} title="That day has no option data" text={problem.message}
                action={<Button asChild><Link href="/options-downloader?tab=expired">Open the Historical Data Downloader</Link></Button>} />
            )}
            {problem && problem.status !== 409 && <ErrorBox title="Could not load the day" message={problem.message} />}
            {stored.length > 0 && (
              <Button size="lg" onClick={load} disabled={busy || !day}>
                {running ? <><RotateCcw aria-hidden="true" /> Start a new session with this day</>
                  : <><Play aria-hidden="true" /> Load this day</>}
              </Button>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
