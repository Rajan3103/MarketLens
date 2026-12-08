"use client";
// Historical Data Downloader (module 3), the web version of dashboards/options_downloader.py.
//   Tab "Latest option chain"      (ChainTab):    underlying, expiry, strikes, Refresh, 4 cards, the chain, snapshot
//   Tab "Expired options"          (ExpiredTab):  download and store 1-minute bars (job), preview a day, exports
//   Tab "Stocks, ETFs & indices"   (PricesTab):   free daily prices (job), closes chart, last 200 rows
//   Tab "Intraday candles (Dhan)"  (IntradayTab): index / futures / stock candles (job), CSV, chart
//   Card "What is stored" (StoredCard) under the tabs.
// The open tab and the main choices live in the address; the running downloads' job ids live in this browser
// (shared.jsx), so you can leave the page and come back to the same progress bar. Data: /api/downloader/...
import { CalendarClock, CandlestickChart, Download, History, LineChart } from "lucide-react";

import DemoBanner from "@/components/DemoBanner";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import Tabs from "@/components/Tabs";
import { useApi } from "@/lib/queries";
import useHydrated from "@/lib/useHydrated";
import useUrlChoices from "@/lib/useUrlChoices";

import ChainTab from "./ChainTab";
import ExpiredTab from "./ExpiredTab";
import IntradayTab from "./IntradayTab";
import PricesTab from "./PricesTab";
import StoredCard from "./StoredCard";

// Every choice kept in the address, with its default ("" dates mean "the usual default for that field").
const DEFAULTS = {
  underlying: "NIFTY", expiry: "", width: 10,
  from: "", to: "", flag: "weekly", strikes: 10, types: "CE,PE", interval: 1, day: "",
  pmode: "single", symbol: "RELIANCE", universe: "nifty50", pfrom: "", pto: "",
  ikind: "index", index: "NIFTY", futof: "NIFTY", fut: "", stock: "RELIANCE", tf: "5 min", ifrom: "", ito: "",
};

const HELP = {
  what: "Downloads market data and stores it in the database for the other modules: the latest option chain, "
    + "1-minute bars of expired options (used by the Options Backtester and Option Simulator), free daily prices of "
    + "stocks, ETFs and indices (Yahoo Finance), and intraday candles from Dhan.",
  how: "Slow downloads run in the background with a progress bar and Cancel: you can leave the page and come back. "
    + "Starting the same download again resumes it, because days already stored are skipped. Strikes and spot are "
    + "in index points, prices in Rs, OI in contracts. Without Dhan keys the option and intraday data is DEMO data "
    + "and every table, chart and file says so.",
};

export default function Downloader() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const hydrated = useHydrated();
  const status = useApi("downloader/status");
  const s = status.data;
  const context = { choices, choose, status: s };

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={Download} number={3} title="Historical Data Downloader" help={HELP}
        description="Download option chains, expired options, daily prices and intraday candles, and store them for backtests." />
      {!hydrated ? <Loading variant="cards" /> : (
        <>
          <DemoBanner demo={s?.demo} />
          {status.isError && <ErrorBox error={status.error} title="The downloader is not available" onRetry={status.refresh} />}
          {!s && !status.isError && <Loading variant="cards" text="Loading the choices…" />}
          {s && (
            <Tabs tabs={[
              { id: "chain", label: "Latest option chain", icon: CalendarClock, content: <ChainTab {...context} /> },
              { id: "expired", label: "Expired options", icon: History, content: <ExpiredTab {...context} /> },
              { id: "prices", label: "Stocks, ETFs & indices", icon: LineChart, content: <PricesTab {...context} /> },
              { id: "intraday", label: "Intraday candles (Dhan)", icon: CandlestickChart,
                content: <IntradayTab {...context} /> },
            ]} />
          )}
          <StoredCard />
        </>
      )}
    </div>
  );
}
