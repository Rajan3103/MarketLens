"use client";
// Live Algo Trading & Bot Monitor (module 11), the web version of dashboards/live_trading.py: mode banner, health
// strip, a warning when the live runner is not running, and four tabs (?tab=deploy|monitor|limits|errors).
// Everything refreshes every 10 seconds while the page is visible. ?strategy=<id> (Strategy Library -> Deploy live)
// picks that strategy on the Deploy tab. Paper or live follows TRADING_MODE in .env; this page cannot change it.
// In LIVE mode a thin red border runs around the whole window.
import { Activity, Bot, Gauge, Play, Rocket, ScrollText, TriangleAlert } from "lucide-react";

import DangerButton from "@/components/DangerButton";
import ErrorBox from "@/components/ErrorBox";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import Tabs from "@/components/Tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useApi, useApiMutation } from "@/lib/queries";

import DeployTab from "./DeployTab";
import ErrorsTab from "./ErrorsTab";
import { HealthStrip, KillWarning, LoginHelp, ModeBanner } from "./HealthStrip";
import LimitsTab from "./LimitsTab";
import MonitorTab from "./MonitorTab";

const HELP = {
  what: "Deploys strategies from the library, watches them run (paper or live by TRADING_MODE) and stops everything "
    + "when needed. Every order goes through the order service: risk checks, kill switch, Confirm in live mode.",
  how: "P&L and loss limits in Rs (bars show % of the limit used), times IST, quantities in lots × lot size; live needs "
    + "a saved backtest and 10 forward-test days.",
};

// The warning (with a start button) when the live runner is not running. In LIVE mode starting it asks first.
function RunnerWarning({ live }) {
  const start = useApiMutation("live/runner/start", { success: (a) => a.message, invalidate: ["live/status"] });
  const label = "Start the live runner";
  return (
    <Alert className="border-warning/50 bg-warning/10">
      <TriangleAlert className="text-warning" aria-hidden="true" />
      <AlertTitle>The live runner is not running, so deployed strategies do not trade</AlertTitle>
      <AlertDescription className="space-y-3 text-foreground">
        <p>
          Start it here, or in a terminal: <code className="font-mono text-xs wrap-anywhere">python -m marketlens.trading.live_runner</code>{" "}
          (add <code className="font-mono text-xs">--once</code> for a single cycle).
        </p>
        {live ? (
          <DangerButton label={label} icon={Play} size="sm" tick="Every running deployment can send REAL orders to Dhan once the runner works."
            onConfirm={() => start.mutateAsync({}).catch(() => {})} />
        ) : (
          <Button size="sm" onClick={() => start.mutate({})} disabled={start.isPending}><Play aria-hidden="true" /> {label}</Button>
        )}
        {start.data && <p>{start.data.message}</p>}
      </AlertDescription>
    </Alert>
  );
}

export default function LiveTrading() {
  const query = useApi("live/status", { refreshSeconds: 10 });
  const status = query.data;
  const dbOk = status?.cards.database.ok;
  return (
    <div className="min-w-0 space-y-6">
      {status?.live && <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 border-2 border-loss" />}
      <PageHeader icon={Bot} number={11} title="Live Algo Trading & Bot Monitor" help={HELP}
        description="Deploy strategies, watch them run, and stop everything when needed. Refreshes every 10 seconds." />
      {query.isError && (
        <ErrorBox error={query.error} onRetry={query.refresh}
          title={status ? "The status below is old: the API did not answer" : "Could not read the trading status"} />
      )}
      {!status && !query.isError && <Loading variant="cards" />}
      {status && (
        <>
          <ModeBanner status={status} />
          <KillWarning kill={status.kill_switch} />
          <HealthStrip status={status} updatedAt={query.dataUpdatedAt} />
          {dbOk && !status.cards.runner.alive && <RunnerWarning live={status.live} />}
          <LoginHelp status={status} />
          {dbOk ? (
            <Tabs tabs={[
              { id: "deploy", label: "Deploy", icon: Rocket, content: <DeployTab status={status} /> },
              { id: "monitor", label: "Monitor", icon: Activity, content: <MonitorTab status={status} /> },
              { id: "limits", label: "Limits", icon: Gauge, content: <LimitsTab status={status} /> },
              { id: "errors", label: "Errors", icon: ScrollText, content: <ErrorsTab /> },
            ]} />
          ) : (
            <ErrorBox title="The database is not connected"
              message={`Nothing can be deployed or monitored. Start PostgreSQL and check DATABASE_URL in .env. ${status.cards.database.text}`} />
          )}
        </>
      )}
      <HistoricalNote />
    </div>
  );
}
