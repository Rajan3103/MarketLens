"use client";
// Momentum Engine Backtest vs Nifty (module 8): rank Nifty 50 / Nifty 200 stocks by past momentum, hold the top N,
// compare the result after costs and tax with Nifty 50 buy-and-hold (NIFTYBEES, with dividends).
//   Tabs (?tab=): Backtest (settings, data check, results), Current ranks, Rebalance history (?run= picks the run).
//   ?strategy=<id> opens a saved setup from the Strategy Library (once per strategy).
// The settings and the running jobs are kept in this browser, so a reload or another tab loses nothing.
// The engine is marketlens/momentum/; this page only calls /api/momentum/... (routes/momentum.py).
import { History, ListOrdered, Rocket, Trophy } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import ErrorBox from "@/components/ErrorBox";
import HelpNote from "@/components/HelpNote";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import Tabs from "@/components/Tabs";
import { useApi } from "@/lib/queries";
import useHydrated from "@/lib/useHydrated";
import useStoredState from "@/lib/useStoredState";
import useUrlChoices from "@/lib/useUrlChoices";

import BacktestTab from "./BacktestTab";
import HistoryTab from "./HistoryTab";
import RanksTab from "./RanksTab";

const DEFAULTS = { tab: "backtest", strategy: 0, run: 0 };
const HELP = {
  what: "Backtests a top-N Nifty 50 / Nifty 200 momentum portfolio, rebalanced monthly or weekly, against Nifty 50 "
    + "buy-and-hold; shows today's ranks and every rebalance of a saved run.",
  how: "Lookbacks are in trading days (63 ≈ 3 months), weights in %, values in Rs after costs and tax. Prices come "
    + "from your database (daily, yfinance); missing ones can be downloaded first.",
};

export default function MomentumEngine() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const hydrated = useHydrated();
  const info = useApi("momentum/options");
  const options = info.data;
  const [settings, setSettings] = useStoredState("marketlens:momentum-settings", null);
  const [opened, setOpened] = useStoredState("marketlens:momentum-opened", null);   // {strategy_id, name}
  const saved = useApi(choices.strategy ? `momentum/strategies/${choices.strategy}` : null);

  // First visit: start from the defaults. Missing keys (settings saved by an older version) are filled in.
  useEffect(() => {
    if (options && hydrated && (!settings || !settings.filters)) setSettings(options.defaults);
  }, [options, hydrated, settings, setSettings]);

  // ?strategy=<id>: put the saved setup in the form, once per strategy.
  useEffect(() => {
    const s = saved.data;
    if (s && options && opened?.strategy_id !== s.strategy_id) {
      setSettings({ ...options.defaults, ...s.settings });
      setOpened({ strategy_id: s.strategy_id, name: s.name });
      toast.success(`Opened '${s.name}' from the Strategy Library.`);
    }
  }, [saved.data, options, opened, setSettings, setOpened]);

  const ready = hydrated && options && settings?.filters;
  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={Rocket} number={8} title="Momentum Engine Backtest vs Nifty" help={HELP}
        description="Hold the top-N momentum stocks of Nifty 50 / 200 and compare with Nifty 50 after costs and tax." />
      {info.isError ? <ErrorBox error={info.error} title="The Momentum Engine is not available" onRetry={info.refresh} />
        : !ready ? <Loading variant="cards" /> : (
          <>
            {saved.isError && <ErrorBox error={saved.error} title="Could not open that strategy"
              onRetry={() => choose({ strategy: 0 })} />}
            <Tabs tabs={[
              { id: "backtest", label: "Backtest", icon: Trophy, content: (
                <BacktestTab settings={settings} setSettings={setSettings} options={options} opened={opened}
                  onForget={() => { setOpened(null); choose({ strategy: 0 }); }} />) },
              { id: "ranks", label: "Current ranks", icon: ListOrdered, content: <RanksTab settings={settings} /> },
              { id: "history", label: "Rebalance history", icon: History, content: (
                <HistoryTab runId={choices.run} onPick={(run) => choose({ run })} />) },
            ]} />
          </>
        )}
      <HelpNote title="How does the momentum engine work?">
        <p>At the close of the last trading day of each month (or week) every stock gets a <strong>momentum
          score</strong>: its average return over the chosen periods (3, 6 and 12 months by default), leaving out the
          latest month. Stocks must also be above their 200-day average and, optionally, trade enough each day.</p>
        <p>The portfolio holds the <strong>top N</strong>. A stock already held is kept while it stays in the
          <strong> top M</strong>, which cuts trading and costs. Trades happen at the close of the <em>next</em> trading
          day, so the backtest never uses a price it could not have known.</p>
        <p>With the Nifty 50 filter on, nothing is bought while Nifty 50 is below its 200-day average; the money waits
          in LIQUIDBEES (or cash). Costs are equity-delivery charges plus slippage; capital gains tax is paid at each
          rebalance.</p>
        <p>The stock lists are today&apos;s index members, so stocks that dropped out of the index in the past are
          missing (survivorship bias). Real results would usually have been a little lower.</p>
      </HelpNote>
      {/* The Backtest tab's results carry their own note. */}
      {choices.tab !== "backtest" && <HistoricalNote />}
    </div>
  );
}
