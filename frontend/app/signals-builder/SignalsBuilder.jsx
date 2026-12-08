"use client";
// Signals & Indicator Strategy Builder (module 7), the web version of dashboards/signals_builder.py: build entry / exit
// rules from indicators (no code), backtest them, scan a watchlist for where they are true today, export them as
// TradingView Pine Script v6, and see the webhook addresses and the latest alerts. The same rules drive every tab.
//   Tabs: Build & backtest (BuildTab), Scanner (ScanTab), Pine Script export (PineTab), Webhook alerts (WebhookTab).
// The rules live in this browser (useSignalsForm); the address keeps ?tab, ?strategy (opened from the Strategy
// Library), ?rules and ?universe (Scanner) and ?result (the open result tab).
import { Bell, FlaskConical, Ruler, ScanSearch, Trees } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import DemoBanner from "@/components/DemoBanner";
import ErrorBox from "@/components/ErrorBox";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import Tabs from "@/components/Tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { apiGet, apiPost } from "@/lib/api";
import { useApi, useRequest } from "@/lib/queries";
import useHydrated from "@/lib/useHydrated";
import useStoredState from "@/lib/useStoredState";
import useUrlChoices from "@/lib/useUrlChoices";

import BuildTab from "./BuildTab";
import PineTab from "./PineTab";
import ScanTab from "./ScanTab";
import useSignalsForm from "./useSignalsForm";
import WebhookTab from "./WebhookTab";

const DEFAULTS = { tab: "build", strategy: 0, rules: "current", universe: "nifty50" };
const HELP = {
  what: "Builds indicator rules without code (AND / OR), backtests them, scans many stocks and exports TradingView "
    + "Pine Script with webhook alerts.",
  how: "Indicator lengths are in candles of the chosen timeframe (minutes or days), SL / target in % of the entry "
    + "price, P&L in Rs after costs; ▲ entry, ▼ exit on the chart.",
};

// The value, but only after it has stopped changing for `ms` milliseconds.
function useSettled(value, ms = 400) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

export default function SignalsBuilder() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const hydrated = useHydrated();
  const info = useApi("signals/options");
  const options = info.data;
  const edit = useSignalsForm(options?.form);
  const { form, setForm } = edit;
  const settledForm = useSettled(JSON.stringify(form || null));
  const check = useRequest(["signals-describe", settledForm],
    () => (settledForm !== "null" ? apiPost("signals/describe", { form: JSON.parse(settledForm) }) : null), { repeat: false });

  // ?strategy=<id> from the Strategy Library: put its rules in the form (once per strategy).
  const [openedId, setOpenedId] = useStoredState("marketlens:signals-opened", 0);
  const opened = useRequest(["signals-open", choices.strategy],
    () => (choices.strategy ? apiGet(`signals/strategies/${choices.strategy}`) : null), { repeat: false });
  useEffect(() => {
    const o = opened.data;
    if (o && options && openedId !== o.id) {
      setForm(o.form);
      setOpenedId(o.id);
      toast.success(o.text);
    }
  }, [opened.data, options, openedId, setForm, setOpenedId]);

  const ready = hydrated && options && form;
  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={Ruler} number={7} title="Signals & Indicator Strategy Builder" help={HELP}
        description="Rules from indicators, without code: backtest them, scan for them, export them to TradingView." />
      {info.isError ? <ErrorBox error={info.error} title="The Signals builder is not available" onRetry={info.refresh} />
        : !ready ? <Loading variant="cards" /> : (
          <>
            <DemoBanner demo={options.demo} />
            {options.key_note && (
              <Alert className="border-warning/50 bg-warning/10">
                <AlertTitle>Dhan key not set</AlertTitle>
                <AlertDescription className="text-foreground">{options.key_note}</AlertDescription>
              </Alert>
            )}
            {opened.isError && <ErrorBox error={opened.error} title="Could not open that strategy"
              onRetry={() => choose({ strategy: 0 })} />}
            <Tabs tabs={[
              { id: "build", label: "Build & backtest", icon: FlaskConical,
                content: <BuildTab options={options} edit={edit} check={check} /> },
              { id: "scanner", label: "Scanner", icon: ScanSearch,
                content: <ScanTab options={options} form={form} choices={choices} choose={choose} /> },
              { id: "pine", label: "Pine Script export", icon: Trees, content: <PineTab settledForm={settledForm} /> },
              { id: "webhook", label: "Webhook alerts", icon: Bell,
                content: <WebhookTab name={check.data?.ok ? check.data.name.slice(0, 40) : "My strategy"} side={form.side} /> },
            ]} />
            {/* The Scanner tab shows its own note right under the table. */}
            {choices.tab !== "scanner" && <HistoricalNote />}
          </>
        )}
    </div>
  );
}
