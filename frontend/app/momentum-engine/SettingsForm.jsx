"use client";
// The backtest settings as one card with four sections that open and close: Universe and filters, Portfolio,
// Rebalance, Costs and tax. value = StockMomentumSettings as plain values (GET /api/momentum/options);
// onChange(next) gets the whole new object. Every box shows its unit. The Run button sits under the card
// (BacktestTab), so it stays visible at the bottom of the screen while you scroll.
import { ChevronDown } from "lucide-react";
import { useState } from "react";

import DateRangeField, { toText } from "@/components/DateRangeField";
import FormField from "@/components/FormField";
import NumberInput from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import SwitchField from "@/components/SwitchField";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatDate } from "@/lib/format";

const LOOKBACKS = [[21, "1 month"], [63, "3 months"], [126, "6 months"], [252, "12 months"]];
const METHOD_TEXT = { return: "% return", vol_adjusted: "Return ÷ volatility", sharpe: "Sharpe-style" };
const GRID = "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3";

// One section of the card: a title row that opens and closes it, then its boxes in a grid.
function Section({ title, summary, open: startOpen = true, children }) {
  const [open, setOpen] = useState(startOpen);
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg border">
      <CollapsibleTrigger asChild>
        <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left">
          <span className="font-medium">{title}</span>
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">{summary}</span>
          <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className={`${GRID} border-t px-4 py-4`}>{children}</div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export default function SettingsForm({ value, onChange, options }) {
  const v = value;
  const f = v.filters;
  const set = (key, next) => onChange({ ...v, [key]: next });
  const setFilter = (key, next) => onChange({ ...v, filters: { ...f, [key]: next } });
  const setCost = (key, next) => onChange({ ...v, costs: { ...v.costs, [key]: next } });
  const setTax = (key, next) => onChange({ ...v, tax: { ...v.tax, [key]: next } });
  const size = v.universe === "nifty50" ? 50 : 200;
  const universeLabel = (options?.universes || []).find((u) => u.id === v.universe)?.label || v.universe;

  // Tick or untick one lookback; every chosen lookback counts the same (at least one stays ticked).
  const toggleLookback = (days, on) => {
    const chosen = LOOKBACKS.map(([d]) => d).filter((d) => (d === days ? on : f.lookbacks.includes(d)));
    if (!chosen.length) return;
    onChange({ ...v, filters: { ...f, lookbacks: chosen, weights: chosen.map(() => 1) } });
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Settings</CardTitle>
        <CardDescription>Lookbacks and averages are in trading days (63 ≈ 3 months); money in Rs.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Section title="Universe and filters" summary={`${universeLabel} · ${formatDate(v.start)} to ${v.end ? formatDate(v.end) : "the last stored day"}`}>
          <SelectField id="me-universe" label="Stocks to rank" value={v.universe} onChange={(u) => set("universe", u)}
            options={(options?.universes || []).map((u) => ({ value: u.id, label: u.label }))} />
          <div className="space-y-2">
            <DateRangeField id="me-dates" label="Backtest period" value={{ from: v.start, to: v.end || "" }}
              onChange={(r) => onChange({ ...v, start: r.from || v.start, end: r.to || v.end })} />
            <SwitchField id="me-to-last" label="Up to the last stored day" checked={v.end === null}
              onChange={(on) => set("end", on ? null : toText(new Date()))} />
          </div>
          <FormField label="Momentum over" hint="Each ticked period counts the same">
            <div className="flex flex-wrap gap-x-4 gap-y-2 py-2">
              {LOOKBACKS.map(([days, text]) => (
                <label key={days} className="flex items-center gap-2 text-sm">
                  <Checkbox checked={f.lookbacks.includes(days)} onCheckedChange={(on) => toggleLookback(days, Boolean(on))} />
                  {text}
                </label>
              ))}
            </div>
          </FormField>
          <SelectField id="me-method" label="Score" value={f.method} onChange={(m) => setFilter("method", m)}
            options={(options?.methods || ["return"]).map((m) => ({ value: m, label: METHOD_TEXT[m] || m }))} />
          <FormField label="Skip the latest" unit="trading days" htmlFor="me-skip" hint="21 = leave out the last month">
            <NumberInput id="me-skip" value={f.skip_recent} min={0} max={63} unit="days" onChange={(n) => setFilter("skip_recent", n)} />
          </FormField>
          <FormField label="Price above its average of" unit="days" htmlFor="me-ma" hint="0 = off">
            <NumberInput id="me-ma" value={f.ma_days} min={0} max={400} unit="days" onChange={(n) => setFilter("ma_days", n)} />
          </FormField>
          <FormField label="Traded value at least" unit="Rs crore / day" htmlFor="me-value" hint="0 = off">
            <NumberInput id="me-value" value={f.min_traded_value_cr} min={0} step={0.5} unit="Rs Cr" onChange={(n) => setFilter("min_traded_value_cr", n)} />
          </FormField>
          <FormField label="Skip a one-day move above" unit="%" htmlFor="me-move" hint="0 = off">
            <NumberInput id="me-move" value={f.max_one_day_move_pct} min={0} max={100} unit="%" onChange={(n) => setFilter("max_one_day_move_pct", n)} />
          </FormField>
          <SwitchField id="me-index" label="Buy only when Nifty 50 is above its average" checked={f.index_filter}
            onChange={(on) => setFilter("index_filter", on)} hint="Nifty 50 filter: otherwise the money waits in the safe asset" />
          {f.index_filter && (
            <FormField label="Nifty 50 average of" unit="days" htmlFor="me-indexma">
              <NumberInput id="me-indexma" value={f.index_ma_days} min={10} max={400} unit="days" onChange={(n) => setFilter("index_ma_days", n)} />
            </FormField>
          )}
          <SelectField id="me-safe" label="Money not in stocks goes to" value={f.safe_asset} onChange={(a) => setFilter("safe_asset", a)}
            options={[{ value: "LIQUIDBEES", label: "LIQUIDBEES (liquid ETF)" }, { value: "CASH", label: "Cash (earns nothing)" }]} />
          {f.safe_asset === "LIQUIDBEES" && (
            <FormField label="LIQUIDBEES return" unit="% a year" htmlFor="me-yield">
              <NumberInput id="me-yield" value={v.liquid_yield_pct} min={0} max={15} step={0.25} unit="%" onChange={(n) => set("liquid_yield_pct", n)} />
            </FormField>
          )}
        </Section>

        <Section title="Portfolio" summary={`top ${v.top_n}, keep while in top ${v.hold_rank}, ${v.weighting === "equal" ? "equal" : "inverse-volatility"} weights`}>
          <FormField label="Capital" unit="Rs" htmlFor="me-capital">
            <NumberInput id="me-capital" value={v.capital} min={10000} step={10000} unit="Rs" onChange={(n) => set("capital", n)} />
          </FormField>
          <FormField label="Hold the top (N)" unit="stocks" htmlFor="me-topn" hint={`1 to ${Math.min(50, size)}`}>
            <NumberInput id="me-topn" value={v.top_n} min={1} max={Math.min(50, size)} unit="stocks" onChange={(n) => set("top_n", n)} />
          </FormField>
          <FormField label="Keep while in the top (M)" unit="rank" htmlFor="me-holdrank"
            hint={`Buffer: ${v.top_n} to ${size}; M = N means no buffer`}>
            <NumberInput id="me-holdrank" value={v.hold_rank} min={v.top_n} max={size} unit="rank" onChange={(n) => set("hold_rank", n)} />
          </FormField>
          <SelectField id="me-weighting" label="Weights" value={v.weighting} onChange={(w) => set("weighting", w)}
            options={[{ value: "equal", label: "Equal" }, { value: "inverse_vol", label: "Inverse volatility (calmer stocks get more)" }]} />
          {v.weighting === "inverse_vol" && (
            <FormField label="Volatility over" unit="trading days" htmlFor="me-voldays">
              <NumberInput id="me-voldays" value={v.vol_days} min={5} max={252} unit="days" onChange={(n) => set("vol_days", n)} />
            </FormField>
          )}
        </Section>

        <Section title="Rebalance" summary={`${v.rebalance}, re-size when off by ${v.drift_band_pct}%`}>
          <SelectField id="me-rebalance" label="Rebalance" value={v.rebalance} onChange={(r) => set("rebalance", r)}
            hint="At the last close of the month / week; trades at the next close"
            options={[{ value: "monthly", label: "Monthly" }, { value: "weekly", label: "Weekly" }]} />
          <FormField label="Re-size a kept stock when off by" unit="% of its weight" htmlFor="me-band" hint="0 = always re-size">
            <NumberInput id="me-band" value={v.drift_band_pct} min={0} max={100} unit="%" onChange={(n) => set("drift_band_pct", n)} />
          </FormField>
        </Section>

        <Section title="Costs and tax (equity delivery)" open={false}
          summary={`slippage ${v.costs.slippage_value}% · tax ${v.tax.enabled ? "on" : "off"}`}>
          <FormField label="Slippage" unit="% of price" htmlFor="me-slip">
            <NumberInput id="me-slip" value={v.costs.slippage_value} min={0} max={2} step={0.01} unit="%" onChange={(n) => setCost("slippage_value", n)} />
          </FormField>
          <FormField label="DP charge" unit="Rs per sell order" htmlFor="me-dp">
            <NumberInput id="me-dp" value={v.costs.dp_charge} min={0} step={0.5} unit="Rs" onChange={(n) => setCost("dp_charge", n)} />
          </FormField>
          <SwitchField id="me-charges" label="Statutory charges" checked={v.costs.include_taxes}
            onChange={(on) => setCost("include_taxes", on)} hint="STT, exchange, SEBI, stamp and GST" />
          <SwitchField id="me-tax" label="Capital gains tax at each rebalance" checked={v.tax.enabled}
            onChange={(on) => setTax("enabled", on)} hint="Short-term 20 %, long-term 12.5 % above Rs 1.25 lakh, + 4 % cess" />
          {v.tax.enabled && (
            <FormField label="Your income tax slab" unit="%" htmlFor="me-slab" hint="Used for LIQUIDBEES gains">
              <NumberInput id="me-slab" value={v.tax.slab_pct} min={0} max={45} unit="%" onChange={(n) => setTax("slab_pct", n)} />
            </FormField>
          )}
        </Section>
      </CardContent>
    </Card>
  );
}
