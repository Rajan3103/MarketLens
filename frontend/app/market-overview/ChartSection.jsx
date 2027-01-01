"use client";
// Price chart for any ticker: daily candles (or 5-minute candles of the latest trading day with 1D), volume, the fast / slow moving averages (MA 20 / MA 50 by default),
// buy arrows where the fast average crosses above the slow one and sell arrows where it crosses below, optional
// 200-day MA and Bollinger Bands, an RSI (14) panel, the past crossovers as a table, and a CSV / Excel download.
// Data: GET /api/market/history?chart=false (Yahoo Finance, daily or 5-minute; every number is worked out in Python).
// Ticker, period, averages and the two switches live in the address (?symbol=TCS.NS&period=2y), set by the page.
import { CandlestickChart, Info } from "lucide-react";
import { useMemo, useState } from "react";

import DataTable from "@/components/DataTable";
import DownloadButton from "@/components/DownloadButton";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import NumberInput from "@/components/NumberInput";
import PriceChart, { chartTimeLabel } from "@/components/PriceChart";
import SwitchField from "@/components/SwitchField";
import TickerSearch from "@/components/TickerSearch";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { toChartTime } from "@/lib/chartTheme";
import { formatDate, formatNumber, formatRs, formatTimeIST } from "@/lib/format";
import { useApi } from "@/lib/queries";
import { typedToYahoo } from "@/lib/tickers";

export const PERIODS = [["1d", "1D"], ["6mo", "6M"], ["1y", "1Y"], ["2y", "2Y"], ["5y", "5Y"]];
// One-click tickers under the search box (every other symbol is in the Ticker dropdown).
const QUICK = ["^NSEI", "^NSEBANK", "RELIANCE.NS", "TCS.NS", "HDFCBANK.NS", "INFY.NS", "ICICIBANK.NS", "SBIN.NS",
  "NIFTYBEES.NS", "GOLDBEES.NS"];
const MIN_DAYS = 5;
const MAX_DAYS = 200;

// "5-minute candles" answers (period 1d) have a time in each row, not just a date.
const isIntraday = (data) => data?.interval && data.interval !== "1d";
// The word for one step of the averages: a day, or a 5-minute candle.
const stepWord = (intraday) => (intraday ? "candle" : "day");

// The signal table's columns; the average titles follow the chosen days (or candles).
function signalColumns(fast, slow, intraday) {
  const step = stepWord(intraday);
  return [
    intraday ? { key: "date", label: "Time", kind: "text", render: (r) => chartTimeLabel(toChartTime(r.date)) }
      : { key: "date", label: "Date", kind: "date" },
    { key: "type", label: "Signal", kind: "text",
      render: (r) => (r.type === "bullish"
        ? <span className="font-semibold text-profit">▲ Bullish cross (buy)</span>
        : <span className="font-semibold text-loss">▼ Bearish cross (sell)</span>) },
    { key: "close", label: "Close", kind: "rs" },
    { key: "ma_fast", label: `${fast}-${step} MA`, kind: "rs" },
    { key: "ma_slow", label: `${slow}-${step} MA`, kind: "rs" },
  ];
}

// A problem with the typed average lengths, or "" when they are fine.
export function daysProblem(fast, slow) {
  const ok = (n) => Number.isInteger(n) && n >= MIN_DAYS && n <= MAX_DAYS;
  if (!ok(fast) || !ok(slow)) return `Averages must be whole days from ${MIN_DAYS} to ${MAX_DAYS}.`;
  if (fast >= slow) return "The fast average must be shorter than the slow one.";
  return "";
}

// One column of the rows as a chart line: [{ time, value }], days without a value left out.
function line(rows, key) {
  return rows.filter((r) => r[key] !== null && r[key] !== undefined).map((r) => ({ time: r.date, value: r[key] }));
}

// The tiles above the chart, from the newest rows.
// On a 1D chart the change is from the day's first candle (there is no "day before" in the rows).
function Tiles({ data }) {
  const { rows, signals, fast, slow } = data;
  const intraday = isIntraday(data);
  const step = stepWord(intraday);
  const last = rows[rows.length - 1];
  const prev = intraday ? { close: rows[0]?.open } : rows[rows.length - 2];
  const change = last && prev && prev.close ? (100 * (last.close - prev.close)) / prev.close : null;
  const when = (row) => (intraday ? formatTimeIST(row.date) : formatDate(row.date));
  const lastSignal = signals[signals.length - 1];
  const trendUp = last && last.ma_fast !== null && last.ma_slow !== null ? last.ma_fast > last.ma_slow : null;
  return (
    <MetricGrid columns={5}>
      <MetricCard label={`${intraday ? "Last" : "Close"} ${last ? when(last) : ""}`} value={formatRs(last?.close)}
        change={change} help={intraday ? "Change since the day's first 5-minute candle" : "Change from the day before"} />
      <MetricCard label={`${fast}-${step} / ${slow}-${step} MA`} value={`${formatRs(last?.ma_fast, 0)} / ${formatRs(last?.ma_slow, 0)}`} />
      <MetricCard label="Trend" value={trendUp === null ? "–" : trendUp ? `▲ ${fast} above ${slow}` : `▼ ${fast} below ${slow}`} />
      <MetricCard label="RSI (14)" value={formatNumber(last?.rsi, 1)}
        help="Above 70 is often called overbought, below 30 oversold" />
      <MetricCard label="Last crossover" value={lastSignal
        ? `${lastSignal.type === "bullish" ? "▲ Buy" : "▼ Sell"} ${when(lastSignal)}` : "None in this period"} />
    </MetricGrid>
  );
}

// The candles, averages and arrows, then the RSI panel.
function Charts({ data, ma200, bollinger, onOneDay }) {
  const { rows, signals, fast, slow, symbol } = data;
  const drawn = useMemo(() => {
    const candles = rows.map((r) => ({ time: r.date, open: r.open, high: r.high, low: r.low, close: r.close,
      volume: r.volume }));
    const overlays = [{ name: `MA ${fast}`, data: line(rows, "ma_fast") }, { name: `MA ${slow}`, data: line(rows, "ma_slow") }];
    if (ma200 && fast !== 200 && slow !== 200) overlays.push({ name: "MA 200", data: line(rows, "ma200") });
    if (bollinger) {
      overlays.push({ name: "Bollinger upper", data: line(rows, "bb_upper") },
        { name: "Bollinger lower", data: line(rows, "bb_lower") });
    }
    const markers = signals.map((s) => ({ time: s.date, side: s.type === "bullish" ? "BUY" : "SELL",
      text: s.type === "bullish" ? "Buy" : "Sell" }));
    const rsi = rows.filter((r) => r.rsi !== null && r.rsi !== undefined).map((r) => ({ time: r.date, close: r.rsi }));
    return { candles, overlays, markers, rsi };
  }, [rows, signals, fast, slow, ma200, bollinger]);

  return (
    <div className="space-y-3">
      <PriceChart title={`${symbol} · ${isIntraday(data) ? "5-minute candles, latest trading day" : "daily candles"}`}
        candles={drawn.candles} overlays={drawn.overlays} markers={drawn.markers} height={440}
        showVolume={!data.no_volume} onOneDay={onOneDay} />
      <PriceChart title="RSI (14)" mode="line" valueLabel="RSI" candles={drawn.rsi} height={140} showVolume={false} />
    </div>
  );
}

export default function ChartSection({ open, choices, choose }) {
  const { symbol, period, fast, slow, ma200, bb: bollinger } = choices;
  const [draft, setDraft] = useState({ fast, slow });
  const [problem, setProblem] = useState(() => daysProblem(fast, slow));
  const [seen, setSeen] = useState({ fast, slow });
  // The address changed (Back, a shared link): show its averages in the boxes again.
  if (seen.fast !== fast || seen.slow !== slow) {
    setSeen({ fast, slow });
    setDraft({ fast, slow });
    setProblem(daysProblem(fast, slow));
  }

  const usable = !daysProblem(fast, slow);
  const params = { symbol, period, fast, slow };
  const query = `market/history?${new URLSearchParams({ ...params, chart: false })}`;
  const { data, isError, error, refresh, loading } = useApi(usable ? query : null, { refreshSeconds: open ? 60 : 0 });
  const shown = data && data.symbol === symbol && data.period === period && data.fast === fast && data.slow === slow
    ? data : null;
  const newestFirst = useMemo(() => (shown ? [...shown.signals].reverse() : []), [shown]);

  // "Apply" the typed averages (or Enter in a box).
  const apply = (event) => {
    event.preventDefault();
    const next = { fast: Number(draft.fast), slow: Number(draft.slow) };
    const why = draft.fast === "" || draft.slow === "" ? "Type both averages." : daysProblem(next.fast, next.slow);
    setProblem(why);
    if (!why) choose(next);
  };

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <CandlestickChart className="size-4" aria-hidden="true" /> Price chart with moving averages
        </CardTitle>
        <CardDescription className="flex items-center gap-1.5">
          <Info className="size-3.5 shrink-0" aria-hidden="true" />
          Daily candles from Yahoo Finance (one per trading day); 1D shows 5-minute candles of the latest trading day.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <FormField label="Ticker" htmlFor="mo-ticker"
            hint="Click to pick from every index, Nifty 200 stock and ETF, or type any NSE symbol" className="w-full sm:w-80">
            <TickerSearch id="mo-ticker" value={symbol} browse allowTyped
              onChange={(match) => choose({ symbol: match.yahoo || typedToYahoo(match.symbol) })} />
          </FormField>
          <FormField label="Period" htmlFor="mo-period">
            <ToggleGroup id="mo-period" type="single" variant="outline" value={period} aria-label="Period"
              onValueChange={(v) => v && choose({ period: v })}>
              {PERIODS.map(([value, label]) => <ToggleGroupItem key={value} value={value}>{label}</ToggleGroupItem>)}
            </ToggleGroup>
          </FormField>
          <form onSubmit={apply} className="flex flex-wrap items-end gap-3">
            <FormField label="Fast average" unit={period === "1d" ? "candles" : "days"} htmlFor="mo-fast">
              <NumberInput id="mo-fast" value={draft.fast} min={MIN_DAYS} max={MAX_DAYS} className="w-24"
                onChange={(v) => setDraft((d) => ({ ...d, fast: v }))} />
            </FormField>
            <FormField label="Slow average" unit={period === "1d" ? "candles" : "days"} htmlFor="mo-slow">
              <NumberInput id="mo-slow" value={draft.slow} min={MIN_DAYS} max={MAX_DAYS} className="w-24"
                onChange={(v) => setDraft((d) => ({ ...d, slow: v }))} />
            </FormField>
            <Button type="submit" variant="secondary">Apply</Button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div className="flex flex-wrap gap-1" role="group" aria-label="Quick tickers">
            {QUICK.map((q) => (
              <Button key={q} type="button" size="xs" variant={q === symbol ? "secondary" : "ghost"}
                aria-pressed={q === symbol} onClick={() => choose({ symbol: q })}>{q}</Button>
            ))}
          </div>
          <SwitchField id="mo-ma200" label="200-day MA" checked={ma200} onChange={(v) => choose({ ma200: v })} />
          <SwitchField id="mo-bb" label="Bollinger Bands (20, 2)" checked={bollinger} onChange={(v) => choose({ bb: v })} />
        </div>
        {problem && <ErrorBox title="Check the averages" message={problem} />}

        {usable && isError && !shown && <ErrorBox error={error} onRetry={refresh} />}
        {usable && !shown && !isError && <Loading variant="chart" text={`Loading ${symbol}…`} />}

        {shown && (
          <>
            {loading && <p className="text-xs text-muted-foreground" aria-live="polite">Refreshing…</p>}
            <Tiles data={shown} />
            <Charts data={shown} ma200={ma200} bollinger={bollinger} onOneDay={() => choose({ period: "1d" })} />
            {shown.no_volume && (
              <p className="text-xs text-muted-foreground">This ticker has no volume data on yfinance (indices usually don&apos;t).</p>
            )}
            <HistoricalNote className="mt-0" />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <h3 className="font-semibold">Past crossover signals ({shown.signals.length})</h3>
              <DownloadButton path="market/history/download" params={params} formats={["csv", "xlsx"]} />
            </div>
            <DataTable columns={signalColumns(fast, slow, isIntraday(shown))} rows={newestFirst} pageSize={10} rowKey={(r) => r.date}
              downloadName={`${symbol.replace("^", "")}-crossovers`}
              emptyText={`No crossover in this period: the ${fast}-day average stayed on the same side of the ${slow}-day one.`} />
            <p className="text-xs text-muted-foreground">
              {shown.count} {isIntraday(shown) ? "5-minute candles" : "trading days"} shown. The download has every row with its prices, both averages, the 200-day
              average, RSI 14, the Bollinger Bands and the signal (+1 buy, -1 sell, 0 none).
            </p>
            <HistoricalNote className="mt-0" />
          </>
        )}
      </CardContent>
    </Card>
  );
}
