"use client";
// Card "2. Legs": the strategy type (Short straddle / Short strangle / Premium based / Custom legs) as a toggle
// group, its own boxes (strangle: CE and PE strikes from ATM; premium: CE and PE premium), then one card per leg:
// Buy / Sell, CE / PE, lots, strike rule (ATM ± N, closest premium, closest delta) and its number, the unit of the
// exits, SL, target, trailing (X, Y), lock (at, to), what to do after an SL and how many times; Duplicate, Remove
// and Add leg. With a quick type the type sets side and strike, so those are shown as text.
// Data: POST /api/backtest/quick (the legs for a new strategy type).
import { Copy, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import FormField from "@/components/FormField";
import NumberInput from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { apiPost } from "@/lib/api";
import { formatNumber } from "@/lib/format";

import { Choice } from "./TimingCard";

const UNIT_SHORT = { pct: "%", points: "pts", rs: "Rs" };
const EXITS = [["sl", "SL"], ["target", "Target"], ["trail_x", "Trail every X"], ["trail_y", "move SL by Y"],
  ["lock_at", "Lock at"], ["lock_to", "lock profit"]];

// The strike a quick type gives a leg, as text ("ATM", "ATM+2", "premium ≈ Rs 100").
function quickStrike(form, type) {
  const ce = type === "CE";
  if (form.quick_kind === "straddle") return "ATM";
  if (form.quick_kind === "strangle") return ce ? `ATM+${form.ce_offset}` : `ATM-${form.pe_offset}`;
  return `premium ≈ Rs ${formatNumber(ce ? form.ce_premium : form.pe_premium, 2)}`;
}

// One leg's card.
function LegCard({ leg, n, form, options, legs }) {
  const quick = form.quick_kind !== "custom";
  const set = (fields) => legs.updateLeg(leg.uid, fields);
  const rule = options.strike_rules.find((r) => r.id === leg.strike_rule) || options.strike_rules[0];
  const unit = UNIT_SHORT[leg.unit] || "";
  const id = (what) => `leg-${leg.uid}-${what}`;
  return (
    <div className="space-y-3 rounded-xl border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold">Leg {n}</span>
        {quick && <span className="text-sm text-muted-foreground">SELL {leg.option_type} · strike {quickStrike(form, leg.option_type)}</span>}
        <span className="flex-1" />
        {!quick && (
          <>
            <Button variant="ghost" size="sm" onClick={() => legs.duplicateLeg(leg.uid)} aria-label={`Duplicate leg ${n}`}>
              <Copy aria-hidden="true" /> Duplicate
            </Button>
            <Button variant="ghost" size="sm" onClick={() => legs.removeLeg(leg.uid)} aria-label={`Remove leg ${n}`}>
              <Trash2 className="text-loss" aria-hidden="true" /> Remove
            </Button>
          </>
        )}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {!quick && (
          <>
            <FormField label="Side" htmlFor={id("side")}>
              <ToggleGroup id={id("side")} type="single" variant="outline" size="sm" value={leg.side} aria-label={`Leg ${n} side`}
                onValueChange={(v) => v && set({ side: v })}>
                <ToggleGroupItem value="BUY" className="data-[state=on]:text-profit">Buy</ToggleGroupItem>
                <ToggleGroupItem value="SELL" className="data-[state=on]:text-loss">Sell</ToggleGroupItem>
              </ToggleGroup>
            </FormField>
            <FormField label="Type" htmlFor={id("type")}>
              <ToggleGroup id={id("type")} type="single" variant="outline" size="sm" value={leg.option_type}
                aria-label={`Leg ${n} type`} onValueChange={(v) => v && set({ option_type: v })}>
                <ToggleGroupItem value="CE">CE</ToggleGroupItem>
                <ToggleGroupItem value="PE">PE</ToggleGroupItem>
              </ToggleGroup>
            </FormField>
          </>
        )}
        <FormField label="Lots" htmlFor={id("lots")}>
          <NumberInput id={id("lots")} value={leg.lots} onChange={(v) => set({ lots: v })} min={1} max={500} unit="lots" />
        </FormField>
        {!quick && (
          <>
            <SelectField id={id("rule")} label="Strike" value={leg.strike_rule}
              options={options.strike_rules.map((r) => ({ value: r.id, label: r.label }))}
              onChange={(v) => set({ strike_rule: v, value: options.strike_rules.find((r) => r.id === v).default })} />
            <FormField label={rule.value_label} htmlFor={id("value")}
              hint={rule.id === "ATM" ? "+2 = two strikes above ATM" : undefined}>
              <NumberInput id={id("value")} value={leg.value} onChange={(v) => set({ value: v })} step={rule.step}
                unit={rule.unit || undefined} />
            </FormField>
          </>
        )}
        <SelectField id={id("unit")} label="Exit unit" value={leg.unit}
          options={options.units.map((u) => ({ value: u.id, label: u.label }))} onChange={(v) => set({ unit: v })} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {EXITS.map(([key, label]) => (
          <FormField key={key} label={label} htmlFor={id(key)}>
            <NumberInput id={id(key)} value={leg[key]} onChange={(v) => set({ [key]: v })} min={0} step={1} unit={unit} />
          </FormField>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr]">
        <SelectField id={id("reentry")} label="After SL" value={leg.reentry}
          options={options.reentry.map((r) => ({ value: r.id, label: r.label }))}
          onChange={(v) => set({ reentry: v, ...(v !== "none" && !leg.max_reentries ? { max_reentries: 1 } : {}) })} />
        <FormField label="Max re-entries" htmlFor={id("max")}>
          <NumberInput id={id("max")} value={leg.max_reentries} onChange={(v) => set({ max_reentries: v })} min={0} max={20}
            unit="times" disabled={leg.reentry === "none"} />
        </FormField>
      </div>
    </div>
  );
}

export default function LegsCard({ form, patch, options, legs }) {
  const kind = options.quick_kinds.find((k) => k.id === form.quick_kind) || options.quick_kinds.at(-1);
  const offsets = options.strangle_offsets;

  // A new strategy type: the API gives the legs it uses (one SELL CE + one SELL PE, or the legs as they are).
  const chooseKind = async (next) => {
    try {
      const answer = await apiPost("backtest/quick", { kind: next, legs: form.legs });
      patch({ quick_kind: next, legs: answer.legs });
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>2. Legs</CardTitle>
        <CardDescription>{options.leg_help}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Choice id="bt-kind" label="Strategy type" value={form.quick_kind} onChange={chooseKind}
          options={options.quick_kinds.map((k) => [k.id, k.label])} />
        <div className="space-y-3 rounded-lg bg-muted p-3">
          {form.quick_kind === "strangle" && (
            <div className="grid grid-cols-2 gap-3">
              <SelectField id="bt-ce-off" label="CE strike" value={String(form.ce_offset)}
                options={offsets.map((n) => ({ value: String(n), label: `ATM+${n}` }))}
                onChange={(v) => patch({ ce_offset: Number(v) })} />
              <SelectField id="bt-pe-off" label="PE strike" value={String(form.pe_offset)}
                options={offsets.map((n) => ({ value: String(n), label: `ATM-${n}` }))}
                onChange={(v) => patch({ pe_offset: Number(v) })} />
            </div>
          )}
          {form.quick_kind === "premium" && (
            <div className="grid grid-cols-2 gap-3">
              <FormField label="CE premium" htmlFor="bt-ce-prem">
                <NumberInput id="bt-ce-prem" value={form.ce_premium} onChange={(v) => patch({ ce_premium: v })} min={0.05}
                  step={5} unit="Rs" />
              </FormField>
              <FormField label="PE premium" htmlFor="bt-pe-prem">
                <NumberInput id="bt-pe-prem" value={form.pe_premium} onChange={(v) => patch({ pe_premium: v })} min={0.05}
                  step={5} unit="Rs" />
              </FormField>
            </div>
          )}
          <p className="text-xs text-muted-foreground">{kind.text}</p>
        </div>
        {form.legs.map((leg, i) => (
          <LegCard key={leg.uid} leg={leg} n={i + 1} form={form} options={options} legs={legs} />
        ))}
        {!form.legs.length && <p className="text-sm text-muted-foreground">No legs yet: add one.</p>}
        {form.quick_kind === "custom" && (
          <Button variant="outline" onClick={() => legs.addLeg(options.new_leg)}><Plus aria-hidden="true" /> Add leg</Button>
        )}
      </CardContent>
    </Card>
  );
}
