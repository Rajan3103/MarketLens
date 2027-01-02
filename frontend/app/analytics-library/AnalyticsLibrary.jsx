"use client";
// Personal Analytics & Strategy Library (module 10).
// Tabs (?tab=): Strategy library, Holdings & P&L, Risk, Trade journal, Performance, Trade calendar,
// Backtest vs reality. All data and maths come from
// /api/library/... (marketlens/api/routes/library.py). The trading-mode banner is always on top, and the
// HistoricalNote is under every tab. Nothing here sends an order.
import { CalendarDays, ChartPie, LibraryBig, NotebookPen, Scale, ShieldAlert, ShieldCheck, TrendingUp, TriangleAlert } from "lucide-react";

import ErrorBox from "@/components/ErrorBox";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import Tabs from "@/components/Tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { useApi } from "@/lib/queries";

import CalendarTab from "./CalendarTab";
import HoldingsTab from "./HoldingsTab";
import JournalTab from "./JournalTab";
import LibraryTab from "./LibraryTab";
import PerformanceTab from "./PerformanceTab";
import RealityTab from "./RealityTab";
import RiskTab from "./RiskTab";

const HELP = {
  what: "Every saved strategy, your holdings and P&L, their risk, a trade journal, your combined performance against "
    + "Nifty 50, a calendar of your trading days, and how your real results compare with the backtests.",
  how: "Money in Rs after brokerage, taxes and slippage; returns and drawdown in %; dates and times in India time. "
    + "Click a strategy or a trade to open it.",
};

// "Mode: PAPER …" in blue, or "Mode: LIVE …" in red (the text comes from the API).
function ModeBanner({ mode }) {
  const Icon = mode.live ? TriangleAlert : ShieldCheck;
  return (
    <Alert className={mode.live ? "border-loss/50 bg-loss/10" : "border-paper/50 bg-paper/10"}>
      <Icon className={mode.live ? "text-loss" : "text-paper"} aria-hidden="true" />
      <AlertDescription className="font-medium text-foreground">{mode.text}</AlertDescription>
    </Alert>
  );
}

export default function AnalyticsLibrary() {
  const info = useApi("library/options");
  const options = info.data;
  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={LibraryBig} number={10} title="Personal Analytics & Strategy Library" help={HELP}
        description="Every strategy, holding, trade and journal note in one place." />
      {info.isError && !options ? <ErrorBox error={info.error} title="The library is not available" onRetry={info.refresh} />
        : !options ? <Loading variant="cards" /> : (
          <>
            <ModeBanner mode={options.mode} />
            <Tabs tabs={[
              { id: "library", label: "Strategy library", icon: LibraryBig, content: <LibraryTab options={options} /> },
              { id: "holdings", label: "Holdings & P&L", icon: ChartPie, content: <HoldingsTab options={options} /> },
              { id: "risk", label: "Risk", icon: ShieldAlert, content: <RiskTab options={options} /> },
              { id: "journal", label: "Trade journal", icon: NotebookPen, content: <JournalTab options={options} /> },
              { id: "performance", label: "Performance", icon: TrendingUp, content: <PerformanceTab options={options} /> },
              { id: "calendar", label: "Trade calendar", icon: CalendarDays, content: <CalendarTab options={options} /> },
              { id: "reality", label: "Backtest vs reality", icon: Scale, content: <RealityTab /> },
            ]} />
            <HistoricalNote />
          </>
        )}
    </div>
  );
}
