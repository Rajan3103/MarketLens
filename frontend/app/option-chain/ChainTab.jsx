"use client";
// Tab "Option chain": Underlying, Expiry (with its weekday), strikes each side of ATM (5-20), Refresh with the last
// update time, six cards, the chain table (ChainTable) and the OI / change-in-OI charts.
// Data: GET /api/options/chain. It asks again every 60 s while the market is Open and this tab is visible;
// Refresh asks the API to fetch a new chain at once (refresh=true).
import { useQueryClient } from "@tanstack/react-query";
import { Clock, RefreshCw } from "lucide-react";
import { useTheme } from "next-themes";
import { useMemo, useState } from "react";
import { toast } from "sonner";

import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import PlotlyChart from "@/components/PlotlyChart";
import SelectField from "@/components/SelectField";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { apiGet } from "@/lib/api";
import { readChartTheme } from "@/lib/chartTheme";
import { formatDate, formatNumber, formatPct, formatRs, formatTimeIST } from "@/lib/format";
import { useApi } from "@/lib/queries";

import ChainTable from "./ChainTable";
import useBuilder from "./useBuilder";

// The chain's address for the current choices (null until an expiry is known).
export function chainPath(underlying, expiry, width = 10) {
  if (!expiry) return null;
  return `options/chain?${new URLSearchParams({ underlying, expiry, width: String(width) })}`;
}

// Underlying, Expiry, strikes each side, Refresh and the last update time.
function Toolbar({ choices, choose, expiry, expiries, underlyings, chain, onRefresh, refreshing, open }) {
  const [width, setWidth] = useState([choices.width]);
  const [seen, setSeen] = useState(choices.width);
  if (seen !== choices.width) {                          // the address changed (Back): follow it
    setSeen(choices.width);
    setWidth([choices.width]);
  }
  return (
    <Card>
      <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <SelectField id="oc-underlying" label="Underlying" value={choices.underlying}
          options={underlyings.map((u) => ({ value: u.name, label: `${u.name} (lot ${u.lot_size})` }))}
          onChange={(v) => choose({ underlying: v, expiry: "" })} />
        <SelectField id="oc-expiry" label="Expiry" value={expiry}
          options={expiries.map((e) => ({ value: e.date, label: e.label }))}
          onChange={(v) => choose({ expiry: v })} />
        <FormField label={`Strikes each side of ATM: ${width[0]}`} unit="strikes" htmlFor="oc-width">
          <Slider id="oc-width" min={5} max={20} step={1} value={width} onValueChange={setWidth}
            onValueCommit={(v) => choose({ width: v[0] })} aria-label="Strikes each side of ATM" className="py-2" />
        </FormField>
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={onRefresh} disabled={refreshing}>
            <RefreshCw className={refreshing ? "animate-spin" : ""} aria-hidden="true" /> Refresh
          </Button>
          {chain?.as_of && (
            <Tooltip>
              <TooltipTrigger asChild>
                <span className="flex items-center gap-1 text-xs text-muted-foreground" tabIndex={0}>
                  <Clock className="size-3.5" aria-hidden="true" /> Updated <span className="num">{formatTimeIST(chain.as_of)}</span>
                </span>
              </TooltipTrigger>
              <TooltipContent>
                {formatDate(chain.as_of)} {formatTimeIST(chain.as_of)} ·{" "}
                {open ? "refreshes every 60 s while the market is open" : "market closed: no auto refresh"}
              </TooltipContent>
            </Tooltip>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

// The six cards: spot, ATM strike, PCR, max pain, ATM straddle and expected move.
function SummaryTiles({ chain }) {
  const s = chain.summary;
  return (
    <MetricGrid columns={6}>
      <MetricCard label="Spot" value={formatNumber(s.spot)} help="The underlying index, in index points" />
      <MetricCard label="ATM strike" value={formatNumber(s.atm, 0)} help="The strike nearest the spot (at the money)" />
      <MetricCard label="PCR" value={s.pcr === null ? "–" : formatNumber(s.pcr)} help="Total put OI / total call OI" />
      <MetricCard label="Max pain" value={s.max_pain ? formatNumber(s.max_pain, 0) : "–"}
        help="Expiry price at which option buyers would collect the least" />
      <MetricCard label="ATM straddle" value={s.straddle ? formatRs(s.straddle) : "–"} help="ATM call + ATM put price" />
      <MetricCard label="Expected move" value={s.expected_move ? `±${formatNumber(s.expected_move, 0)}` : "–"}
        changeText={s.expected_move_pct ? `±${formatPct(s.expected_move_pct)}` : undefined}
        change={s.expected_move_pct ? 0 : undefined} help={s.expected_move_help} />
    </MetricGrid>
  );
}

// One grouped bar chart (calls / puts by strike) with the spot and max-pain lines, in the theme's colours.
function OiChart({ chain, title, ceKey, peKey, yTitle }) {
  const { resolvedTheme } = useTheme();
  const figure = useMemo(() => {
    const t = readChartTheme();
    const strikes = chain.rows.map((r) => r.strike);
    // the spot's label above the max-pain label, so they never overlap when the two are close
    const line = (x, text, dash, color, level) => ({
      shape: { type: "line", x0: x, x1: x, xref: "x", y0: 0, y1: 1, yref: "paper", line: { dash, color, width: 1.5 } },
      note: { x, xref: "x", y: 1, yref: "paper", yshift: level * 15, text, showarrow: false, yanchor: "bottom",
        font: { color, size: 11 } },
    });
    const lines = [line(chain.spot, `Spot ${formatNumber(chain.spot, 0)}`, "dash", t.mutedForeground, 1)];
    if (chain.summary.max_pain) lines.push(line(chain.summary.max_pain, `Max pain ${formatNumber(chain.summary.max_pain, 0)}`, "dot", t.warning, 0));
    return {
      data: [
        { type: "bar", x: strikes, y: chain.rows.map((r) => r[ceKey]), name: "Calls", marker: { color: t.loss },
          hovertemplate: "Strike %{x:,.0f}<br>Calls %{y:,.0f}<extra></extra>" },
        { type: "bar", x: strikes, y: chain.rows.map((r) => r[peKey]), name: "Puts", marker: { color: t.profit },
          hovertemplate: "Strike %{x:,.0f}<br>Puts %{y:,.0f}<extra></extra>" },
      ],
      layout: { title, barmode: "group", legend: { orientation: "h", y: -0.25 }, margin: { t: 70, b: 40, l: 56, r: 10 },
        xaxis: { title: "Strike (index points)" }, yaxis: { title: yTitle },
        shapes: lines.map((l) => l.shape), annotations: lines.map((l) => l.note) },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resolvedTheme: read the colours again
  }, [chain, ceKey, peKey, title, yTitle, resolvedTheme]);
  return <PlotlyChart figure={figure} height={340} />;
}

export default function ChainTab({ choices, choose, expiry, expiries, underlyings }) {
  const market = useApi("market/status", { refreshSeconds: 60 });
  const open = market.data?.state === "open";
  const path = chainPath(choices.underlying, expiry, choices.width);
  const chain = useApi(path, { refreshSeconds: open ? 60 : 0 });
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const { legs } = useBuilder();
  const data = chain.data && chain.data.expiry === expiry && chain.data.underlying === choices.underlying
    ? chain.data : null;

  // The Refresh button: the API fetches a new chain now; the answer replaces the one on screen.
  const refresh = async () => {
    setRefreshing(true);
    try {
      queryClient.setQueryData(["api", path], await apiGet(`${path}&refresh=true`));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-4">
      <Toolbar choices={choices} choose={choose} expiry={expiry} expiries={expiries} underlyings={underlyings}
        chain={data} onRefresh={refresh} refreshing={refreshing} open={open} />
      {chain.isError && !data && <ErrorBox error={chain.error} onRetry={chain.refresh} />}
      {!data && !chain.isError && <Loading variant="table" text="Loading the option chain…" />}
      {data && (
        <>
          <SummaryTiles chain={data} />
          <ChainTable chain={data} />
          <p className="text-xs text-muted-foreground">
            {data.caption} Click an LTP to add that option to the Strategy builder · legs in the builder:{" "}
            <span className="num text-foreground">{legs.length}</span>.
          </p>
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2 *:min-w-0">
            <OiChart chain={data} title="Open interest by strike" ceKey="ce_oi" peKey="pe_oi"
              yTitle="Open interest (contracts)" />
            <OiChart chain={data} title="Change in open interest by strike" ceKey="ce_oi_change" peKey="pe_oi_change"
              yTitle="Change in OI (contracts)" />
          </div>
        </>
      )}
    </div>
  );
}
