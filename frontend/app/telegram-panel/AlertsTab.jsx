"use client";
// Tab "Price alerts": the Add form, your alerts with an Active switch and Delete, and "Check alerts now" (a background
// job, because it downloads prices) with its results (the HistoricalNote is at the bottom of the page, under them).
// Data: /api/telegram/alerts…
import { useQueryClient } from "@tanstack/react-query";
import { BellPlus, SearchCheck, Trash2 } from "lucide-react";
import { useCallback } from "react";

import DangerButton from "@/components/DangerButton";
import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import ProgressBar from "@/components/ProgressBar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { formatDate, formatTimeIST } from "@/lib/format";
import { useApi, useApiMutation, useJob } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

import AddAlertCard from "./AddAlertCard";

const CHANGED = ["telegram/alerts"];
const RESULT_TONE = { triggered: "border-profit/50 text-profit", error: "border-loss/50 text-loss",
  "no data": "border-warning/50 text-warning", demo: "border-warning/50 text-warning" };

// "16-Nov-2026 09:15 IST", or a dash.
const moment = (value) => (value ? `${formatDate(value)} ${formatTimeIST(value)}` : "–");
// A long text that may wrap inside its cell.
const wrapped = (text) => (text ? <span className="block min-w-48 max-w-md whitespace-normal wrap-anywhere">{text}</span> : "–");

const RESULT_COLUMNS = [
  { key: "id", label: "#", kind: "text" },
  { key: "description", label: "Alert", render: (r) => wrapped(r.description) },
  { key: "value", label: "Value", kind: "number" },
  { key: "status", label: "Result", render: (r) => <Badge variant="outline" className={RESULT_TONE[r.status]}>{r.status}</Badge> },
  { key: "triggered", label: "Triggered", render: (r) => (r.triggered ? "Yes" : "No") },
  { key: "message", label: "Message", render: (r) => wrapped(r.message) },
];

// Every alert with its Active switch and Delete (which asks first).
function AlertsTable({ query }) {
  const active = useApiMutation(({ id }) => `telegram/alerts/${id}/active`, { success: (a) => a.message, invalidate: CHANGED });
  const remove = useApiMutation(({ id }) => `telegram/alerts/${id}/delete`, { success: (a) => a.message, invalidate: CHANGED });
  if (!query.data) {
    return query.isError ? <ErrorBox error={query.error} title="Could not read your alerts" onRetry={query.refresh} />
      : <Loading variant="table" />;
  }
  if (!query.data.alerts.length) return <EmptyState icon={BellPlus} title="No alerts yet" text="Add one with the form above." />;
  const columns = [
    { key: "id", label: "#", kind: "text" },
    { key: "description", label: "Alert", render: (r) => wrapped(r.description) },
    { key: "is_active", label: "Active", render: (r) => (
      <Switch checked={r.is_active} disabled={active.isPending} aria-label={`Alert ${r.id} active`}
        onCheckedChange={(on) => active.mutate({ id: r.id, active: on })} />) },
    { key: "last_value", label: "Last value", kind: "number" },
    { key: "last_checked_at", label: "Last checked", render: (r) => moment(r.last_checked_at) },
    { key: "triggered_at", label: "Triggered at", render: (r) => moment(r.triggered_at) },
    { key: "note", label: "Note", render: (r) => wrapped(r.note) },
    { key: "trigger_message", label: "Message", render: (r) => wrapped(r.trigger_message) },
  ];
  const remover = { label: "Delete", render: (r) => (
    <DangerButton label="Delete" icon={Trash2} size="xs" title={`Delete alert #${r.id}?`} tick={`${r.description}. This cannot be undone.`}
      onConfirm={() => remove.mutateAsync({ id: r.id }).catch(() => {})} />) };
  return <DataTable columns={columns} rows={query.data.alerts} rowActions={[remover]} downloadName="price-alerts" />;
}

// "Check alerts now": starts the job, shows its progress with Cancel, then the results.
function CheckNow() {
  const client = useQueryClient();
  const [jobId, setJobId] = useStoredState("marketlens:telegram-check-job", null);
  // The check changed the alerts (last value, triggered at): ask for them again.
  const done = useCallback(() => client.invalidateQueries({ queryKey: ["api", "telegram/alerts"] }), [client]);
  const { job } = useJob(jobId, { onDone: done });
  const start = useApiMutation("telegram/alerts/check", { success: "", onSuccess: (a) => setJobId(a.job_id) });
  const running = start.isPending || Boolean(job && !job.finished);
  const result = job?.status === "done" ? job.result : null;
  return (
    <section className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" onClick={() => start.mutate({})} disabled={running}>
          <SearchCheck aria-hidden="true" /> {running ? "Checking…" : "Check alerts now"}
        </Button>
        <span className="text-sm text-muted-foreground">Fetches prices and compares every active alert once.</span>
      </div>
      {jobId && !result && <ProgressBar jobId={jobId} />}
      {result && (
        <>
          <p className={`text-sm font-medium ${result.triggered ? "text-profit" : ""}`}>
            {result.message} <span className="font-normal text-muted-foreground">Checked {moment(job.finished_at)}.</span>
          </p>
          {result.results.length > 0 && (
            <DataTable columns={RESULT_COLUMNS} rows={result.results} downloadName="alert-check" searchable={false} />
          )}
        </>
      )}
    </section>
  );
}

export default function AlertsTab() {
  const options = useApi("telegram/alerts/options");
  const alerts = useApi("telegram/alerts", { refreshSeconds: 30 });
  return (
    <div className="min-w-0 space-y-6">
      {options.isError && <ErrorBox error={options.error} title="Could not read the form's choices" onRetry={options.refresh} />}
      {options.data && <AddAlertCard options={options.data} />}
      {!options.data && !options.isError && <Loading variant="cards" />}
      <section className="min-w-0 space-y-3">
        <h2 className="text-lg font-semibold">Your alerts</h2>
        <AlertsTable query={alerts} />
      </section>
      <CheckNow />
    </div>
  );
}
