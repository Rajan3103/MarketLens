"use client";
// Tab "Notifications": one switch per kind of message with a line about it, and Save.
// Data: GET and POST /api/telegram/notifications.
import { Save } from "lucide-react";
import { useState } from "react";

import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import SwitchField from "@/components/SwitchField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useApi, useApiMutation } from "@/lib/queries";

export default function NotificationsTab() {
  const query = useApi("telegram/notifications");
  const [changed, setChanged] = useState({});                 // switches moved since the tab opened
  const save = useApiMutation("telegram/notifications", { success: (a) => a.message, invalidate: ["telegram/notifications"] });
  if (!query.data) {
    return query.isError ? <ErrorBox error={query.error} title="Could not read the switches" onRetry={query.refresh} />
      : <Loading variant="cards" />;
  }
  const { switches, always_sent: always } = query.data;
  // The switch as it stands on the page now (moved or not).
  const isOn = (s) => changed[s.key] ?? s.on;
  const unsaved = switches.some((s) => isOn(s) !== s.on);
  return (
    <Card className="min-w-0 max-w-3xl">
      <CardHeader>
        <CardTitle>Which messages Telegram gets</CardTitle>
        <CardDescription>
          Switched-off messages are still saved in the history (as skipped).{" "}
          <b className="text-foreground">Always sent:</b> {always.join(", ")}.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {switches.map((s) => (
          <SwitchField key={s.key} id={`tg-${s.key}`} label={s.label} hint={s.help} checked={isOn(s)}
            onChange={(on) => setChanged({ ...changed, [s.key]: on })} />
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={!unsaved || save.isPending}
            onClick={() => save.mutate({ on: Object.fromEntries(switches.map((s) => [s.key, isOn(s)])) })}>
            <Save aria-hidden="true" /> {save.isPending ? "Saving…" : "Save"}
          </Button>
          <span className="text-sm text-muted-foreground">{unsaved ? "Not saved yet." : "Everything is saved."}</span>
        </div>
      </CardContent>
    </Card>
  );
}
