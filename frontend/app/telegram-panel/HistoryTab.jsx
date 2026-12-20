"use client";
// Tab "Message history": the last 500 messages, newest first, with filters for status, source, event and text that
// live in the address (?status=, ?source=, ?event=, ?text=). Failed rows are red and show the reason.
// Data: GET /api/telegram/history, every 10 s while visible.
import { MessageCircle } from "lucide-react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import SelectField from "@/components/SelectField";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatDate } from "@/lib/format";
import { useApi } from "@/lib/queries";
import useDelayed from "@/lib/useDelayed";
import useUrlChoices from "@/lib/useUrlChoices";

const ALL = "all";
const DEFAULTS = { status: "sent,failed,skipped", source: "", event: ALL, text: "" };
const TONE = { sent: "border-profit/50 text-profit", failed: "border-loss/50 text-loss", skipped: "text-muted-foreground",
  pending: "border-warning/50 text-warning" };
const COLUMNS = [
  // the API sends India time, so its clock part can be shown as it is, with seconds
  { key: "created_at", label: "Time (IST)", render: (r) => `${formatDate(r.created_at)} ${r.created_at.slice(11, 19)}` },
  { key: "status", label: "Status", render: (r) => <Badge variant="outline" className={TONE[r.status]}>{r.status}</Badge> },
  { key: "source", label: "Source" }, { key: "event", label: "Event" },
  { key: "message", label: "Message", render: (r) => (
    <span className="block min-w-64 max-w-xl whitespace-pre-line wrap-anywhere">{r.message}</span>) },
  { key: "error", label: "Error", render: (r) => (r.error ? (
    <span className={`block min-w-48 max-w-md whitespace-normal wrap-anywhere
      ${r.status === "failed" ? "font-medium text-loss" : "text-muted-foreground"}`}>{r.error}</span>) : "–") },
];

// "a,b" -> ["a", "b"]
const parts = (text) => text.split(",").filter(Boolean);

// A row of buttons of which several can be pressed.
function Toggles({ label, value, options, onChange }) {
  return (
    <FormField label={label}>
      <ToggleGroup type="multiple" variant="outline" size="sm" spacing={1} value={value} onValueChange={onChange}
        aria-label={label} className="max-w-full flex-wrap">
        {options.map((o) => (
          <ToggleGroupItem key={o.value} value={o.value}>
            {o.value}{o.count === undefined ? "" : <span className="num text-muted-foreground">{o.count}</span>}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </FormField>
  );
}

export default function HistoryTab() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const [text, setText] = useDelayed(choices.text, (t) => choose({ text: t }));
  const statuses = parts(choices.status);
  const sources = parts(choices.source);
  const params = new URLSearchParams({ text: choices.text });
  statuses.forEach((s) => params.append("status", s));
  sources.forEach((s) => params.append("source", s));
  if (choices.event !== ALL) params.set("event", choices.event);
  const query = useApi(`telegram/history?${params}`, { refreshSeconds: 10 });
  const data = query.data;
  if (!data) {
    return query.isError ? <ErrorBox error={query.error} title="Could not read the messages" onRetry={query.refresh} />
      : <Loading variant="table" />;
  }
  if (!data.total) {
    return <EmptyState icon={MessageCircle} title="No messages yet" text="Press “Send test message” on the Bot status tab." />;
  }
  // the choices of a filter always include what is in the address now
  const events = [...new Set([...data.events, ...(choices.event === ALL ? [] : [choices.event])])];
  const allSources = [...new Set([...data.sources, ...sources])];
  const counts = data.statuses.filter((s) => data.counts[s]).map((s) => `${data.counts[s]} ${s}`).join(", ");
  return (
    <div className="min-w-0 space-y-4">
      <div className="grid grid-cols-1 gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2">
        <Toggles label="Status" value={statuses} options={data.statuses.map((s) => ({ value: s, count: data.counts[s] }))}
          onChange={(v) => v.length && choose({ status: data.statuses.filter((s) => v.includes(s)).join(",") })} />
        <Toggles label="Source (none pressed = all)" value={sources} options={allSources.map((s) => ({ value: s }))}
          onChange={(v) => choose({ source: v.join(",") })} />
        <SelectField id="tg-event" label="Event" value={choices.event} options={[{ value: ALL, label: "(all)" }, ...events]}
          onChange={(v) => choose({ event: v })} />
        <FormField label="Message contains" htmlFor="tg-text">
          <Input id="tg-text" value={text} maxLength={200} onChange={(e) => setText(e.target.value)} placeholder="Search the messages…" />
        </FormField>
      </div>
      {query.isError && <ErrorBox error={query.error} title="These messages are old: the API did not answer" onRetry={query.refresh} />}
      <DataTable columns={COLUMNS} rows={data.rows} searchable={false} downloadName="telegram-messages"
        rowClass={(r) => (r.status === "failed" ? "bg-loss/10" : "")} emptyText="No messages for these filters." />
      <p className="text-xs text-muted-foreground">
        Last {data.total} messages: {counts}. Telegram is {data.configured ? "set up" : "not set up"} (TRADING_MODE={data.mode}).
      </p>
    </div>
  );
}
