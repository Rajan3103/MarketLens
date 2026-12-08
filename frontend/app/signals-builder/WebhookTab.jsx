"use client";
// Tab "Webhook alerts": the TradingView and Chartink addresses (CodeBlocks with Copy) with a note each, whether
// WEBHOOK_SECRET is set (only "set", "set but short" or "not set"; the secret itself is never sent to the browser),
// the TradingView alert message for the Build tab's rules, what Chartink sends, and the last 50 webhook events.
// Data: GET /api/signals/webhook?name=&side= (asked again every 30 s while the tab is visible).
import { KeyRound } from "lucide-react";

import CodeBlock from "@/components/CodeBlock";
import DataTable from "@/components/DataTable";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import StatusDot from "@/components/StatusDot";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useApi } from "@/lib/queries";

const EVENTS = [
  { key: "received", label: "Received", kind: "time" }, { key: "source", label: "Source" },
  { key: "processed", label: "Processed", render: (r) => (r.processed ? "Yes" : "No") },
  { key: "error", label: "Error" }, { key: "message", label: "Message (secret hidden)" },
];
const SECRET_TONE = { set: ["ok", "border-profit/40 bg-profit/10"], short: ["warn", "border-warning/50 bg-warning/10"],
  "not set": ["error", "border-warning/50 bg-warning/10"] };

export default function WebhookTab({ name, side }) {
  const hook = useApi(`signals/webhook?name=${encodeURIComponent(name || "My strategy")}&side=${side}`, { refreshSeconds: 30 });
  if (hook.isLoading) return <Loading text="Reading the webhook settings…" />;
  if (hook.isError) return <ErrorBox error={hook.error} onRetry={hook.refresh} />;
  const h = hook.data;
  const [dot, tone] = SECRET_TONE[h.secret.state] || SECRET_TONE["not set"];
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>Your webhook addresses</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1">
            <CodeBlock code={h.tradingview_url} label="TradingView" />
            <p className="text-sm text-muted-foreground">{h.tradingview_note}</p>
          </div>
          <div className="space-y-1">
            <CodeBlock code={h.chartink_url} label="Chartink" />
            <p className="text-sm text-muted-foreground">{h.chartink_note}</p>
          </div>
          <Alert className={tone}>
            <KeyRound aria-hidden="true" />
            <AlertDescription className="flex flex-wrap items-center gap-2 text-foreground">
              <StatusDot status={dot} label={`WEBHOOK_SECRET: ${h.secret.state}`} /> <span>{h.secret.text}</span>
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>TradingView alert message</CardTitle>
            <CardDescription>The Pine export sends this by itself; paste it for other alerts.</CardDescription>
          </CardHeader>
          <CardContent><CodeBlock code={h.tradingview_message} label="JSON" /></CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle>What Chartink sends</CardTitle>
            <CardDescription>You do not type it; just set the webhook address above in the scan&apos;s alert.</CardDescription>
          </CardHeader>
          <CardContent><CodeBlock code={h.chartink_example} label="JSON" /></CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader><CardTitle>Last 50 webhook events</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {h.events.text && <p className="text-sm text-muted-foreground">{h.events.text}</p>}
          {h.events.rows.length > 0 && (
            <DataTable columns={EVENTS} rows={h.events.rows} rowKey={(r, i) => i} downloadName="webhook_events" />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
