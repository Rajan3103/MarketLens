"use client";
// The condition editor of the Build tab: one group (entry or exit) with its AND / OR toggle, one row per condition
// (indicator and its settings with units, the compare such as "crosses above", then a value or a second indicator),
// a delete icon per row and "Add condition".
// The list of indicators, their settings and the compares come from GET /api/signals/options.
import { Plus, Trash2 } from "lucide-react";

import FormField from "@/components/FormField";
import NumberInput from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";

// One side of a condition: the indicator (or price, or a number) and the settings it uses.
function Operand({ id, value, onChange, operands, label }) {
  const kind = operands.find((o) => o.id === value.kind) || operands[0];
  // A new indicator keeps the settings it shares with the old one and takes the defaults for the rest.
  const choose = (next) => {
    const o = operands.find((x) => x.id === next);
    onChange({ kind: next, ...Object.fromEntries(o.fields.map((f) => [f.name, value[f.name] ?? f.default])) });
  };
  return (
    <div className="flex min-w-0 flex-wrap items-end gap-2">
      <SelectField id={`${id}-kind`} label={label} value={kind.id} className="w-44"
        options={operands.map((o) => ({ value: o.id, label: o.label }))} onChange={choose} />
      {kind.fields.map((f) => (
        <FormField key={f.name} label={f.label} htmlFor={`${id}-${f.name}`} className={f.name === "value" ? "w-32" : "w-28"}>
          <NumberInput id={`${id}-${f.name}`} value={value[f.name] ?? f.default} min={f.min ?? undefined} step={f.step}
            unit={f.unit || undefined} onChange={(v) => onChange({ ...value, [f.name]: v })} />
        </FormField>
      ))}
    </div>
  );
}

// One condition row: left, compare, right, and the delete icon.
function Row({ row, n, group, options, update, remove }) {
  const id = `${group}-${row.uid}`;
  return (
    <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-3">
      <Operand id={`${id}-l`} label={`${n}. Indicator`} value={row.left} operands={options.operands}
        onChange={(left) => update({ left })} />
      <SelectField id={`${id}-op`} label="Compare" value={row.op} className="w-40"
        options={options.operators.map((o) => ({ value: o.id, label: o.label }))} onChange={(op) => update({ op })} />
      <Operand id={`${id}-r`} label="Value or indicator" value={row.right} operands={options.operands}
        onChange={(right) => update({ right })} />
      <span className="flex-1" />
      <Button variant="ghost" size="icon" onClick={remove} aria-label={`Remove ${group} condition ${n}`}>
        <Trash2 className="text-loss" aria-hidden="true" />
      </Button>
    </div>
  );
}

// A group of conditions (entry or exit) with its AND / OR toggle and "Add condition".
export default function ConditionGroup({ group, title, hint, options, form, edit }) {
  const joinKey = `${group}_join`;
  const rows = form[group];
  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 sm:flex-1">
          <h3 className="font-semibold">{title}</h3>
          <p className="text-sm text-muted-foreground">{hint}</p>
        </div>
        <ToggleGroup type="single" variant="outline" size="sm" className="flex-wrap" value={form[joinKey]} aria-label={`${title}: join with`}
          onValueChange={(v) => v && edit.patch({ [joinKey]: v })}>
          {options.joins.map((j) => <ToggleGroupItem key={j.id} value={j.id}>{j.label}</ToggleGroupItem>)}
        </ToggleGroup>
      </div>
      {rows.map((row, i) => (
        <Row key={row.uid} row={row} n={i + 1} group={group} options={options}
          update={(fields) => edit.updateRow(group, row.uid, fields)} remove={() => edit.removeRow(group, row.uid)} />
      ))}
      {!rows.length && <p className="text-sm text-muted-foreground">No conditions yet.</p>}
      <Button variant="outline" size="sm" onClick={() => edit.addRow(group, options.new_condition)}>
        <Plus aria-hidden="true" /> Add condition
      </Button>
    </section>
  );
}
