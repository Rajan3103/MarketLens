"use client";
// Card "1. Underlying, dates and timing": underlying, From – To, weekly / monthly expiry, current / next expiry,
// entry and exit time (IST), the weekdays to trade, "Skip expiry day", and how many option days are stored.
// Data: GET /api/backtest/stored?underlying= (the stored days line).
import { Database } from "lucide-react";

import DateRangeField from "@/components/DateRangeField";
import FormField from "@/components/FormField";
import SelectField from "@/components/SelectField";
import SwitchField from "@/components/SwitchField";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useApi } from "@/lib/queries";

// A labelled toggle group of two or more choices.
export function Choice({ id, label, value, onChange, options, help, size = "default" }) {
  return (
    <FormField label={label} help={help} htmlFor={id}>
      <ToggleGroup id={id} type="single" variant="outline" size={size} value={value} aria-label={label}
        onValueChange={(v) => v && onChange(v)} className="flex-wrap">
        {options.map(([v, text]) => <ToggleGroupItem key={v} value={v}>{text}</ToggleGroupItem>)}
      </ToggleGroup>
    </FormField>
  );
}

// A time box (IST, minutes).
export function TimeField({ id, label, value, onChange }) {
  return (
    <FormField label={label} unit="IST" htmlFor={id}>
      <Input id={id} type="time" step={60} value={value || ""} onChange={(e) => onChange(e.target.value)}
        className="num" />
    </FormField>
  );
}

export default function TimingCard({ form, patch, options }) {
  const stored = useApi(`backtest/stored?underlying=${form.underlying}`);
  const days = form.weekdays.map(String);
  return (
    <Card>
      <CardHeader><CardTitle>1. Underlying, dates and timing</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <SelectField id="bt-underlying" label="Underlying" value={form.underlying} options={options.underlyings}
            onChange={(v) => patch({ underlying: v })} />
          <DateRangeField id="bt-dates" label="From – To" value={{ from: form.start, to: form.end }}
            onChange={(r) => patch({ start: r.from || form.start, end: r.to || r.from || form.end })} />
          <Choice id="bt-expiry" label="Expiry" value={form.expiry_type} onChange={(v) => patch({ expiry_type: v })}
            options={[["weekly", "Weekly"], ["monthly", "Monthly"]]} />
          <Choice id="bt-which" label="Which expiry" value={form.expiry_which} onChange={(v) => patch({ expiry_which: v })}
            options={[["current", "Current"], ["next", "Next"]]} />
          <TimeField id="bt-entry" label="Entry" value={form.entry_time} onChange={(v) => patch({ entry_time: v })} />
          <TimeField id="bt-exit" label="Exit" value={form.exit_time} onChange={(v) => patch({ exit_time: v })} />
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <FormField label="Trade on" htmlFor="bt-days">
            <ToggleGroup id="bt-days" type="multiple" variant="outline" size="sm" value={days} aria-label="Trade on"
              onValueChange={(v) => patch({ weekdays: v.map(Number).sort() })}>
              {options.days.map((name, i) => <ToggleGroupItem key={name} value={String(i)}>{name}</ToggleGroupItem>)}
            </ToggleGroup>
          </FormField>
          <SwitchField id="bt-skip" label="Skip expiry day" checked={form.skip_expiry_day}
            onChange={(v) => patch({ skip_expiry_day: v })} />
        </div>
        {stored.data && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Database className="size-3.5 shrink-0" aria-hidden="true" /> {stored.data.text}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
