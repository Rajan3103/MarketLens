"use client";
// The top of the page: the PAPER / LIVE banner (with AUTO_TRADE and the market), the kill-switch warning, and the
// health strip: trading mode, kill switch, live runner, Dhan login, scheduler, Telegram bot, API server and database,
// each a coloured dot with a word and "last seen 20 s ago". Data: GET /api/live/status.
import { ChevronDown, KeyRound, OctagonX, ShieldCheck, TriangleAlert } from "lucide-react";

import CodeBlock from "@/components/CodeBlock";
import StatusDot from "@/components/StatusDot";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { formatDate, formatTimeIST } from "@/lib/format";
import { useApiMutation } from "@/lib/queries";
import { agoText, useElapsed } from "@/lib/useAgo";

// "LIVE: real money" on solid red, or "PAPER: virtual money" in blue.
export function ModeBanner({ status }) {
  const live = status.live;
  const Icon = live ? TriangleAlert : ShieldCheck;
  return (
    <div className={`flex items-start gap-3 rounded-xl border px-5 py-4 ${live ? "border-loss bg-loss text-loss-foreground"
      : "border-paper/50 bg-paper/10"}`}>
      <Icon className={`mt-1 size-6 shrink-0 ${live ? "" : "text-paper"}`} aria-hidden="true" />
      <div className="min-w-0">
        <p className={`text-xl font-bold ${live ? "" : "text-paper"}`}>{live ? "LIVE: real money" : "PAPER: virtual money"}</p>
        <p className="text-sm">
          {status.auto_trade ? "AUTO_TRADE on: live orders go without asking"
            : "AUTO_TRADE off: every live order waits for your Confirm"}
          {" · "}{status.market_open ? "Market open" : "Market closed"}
        </p>
      </div>
    </div>
  );
}

// Shown under the banner while the kill switch is on.
export function KillWarning({ kill }) {
  if (!kill.on) return null;
  return (
    <Alert className="border-loss/50 bg-loss/10">
      <OctagonX className="text-loss" aria-hidden="true" />
      <AlertTitle>Kill switch is ON{kill.reason ? ` (${kill.reason})` : ""}</AlertTitle>
      <AlertDescription className="text-foreground">
        No new orders today. Exits (SL / target / Stop) still go through. Release it in the Limits tab.
      </AlertDescription>
    </Alert>
  );
}

// One item of the strip: title, dot with a word, and when it was last seen.
function Item({ title, dot, label, seen }) {
  return (
    <li className="min-w-0 space-y-1 bg-card p-3">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{title}</p>
      <StatusDot status={dot} label={label} className="items-start font-medium [&>span:first-child]:mt-1.5 [&>span:first-child]:shrink-0" />
      <p className="num text-xs text-muted-foreground">{seen}</p>
    </li>
  );
}

// The dot, word and "last seen" of a background process from its heartbeat.
function beatItem(card, now, elapsed) {
  if (card.state === "never" || !card.at) return { dot: "off", label: "Never started", seen: "never seen" };
  const age = (new Date(now) - new Date(card.at)) / 1000 + elapsed;
  const alive = card.state === "alive";
  return { dot: alive ? "ok" : "error", label: alive ? "Running" : "Not answering", seen: `last seen ${agoText(age)}` };
}

// Today's Dhan login as dot, word and "last checked".
function loginItem(login, now, elapsed) {
  const seen = login.checked_at ? `last checked ${agoText((new Date(now) - new Date(login.checked_at)) / 1000 + elapsed)}` : "not checked today";
  if (login.ok) {
    return { dot: "ok", seen, label: `Valid${login.expiry ? ` until ${formatDate(login.expiry)} ${formatTimeIST(login.expiry)}` : ""}` };
  }
  if (!login.key_set) return { dot: "off", label: "Key not set", seen };
  if (login.status === "not checked") return { dot: "warn", label: "Not checked today", seen };
  return { dot: "error", label: login.status, seen };
}

// The strip itself (2 across on phones, 4 on wide screens).
export function HealthStrip({ status, updatedAt }) {
  const elapsed = useElapsed(updatedAt);
  const c = status.cards;
  const here = `last seen ${agoText(elapsed)}`;               // things this very answer proves
  const telegram = beatItem(c.telegram, status.now, elapsed);
  return (
    <ul aria-label="Health" className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
      <Item title="Trading mode" dot={status.live ? "error" : "ok"} label={status.live ? "LIVE: real money" : "PAPER"} seen={here} />
      <Item title="Kill switch" dot={status.kill_switch.on ? "error" : "ok"}
        label={status.kill_switch.on ? "ON: no new orders" : "Off: orders allowed"} seen={here} />
      <Item title="Live runner" {...beatItem(c.runner, status.now, elapsed)} />
      <Item title="Dhan login" {...loginItem(c.login, status.now, elapsed)} />
      <Item title="Scheduler" {...beatItem(c.scheduler, status.now, elapsed)} />
      <Item title="Telegram bot" {...telegram}
        label={`${telegram.label}${c.telegram.configured ? "" : " · keys not set"}`} />
      <Item title="API server" dot={c.api.ok ? "ok" : "error"} label={c.api.text} seen={here} />
      <Item title="Database" dot={c.database.ok ? "ok" : "error"} label={c.database.ok ? "Connected" : "Not connected"} seen={here} />
    </ul>
  );
}

// When today's Dhan login is not valid: the renew steps and "Check the login now" (open by itself in LIVE mode).
export function LoginHelp({ status }) {
  const login = status.cards.login;
  const check = useApiMutation("live/login/check", { success: "", invalidate: ["live/status"] });
  if (login.ok) return null;
  const answer = check.data;
  return (
    <Collapsible defaultOpen={status.live} className="rounded-xl border border-warning/50 bg-warning/10">
      <CollapsibleTrigger className="group flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm font-medium focus-visible:outline-2">
        <KeyRound className="size-4 shrink-0 text-warning" aria-hidden="true" />
        <span className="flex-1">
          {login.key_set ? "Dhan login not valid today: how to renew (needs you, because of 2FA)"
            : "Dhan key not set: paper trading works with DEMO prices; how to add the key"}
        </span>
        <ChevronDown className="size-4 transition-transform group-data-[state=open]:rotate-180" aria-hidden="true" />
      </CollapsibleTrigger>
      <CollapsibleContent className="min-w-0 space-y-3 px-4 pb-4 text-sm">
        {login.status !== "not checked" && <p>{login.status}: {login.text}</p>}
        <CodeBlock code={login.renew_steps} label="Renew steps" />
        <Button variant="outline" size="sm" onClick={() => check.mutate({})} disabled={check.isPending}>
          {check.isPending ? "Checking…" : "Check the login now"}
        </Button>
        {answer && <p className={`font-medium ${answer.ok ? "text-profit" : "text-loss"}`}>{answer.status}: {answer.message}</p>}
      </CollapsibleContent>
    </Collapsible>
  );
}
