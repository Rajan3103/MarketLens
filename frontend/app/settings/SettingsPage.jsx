"use client";
// Settings & Status: trading mode, database, which keys are set (never their values), login, the other
// settings, the scheduled jobs, backups and the NSE holiday list. Everything comes from the API:
//   GET /api/settings/status, /api/settings/other, /api/settings/backups, /api/scheduler/jobs, /api/market/status
//   POST /api/settings/db-check (Check again), POST /api/scheduler/jobs/{id}/run (Run now)
import { Check, HardDriveDownload, Lock, RefreshCw, Settings, ShieldCheck, TriangleAlert, X } from "lucide-react";

import DataTable from "@/components/DataTable";
import DemoBanner from "@/components/DemoBanner";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import RelativeTime from "@/components/RelativeTime";
import StatusDot from "@/components/StatusDot";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatNumber } from "@/lib/format";
import { useApi, useApiMutation } from "@/lib/queries";

import JobsCard from "./JobsCard";

const HELP = {
  what: "Shows how MarketLens is set up on this computer: PAPER or LIVE trading, the database, which keys are "
    + "filled in, the login, the daily scheduled jobs and the backups. Keys are only ever shown as set or not "
    + "set, never their values.",
  how: "Green means fine, amber needs a look, red needs fixing. Everything here is changed in the .env file "
    + "(then restart python -m marketlens.api), except “Run now”, which runs a scheduled job straight away.",
};

// An amber (warning) or plain (info) note with its text, as the API wrote it.
function Note({ level = "warning", children }) {
  const warn = level === "warning";
  return (
    <Alert className={warn ? "border-warning/50 bg-warning/10" : ""}>
      {warn ? <TriangleAlert className="text-warning" aria-hidden="true" /> : <Lock aria-hidden="true" />}
      <AlertDescription className="text-foreground">{children}</AlertDescription>
    </Alert>
  );
}

// The API's messages whose text starts with one of these words (to show each one next to its card).
function pick(messages, ...starts) {
  return messages.filter((m) => starts.some((s) => m.text.startsWith(s)));
}

// Trading mode: a large PAPER (blue) or LIVE (red) badge, what it means, AUTO_TRADE, and "change it in .env".
function TradingCard({ status, warnings }) {
  const live = status.trading_mode === "LIVE";
  return (
    <Card>
      <CardHeader><CardTitle>Trading mode</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <Badge className={`h-9 px-4 text-lg font-bold ${live ? "bg-live text-live-foreground" : "bg-paper text-paper-foreground"}`}>
          {live ? "LIVE" : "PAPER"}
        </Badge>
        <p>{status.trading_mode_message.text}</p>
        <StatusDot status={status.auto_trade ? "warn" : "ok"}
          label={status.auto_trade ? "AUTO_TRADE on: orders may go out without asking you"
            : "AUTO_TRADE off: every order waits for your Confirm"} />
        {warnings.map((m) => <Note key={m.text} level={m.level}>{m.text}</Note>)}
        <p className="text-xs text-muted-foreground">
          Change it only in <code className="font-mono">.env</code> (TRADING_MODE, AUTO_TRADE), then restart the API.
          This page never switches it.
        </p>
      </CardContent>
    </Card>
  );
}

// Database: connected or not, the message, what to do, and "Check again".
function DatabaseCard({ database }) {
  const check = useApiMutation("settings/db-check", {
    success: (answer) => (answer.status === "ok" ? "Database connected" : ""),
    error: true,
  });
  const db = check.data || database;                     // the newest answer
  const ok = db.status === "ok";
  return (
    <Card>
      <CardHeader><CardTitle>Database (PostgreSQL)</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <StatusDot status={ok ? "ok" : "error"} label={ok ? "Connected" : "Not connected"} />
        <p className="text-sm break-all">{db.message}</p>
        {!ok && db.hint && <p className="text-sm text-muted-foreground">{db.hint}</p>}
        <Button variant="outline" size="sm" onClick={() => check.mutate()} disabled={check.isPending}>
          <RefreshCw className={check.isPending ? "animate-spin" : ""} aria-hidden="true" />
          {check.isPending ? "Checking…" : "Check again"}
        </Button>
      </CardContent>
    </Card>
  );
}

// API keys: a tick or a cross with the words "set" / "not set", and what each key unlocks. Never the value.
function KeysCard({ status, notes }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>API keys</CardTitle>
        <CardDescription>{status.missing_keys ? `${status.missing_keys} of ${status.keys.length} not set` : "All set"}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <ul className="divide-y">
          {status.keys.map((k) => (
            <li key={k.name} className="flex items-start gap-3 py-2">
              {k.set
                ? <Check className="mt-0.5 size-4 shrink-0 text-profit" aria-hidden="true" />
                : <X className="mt-0.5 size-4 shrink-0 text-loss" aria-hidden="true" />}
              <div className="min-w-0">
                <p className="font-mono text-xs break-all">
                  {k.name} <span className={k.set ? "text-profit" : "text-loss"}>({k.set ? "set" : "not set"})</span>
                </p>
                <p className="text-sm text-muted-foreground">{k.unlocks}</p>
              </div>
            </li>
          ))}
        </ul>
        {notes.map((m) => <Note key={m.text} level={m.level}>{m.text}</Note>)}
      </CardContent>
    </Card>
  );
}

// Login: password set (green), none (amber: fine on your own PC), or a password with a weak secret (red).
function LoginCard({ login }) {
  const dot = { ok: "ok", warn: "warn", error: "error" }[login.state] || "off";
  return (
    <Card>
      <CardHeader><CardTitle>Login</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <StatusDot status={dot} label={login.password_set ? "Password set (DASHBOARD_PASSWORD)" : "No password set"} />
        {login.state === "ok" ? <p className="text-sm">{login.text}</p> : <Note>{login.text}</Note>}
      </CardContent>
    </Card>
  );
}

// Backups: the newest backup, how many are kept, when they run, and whether pg_dump was found.
function BackupsCard() {
  const { data, isError, error, refresh } = useApi("settings/backups");
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><HardDriveDownload className="size-4" aria-hidden="true" /> Backups</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        {isError && <ErrorBox error={error} onRetry={refresh} />}
        {!data && !isError && <Loading />}
        {data && (
          <>
            <StatusDot status={data.last_time ? "ok" : "warn"}
              label={data.last_time ? "Last backup" : "No backup yet"} />
            {data.last_time && (
              <p>
                <RelativeTime value={data.last_time} />
                {data.last_file && <span className="ml-2 font-mono text-xs break-all text-muted-foreground">{data.last_file}</span>}
                {data.size_mb != null && <span className="num ml-2 text-muted-foreground">{formatNumber(data.size_mb, 1)} MB</span>}
              </p>
            )}
            <p>Kept: <span className="num">{data.count}</span> of the newest <span className="num">{data.keep}</span>,
              every {data.schedule}, in <code className="font-mono text-xs break-all">{data.folder}</code></p>
            {!data.pg_dump_found && (
              <Note>pg_dump was not found, so backups cannot run. Set PG_DUMP_PATH in .env to its full path.</Note>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

// Other settings: every non-secret setting and its value (database addresses hide their password).
function OtherSettingsCard() {
  const { data, isError, error, refresh } = useApi("settings/other");
  return (
    <Card>
      <CardHeader><CardTitle>Other settings</CardTitle></CardHeader>
      <CardContent>
        {isError && <ErrorBox error={error} onRetry={refresh} />}
        {!data && !isError && <Loading variant="table" />}
        {data && (
          <DataTable rows={data.settings} downloadName="settings" pageSize={50}
            columns={[{ key: "name", label: "Setting", render: (r) => <span className="font-mono text-xs">{r.name}</span> },
              { key: "value", label: "Value", render: (r) => <span className="break-all">{r.value}</span> }]} />
        )}
      </CardContent>
    </Card>
  );
}

export default function SettingsPage() {
  const { data: status, isError, error, refresh } = useApi("settings/status", { refreshSeconds: 60 });
  const market = useApi("market/status", { refreshSeconds: 300 });
  const messages = status?.messages || [];

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={Settings} title="Settings & Status" help={HELP}
        description="Trading mode, database, keys, login, scheduled jobs and backups. Values are changed in .env." />

      {/* the holiday list has run out (warning), or runs out within a month (notice) */}
      {(market.data?.warning || market.data?.notice) && <Note>{market.data.warning || market.data.notice}</Note>}
      {isError && <ErrorBox error={error} onRetry={refresh} title="Settings not available" />}
      {!status && !isError && <Loading variant="cards" text="Reading the settings…" />}

      {status && (
        <>
          <Note level="info">{status.intro}</Note>
          <DemoBanner demo={status.demo} />
          {pick(messages, "DASHBOARD_PASSWORD").map((m) => <Note key={m.text} level={m.level}>{m.text}</Note>)}

          {/* min-w-0: a card may be narrower than its longest word, so a phone never scrolls sideways */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 *:min-w-0">
            <TradingCard status={status} warnings={pick(messages, "AUTO_TRADE")} />
            <DatabaseCard database={status.database} />
            <KeysCard status={status} notes={messages.filter((m) => m.text.startsWith("WEBHOOK_SECRET") || m.level === "info")} />
            <div className="space-y-4">
              <LoginCard login={status.login} />
              <BackupsCard />
            </div>
          </div>
        </>
      )}

      <JobsCard />
      <OtherSettingsCard />

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
        No key, token, password or secret is ever sent to this page; it only learns whether each one is set.
      </p>
    </div>
  );
}
