"use client";
// The option chain: calls on the left, the strike in the middle (bold, on a solid background, stays in view while
// the table scrolls sideways on a phone), puts on the right. In-the-money cells are shaded (calls below
// spot, puts above), the ATM row is highlighted, OI has a thin bar scaled to the largest OI shown, numbers are mono.
// Clicking an LTP opens a small popover (Buy / Sell, lots) that adds that option to the Strategy builder
// (POST /api/options/legs/from-chain: the API takes the price and IV from the chain).
import { Plus } from "lucide-react";
import { useState } from "react";

import NumberInput from "@/components/NumberInput";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatInt, formatNumber } from "@/lib/format";
import { useApiMutation } from "@/lib/queries";

import useBuilder from "./useBuilder";

const CALLS = [["ce_oi", "Call OI"], ["ce_oi_change", "Call OI chg"], ["ce_iv", "Call IV"], ["ce_delta", "Call delta"],
  ["ce_ltp", "Call LTP"]];
const PUTS = [["pe_ltp", "Put LTP"], ["pe_delta", "Put delta"], ["pe_iv", "Put IV"], ["pe_oi_change", "Put OI chg"],
  ["pe_oi", "Put OI"]];

// How each number is shown: OI whole, IV and LTP 2 decimals, delta 3 decimals.
function show(key, value) {
  if (value === null || value === undefined) return "–";
  if (key.endsWith("_oi")) return formatInt(value);
  if (key.endsWith("_oi_change")) return `${value > 0 ? "+" : ""}${formatInt(value)}`;
  if (key.endsWith("_delta")) return formatNumber(value, 3);
  return formatNumber(value, 2);
}

// "Add to builder" popover for one option: Buy or Sell, how many lots, then Add.
function LtpButton({ chain, row, kind, value }) {
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState("BUY");
  const [lots, setLots] = useState(1);
  const { addLeg } = useBuilder();
  const add = useApiMutation("options/legs/from-chain", {
    success: (answer) => `${answer.text}. Open the Strategy builder tab.`,
    onSuccess: (answer) => { addLeg(answer.leg); setOpen(false); },
  });
  if (value === null || value === undefined) return "–";
  const name = `${formatNumber(row.strike, 0)} ${kind}`;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="num rounded px-1 underline decoration-dotted underline-offset-4
          hover:bg-accent focus-visible:outline-2" aria-label={`${name} LTP ${formatNumber(value)}: add to the builder`}>
          {formatNumber(value)}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 space-y-3" align="center">
        <p className="text-sm font-semibold">Add {name} to the builder</p>
        <p className="text-xs text-muted-foreground">LTP <span className="num">Rs {formatNumber(value)}</span>,
          lot size <span className="num">{chain.lot_size}</span></p>
        <ToggleGroup type="single" variant="outline" value={side} onValueChange={(v) => v && setSide(v)}
          aria-label="Buy or sell" className="w-full">
          <ToggleGroupItem value="BUY" className="flex-1 data-[state=on]:text-profit">Buy</ToggleGroupItem>
          <ToggleGroupItem value="SELL" className="flex-1 data-[state=on]:text-loss">Sell</ToggleGroupItem>
        </ToggleGroup>
        <div className="space-y-1">
          <Label htmlFor={`lots-${row.strike}-${kind}`}>Lots</Label>
          <NumberInput id={`lots-${row.strike}-${kind}`} value={lots} onChange={setLots} min={1} max={100} unit="lots" />
        </div>
        <Button className="w-full" disabled={add.isPending || !(lots >= 1 && lots <= 100)}
          onClick={() => add.mutate({ underlying: chain.underlying, expiry: chain.expiry, strike: row.strike,
            option_type: kind, side, lots: Number(lots) })}>
          <Plus aria-hidden="true" /> {side === "BUY" ? "Buy" : "Sell"} {lots} lot{Number(lots) === 1 ? "" : "s"}
        </Button>
      </PopoverContent>
    </Popover>
  );
}

// One cell: shaded when in the money, an OI bar behind OI numbers, the LTP as a button.
function Cell({ chain, row, column, itm }) {
  const [key] = column;
  const value = row[key];
  const isOi = key.endsWith("_oi");
  const call = key.startsWith("ce_");
  const pct = isOi && chain.max_oi ? Math.min(100, (100 * (value || 0)) / chain.max_oi) : 0;
  return (
    <TableCell className={`num relative text-right ${itm && !row.is_atm ? "bg-warning/15" : ""}`}>
      {isOi && (
        <span aria-hidden="true" className={`absolute bottom-1 h-1 rounded-full ${call ? "right-2 bg-loss/60" : "left-2 bg-profit/60"}`}
          style={{ width: `calc(${pct}% - 1rem)` }} />
      )}
      {key.endsWith("_ltp")
        ? <LtpButton chain={chain} row={row} kind={call ? "CE" : "PE"} value={value} />
        : <span className={key.endsWith("_oi_change") && value ? (value < 0 ? "text-loss" : "text-profit") : ""}>{show(key, value)}</span>}
    </TableCell>
  );
}

export default function ChainTable({ chain }) {
  return (
    <div className="overflow-hidden rounded-xl border bg-card">
      <Table className="min-w-[56rem]">
          <TableHeader>
            <TableRow>
              <TableHead colSpan={5} className="text-center text-loss">Calls (CE)</TableHead>
              <TableHead className="sticky left-0 right-0 z-10 bg-muted"><span className="sr-only">Strike</span></TableHead>
              <TableHead colSpan={5} className="text-center text-profit">Puts (PE)</TableHead>
            </TableRow>
            <TableRow>
              {CALLS.map(([key, label]) => <TableHead key={key} className="text-right">{label}</TableHead>)}
              <TableHead className="sticky left-0 right-0 z-10 bg-muted text-center">Strike</TableHead>
              {PUTS.map(([key, label]) => <TableHead key={key} className="text-right">{label}</TableHead>)}
            </TableRow>
          </TableHeader>
          <TableBody>
            {chain.rows.map((row) => (
              <TableRow key={row.strike} className={row.is_atm ? "bg-primary/15 font-semibold hover:bg-primary/20" : ""}
                aria-current={row.is_atm ? "true" : undefined}>
                {CALLS.map((c) => <Cell key={c[0]} chain={chain} row={row} column={c} itm={row.ce_itm} />)}
                <TableCell className={`num sticky left-0 right-0 z-10 bg-muted text-center font-bold
                  ${row.is_atm ? "text-primary" : ""}`}>
                  {formatNumber(row.strike, 0)}{row.is_atm && <span className="ml-1 text-xs font-medium">ATM</span>}
                </TableCell>
                {PUTS.map((c) => <Cell key={c[0]} chain={chain} row={row} column={c} itm={row.pe_itm} />)}
              </TableRow>
            ))}
          </TableBody>
      </Table>
    </div>
  );
}
