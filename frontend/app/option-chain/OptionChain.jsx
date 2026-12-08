"use client";
// Option Chain & Strategy Builder (module 2), the web version of dashboards/option_chain.py.
//   Tab "Option chain"      (ChainTab):   toolbar, six cards, the chain table, OI and change-in-OI charts
//   Tab "Strategy builder"  (BuilderTab): templates, add leg by rule, the legs table, payoff, cards, Greeks, margin,
//                                         Save / Backtest this / Paper trade
// The open tab, underlying, expiry, strikes each side and template live in the address
// (?tab=builder&underlying=BANKNIFTY&expiry=2026-12-29&width=15&template=iron_condor); the legs live in this
// browser (useBuilder), so a refresh keeps everything. Every number comes from /api/options/... (Python).
import { Link2, Table2, Wrench } from "lucide-react";

import DemoBanner from "@/components/DemoBanner";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import Tabs from "@/components/Tabs";
import { useApi } from "@/lib/queries";
import useHydrated from "@/lib/useHydrated";
import useUrlChoices from "@/lib/useUrlChoices";

import BuilderTab from "./BuilderTab";
import ChainTab from "./ChainTab";

const DEFAULTS = { underlying: "NIFTY", expiry: "", width: 10, template: "long_straddle" };

const HELP = {
  what: "The live option chain (DEMO without Dhan keys) with PCR, max pain and open interest, and a builder for "
    + "multi-leg option strategies: start from a template, click an LTP in the chain, or add a leg by rule.",
  how: "Strikes and spot are in index points, premiums and P&L in Rs, OI in contracts. The payoff chart shows the "
    + "profit or loss in Rs at expiry (solid line) and today (dashed) for each underlying price. Your legs stay in "
    + "this browser until you clear them.",
};

// The expiry to show: the one in the address if the underlying has it, otherwise the nearest.
export function pickExpiry(expiries, wanted) {
  if (!expiries?.length) return "";
  return expiries.some((e) => e.date === wanted) ? wanted : expiries[0].date;
}

export default function OptionChain() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const hydrated = useHydrated();
  const info = useApi("options/underlyings");
  const expiries = useApi(`options/expiries?underlying=${encodeURIComponent(choices.underlying)}`);
  const expiry = pickExpiry(expiries.data?.expiries, choices.expiry);
  const context = { choices, choose, expiry, expiries: expiries.data?.expiries || [],
    underlyings: info.data?.underlyings || [] };

  // "Dhan key not set" (DEMO_MODE=false and no keys) or the API not running: one clear card, no tabs.
  const blocked = info.isError ? info.error : expiries.isError ? expiries.error : null;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={Link2} number={2} title="Option Chain & Strategy Builder" help={HELP}
        description="Live option chain with PCR, max pain and OI, and a multi-leg strategy builder with payoff and Greeks." />
      {!hydrated ? <Loading variant="cards" /> : (
        <>
          <DemoBanner demo={info.data?.demo} />
          {blocked && <ErrorBox error={blocked} title="The option chain is not available"
            onRetry={() => { info.refresh(); expiries.refresh(); }} />}
          {!blocked && (!info.data || !expiries.data) && <Loading variant="cards" text="Loading expiries…" />}
          {!blocked && info.data && expiries.data && (
            <Tabs tabs={[
              { id: "chain", label: "Option chain", icon: Table2, content: <ChainTab {...context} /> },
              { id: "builder", label: "Strategy builder", icon: Wrench, content: <BuilderTab {...context} /> },
            ]} />
          )}
        </>
      )}
    </div>
  );
}
