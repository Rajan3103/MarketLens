"use client";
// The settings, in one card:
//   1. ETFs: a searchable table with a tick box per ETF (Select all / Select none, how many are ticked), its tax
//      group and first price day; the "N price errors repaired" note opens to the list.
//   2. Strategy: top K, rebalance, score, skip, lookbacks (tick several) with a relative weight each, absolute
//      momentum filter, where empty slots go, drift band, LIQUIDBEES return, N-day average, dates and capital.
//   Costs and capital gains tax: opens and closes; the capital gains switch turns the six tax boxes on or off.
// value = EtfBacktestSettings as plain values (GET /api/etf/options "defaults"); onChange(next) gets the whole object.
import { ChevronDown, Wrench } from "lucide-react";
import { useState } from "react";

import DataTable from "@/components/DataTable";
import DateRangeField from "@/components/DateRangeField";
import FormField from "@/components/FormField";
import NumberInput from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import SwitchField from "@/components/SwitchField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Slider } from "@/components/ui/slider";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

const GRID = "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4";
const FIX_COLUMNS = [
  { key: "symbol", label: "ETF" }, { key: "date", label: "Date", kind: "date" },
  { key: "factor", label: "Scaled by", kind: "number" },
];

// A title row that opens and closes the part under it.
function Opener({ title, icon: Icon, open, onOpenChange, children }) {
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} className="rounded-lg border">
      <CollapsibleTrigger asChild>
        <button type="button" className="flex w-full items-center gap-2 px-4 py-3 text-left">
          {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
          <span className="flex-1 font-medium">{title}</span>
          <ChevronDown className={`size-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent><div className="space-y-3 border-t px-4 py-4">{children}</div></CollapsibleContent>
    </Collapsible>
  );
}

// A row of buttons where one is chosen (e.g. Monthly / Weekly).
function Choice({ id, label, value, onChange, items, disabled, help }) {
  return (
    <FormField label={label} help={help} htmlFor={id}>
      <ToggleGroup id={id} type="single" variant="outline" value={value} aria-label={label} disabled={disabled}
        onValueChange={(v) => v && onChange(v)} className="flex-wrap">
        {items.map(([v, text]) => <ToggleGroupItem key={v} value={v}>{text}</ToggleGroupItem>)}
      </ToggleGroup>
    </FormField>
  );
}

// 1. ETFs: the table of tick boxes.
function EtfPicker({ v, onChange, options }) {
  const [fixesOpen, setFixesOpen] = useState(false);
  const liquid = options.liquid;
  const picked = new Set(v.symbols);
  const all = options.etfs.map((e) => e.symbol);
  const count = all.filter((s) => s !== liquid && picked.has(s)).length;
  const setPicked = (list) => onChange({ ...v, symbols: [...new Set([...list, liquid])] });
  const toggle = (symbol, on) => setPicked(on ? [...picked, symbol] : [...picked].filter((s) => s !== symbol));
  const columns = [
    { key: "use", label: "Use", render: (r) => (
      <Checkbox checked={r.symbol === liquid || picked.has(r.symbol)} disabled={r.symbol === liquid}
        aria-label={`Use ${r.symbol}`} onCheckedChange={(on) => toggle(r.symbol, Boolean(on))} />) },
    { key: "symbol", label: "ETF", render: (r) => <span className="font-medium">{r.symbol}</span> },
    { key: "name", label: "Name" }, { key: "category", label: "Category" },
    { key: "tax_group", label: "Tax group" }, { key: "prices_from", label: "Prices from", kind: "date" },
  ];
  return (
    <section className="space-y-3" aria-labelledby="etf-pick-title">
      <h3 id="etf-pick-title" className="font-semibold">1. ETFs</h3>
      <DataTable columns={columns} rows={options.etfs} rowKey={(r) => r.symbol} pageSize={25} maxHeight="24rem"
        downloadName="etf-list" highlightRow={(r) => picked.has(r.symbol) && r.symbol !== liquid}
        toolbar={(
          <div className="flex flex-wrap items-center gap-2">
            <span className="num text-sm text-muted-foreground">{count} of {all.filter((s) => s !== liquid).length} ticked</span>
            <Button size="sm" variant="outline" onClick={() => setPicked(all)}>Select all</Button>
            <Button size="sm" variant="outline" onClick={() => setPicked([])}>Select none</Button>
          </div>
        )} />
      <p className="text-xs text-muted-foreground">{options.texts.later_listing}</p>
      {options.fixes.length > 0 && (
        <Opener title={`${options.fixes.length} price errors in the downloaded data were repaired`} icon={Wrench}
          open={fixesOpen} onOpenChange={setFixesOpen}>
          <p className="text-sm text-muted-foreground">{options.texts.repairs}</p>
          <DataTable columns={FIX_COLUMNS} rows={options.fixes} searchable={false} pageSize={10}
            rowKey={(r, i) => `${r.symbol}-${r.date}-${i}`} downloadName="repaired-prices" />
        </Opener>
      )}
    </section>
  );
}

// 2. Strategy.
function StrategyPart({ v, onChange, options }) {
  const set = (key, next) => onChange({ ...v, [key]: next });
  const weightOf = Object.fromEntries(v.lookbacks.map((d, i) => [d, v.weights[i] ?? 1]));
  // Tick or untick one lookback (kept sorted, each with its weight; at least one stays ticked).
  const toggleLookback = (days, on) => {
    const chosen = options.lookbacks.map((l) => l.days).filter((d) => (d === days ? on : v.lookbacks.includes(d)));
    if (!chosen.length) return;
    onChange({ ...v, lookbacks: chosen, weights: chosen.map((d) => weightOf[d] ?? 1) });
  };
  const setWeight = (days, w) => onChange({ ...v, weights: v.lookbacks.map((d) => (d === days ? w : weightOf[d])) });
  const liquidOn = v.safe_asset === options.liquid;
  const label = Object.fromEntries(options.lookbacks.map((l) => [l.days, l.label]));
  return (
    <section className="space-y-4" aria-labelledby="etf-strategy-title">
      <h3 id="etf-strategy-title" className="font-semibold">2. Strategy</h3>
      <div className={GRID}>
        <FormField label={`Hold the top K: ${v.top_k}`} unit="ETFs" htmlFor="etf-k">
          <Slider id="etf-k" min={1} max={5} step={1} value={[v.top_k]} onValueChange={([k]) => set("top_k", k)}
            className="py-3" aria-label="Hold the top K ETFs" />
        </FormField>
        <Choice id="etf-reb" label="Rebalance" value={v.rebalance} onChange={(r) => set("rebalance", r)}
          items={options.rebalance.map((r) => [r, r[0].toUpperCase() + r.slice(1)])}
          help="Ranked at the close of the last trading day of the month / week; traded at the next close." />
        <SelectField id="etf-method" label="Score" value={v.method} onChange={(m) => set("method", m)}
          options={options.methods} help="Plain return; return divided by volatility; or Sharpe-style average / volatility" />
        <FormField label="Skip the latest" unit="trading days" htmlFor="etf-skip" hint="21 = one month"
          help="Leave out the most recent N trading days from every lookback">
          <NumberInput id="etf-skip" value={v.skip_recent} min={0} max={63} unit="days" onChange={(n) => set("skip_recent", n)} />
        </FormField>
      </div>

      <FormField label="Lookbacks" hint="Tick one or more; each has a relative weight (1 and 1 = equal)">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-x-4 gap-y-2 py-1">
            {options.lookbacks.map((l) => (
              <label key={l.days} className="flex items-center gap-2 text-sm">
                <Checkbox checked={v.lookbacks.includes(l.days)} onCheckedChange={(on) => toggleLookback(l.days, Boolean(on))} />
                {l.label}
              </label>
            ))}
          </div>
          <div className={GRID}>
            {v.lookbacks.map((d) => (
              <FormField key={d} label={`Weight of ${label[d] || `${d} days`}`} unit="relative" htmlFor={`etf-w-${d}`}>
                <NumberInput id={`etf-w-${d}`} value={weightOf[d]} min={0} max={10} step={0.5} onChange={(w) => setWeight(d, w)} />
              </FormField>
            ))}
          </div>
        </div>
      </FormField>

      <div className={GRID}>
        <SwitchField id="etf-abs" label="Absolute momentum filter" checked={v.abs_filter} onChange={(on) => set("abs_filter", on)}
          hint="Buy an ETF only if it has itself gone up over the lookbacks; otherwise its slot goes to LIQUIDBEES / cash" />
        <FormField label="… by more than" unit="%" htmlFor="etf-abs-thr">
          <NumberInput id="etf-abs-thr" value={v.abs_threshold_pct} min={-50} max={100} step={0.5} unit="%"
            disabled={!v.abs_filter} onChange={(n) => set("abs_threshold_pct", n)} />
        </FormField>
        <Choice id="etf-safe" label="Empty slots go to" value={v.safe_asset} onChange={(a) => set("safe_asset", a)}
          items={[[options.liquid, "LIQUIDBEES"], ["CASH", "Cash (0%)"]]} />
        <FormField label="Drift band" unit="%" htmlFor="etf-band"
          help="An ETF kept from last time is re-weighted only when it is this % away from its target weight (fewer small trades, lower costs)">
          <NumberInput id="etf-band" value={v.drift_band_pct} min={0} max={50} unit="%" onChange={(n) => set("drift_band_pct", n)} />
        </FormField>
      </div>

      <div className={GRID}>
        <Choice id="etf-lq" label="LIQUIDBEES return" value={v.liquid_source} onChange={(s) => set("liquid_source", s)}
          disabled={!liquidOn} items={[["yield", "Fixed yearly yield"], ["prices", "Stored prices"]]} />
        <FormField label="Yield" unit="% a year" htmlFor="etf-yield">
          <NumberInput id="etf-yield" value={v.liquid_yield_pct} min={0} max={15} step={0.25} unit="%"
            disabled={!liquidOn || v.liquid_source !== "yield"} onChange={(n) => set("liquid_yield_pct", n)} />
        </FormField>
        <p className="text-xs text-muted-foreground sm:col-span-2 xl:col-span-1 xl:self-center">{options.texts.liquid}</p>
        <FormField label="Also above its N-day average" unit="days" htmlFor="etf-ma" hint="0 = off">
          <NumberInput id="etf-ma" value={v.ma_days} min={0} max={400} step={50} unit="days" onChange={(n) => set("ma_days", n)} />
        </FormField>
      </div>

      <div className={GRID}>
        <DateRangeField id="etf-dates" label="Start and end date" value={{ from: v.start, to: v.end || options.last_day }}
          min={options.first_day} max={options.last_day}
          onChange={(r) => onChange({ ...v, start: r.from || v.start, end: r.to || v.end })} className="sm:col-span-2" />
        <FormField label="Capital" unit="Rs" htmlFor="etf-cap">
          <NumberInput id="etf-cap" value={v.capital} min={10000} step={100000} unit="Rs" onChange={(n) => set("capital", n)} />
        </FormField>
      </div>
    </section>
  );
}

// Costs and capital gains tax (taken out at every rebalance).
function CostsPart({ v, onChange, options }) {
  const [open, setOpen] = useState(false);
  const setCost = (key, n) => onChange({ ...v, costs: { ...v.costs, [key]: n } });
  const setTax = (key, n) => onChange({ ...v, tax: { ...v.tax, [key]: n } });
  const off = !v.tax.enabled;
  const taxBox = (key, label, unit, step, max, help) => (
    <FormField key={key} label={label} unit={unit} htmlFor={`etf-${key}`} help={help}>
      <NumberInput id={`etf-${key}`} value={v.tax[key]} min={0} max={max} step={step} disabled={off}
        unit={unit === "Rs / year" ? "Rs" : "%"} onChange={(n) => setTax(key, n)} />
    </FormField>
  );
  return (
    <Opener title="Costs and capital gains tax (taken out at every rebalance)" open={open} onOpenChange={setOpen}>
      <div className={GRID}>
        <FormField label="Brokerage per order" unit="Rs" htmlFor="etf-brok" help="Delivery orders: Rs 0 at Dhan">
          <NumberInput id="etf-brok" value={v.costs.delivery_brokerage} min={0} max={100} unit="Rs" onChange={(n) => setCost("delivery_brokerage", n)} />
        </FormField>
        <SwitchField id="etf-taxes" label="STT, exchange, SEBI, stamp duty, GST" checked={v.costs.include_taxes}
          onChange={(on) => setCost("include_taxes", on)}
          hint="STT on ETFs: 0.001% on SELL for equity ETFs, none for gold / silver / international / liquid ETFs" />
        <FormField label="Slippage" unit="% of price" htmlFor="etf-slip"
          help="Buying a little above and selling a little below the close (spread and ETF premium / discount)">
          <NumberInput id="etf-slip" value={v.costs.slippage_value} min={0} max={2} step={0.01} unit="%" onChange={(n) => setCost("slippage_value", n)} />
        </FormField>
        <FormField label="DP charge per sell" unit="Rs + GST" htmlFor="etf-dp">
          <NumberInput id="etf-dp" value={v.costs.dp_charge} min={0} max={100} step={0.5} unit="Rs" onChange={(n) => setCost("dp_charge", n)} />
        </FormField>
      </div>
      <SwitchField id="etf-cg" label="Capital gains tax" checked={v.tax.enabled} onChange={(on) => setTax("enabled", on)} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {taxBox("equity_stcg_pct", "Equity short-term", "%", 0.5, 50)}
        {taxBox("equity_ltcg_pct", "Equity long-term", "%", 0.5, 50)}
        {taxBox("ltcg_exemption", "Equity LTCG free", "Rs / year", 5000, 1e7)}
        {taxBox("other_ltcg_pct", "Gold / intl long-term", "%", 0.5, 50)}
        {taxBox("slab_pct", "Your slab", "%", 1, 50, "Short-term gold / silver / international gains and all LIQUIDBEES gains")}
        {taxBox("cess_pct", "Cess", "%", 1, 10)}
      </div>
      <p className="text-xs text-muted-foreground">{options.texts.tax_rules}</p>
    </Opener>
  );
}

export default function SettingsCard({ value, onChange, options, onReset }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Settings</CardTitle>
        <CardDescription>Lookbacks in trading days, returns and CAGR in % a year, values in Rs; signals at a month&apos;s
          (week&apos;s) last close, trades at the next day&apos;s close.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <EtfPicker v={value} onChange={onChange} options={options} />
        <StrategyPart v={value} onChange={onChange} options={options} />
        <CostsPart v={value} onChange={onChange} options={options} />
        <Button variant="ghost" size="sm" onClick={onReset}>Reset all settings</Button>
      </CardContent>
    </Card>
  );
}
