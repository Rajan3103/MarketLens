"use client";
// ETF Momentum Portfolio (module 9), the web version of dashboards/etf_momentum.py: hold the top K NSE ETFs by
// momentum, rebalanced monthly or weekly, after costs and Indian capital gains tax, against Nifty 50 (NIFTYBEES).
//   Settings card (SettingsCard), then problems from POST /api/etf/validate above the tabs, then the tabs (?tab=):
//   Backtest, Check a claim (?claim, ?cfrom, ?cto), Parameter sweep (30 backtests), Current signal.
//   ?strategy=<id> opens a saved setup from the Strategy Library (once per strategy).
// The settings and the jobs are kept in this browser, so a reload or switching tabs loses nothing. The learning note
// is at the top; every result (backtest, claim, sweep, signal) also ends with the HistoricalNote.
import { FlaskConical, Grid3x3, MapPin, SearchCheck, ShoppingBasket } from "lucide-react";
import { useEffect } from "react";
import { toast } from "sonner";

import DemoBanner from "@/components/DemoBanner";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import Tabs from "@/components/Tabs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { apiPost } from "@/lib/api";
import { useApi, useRequest } from "@/lib/queries";
import useHydrated from "@/lib/useHydrated";
import useStoredState from "@/lib/useStoredState";
import useUrlChoices from "@/lib/useUrlChoices";

import BacktestTab from "./BacktestTab";
import ClaimTab from "./ClaimTab";
import SettingsCard from "./SettingsCard";
import SignalTab from "./SignalTab";
import SweepTab from "./SweepTab";
import useSettled from "./useSettled";

const DEFAULTS = { tab: "backtest", strategy: 0, claim: 670, cfrom: "", cto: "" };
const HELP = {
  what: "Holds the top K ETFs by momentum, rebalanced monthly or weekly, after costs and Indian capital gains tax, "
    + "against Nifty 50; also checks a claimed return and sweeps the settings.",
  how: "Lookbacks in trading days, returns and CAGR in % a year, values in Rs; signals at a month's (week's) last "
    + "close, trades at the next day's close.",
};

export default function EtfMomentum() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const hydrated = useHydrated();
  const info = useApi("etf/options");
  const options = info.data;
  const [settings, setSettings] = useStoredState("marketlens:etf-settings", null);
  const [openedId, setOpenedId] = useStoredState("marketlens:etf-opened", 0);
  const saved = useApi(choices.strategy ? `etf/strategies/${choices.strategy}` : null);

  // First visit (or settings from an older version): start from the defaults.
  useEffect(() => {
    if (options && hydrated && (!settings || !settings.costs || !Array.isArray(settings.symbols))) setSettings(options.defaults);
  }, [options, hydrated, settings, setSettings]);

  // ?strategy=<id>: put the saved setup in the form, once per strategy.
  useEffect(() => {
    const s = saved.data;
    if (s && options && openedId !== s.id) {
      setSettings({ ...options.defaults, ...s.settings });
      setOpenedId(s.id);
      toast.success(s.text);
    }
  }, [saved.data, options, openedId, setSettings, setOpenedId]);

  // The problems with the settings (shown above the tabs), checked once typing stops.
  const settled = useSettled(JSON.stringify(settings || null));
  const check = useRequest(["etf-validate", settled],
    () => (settled !== "null" ? apiPost("etf/validate", { settings: JSON.parse(settled) }) : null), { repeat: false });
  const problems = check.data?.problems || [];
  const ok = check.data?.ok === true && settled === JSON.stringify(settings);

  const ready = hydrated && options && settings?.costs;
  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={ShoppingBasket} number={9} title="ETF Momentum Portfolio" help={HELP}
        description="Rotate among NSE ETFs by momentum: hold the top K, park empty slots in LIQUIDBEES or cash." />
      <Alert className="border-primary/40 bg-primary/5">
        <AlertDescription className="text-foreground">
          <strong>{options?.future_note || "Past results are not a promise of future returns."}</strong> Historical
          analysis for learning, not a live trading recommendation.
        </AlertDescription>
      </Alert>
      {info.isError ? <ErrorBox error={info.error} title="The ETF Momentum page is not available" onRetry={info.refresh} />
        : !ready ? <Loading variant="cards" /> : (
          <>
            {options.is_demo && (
              <div className="space-y-2">
                <DemoBanner demo />
                <p className="text-sm text-muted-foreground">{options.demo_text}</p>
              </div>
            )}
            {saved.isError && <ErrorBox error={saved.error} title="Could not open that strategy" onRetry={() => choose({ strategy: 0 })} />}
            <SettingsCard value={settings} onChange={setSettings} options={options} onReset={() => setSettings(options.defaults)} />
            {problems.length > 0 && <ErrorBox title="Fix the settings first" message={problems.join(" · ")} />}
            {check.isError && <ErrorBox error={check.error} title="Could not check the settings" onRetry={check.refresh} />}
            <Tabs tabs={[
              { id: "backtest", label: "Backtest", icon: FlaskConical,
                content: <BacktestTab settings={settings} ok={ok} openedName={saved.data?.name} /> },
              { id: "claim", label: "Check a claim", icon: SearchCheck,
                content: <ClaimTab settings={settings} ok={ok} options={options} choices={choices} choose={choose} /> },
              { id: "sweep", label: "Parameter sweep (30 backtests)", icon: Grid3x3,
                content: <SweepTab settings={settings} ok={ok} options={options} /> },
              { id: "signal", label: "Current signal", icon: MapPin,
                content: <SignalTab settled={settled} ok={check.data?.ok === true} /> },
            ]} />
          </>
        )}
    </div>
  );
}
