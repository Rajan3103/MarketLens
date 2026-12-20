"use client";
// Tab "Limits": the daily limit (MAX_DAILY_LOSS_RS) and each strategy's limit as progress bars
// (amber over 70 % used, red over 90 %), the kill switch (type STOP), its release, and Square off all (type SQUARE OFF).
// Data: GET /api/live/limits, every 10 s while the page is visible.
import { LockOpen, OctagonX } from "lucide-react";

import DangerButton from "@/components/DangerButton";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import { Bar } from "@/components/ProgressBar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatRs, pnlClass } from "@/lib/format";
import { useApi, useApiMutation } from "@/lib/queries";

const CHANGED = ["live/limits", "live/status", "live/deployments", "live/monitor"];

// Green, then amber over 70 % of the limit and red over 90 % (used is 0 to 1).
const toneOf = (used) => (used > 0.9 ? "red" : used > 0.7 ? "amber" : "green");

// One limit: name, today's P&L, the limit, and the bar of how much is used.
function Limit({ name, pnl, limit, used }) {
  return (
    <div className="space-y-1.5">
      <p className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
        <span className="font-medium wrap-anywhere">{name}</span>
        <span className="num">
          <span className={pnlClass(pnl)}>{formatRs(pnl, 0, true)}</span>
          <span className="text-muted-foreground"> · limit {limit ? formatRs(limit, 0) : "none"}</span>
        </span>
      </p>
      <Bar value={used * 100} tone={toneOf(used)} label={limit ? "Limit used" : "No limit set"} />
    </div>
  );
}

// The kill switch: ON (type STOP) or, while it is on, Release.
function KillCard({ kill }) {
  const on = useApiMutation("live/kill", { success: (a) => a.message, invalidate: CHANGED });
  const off = useApiMutation("live/unkill", { success: (a) => a.message, invalidate: CHANGED });
  return (
    <Card className="border-loss/50">
      <CardHeader><CardTitle>Kill switch: stop all trading</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Blocks every new order for the rest of the day. Exits of open positions (SL, target, Stop) still go through.
        </p>
        {kill.on ? (
          <>
            <p className="text-sm font-semibold text-loss">ON{kill.reason ? `: ${kill.reason}` : ""}</p>
            <DangerButton label="Release kill switch" icon={LockOpen} variant="outline" size="lg"
              tick="New orders are allowed again, for every running strategy." onConfirm={() => off.mutateAsync({}).catch(() => {})} />
          </>
        ) : (
          <DangerButton label="Kill switch ON" icon={OctagonX} size="lg" className="h-14 w-full text-base" confirmWord="STOP" exact
            tick="Every new order is blocked for the rest of the day." onConfirm={() => on.mutateAsync({ confirm: "KILL" }).catch(() => {})} />
        )}
      </CardContent>
    </Card>
  );
}

// Square off all: closes everything, with its own word to type; the answer stays on the card.
function SquareOffCard({ live }) {
  const all = useApiMutation("live/square-off", { success: "", invalidate: CHANGED });
  return (
    <Card className="border-loss/50">
      <CardHeader><CardTitle>Square off all</CardTitle></CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {live ? "Sends Dhan's exit-all (every position, pending orders cancelled)" : "Closes every paper position at its last price"},
          switches the kill switch on and stops every deployed strategy.
        </p>
        <DangerButton label="Square off all" size="lg" className="h-14 w-full text-base" confirmWord="SQUARE OFF" exact
          tick="Every open position is closed now, the kill switch goes on and every deployed strategy stops."
          onConfirm={() => all.mutateAsync({ confirm: "SQUARE OFF" }).catch(() => {})} />
        {all.data && <Alert className="border-warning/50 bg-warning/10"><AlertDescription className="text-foreground wrap-anywhere">{all.data.message}</AlertDescription></Alert>}
        {all.isError && <ErrorBox error={all.error} title="Square off did not finish: check your positions" />}
      </CardContent>
    </Card>
  );
}

export default function LimitsTab({ status }) {
  const query = useApi("live/limits", { refreshSeconds: 10 });
  const data = query.data;
  return (
    <div className="min-w-0 space-y-6">
      {query.isError && <ErrorBox error={query.error} title="Could not read today's loss limits" onRetry={query.refresh} />}
      {!data && !query.isError && <Loading variant="cards" />}
      {data && (
        <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Daily loss limit</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Limit name="All strategies today" {...data.daily} />
              <p className="text-xs text-muted-foreground">
                From MAX_DAILY_LOSS_RS in .env. When it is reached the kill switch switches on by itself
                {data.square_off_on_kill ? " and every position is closed (SQUARE_OFF_ON_KILL=true)." : "; open positions stay (SQUARE_OFF_ON_KILL=false)."}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Per-strategy loss limits</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              {data.strategies.length === 0 && <p className="text-sm text-muted-foreground">No strategy has traded today.</p>}
              {data.strategies.map((p) => <Limit key={p.strategy_id} name={p.strategy} pnl={p.pnl} limit={p.limit} used={p.used} />)}
            </CardContent>
          </Card>
        </div>
      )}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <KillCard kill={status.kill_switch} />
        <SquareOffCard live={status.live} />
      </div>
    </div>
  );
}
