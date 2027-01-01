"use client";
// Live Market Overview (module 1):
//   1. index tiles, Nifty 50 breadth and top 5 gainers / losers          (LiveSection, /api/market/snapshot)
//   2. sector heatmap over 1 day / 1 week / 1 month                      (SectorHeatmap, /api/market/sectors)
//   3. price chart with averages, crossovers, MA200, Bollinger, RSI      (ChartSection, /api/market/history)
// Everything asks again every 60 seconds only while /api/market/status says Open and this tab is visible.
// The choices live in the address: ?symbol=TCS.NS&period=2y&fast=10&slow=30&ma200=true&bb=true&window=1w
import { ChartCandlestick, Clock } from "lucide-react";

import DemoBanner from "@/components/DemoBanner";
import PageHeader from "@/components/PageHeader";
import StatusDot from "@/components/StatusDot";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDate, formatTimeIST } from "@/lib/format";
import { useApi } from "@/lib/queries";
import useHydrated from "@/lib/useHydrated";
import useUrlChoices from "@/lib/useUrlChoices";

import ChartSection from "./ChartSection";
import LiveSection, { LivePlaceholder } from "./LiveSection";
import SectorHeatmap from "./SectorHeatmap";

const DEFAULTS = { symbol: "RELIANCE.NS", period: "1y", fast: 20, slow: 50, ma200: false, bb: false, window: "1d" };
// Without the Dhan keys this page uses Yahoo Finance: real prices, just late (never made-up DEMO prices).
const NO_KEY_NOTE = "These are real prices from Yahoo Finance, about 15 minutes late (free, no key needed). Add "
  + "DHAN_CLIENT_ID and DHAN_ACCESS_TOKEN to .env for live prices from Dhan.";

const MARKET_DOT = { open: "ok", pre_open: "warn", closed: "off", holiday: "off" };

const HELP = {
  what: "Index tiles, Nifty 50 breadth and top movers, a sector heatmap and a daily (or 1-day, 5-minute) price chart with moving "
    + "averages, RSI and volume. Prices come from Dhan when its keys are set, otherwise from yfinance (about 15 "
    + "minutes late). To change the ticker, search a name or type a symbol: NSE shares end with .NS (INFY.NS), "
    + "^NSEI is the Nifty 50; pick a period in the strip above the chart (1 day to All time; each shows the % change over it). The address keeps your choices.",
  how: "Changes are from yesterday's close. On the chart a green ▲ Buy arrow marks the day the fast average "
    + "crossed above the slow one and a red ▼ Sell arrow the day it crossed below. A crossover is a past event "
    + "worked out from old prices, not a buy or sell recommendation.",
};

// "Market Open · Last updated 10:42 IST · refreshes every 60 s while the market is open".
function UpdatedLine({ market, open }) {
  const snapshot = useApi("market/snapshot");                 // the same answer LiveSection uses (shared)
  const asOf = snapshot.data?.snapshot?.as_of;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {market && <StatusDot status={MARKET_DOT[market.state] || "off"} label={`NSE ${market.label}: ${market.reason}`} />}
      {asOf && (
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="flex items-center gap-1.5 text-muted-foreground" tabIndex={0}>
              <Clock className="size-3.5" aria-hidden="true" />
              Last updated <span className="num text-foreground">{formatTimeIST(asOf)}</span>
            </span>
          </TooltipTrigger>
          <TooltipContent>{formatDate(asOf)} {formatTimeIST(asOf)}</TooltipContent>
        </Tooltip>
      )}
      <span className="text-xs text-muted-foreground">
        {open ? "Refreshes every 60 s while the market is open and this tab is visible."
          : "Refreshes every 60 s while the market is open; it is not open now, so nothing refreshes."}
      </span>
    </div>
  );
}

export default function MarketOverview() {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const market = useApi("market/status", { refreshSeconds: 60 });
  const health = useApi("health");                        // shared with the top bar: are the Dhan keys missing?
  const open = market.data?.state === "open";
  const hydrated = useHydrated();

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={ChartCandlestick} number={1} title="Live Market Overview" help={HELP}
        description="Indices, Nifty 50 breadth and movers, sectors, and a daily price chart with crossovers." />
      {/* the data sections start after the first paint (cached answers never clash with the server's HTML), once the
          banner and the market line above them are known, so nothing is pushed down afterwards */}
      {hydrated && health.isFetched && market.isFetched ? (
        <>
          {health.data?.demo && <DemoBanner demo={false} note={NO_KEY_NOTE} />}
          <UpdatedLine market={market.data} open={open} />
          <LiveSection open={open} />
          <SectorHeatmap open={open} windowId={choices.window} onWindow={(w) => choose({ window: w })} />
          <ChartSection open={open} choices={choices} choose={choose} />
        </>
      ) : <LivePlaceholder />}
    </div>
  );
}
