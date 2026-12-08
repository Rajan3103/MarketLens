"use client";
// Card "3. Strategy settings": entry at a time or on a range breakout (range times, range of the index or each leg,
// break of the high / low / either), "After any leg's SL, move the other legs' SL to cost", the overall M2M stop
// loss, target, lock and trailing (Rs, 0 = off), capital, lot size and the trading costs (CostFields).
import CostFields from "@/components/CostFields";
import FormField from "@/components/FormField";
import NumberInput from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import SwitchField from "@/components/SwitchField";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

import { Choice, TimeField } from "./TimingCard";

const M2M = [["m2m_sl", "M2M stop loss"], ["m2m_target", "M2M target"], ["m2m_lock_at", "Lock when profit reaches"],
  ["m2m_lock_to", "…keep at least"], ["m2m_trail_x", "Trail: every Rs X more"], ["m2m_trail_y", "raise the stop by Y"]];

export default function SettingsCard({ form, patch, options }) {
  const breakout = form.entry_mode === "breakout";
  return (
    <Card>
      <CardHeader><CardTitle>3. Strategy settings</CardTitle></CardHeader>
      <CardContent className="space-y-5">
        <div className="space-y-4">
          <Choice id="bt-mode" label="Entry" value={form.entry_mode} onChange={(v) => patch({ entry_mode: v })}
            options={[["time", "At the entry time"], ["breakout", "Range breakout"]]} />
          {breakout && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TimeField id="bt-rs" label="Range from" value={form.range_start} onChange={(v) => patch({ range_start: v })} />
                <TimeField id="bt-re" label="Range to" value={form.range_end} onChange={(v) => patch({ range_end: v })} />
                <SelectField id="bt-source" label="Range of" value={form.range_source} onChange={(v) => patch({ range_source: v })}
                  options={[{ value: "underlying", label: "the index (all legs)" }, { value: "leg", label: "each leg's price" }]} />
                <SelectField id="bt-side" label="Enter on a break of" value={form.breakout_side}
                  onChange={(v) => patch({ breakout_side: v })} options={["high", "low", "either"]} />
              </div>
              <p className="text-xs text-muted-foreground">{options.breakout_help}</p>
            </>
          )}
          <SwitchField id="bt-cost" label="After any leg's SL, move the other legs' SL to cost"
            checked={form.move_sl_to_cost} onChange={(v) => patch({ move_sl_to_cost: v })} />
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium">Overall M2M (whole strategy, before costs) · 0 = off</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {M2M.map(([key, label]) => (
              <FormField key={key} label={label} htmlFor={`bt-${key}`}>
                <NumberInput id={`bt-${key}`} value={form[key]} onChange={(v) => patch({ [key]: v })} min={0} step={500}
                  unit="Rs" />
              </FormField>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <FormField label="Capital" htmlFor="bt-capital" hint="For return %, CAGR and drawdown %">
            <NumberInput id="bt-capital" value={form.capital} onChange={(v) => patch({ capital: v })} min={10000}
              step={50000} unit="Rs" />
          </FormField>
          <FormField label="Lot size" htmlFor="bt-lot" hint={`0 = today's ${form.underlying} lot`}>
            <NumberInput id="bt-lot" value={form.lot_size} onChange={(v) => patch({ lot_size: v })} min={0} max={10000}
              unit="units" />
          </FormField>
        </div>
        <CostFields value={form.costs || {}} onChange={(costs) => patch({ costs })} />
      </CardContent>
    </Card>
  );
}
