"use client";
// Tab "Strategy builder":
//   1. templates as cards (GET /api/options/templates: the existing ones only), gap / wing / lots and the far
//      expiry when the template needs them, "Fill legs from live chain"; "Add leg by rule" (ATM ± N, closest
//      premium, closest delta)
//   2. the legs table (LegsTable), kept in this browser
//   3. the spot (index points), then the results (Results: payoff, cards, Greeks, margin, Save / Backtest / Paper)
// The live chain is the one chosen on the Option chain tab (underlying, expiry in the address).
import { Check, ListPlus, Wand2 } from "lucide-react";
import { useState } from "react";

import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import NumberInput from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatNumber } from "@/lib/format";
import { useApi, useApiMutation } from "@/lib/queries";

import { chainPath } from "./ChainTab";
import LegsTable from "./LegsTable";
import Results from "./Results";
import useBuilder from "./useBuilder";

const RULES = [["atm", "ATM ± N", 0, 1], ["premium", "Premium ≈ Rs", 50, 5], ["delta", "Delta ≈", 0.2, 0.05]];

// One small labelled Buy / Sell or CE / PE switch.
function Choice({ label, value, onChange, options }) {
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <ToggleGroup type="single" variant="outline" size="sm" value={value} onValueChange={(v) => v && onChange(v)}
        aria-label={label}>
        {options.map(([v, text]) => <ToggleGroupItem key={v} value={v}>{text}</ToggleGroupItem>)}
      </ToggleGroup>
    </div>
  );
}

// "Add leg by rule": side, type, the rule and its number, lots.
function RulePopover({ underlying, expiry, disabled }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ side: "BUY", option_type: "CE", rule: "atm", value: 0, lots: 1 });
  const { addLeg } = useBuilder();
  const add = useApiMutation("options/legs/by-rule", { success: (a) => a.text, onSuccess: (a) => addLeg(a.leg) });
  const rule = RULES.find((r) => r[0] === form.rule);
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="outline" disabled={disabled}><ListPlus aria-hidden="true" /> Add leg by rule</Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 space-y-3" align="start">
        <p className="text-sm font-semibold">Add one leg by rule</p>
        <div className="flex flex-wrap gap-3">
          <Choice label="Side" value={form.side} onChange={(v) => set({ side: v })} options={[["BUY", "Buy"], ["SELL", "Sell"]]} />
          <Choice label="Type" value={form.option_type} onChange={(v) => set({ option_type: v })} options={[["CE", "CE"], ["PE", "PE"]]} />
        </div>
        <Choice label="Strike rule" value={form.rule} onChange={(v) => set({ rule: v, value: RULES.find((r) => r[0] === v)[2] })}
          options={RULES.map(([v, text]) => [v, text])} />
        <div className="grid grid-cols-2 gap-3">
          <FormField label={form.rule === "atm" ? "N (strikes)" : form.rule === "premium" ? "Premium" : "Delta"}
            unit={form.rule === "premium" ? "Rs" : undefined} htmlFor="q-value"
            hint={form.rule === "atm" ? "+2 = two above ATM" : undefined}>
            <NumberInput id="q-value" value={form.value} onChange={(v) => set({ value: v })} step={rule[3]} />
          </FormField>
          <FormField label="Lots" htmlFor="q-lots">
            <NumberInput id="q-lots" value={form.lots} onChange={(v) => set({ lots: v })} min={1} max={100} unit="lots" />
          </FormField>
        </div>
        <Button className="w-full" disabled={add.isPending || form.value === "" || !(form.lots >= 1)}
          onClick={() => add.mutate({ underlying, expiry, ...form, value: Number(form.value), lots: Number(form.lots) })}>
          Add leg
        </Button>
      </PopoverContent>
    </Popover>
  );
}

// 1. The template cards, their settings and "Fill legs from live chain".
function Templates({ choices, choose, expiry, expiries, chain }) {
  const list = useApi("options/templates");
  const { setLegs } = useBuilder();
  const [form, setForm] = useState({ gap: 2, wing: 2, lots: 1, far: "" });
  const fill = useApiMutation("options/templates/fill", {
    success: (a) => (a.legs.length ? `${a.name}: ${a.legs.length} legs filled` : "Started empty (Custom)"),
    onSuccess: (a) => setLegs(a.legs, a.template),
  });
  const templates = list.data?.templates || [];
  const chosen = templates.find((t) => t.id === choices.template) || templates[0];
  const needs = chosen?.needs || [];
  const later = expiries.filter((e) => e.date > expiry);
  const far = later.some((e) => e.date === form.far) ? form.far : later[0]?.date || "";
  const set = (patch) => setForm((f) => ({ ...f, ...patch }));

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Wand2 className="size-4" aria-hidden="true" /> 1. Start from a template</CardTitle>
        <CardDescription>
          {chain ? `Using the ${chain.underlying} chain for ${chain.expiry_label} (spot ${formatNumber(chain.spot)}, `
            + `lot ${chain.lot_size}, ATM IV ${formatNumber(chain.summary.atm_iv ?? 0, 1)}%).`
            : "Loading the live chain…"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {list.isError && <ErrorBox error={list.error} onRetry={list.refresh} />}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5" role="radiogroup" aria-label="Template">
          {templates.map((t) => {
            const on = t.id === chosen?.id;
            return (
              <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => choose({ template: t.id })}
                className={`flex items-start justify-between gap-2 rounded-lg border p-3 text-left text-sm transition-colors
                  hover:bg-accent focus-visible:outline-2 ${on ? "border-primary bg-primary/10 font-semibold" : "bg-card"}`}>
                <span>{t.name}</span>
                {on && <Check className="size-4 shrink-0 text-primary" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {needs.includes("gap") && (
            <FormField label="Gap" unit="strikes" htmlFor="b-gap" help={list.data?.gap_help}>
              <NumberInput id="b-gap" value={form.gap} onChange={(v) => set({ gap: v })} min={1} max={15} className="w-24" />
            </FormField>
          )}
          {needs.includes("wing") && (
            <FormField label="Wing" unit="strikes" htmlFor="b-wing" help={list.data?.wing_help}>
              <NumberInput id="b-wing" value={form.wing} onChange={(v) => set({ wing: v })} min={1} max={15} className="w-24" />
            </FormField>
          )}
          <FormField label="Lots" unit="lots" htmlFor="b-lots">
            <NumberInput id="b-lots" value={form.lots} onChange={(v) => set({ lots: v })} min={1} max={100} className="w-24" />
          </FormField>
          {needs.includes("far_expiry") && (
            <SelectField id="b-far" label="Far expiry (bought leg)" value={far} className="w-56"
              options={later.map((e) => ({ value: e.date, label: e.label }))} onChange={(v) => set({ far: v })}
              placeholder="No later expiry" />
          )}
          <Button disabled={!chain || fill.isPending || (needs.includes("far_expiry") && !far)}
            onClick={() => fill.mutate({ template: chosen.id, underlying: choices.underlying, expiry,
              lots: Number(form.lots) || 1, gap: Number(form.gap) || 2, wing: Number(form.wing) || 2,
              ...(needs.includes("far_expiry") ? { far_expiry: far } : {}) })}>
            Fill legs from live chain
          </Button>
          <RulePopover underlying={choices.underlying} expiry={expiry} disabled={!chain} />
        </div>
      </CardContent>
    </Card>
  );
}

export default function BuilderTab({ choices, choose, expiry, expiries }) {
  const chainAnswer = useApi(chainPath(choices.underlying, expiry, choices.width));
  const chain = chainAnswer.data?.expiry === expiry ? chainAnswer.data : null;
  const { legs, template } = useBuilder();
  const templates = useApi("options/templates").data?.templates || [];
  const [spot, setSpot] = useState(null);
  const shownSpot = spot ?? chain?.spot ?? "";
  const templateName = templates.find((t) => t.id === template)?.name || "Custom (start empty)";

  // A blank row for "Add row": ATM call of the chosen expiry, 1 lot.
  const newRow = () => ({ side: "BUY", option_type: "CE", strike: chain?.summary.atm ?? "", expiry, lots: 1,
    lot_size: chain?.lot_size ?? 1, entry_price: "", iv: "" });

  return (
    <div className="space-y-4">
      {chainAnswer.isError && !chain && (
        <ErrorBox error={chainAnswer.error} title="The live chain is not available"
          message={`${chainAnswer.error?.message || ""} Templates and quick-add use its prices; you can still type legs by hand.`} />
      )}
      <Templates choices={choices} choose={choose} expiry={expiry} expiries={expiries} chain={chain} />
      <Card>
        <CardHeader>
          <CardTitle>2. Legs</CardTitle>
          <CardDescription>Change anything: every row is used once it is complete. FUT legs have no strike.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <LegsTable newRow={newRow} />
          <FormField label="Spot (centre of the chart)" unit="index points" htmlFor="b-spot" className="w-full sm:w-80"
            hint={chain ? `Live spot ${formatNumber(chain.spot)}` : undefined}>
            <NumberInput id="b-spot" value={shownSpot} onChange={setSpot} min={1} step={50} />
          </FormField>
        </CardContent>
      </Card>
      {!chain && !chainAnswer.isError && <Loading text="Loading the live chain…" />}
      {legs.length > 0 && (
        <Results underlying={choices.underlying} spot={shownSpot} iv={chain?.summary.atm_iv} legs={legs}
          defaultName={`${choices.underlying} ${templateName}`} template={template} />
      )}
    </div>
  );
}
