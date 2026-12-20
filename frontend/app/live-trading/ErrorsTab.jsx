"use client";
// Tab "Errors": errors and warnings, newest first, filtered by period, severity, module and text. The filters live
// in the address (?days=, ?severity=, ?module=, ?text=). Data: GET /api/live/errors, every 10 s while visible.
import { CircleCheck } from "lucide-react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import SelectField from "@/components/SelectField";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useApi } from "@/lib/queries";
import useDelayed from "@/lib/useDelayed";
import useUrlChoices from "@/lib/useUrlChoices";

const ALL = "all";
const DEFAULTS = { days: 1, severity: ALL, module: ALL, text: "" };
const PERIODS = [{ value: 1, label: "Today (last 24 hours)" }, { value: 7, label: "Last 7 days" }, { value: 30, label: "Last 30 days" }];
const SEVERITIES = [{ value: ALL, label: "Errors and warnings" }, { value: "ERROR", label: "Errors only" }, { value: "WARNING", label: "Warnings only" }];
const COLUMNS = [
  { key: "ts", label: "Time (IST)" },
  { key: "level", label: "Severity", render: (r) => (
    <Badge variant="outline" className={r.level === "ERROR" ? "border-loss/50 text-loss" : "border-warning/50 text-warning"}>{r.level}</Badge>) },
  { key: "message", label: "Message", render: (r) => <span className="block min-w-72 max-w-xl whitespace-normal wrap-anywhere">{r.message}</span> },
  { key: "module", label: "Module" },
  { key: "details", label: "Details", render: (r) => <span className="block max-w-md whitespace-normal font-mono text-xs wrap-anywhere">{r.details || "–"}</span> },
];

export default function ErrorsTab() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const [text, setText] = useDelayed(choices.text, (t) => choose({ text: t }));
  const params = new URLSearchParams({ days: choices.days, text: choices.text });
  (choices.severity === ALL ? ["ERROR", "WARNING"] : [choices.severity]).forEach((level) => params.append("level", level));
  if (choices.module !== ALL) params.set("module", choices.module);
  const query = useApi(`live/errors?${params}`, { refreshSeconds: 10 });
  const data = query.data;
  const modules = [...new Set([...(data?.modules || []), ...(choices.module === ALL ? [] : [choices.module])])];
  return (
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-1 gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 xl:grid-cols-4">
        <SelectField id="lt-days" label="Period" value={choices.days} options={PERIODS} onChange={(v) => choose({ days: Number(v) })} />
        <SelectField id="lt-severity" label="Severity" value={choices.severity} options={SEVERITIES} onChange={(v) => choose({ severity: v })} />
        <SelectField id="lt-module" label="Module" value={choices.module} onChange={(v) => choose({ module: v })}
          options={[{ value: ALL, label: "(all)" }, ...modules]} />
        <FormField label="Message contains" htmlFor="lt-text">
          <Input id="lt-text" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Search the messages…" />
        </FormField>
      </div>
      {query.isError && <ErrorBox error={query.error} title="Could not read the error log" onRetry={query.refresh} />}
      {!data && !query.isError && <Loading variant="table" />}
      {data && (data.errors.length === 0 ? <EmptyState icon={CircleCheck} title="No errors for these filters." /> : (
        <DataTable columns={COLUMNS} rows={data.errors} rowKey={(r, i) => `${r.ts}-${i}`} searchable={false} downloadName="error-log" />
      ))}
      <p className="text-xs text-muted-foreground">
        Newest first. The full log, with every step, is in logs/marketlens.log (and logs/live_runner.log).
      </p>
    </div>
  );
}
