"use client";
// The builder's legs as an editable table: Buy / Sell, CE / PE / FUT, strike, expiry, lots, lot size, entry price,
// IV % and a delete icon per row, then "Add row" and "Clear all legs". Every change is saved in this browser at
// once (useBuilder). Rows that are not complete are reported by the API under the table, not used.
import { Plus, Trash2 } from "lucide-react";

import NumberInput from "@/components/NumberInput";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

import useBuilder from "./useBuilder";

const HEADS = ["Side", "Type", "Strike", "Expiry", "Lots", "Lot size", "Entry (Rs)", "IV %", ""];

// One editable row.
function LegRow({ leg, index, updateLeg, removeLeg }) {
  const set = (patch) => updateLeg(leg.id, patch);
  const label = (what) => `Leg ${index + 1} ${what}`;
  const future = leg.option_type === "FUT";
  return (
    <TableRow>
      <TableCell>
        <ToggleGroup type="single" variant="outline" size="sm" value={leg.side} aria-label={label("side")}
          onValueChange={(v) => v && set({ side: v })}>
          <ToggleGroupItem value="BUY" className="data-[state=on]:text-profit">Buy</ToggleGroupItem>
          <ToggleGroupItem value="SELL" className="data-[state=on]:text-loss">Sell</ToggleGroupItem>
        </ToggleGroup>
      </TableCell>
      <TableCell>
        <Select value={leg.option_type || undefined} onValueChange={(v) => set({ option_type: v, ...(v === "FUT" ? { strike: "" } : {}) })}>
          <SelectTrigger size="sm" className="w-20" aria-label={label("type")}><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            {["CE", "PE", "FUT"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
      </TableCell>
      <TableCell>
        <NumberInput value={leg.strike ?? ""} onChange={(v) => set({ strike: v })} min={0} step={50} className="w-24"
          disabled={future} placeholder={future ? "—" : "strike"} aria-label={label("strike")} />
      </TableCell>
      <TableCell>
        <Input type="date" value={leg.expiry || ""} onChange={(e) => set({ expiry: e.target.value })} className="w-36"
          aria-label={label("expiry")} />
      </TableCell>
      <TableCell>
        <NumberInput value={leg.lots ?? ""} onChange={(v) => set({ lots: v })} min={1} max={100} className="w-16"
          aria-label={label("lots")} />
      </TableCell>
      <TableCell>
        <NumberInput value={leg.lot_size ?? ""} onChange={(v) => set({ lot_size: v })} min={1} className="w-16"
          aria-label={label("lot size")} />
      </TableCell>
      <TableCell>
        <NumberInput value={leg.entry_price ?? ""} onChange={(v) => set({ entry_price: v })} min={0} step={0.05}
          className="w-24" aria-label={label("entry price in Rs")} />
      </TableCell>
      <TableCell>
        <NumberInput value={leg.iv ?? ""} onChange={(v) => set({ iv: v })} min={0} step={0.1} className="w-20"
          placeholder="—" aria-label={label("IV %, used for the today line and Greeks")} />
      </TableCell>
      <TableCell>
        <Button variant="ghost" size="icon-sm" onClick={() => removeLeg(leg.id)} aria-label={`Delete leg ${index + 1}`}>
          <Trash2 className="text-loss" aria-hidden="true" />
        </Button>
      </TableCell>
    </TableRow>
  );
}

export default function LegsTable({ newRow }) {
  const { legs, addLeg, updateLeg, removeLeg, clear } = useBuilder();
  return (
    <div className="space-y-2">
      <div className="overflow-hidden rounded-xl border">
        <Table className="min-w-[50rem] [&_td]:px-1.5 [&_th]:px-1.5">
          <TableHeader>
            <TableRow>{HEADS.map((h, i) => <TableHead key={h || i}>{h || <span className="sr-only">Delete</span>}</TableHead>)}</TableRow>
          </TableHeader>
          <TableBody>
            {legs.map((leg, i) => <LegRow key={leg.id} leg={leg} index={i} updateLeg={updateLeg} removeLeg={removeLeg} />)}
            {!legs.length && (
              <TableRow>
                <TableCell colSpan={HEADS.length} className="py-6 text-center text-muted-foreground">
                  No legs yet: pick a template, click an LTP in the chain, add a leg by rule, or add a row.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => addLeg(newRow())}><Plus aria-hidden="true" /> Add row</Button>
        {legs.length > 0 && (
          <Button variant="ghost" size="sm" onClick={clear}><Trash2 aria-hidden="true" /> Clear all legs</Button>
        )}
      </div>
    </div>
  );
}
