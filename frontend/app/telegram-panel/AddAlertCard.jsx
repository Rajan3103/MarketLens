"use client";
// The "Add a price alert" form: symbol, alert type (price, % change, indicator rule, OI / PCR), condition, value with
// its unit, and a note. Symbol, type and condition live in the address (?symbol=, ?type=, ?when=).
// The choices come from GET /api/telegram/alerts/options; Add: POST /api/telegram/alerts (which checks everything).
import { BellPlus } from "lucide-react";
import { useState } from "react";

import FormField from "@/components/FormField";
import NumberInput, { numberProblem } from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import TickerSearch from "@/components/TickerSearch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useApiMutation } from "@/lib/queries";
import useUrlChoices from "@/lib/useUrlChoices";

const DEFAULTS = { symbol: "NIFTY", type: "price", when: "ABOVE" };
const EMPTY_FORM = { target: "", side: "total", note: "", kind: "rsi", length: 14, op: "<", value: 30 };
const LENGTH = { min: 1, max: 400 };

// The fields of an indicator rule: indicator, length, operator, value in the indicator's unit.
function RuleFields({ options, indicator, form, patch }) {
  return (
    <>
      <SelectField id="pa-kind" label="Indicator" value={form.kind} options={options.indicators} onChange={(v) => patch({ kind: v })} />
      {indicator.has_length && (
        <FormField label="Length" unit="days" htmlFor="pa-length" error={numberProblem(form.length, LENGTH)}>
          <NumberInput id="pa-length" value={form.length} {...LENGTH} onChange={(v) => patch({ length: v })} />
        </FormField>
      )}
      <SelectField id="pa-op" label="Condition" value={form.op} options={options.operators} onChange={(v) => patch({ op: v })} />
      <FormField label="Value" unit={indicator.unit} htmlFor="pa-value" error={numberProblem(form.value)}>
        <NumberInput id="pa-value" value={form.value} step="any" onChange={(v) => patch({ value: v })} />
      </FormField>
    </>
  );
}

// The fields of every other alert: condition, which open interest (OI only), and the level.
function LevelFields({ options, type, condition, form, patch, choose, min, problem }) {
  return (
    <>
      <SelectField id="pa-when" label="Condition" value={condition.value} options={type.conditions}
        onChange={(v) => { choose({ when: v }); if (condition.unit !== type.conditions.find((c) => c.value === v).unit) patch({ target: "" }); }} />
      {condition.value.startsWith("OI") && (
        <SelectField id="pa-side" label="Open interest of" value={form.side} options={options.sides} onChange={(v) => patch({ side: v })} />
      )}
      <FormField label="Value" unit={condition.unit} htmlFor="pa-target" error={form.target === "" ? "" : problem}
        hint={type.value === "change" ? "From yesterday's close; a fall is negative, e.g. -2." : ""}>
        <NumberInput id="pa-target" value={form.target} min={min} step="any" onChange={(v) => patch({ target: v })} />
      </FormField>
    </>
  );
}

export default function AddAlertCard({ options }) {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const [form, setForm] = useState(EMPTY_FORM);
  // Change some fields of the form.
  const patch = (change) => setForm((f) => ({ ...f, ...change }));
  const add = useApiMutation("telegram/alerts", {
    success: (a) => a.message, invalidate: ["telegram/alerts"], onSuccess: () => patch({ target: "", note: "" }),
  });

  const type = options.types.find((t) => t.value === choices.type) || options.types[0];
  const condition = type.conditions.find((c) => c.value === choices.when) || type.conditions[0];
  const isRule = type.value === "indicator";
  const isChain = type.value === "chain";
  const symbol = isChain && !options.indices.includes(choices.symbol) ? options.indices[0] : choices.symbol;
  const indicator = options.indicators.find((i) => i.value === form.kind) || options.indicators[0];
  const min = type.value === "price" ? 0.05 : isChain ? 0 : undefined;
  const problem = isRule ? numberProblem(form.value) || (indicator.has_length ? numberProblem(form.length, LENGTH) : "")
    : numberProblem(form.target, { min });

  // Another alert type: start at its first condition with an empty level (the unit is different).
  const changeType = (v) => {
    choose({ type: v, when: options.types.find((t) => t.value === v).conditions[0].value });
    patch({ target: "" });
  };
  // Send the form to the API, which checks it again and answers with a clear message.
  const submit = (event) => {
    event.preventDefault();
    if (problem) return;
    const what = isRule ? { indicator: { kind: form.kind, length: numberProblem(form.length, LENGTH) ? 14 : form.length, op: form.op, value: form.value } }
      : { target: form.target, side: form.side };
    add.mutate({ symbol, condition: condition.value, note: form.note, ...what });
  };

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Add a price alert</CardTitle>
        <CardDescription>You get one Telegram message when it comes true; then the alert switches itself off.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {isChain ? (
              <SelectField id="pa-index" label="Symbol" value={symbol} options={options.indices} onChange={(v) => choose({ symbol: v })} />
            ) : (
              <FormField label="Symbol" htmlFor="pa-symbol" help="A stock, ETF or index. Not in the list? Type it and pick “Use … as typed”.">
                <TickerSearch id="pa-symbol" value={symbol} allowTyped
                  onChange={(m) => choose({ symbol: options.names[m.symbol] || m.symbol })} />
              </FormField>
            )}
            <SelectField id="pa-type" label="Alert type" value={type.value} options={options.types} onChange={changeType} />
            {isRule ? <RuleFields options={options} indicator={indicator} form={form} patch={patch} />
              : <LevelFields {...{ options, type, condition, form, patch, choose, min, problem }} />}
            <FormField label="Note (optional)" htmlFor="pa-note" className="sm:col-span-2">
              <Input id="pa-note" value={form.note} maxLength={300} placeholder="Why you want to know"
                onChange={(e) => patch({ note: e.target.value })} />
            </FormField>
          </div>
          {(isRule || isChain) && <p className="text-sm text-muted-foreground">{isRule ? options.indicator_note : options.chain_note}</p>}
          <Button type="submit" disabled={Boolean(problem) || add.isPending}><BellPlus aria-hidden="true" /> Add alert</Button>
        </form>
      </CardContent>
    </Card>
  );
}
