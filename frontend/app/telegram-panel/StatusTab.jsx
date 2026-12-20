"use client";
// Tab "Bot status": four tiles (token, chat lock, bot, price alert watcher), the BotFather steps while a key is missing,
// how to start the bot, the last message sent, "Send test message" and the list of bot commands.
// Data: GET /api/telegram/status (asked by the page every 10 s); the button: POST /api/telegram/test.
import { Send } from "lucide-react";
import { toast } from "sonner";

import CodeBlock from "@/components/CodeBlock";
import StatusDot from "@/components/StatusDot";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatTimeIST } from "@/lib/format";
import { useApiMutation } from "@/lib/queries";
import { agoText, useElapsed } from "@/lib/useAgo";

// Prints the ids of the chats that have written to the bot (docs/GUIDE.md, step 16).
const FIND_CHAT_ID = "python -c \"import json, urllib.request; from marketlens import config; r = json.load(urllib.request.urlopen("
  + "f'https://api.telegram.org/bot{config.TELEGRAM_BOT_TOKEN}/getUpdates')); "
  + "print(sorted({u['message']['chat']['id'] for u in r['result'] if 'message' in u}))\"";

// One tile: title, dot with a word, and a small line under it.
function Tile({ title, dot, label, note, pulse }) {
  return (
    <li className="min-w-0 space-y-1 bg-card p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
      <StatusDot status={dot} label={label} pulse={pulse}
        className="items-start font-medium [&>span:first-child]:mt-1.5 [&>span:first-child]:shrink-0" />
      <p className="text-xs text-muted-foreground wrap-anywhere">{note}</p>
    </li>
  );
}

// The tile of a background process, from its heartbeat.
function beatTile(beat, now, elapsed) {
  if (beat.state === "never" || !beat.at) return { dot: "off", label: "Not started", note: "never seen" };
  const alive = beat.state === "alive";
  return {
    dot: alive ? "ok" : "error", label: alive ? "Running" : "Not answering", pulse: alive,
    note: `last seen ${agoText((new Date(now) - new Date(beat.at)) / 1000 + elapsed)}`,
  };
}

// How to make a bot with @BotFather and fill in the two keys.
function BotFatherCard({ status }) {
  return (
    <Card className="min-w-0 border-warning/50">
      <CardHeader>
        <CardTitle>{status.token_set ? "Chat ID not set" : "Telegram key not set"}: make your bot with @BotFather</CardTitle>
        <CardDescription>The token is a password: keep it only in the .env file and never share it.</CardDescription>
      </CardHeader>
      <CardContent>
        <ol className="list-decimal space-y-3 pl-5 text-sm">
          <li>
            In Telegram, search for <b>@BotFather</b> (with the blue tick) and press Start. Send{" "}
            <code className="font-mono">/newbot</code>, then a name (e.g. MarketLens) and a username that ends in{" "}
            <code className="font-mono">bot</code>.
          </li>
          <li className="[&>div]:mt-2">
            BotFather answers with a token. Put it in <code className="font-mono">.env</code>:
            <CodeBlock code="TELEGRAM_BOT_TOKEN=your token" inline />
          </li>
          <li>Open your new bot in Telegram, press Start and send it any message (a bot cannot write to you first).</li>
          <li className="[&>div]:mt-2">
            Find your chat ID: run this in the project folder while the bot is not running. It prints something like [987654321].
            <CodeBlock code={FIND_CHAT_ID} label="Find my chat ID" />
          </li>
          <li className="[&>div]:mt-2">
            Put the number in <code className="font-mono">.env</code>, so the bot answers only you:
            <CodeBlock code="TELEGRAM_CHAT_ID=your number" inline />
          </li>
          <li>Restart the API (<code className="font-mono">python -m marketlens.api</code>) and press “Send test message” on this tab.</li>
        </ol>
      </CardContent>
    </Card>
  );
}

// The last message Telegram accepted, and the test button.
function LastMessageCard({ last }) {
  const test = useApiMutation("telegram/test", {
    success: "", invalidate: ["telegram/status"],
    onSuccess: (a) => (a.ok ? toast.success(a.message) : toast.error(a.message)),
  });
  return (
    <Card className="min-w-0">
      <CardHeader><CardTitle>Last message sent</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        {last ? (
          <div className="space-y-1">
            <p className="text-sm whitespace-pre-line wrap-anywhere">{last.message}</p>
            <p className="text-xs text-muted-foreground">
              {formatDate(last.sent_at)} {formatTimeIST(last.sent_at)}
              {last.event ? ` · ${last.event}` : ""}{last.source ? ` · from ${last.source}` : ""}
            </p>
          </div>
        ) : <p className="text-sm text-muted-foreground">No message has been sent yet.</p>}
        <Button onClick={() => test.mutate({})} disabled={test.isPending}>
          <Send aria-hidden="true" /> {test.isPending ? "Sending…" : "Send test message"}
        </Button>
        {test.data && !test.data.ok && <p className="text-sm text-loss wrap-anywhere">{test.data.message}</p>}
      </CardContent>
    </Card>
  );
}

// The two terminal commands that keep the bot and the alert watcher running.
function StartCard({ status }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Start the bot</CardTitle>
        <CardDescription>Each runs in its own terminal and keeps running; Ctrl + C stops it.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        <div className="space-y-1">
          <p>The bot: commands and Confirm / Reject buttons</p>
          <CodeBlock code={status.start_bot} inline />
        </div>
        <div className="space-y-1">
          <p>Check price alerts every minute in market hours</p>
          <CodeBlock code={status.start_watcher} inline />
        </div>
      </CardContent>
    </Card>
  );
}

// What you can send to the bot.
function CommandsCard({ status }) {
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Bot commands</CardTitle>
        <CardDescription>Send these to your bot. It works in {status.mode} mode (TRADING_MODE in .env) and cannot change it.</CardDescription>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm lg:grid-cols-2">
          {status.commands.map((c) => (
            <li key={c.command} className="flex min-w-0 items-start gap-2">
              <Badge variant="secondary" className="font-mono">{c.command}</Badge>
              <span className="min-w-0 text-muted-foreground wrap-anywhere">{c.text}</span>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}

export default function StatusTab({ status, updatedAt }) {
  const elapsed = useElapsed(updatedAt);
  return (
    <div className="min-w-0 space-y-4">
      <ul aria-label="Telegram status" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
        <Tile title="Bot token" dot={status.token_set ? "ok" : "error"} label={status.token_set ? "Set" : "Not set"}
          note="The value is never shown." />
        <Tile title="Chat" dot={status.chat_set ? "ok" : "error"} label={status.chat_set ? "Locked to your chat ID" : "Chat ID not set"}
          note={status.chat_set ? "Messages from anyone else are ignored." : "Not locked to you yet; the bot answers nobody until it is."} />
        <Tile title="Bot (commands, buttons)" {...beatTile(status.bot, status.now, elapsed)} />
        <Tile title="Price alert watcher" {...beatTile(status.watcher, status.now, elapsed)} />
      </ul>
      {!status.configured && <BotFatherCard status={status} />}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <LastMessageCard last={status.last_sent} />
        <StartCard status={status} />
      </div>
      <CommandsCard status={status} />
    </div>
  );
}
