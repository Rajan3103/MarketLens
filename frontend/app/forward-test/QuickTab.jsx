"use client";
// Tab "Quick indicator strategy": the small form of the Streamlit tab (name, symbol, rule, quantity, candle size, the
// EMA lengths or the RSI levels, allow short selling) and "Save indicator strategy". After saving: a toast and a
// link that opens the new strategy in the Run tab (?tab=run&strategy=<id>).
// Data: POST /api/forward/indicator (the checks are in Python: slow EMA longer than fast, candle sizes, ...).
import { ArrowRight, Save } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";

import FormField from "@/components/FormField";
import NumberInput from "@/components/NumberInput";
import SelectField from "@/components/SelectField";
import SwitchField from "@/components/SwitchField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiPost } from "@/lib/api";
import useStoredState from "@/lib/useStoredState";

export default function QuickTab({ options, onSaved }) {
  const [form, setForm] = useStoredState("marketlens:forward-quick", options.quick);
  const f = { ...options.quick, ...form };
  const set = (fields) => setForm({ ...f, ...fields });
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const ema = f.rule === "ema_cross";

  // Save it in the Strategy Library; the Run tab can then start it.
  const save = async () => {
    setBusy(true);
    try {
      const answer = await apiPost("forward/indicator", f);
      setSaved(answer);
      toast.success(answer.text, { action: { label: "Open in Run", onClick: () => onSaved(answer.id) } });
      onSaved(answer.id, { stay: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Quick indicator strategy</CardTitle>
        <CardDescription>{options.quick_help}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <FormField label="Name" htmlFor="q-name">
            <Input id="q-name" value={f.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} />
          </FormField>
          <FormField label="Symbol (NSE)" htmlFor="q-symbol">
            <Input id="q-symbol" value={f.symbol} maxLength={40} onChange={(e) => set({ symbol: e.target.value.toUpperCase() })} />
          </FormField>
          <SelectField id="q-rule" label="Rule" value={f.rule} onChange={(v) => set({ rule: v })}
            options={options.rules.map((r) => ({ value: r.id, label: r.label }))} />
          <FormField label="Quantity" htmlFor="q-qty">
            <NumberInput id="q-qty" value={f.qty} onChange={(v) => set({ qty: v })} min={1} max={100000} unit="shares / units" />
          </FormField>
          <SelectField id="q-tf" label="Candle" unit="minutes" value={f.timeframe} onChange={(v) => set({ timeframe: Number(v) })}
            options={options.timeframes.map((n) => ({ value: n, label: `${n} min` }))} />
          {ema ? (
            <>
              <FormField label="Fast EMA" htmlFor="q-fast">
                <NumberInput id="q-fast" value={f.fast} onChange={(v) => set({ fast: v })} min={2} max={200} unit="candles" />
              </FormField>
              <FormField label="Slow EMA" htmlFor="q-slow">
                <NumberInput id="q-slow" value={f.slow} onChange={(v) => set({ slow: v })} min={3} max={400} unit="candles" />
              </FormField>
            </>
          ) : (
            <>
              <FormField label="Buy when RSI rises above" htmlFor="q-buy">
                <NumberInput id="q-buy" value={f.rsi_buy} onChange={(v) => set({ rsi_buy: v })} min={5} max={50} unit="0-100" />
              </FormField>
              <FormField label="Sell when RSI falls below" htmlFor="q-sell">
                <NumberInput id="q-sell" value={f.rsi_sell} onChange={(v) => set({ rsi_sell: v })} min={50} max={95} unit="0-100" />
              </FormField>
            </>
          )}
          <div className="flex items-end">
            <SwitchField id="q-short" label="Allow short selling" checked={f.allow_short} onChange={(v) => set({ allow_short: v })} />
          </div>
        </div>
        <Button onClick={save} disabled={busy || !String(f.name).trim() || !String(f.symbol).trim()}>
          <Save aria-hidden="true" /> Save indicator strategy
        </Button>
        {saved && (
          <Alert className="border-profit/40 bg-profit/10">
            <AlertDescription className="flex flex-wrap items-center gap-3 text-foreground">
              <span>{saved.text}</span>
              <Button asChild size="sm" variant="outline">
                <Link href={`/forward-test?tab=run&strategy=${saved.id}`}>Open &apos;{saved.name}&apos; in Run <ArrowRight aria-hidden="true" /></Link>
              </Button>
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}
