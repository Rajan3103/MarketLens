"use client";
// Everything that moves with the clock, drawn from the API's state at the current minute:
//   the option chain near ATM (ATM row highlighted; only what was known at that minute) and the order ticket,
//   the charts (index candles so far, P&L so far, payoff of the open positions),
//   the positions and orders with live P&L, Exit one / Exit all, the end-of-day summary, notes and Save session.
// Nothing is worked out here: prices, P&L, SL / target and the payoff all come from /api/simulator.
import { LogOut, Save, Send } from "lucide-react";
import { useState } from "react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import FormField from "@/components/FormField";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import NumberInput from "@/components/NumberInput";
import PayoffChart from "@/components/PayoffChart";
import PriceChart from "@/components/PriceChart";
import SelectField from "@/components/SelectField";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatInt, formatNumber, formatRs, pnlClass } from "@/lib/format";

const CHAIN = [
  { key: "ce_oi", label: "CE OI", kind: "int" }, { key: "ce_delta", label: "CE Δ", kind: "number", decimals: 2 },
  { key: "ce_iv", label: "CE IV", kind: "number", decimals: 1 }, { key: "ce_ltp", label: "CE LTP", kind: "number" },
  { key: "strike", label: "Strike", kind: "number", decimals: 0,
    render: (r) => <span className="font-semibold">{formatNumber(r.strike, 0)}{r.atm ? " (ATM)" : ""}</span> },
  { key: "pe_ltp", label: "PE LTP", kind: "number" }, { key: "pe_iv", label: "PE IV", kind: "number", decimals: 1 },
  { key: "pe_delta", label: "PE Δ", kind: "number", decimals: 2 }, { key: "pe_oi", label: "PE OI", kind: "int" },
];
const POSITIONS = [
  { key: "id", label: "#", kind: "int" }, { key: "symbol", label: "Symbol" }, { key: "side", label: "Side" },
  { key: "lots", label: "Lots", kind: "int" }, { key: "qty", label: "Qty", kind: "int" },
  { key: "entry_time", label: "Entry" }, { key: "entry_price", label: "Entry price", kind: "number" },
  { key: "ltp_or_exit", label: "LTP / exit", kind: "number" }, { key: "sl", label: "SL", kind: "number" },
  { key: "target", label: "Target", kind: "number" }, { key: "status", label: "Status" },
  { key: "exit_time", label: "Exit" }, { key: "gross_pnl", label: "Gross P&L", kind: "rs_signed", colorSign: true },
  { key: "costs", label: "Costs", kind: "rs" }, { key: "net_pnl", label: "Net P&L", kind: "rs_signed", colorSign: true },
  { key: "note", label: "Note" },
];

// The order ticket: strike (ATM marked), CE / PE, Buy / Sell, lots, SL and target in points, Place order.
function OrderTicket({ s, sim, help }) {
  const [ticket, setTicket] = useState({ side: "BUY", option_type: "CE", strike: null, lots: 1, sl: 0, target: 0 });
  const set = (fields) => setTicket((t) => ({ ...t, ...fields }));
  const strikes = s.quotes.map((q) => q.strike);
  const strike = strikes.includes(ticket.strike) ? ticket.strike : s.atm;      // ATM until you pick one
  const quote = s.quotes.find((q) => q.strike === strike);
  const price = quote?.[ticket.option_type];
  const place = () => sim.order({ side: ticket.side, strike, option_type: ticket.option_type, lots: ticket.lots,
    sl: ticket.sl || 0, target: ticket.target || 0 });
  return (
    <Card>
      <CardHeader>
        <CardTitle>New order</CardTitle>
        <CardDescription>At this minute&apos;s price, with virtual money.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <FormField label="Side" htmlFor="sim-side">
            <ToggleGroup id="sim-side" type="single" variant="outline" value={ticket.side} aria-label="Side"
              onValueChange={(v) => v && set({ side: v })}>
              <ToggleGroupItem value="BUY" className="data-[state=on]:text-profit">Buy</ToggleGroupItem>
              <ToggleGroupItem value="SELL" className="data-[state=on]:text-loss">Sell</ToggleGroupItem>
            </ToggleGroup>
          </FormField>
          <FormField label="Type" htmlFor="sim-type">
            <ToggleGroup id="sim-type" type="single" variant="outline" value={ticket.option_type} aria-label="Type"
              onValueChange={(v) => v && set({ option_type: v })}>
              <ToggleGroupItem value="CE">CE</ToggleGroupItem>
              <ToggleGroupItem value="PE">PE</ToggleGroupItem>
            </ToggleGroup>
          </FormField>
        </div>
        <SelectField id="sim-strike" label="Strike" value={strike ?? ""} placeholder="No prices yet"
          options={strikes.map((k) => ({ value: k, label: `${formatNumber(k, 0)}${k === s.atm ? " (ATM)" : ""}` }))}
          onChange={(v) => set({ strike: Number(v) })} />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <FormField label="Lots" htmlFor="sim-lots">
            <NumberInput id="sim-lots" value={ticket.lots} onChange={(v) => set({ lots: v })} min={1} max={500} unit="lots" />
          </FormField>
          <FormField label="SL" htmlFor="sim-sl" hint="0 = no stop loss">
            <NumberInput id="sim-sl" value={ticket.sl} onChange={(v) => set({ sl: v })} min={0} max={10000} step={5} unit="pts" />
          </FormField>
          <FormField label="Target" htmlFor="sim-target" hint="0 = no target">
            <NumberInput id="sim-target" value={ticket.target} onChange={(v) => set({ target: v })} min={0} max={10000} step={5} unit="pts" />
          </FormField>
        </div>
        <p className="num text-sm text-muted-foreground">
          Last price {price === null || price === undefined ? "– (not traded yet)" : formatNumber(price, 2)} ·{" "}
          {formatInt((Number(ticket.lots) || 0) * s.lot_size)} units
        </p>
        <Button className="w-full" onClick={place} disabled={sim.busy || s.finished || strike === null || !(ticket.lots >= 1)}>
          <Send aria-hidden="true" /> Place order
        </Button>
        <p className="text-xs text-muted-foreground">{help}</p>
      </CardContent>
    </Card>
  );
}

// The positions table with Exit one / Exit all.
function Positions({ s, sim }) {
  const [chosen, setChosen] = useState(null);
  const ids = s.open_positions.map((p) => p.id);
  const pick = ids.includes(chosen) ? chosen : ids[0];
  return (
    <Card>
      <CardHeader>
        <CardTitle>Positions and orders</CardTitle>
        <CardDescription>Open positions at this minute&apos;s price; closed ones at their exit. P&L in Rs.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <DataTable columns={POSITIONS} rows={s.positions} emptyText="No positions yet." downloadName="simulator_positions"
          highlightRow={(r) => r.status === "OPEN"} searchable={false} />
        {ids.length > 0 && (
          <div className="flex flex-wrap items-end gap-3">
            <SelectField id="sim-exit" label="Position" value={pick} className="min-w-56"
              options={s.open_positions.map((p) => ({ value: p.id, label: p.label }))} onChange={(v) => setChosen(Number(v))} />
            <Button variant="outline" onClick={() => sim.exit(pick)} disabled={sim.busy}><LogOut aria-hidden="true" /> Exit position</Button>
            <Button variant="outline" onClick={() => sim.exit(null)} disabled={sim.busy}>Exit all</Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// The end of the day: the summary tiles.
function DayOver({ s }) {
  const x = s.summary;
  return (
    <div className="space-y-3">
      <Alert className="border-profit/40 bg-profit/10">
        <AlertTitle>{s.day_over}</AlertTitle>
      </Alert>
      <MetricGrid columns={5}>
        <MetricCard label="Final P&L" value={formatRs(x.pnl, 0, true)} valueClassName={pnlClass(x.pnl)} />
        <MetricCard label="Trades" value={formatInt(x.trades)} />
        <MetricCard label="Win rate" value={x.win_rate_pct === null ? "–" : `${formatNumber(x.win_rate_pct, 0)} %`} />
        <MetricCard label="Costs" value={formatRs(x.costs, 0)} />
        <MetricCard label="Best / worst P&L" value={`${formatRs(x.best_pnl, 0)} / ${formatRs(x.worst_pnl, 0)}`} />
      </MetricGrid>
    </div>
  );
}

export default function Trading({ sim, options }) {
  const s = sim.state;
  const [notes, setNotes] = useState("");
  const pnlLine = s.curve.map((p) => ({ time: p.time, close: p.pnl }));
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-[minmax(0,1.8fr)_minmax(0,1fr)]">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>Option chain at {s.time}</CardTitle>
            <CardDescription>Last traded prices near ATM, as known at this minute; delta worked out from the IV.</CardDescription>
          </CardHeader>
          <CardContent>
            {s.chain.length
              ? <DataTable columns={CHAIN} rows={s.chain} rowKey={(r) => r.strike} highlightRow={(r) => r.atm}
                  searchable={false} downloadName={`chain_${s.day}_${s.time.replace(":", "")}`} maxHeight="30rem" />
              : <EmptyState title="No option prices yet at this minute." />}
          </CardContent>
        </Card>
        <div className="min-w-0 max-w-2xl 2xl:max-w-none"><OrderTicket s={s} sim={sim} help={options.order_help} /></div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3">
        <Card className="min-w-0">
          <CardHeader><CardTitle>{s.underlying} so far</CardTitle><CardDescription>5-minute candles, index points</CardDescription></CardHeader>
          <CardContent><PriceChart candles={s.candles} showVolume={false} height={300} /></CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader><CardTitle>P&L so far</CardTitle><CardDescription>Rs, after costs, one point per minute</CardDescription></CardHeader>
          <CardContent><PriceChart mode="line" candles={pnlLine} showVolume={false} height={300} valueLabel="P&L" /></CardContent>
        </Card>
        <Card className="min-w-0 lg:col-span-2 2xl:col-span-1">
          <CardHeader><CardTitle>Payoff of open positions</CardTitle><CardDescription>At expiry and now (Black-Scholes)</CardDescription></CardHeader>
          <CardContent>
            {s.payoff
              ? <PayoffChart payoff={s.payoff} breakevens={s.payoff.breakevens} todayLabel={`Now (${s.time})`} height={320} />
              : <EmptyState title="The payoff of your open positions appears here." />}
          </CardContent>
        </Card>
      </div>

      <Positions s={s} sim={sim} />
      {s.finished && s.summary && <DayOver s={s} />}

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3">
          <FormField label="Notes for this session" htmlFor="sim-notes" className="min-w-0 flex-1 basis-64">
            <Input id="sim-notes" value={notes} maxLength={500} placeholder="Optional" onChange={(e) => setNotes(e.target.value)} />
          </FormField>
          <Button onClick={() => sim.save(notes)} disabled={sim.busy}>
            <Save aria-hidden="true" /> {s.saved_id ? `Save again (session ${s.saved_id})` : "Save session"}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
