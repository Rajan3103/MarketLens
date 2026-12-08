"use client";
// Option Simulator (module 5), the web version of dashboards/option_simulator.py: replay a stored day minute by
// minute and practise trading it with virtual money.
//   1. Choose a day (DayCard): underlying, a calendar of stored days, expiry, start time, capital, lot size, costs.
//      A strategy sent from the Options Backtester (?day=...&strategy=<id>) shows that day's backtest trades.
//   2. The player bar (Player): big clock, Play / Pause, steps, speed, time slider; Space and the arrow keys.
//   3. The trading area (Trading): chain near ATM, order ticket, charts, positions, end of day, Save.
//   4. Past sessions (PastSessions).
// The address keeps ?underlying, ?day, ?strategy and ?past; the running session's token stays in this browser
// (useSimulator), so a refresh comes back to it.
import { History } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import DemoBanner from "@/components/DemoBanner";
import ErrorBox from "@/components/ErrorBox";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { apiGet } from "@/lib/api";
import { useApi, useRequest } from "@/lib/queries";
import useHydrated from "@/lib/useHydrated";
import useStoredState from "@/lib/useStoredState";
import useUrlChoices from "@/lib/useUrlChoices";

import DayCard, { Handoff } from "./DayCard";
import PastSessions from "./PastSessions";
import Player from "./Player";
import Trading from "./Trading";
import useSimulator from "./useSimulator";

const DEFAULTS = { underlying: "NIFTY", day: "", strategy: 0, past: 0 };
const SETUP = { expiry: "", start: "09:20", capital: 500000, lot_size: 0, costs: {} };
const HELP = {
  what: "Replays a stored trading day minute by minute so you can practise placing option orders with SL and "
    + "target, like StockMock. Only what was known at the replayed minute is shown.",
  how: "The clock is IST; prices in Rs (the index in points); P&L in Rs after costs. The days come from 3. "
    + "Historical Data Downloader (Expired options). Space plays or pauses, ← and → step one minute.",
};

export default function OptionSimulator() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const hydrated = useHydrated();
  const info = useApi("simulator/options");
  const options = info.data;
  const [setup, setSetup] = useStoredState("marketlens:sim-setup", SETUP);
  const patchSetup = (fields) => setSetup({ ...SETUP, ...setup, ...fields });
  const sim = useSimulator();
  const [problem, setProblem] = useState(null);
  const [saves, setSaves] = useState(0);

  // A strategy sent here: its name, underlying and (with ?day) that day's backtest trades.
  const handoff = useRequest(["sim-handoff", choices.strategy, choices.day],
    () => (choices.strategy ? apiGet(`simulator/handoff?strategy=${choices.strategy}${choices.day ? `&day=${choices.day}` : ""}`) : null),
    { repeat: false });
  const usedHandoff = useRef(0);
  useEffect(() => {                                  // use the strategy's underlying once
    const h = handoff.data;
    if (h && usedHandoff.current !== h.strategy_id) {
      usedHandoff.current = h.strategy_id;
      if (h.underlying !== choices.underlying) choose({ underlying: h.underlying });
    }
  }, [handoff.data, choices.underlying, choose]);

  // Load the day: a new session (409 = nothing stored that day -> the downloader).
  const load = async (body) => {
    setProblem(null);
    setProblem(await sim.start(body));
  };
  const save = async (notes) => {
    await sim.save(notes);
    setSaves((n) => n + 1);
  };
  const s = sim.state;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={History} number={5} title="Option Simulator" help={HELP}
        description="Replay a past day minute by minute and practise trading it with virtual money." />
      {!hydrated || (!options && !info.isError) ? <Loading variant="cards" /> : info.isError ? (
        <ErrorBox error={info.error} title="The simulator is not available" onRetry={info.refresh} />
      ) : (
        <>
          <DemoBanner demo={options.demo} />
          {options.key_note && (
            <Alert className="border-warning/50 bg-warning/10">
              <AlertTitle>Dhan key not set</AlertTitle>
              <AlertDescription className="text-foreground">{options.key_note}</AlertDescription>
            </Alert>
          )}
          {sim.lost && <ErrorBox title="The session ended" message={sim.lost} />}
          {choices.strategy > 0 && <Handoff handoff={handoff} />}
          <DayCard options={options} choices={choices} choose={choose} setup={{ ...SETUP, ...setup }}
            patchSetup={patchSetup} running={Boolean(s)} busy={sim.busy} onLoad={load} problem={problem} />
          {s && (
            <>
              {s.demo && (
                <Alert className="border-warning/50 bg-warning/10">
                  <AlertTitle>DEMO DATA</AlertTitle>
                  <AlertDescription className="text-foreground">
                    This day was made up for practice (the Dhan keys were not set when it was downloaded).
                  </AlertDescription>
                </Alert>
              )}
              <p className="num font-medium">{s.title}</p>
              <Player sim={sim} speeds={options.speeds} />
              <Trading sim={{ ...sim, save }} options={options} />
            </>
          )}
          <PastSessions picked={choices.past} onPick={(id) => choose({ past: id })} saves={saves} />
          <HistoricalNote />
        </>
      )}
    </div>
  );
}
