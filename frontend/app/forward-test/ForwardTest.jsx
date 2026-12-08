"use client";
// Forward Test / Paper Trading (module 6), the web version of dashboards/forward_test.py: run a saved strategy on
// today's market every minute with virtual money, as a background process that keeps going when the browser closes.
//   PAPER banner (always virtual money), DEMO banner and "Dhan key not set" card,
//   a card for a strategy sent here with ?strategy=<id> (from the Options Backtester or the Strategy Library),
//   tabs: Run (RunTab), History vs backtest (HistoryTab), Quick indicator strategy (QuickTab).
// The address keeps ?tab, ?strategy (Run) and ?hist (History), so refresh and Back keep them.
import { History, NotebookPen, Play, Plus, ShieldCheck } from "lucide-react";

import DemoBanner from "@/components/DemoBanner";
import ErrorBox from "@/components/ErrorBox";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import Tabs from "@/components/Tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useApi } from "@/lib/queries";
import useHydrated from "@/lib/useHydrated";
import useUrlChoices from "@/lib/useUrlChoices";

import HistoryTab from "./HistoryTab";
import QuickTab from "./QuickTab";
import RunTab from "./RunTab";

const DEFAULTS = { tab: "run", strategy: 0, hist: 0 };
const HELP = {
  what: "Runs a saved strategy on today's market every minute with virtual money (the paper broker) as a "
    + "background process, so it keeps going when this page or the browser is closed.",
  how: "P&L in Rs after costs, quantities in shares / units, times IST. 'History vs backtest' compares each "
    + "forward-test day with the backtest of the same day.",
};

// The card for a strategy sent here with ?strategy=<id>: selected below, or why it cannot run here.
function Opened({ id }) {
  const opened = useApi(`forward/opened/${id}`);
  if (opened.isError) return <ErrorBox error={opened.error} title="Could not open that strategy" />;
  const o = opened.data;
  if (!o) return null;
  return (
    <Alert className={o.runnable ? "border-profit/40 bg-profit/10" : "border-warning/50 bg-warning/10"}>
      <AlertDescription className="text-foreground">{o.text}</AlertDescription>
    </Alert>
  );
}

export default function ForwardTest() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const hydrated = useHydrated();
  const info = useApi("forward/options");
  const options = info.data;
  const strategies = useApi("forward/strategies");

  // A quick indicator strategy was saved: list it, and (from the toast) open it in the Run tab.
  const onSaved = async (id, { stay = false } = {}) => {
    await strategies.refetch();
    if (!stay) choose({ tab: "run", strategy: id });
  };

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={NotebookPen} number={6} title="Forward Test / Paper Trading" help={HELP}
        description="Run a saved strategy on today's live market with virtual money, minute by minute." />
      {!hydrated || (!options && !info.isError) ? <Loading variant="cards" /> : info.isError ? (
        <ErrorBox error={info.error} title="The forward tester is not available" onRetry={info.refresh} />
      ) : (
        <>
          <Alert className="border-paper/50 bg-paper/10">
            <ShieldCheck className="text-paper" aria-hidden="true" />
            <AlertTitle className="text-paper">PAPER: virtual money only</AlertTitle>
            <AlertDescription className="text-foreground">{options.paper}</AlertDescription>
          </Alert>
          <DemoBanner demo={options.demo} />
          {options.key_note && (
            <Alert className="border-warning/50 bg-warning/10">
              <AlertTitle>Dhan key not set</AlertTitle>
              <AlertDescription className="text-foreground">{options.key_note}</AlertDescription>
            </Alert>
          )}
          {choices.strategy > 0 && <Opened id={choices.strategy} />}
          <Tabs tabs={[
            { id: "run", label: "Run", icon: Play, content: (
              <RunTab options={options} strategies={strategies} choices={choices} choose={choose}
                refreshStrategies={strategies.refetch} />
            ) },
            { id: "history", label: "History vs backtest", icon: History, content: (
              <HistoryTab options={options} strategies={strategies} choices={choices} choose={choose} />
            ) },
            { id: "quick", label: "Quick indicator strategy", icon: Plus, content: (
              <QuickTab options={options} onSaved={onSaved} />
            ) },
          ]} />
          <HistoricalNote />
        </>
      )}
    </div>
  );
}
