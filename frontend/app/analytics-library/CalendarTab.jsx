"use client";
// Tab "Trade calendar": your closed trades as a month-by-month calendar. Each day is green (profit) or red (loss),
// darker for a bigger day, with its P&L and number of trades; each month shows its total. Tiles on top: green and
// red days, streaks, best and worst day. Click a day to list its trades. Sources and the picked day live in the
// address (?csource=, ?cday=). Data: GET /api/library/calendar (maths in marketlens/analytics.py).
import { CalendarDays, NotebookPen, X } from "lucide-react";
import Link from "next/link";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import { Button } from "@/components/ui/button";
import { formatDate, formatInt, formatPct, formatRs, formatRsShort, formatTimeIST, pnlClass } from "@/lib/format";
import { useApi } from "@/lib/queries";
import useUrlChoices from "@/lib/useUrlChoices";

import MultiPick from "./MultiPick";

const NONE = "none";                                              // every source unticked
const DEFAULTS = { csource: "paper,forward,live", cday: "" };
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October",
  "November", "December"];
// Four shades each, lightest first (theme tokens only; written out in full so Tailwind keeps them).
const PROFIT_SHADES = ["bg-profit/15", "bg-profit/30", "bg-profit/50", "bg-profit/75 text-background"];
const LOSS_SHADES = ["bg-loss/15", "bg-loss/30", "bg-loss/50", "bg-loss/75 text-background"];

// The colour of a day: 1 to 4 shades by its size compared with the biggest day; a flat day is grey.
function shade(pnl, biggest) {
  if (!pnl || !biggest) return "bg-muted";
  const step = Math.min(3, Math.max(0, Math.ceil((Math.abs(pnl) / biggest) * 4) - 1));
  return (pnl > 0 ? PROFIT_SHADES : LOSS_SHADES)[step];
}

// "26-Oct-2026 10:00 IST", or a dash.
const moment = (value) => (value ? `${formatDate(value)} ${formatTimeIST(value)}` : "–");

const TRADE_COLUMNS = [
  { key: "source_label", label: "Source" }, { key: "strategy", label: "Strategy" }, { key: "symbol", label: "Symbol" },
  { key: "side", label: "Side" }, { key: "qty", label: "Qty", kind: "int" },
  { key: "entry_time", label: "Entry", render: (r) => moment(r.entry_time) },
  { key: "entry_price", label: "Entry price", kind: "rs" },
  { key: "exit_time", label: "Exit", render: (r) => moment(r.exit_time) },
  { key: "exit_price", label: "Exit price", kind: "rs" }, { key: "costs", label: "Costs", kind: "rs" },
  { key: "net_pnl", label: "Net P&L", kind: "rs_signed", colorSign: true },
];

// One month as a Monday-first calendar grid. byDate: "2026-10-26" -> that day's numbers.
function Month({ month, byDate, biggest, picked, onPick }) {
  const [year, number] = month.month.split("-").map(Number);
  const first = new Date(Date.UTC(year, number - 1, 1));
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  const blanks = (first.getUTCDay() + 6) % 7;                    // days before the 1st in the Monday-first week
  const cells = [...Array(blanks).fill(null), ...Array.from({ length }, (_, i) => i + 1)];
  return (
    <section className="min-w-0 space-y-2 rounded-xl border bg-card p-3" aria-label={`${MONTH_NAMES[number - 1]} ${year}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 className="font-semibold">{MONTH_NAMES[number - 1]} {year}</h3>
        <span className={`num text-sm font-semibold ${pnlClass(month.pnl)}`}>{formatRs(month.pnl, 0, true)}</span>
      </div>
      <p className="num text-xs text-muted-foreground">
        {formatInt(month.days)} days · {formatInt(month.green)} green · {formatInt(month.red)} red · {formatInt(month.trades)} trades
      </p>
      <div className="grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((w) => <span key={w} className="text-[10px] font-medium uppercase text-muted-foreground">{w.slice(0, 2)}</span>)}
        {cells.map((n, i) => {
          if (n === null) return <span key={`blank-${i}`} />;
          const date = `${month.month}-${String(n).padStart(2, "0")}`;
          const day = byDate[date];
          if (!day) {
            return <span key={date} className="num flex aspect-square items-start justify-start rounded-sm p-1 text-[10px] text-muted-foreground/60">{n}</span>;
          }
          const chosen = picked === date;
          return (
            <button key={date} type="button" onClick={() => onPick(chosen ? "" : date)} aria-pressed={chosen}
              aria-label={`${formatDate(date)}: ${formatRs(day.pnl, 0, true)}, ${day.trades} ${day.trades === 1 ? "trade" : "trades"}`}
              title={`${formatDate(date)} · ${formatRs(day.pnl, 0, true)} · ${day.trades} trades (${day.wins} won, ${day.losses} lost)`}
              className={`num flex aspect-square min-w-0 flex-col justify-between overflow-hidden rounded-sm p-1 text-left text-[10px] leading-tight transition-shadow hover:ring-2 hover:ring-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${shade(day.pnl, biggest)} ${chosen ? "ring-2 ring-primary" : ""}`}>
              <span>{n}</span>
              <span className="hidden truncate font-semibold sm:block">{formatRsShort(day.pnl)}</span>
              <span className="hidden opacity-80 md:block">{day.trades}×</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

// Light-to-dark squares explaining the colours.
function Legend() {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span>Loss</span>
      {[...LOSS_SHADES].reverse().map((c) => <span key={c} className={`size-3 rounded-sm ${c}`} aria-hidden="true" />)}
      <span className="size-3 rounded-sm bg-muted" aria-hidden="true" />
      {PROFIT_SHADES.map((c) => <span key={c} className={`size-3 rounded-sm ${c}`} aria-hidden="true" />)}
      <span>Profit</span>
      <span className="ml-2">· Stronger colour = bigger, compared with your biggest day. Click a day for its trades.</span>
    </div>
  );
}

// The trades of the picked day, with a link to the same day in the Trade journal.
function DayTrades({ day, trades, onClose }) {
  const total = trades.reduce((sum, t) => sum + (t.net_pnl || 0), 0);
  return (
    <section className="space-y-2 rounded-xl border border-primary/40 bg-card p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">
          Trades on {formatDate(day)} <span className={`num ${pnlClass(total)}`}>({formatRs(total, 0, true)})</span>
        </h2>
        <div className="flex gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/analytics-library?${new URLSearchParams({ tab: "journal", jfrom: day, jto: day })}`}>
              <NotebookPen aria-hidden="true" /> Open in Trade journal
            </Link>
          </Button>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close the day's trades"><X aria-hidden="true" /></Button>
        </div>
      </div>
      {trades.length ? (
        <DataTable columns={TRADE_COLUMNS} rows={trades} rowKey={(r) => r.key} searchable={false} downloadName={`trades-${day}`} />
      ) : <EmptyState icon={CalendarDays} title="No closed trades from these sources on this day." />}
    </section>
  );
}

// Tiles, the picked day's trades, the legend and the months.
function Calendar({ data, picked, onPick }) {
  const s = data.summary;
  const byDate = Object.fromEntries(data.days.map((d) => [d.date, d]));
  const tiles = [
    { label: "Net P&L", value: formatRs(s.total, 0, true), tone: s.total, help: "After costs, all days shown" },
    { label: "Green days", value: `${formatInt(s.green_days)} of ${formatInt(s.trading_days)}`,
      help: `${formatPct(s.day_win_rate_pct, 1)} of trading days made money` },
    { label: "Red days", value: formatInt(s.red_days) },
    { label: "Trades a day", value: String(s.trades_per_day), help: "Average on days with closed trades" },
    { label: `Best day: ${formatDate(s.best_day.date)}`, value: formatRs(s.best_day.pnl, 0, true), tone: s.best_day.pnl },
    { label: `Worst day: ${formatDate(s.worst_day.date)}`, value: formatRs(s.worst_day.pnl, 0, true), tone: s.worst_day.pnl },
    { label: "Longest green streak", value: `${formatInt(s.green_streak)} days`, help: "Trading days in a row that made money" },
    { label: "Longest red streak", value: `${formatInt(s.red_streak)} days`, help: "Trading days in a row that lost money" },
  ];
  return (
    <div className="min-w-0 space-y-6">
      <MetricGrid columns={4}>
        {tiles.map(({ tone, ...t }) => <MetricCard key={t.label} {...t} valueClassName={tone === undefined ? "" : pnlClass(tone)} />)}
      </MetricGrid>
      {picked && data.day === picked && data.day_trades && <DayTrades day={picked} trades={data.day_trades} onClose={() => onPick("")} />}
      <Legend />
      <div className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {data.months.map((m) => (
          <Month key={m.month} month={m} byDate={byDate} biggest={s.biggest_move} picked={picked} onPick={onPick} />
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{data.text}</p>
    </div>
  );
}

export default function CalendarTab({ options }) {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const picked = choices.csource === NONE ? [] : choices.csource.split(",");
  const query = new URLSearchParams({ sources: picked.join(",") });
  if (choices.cday) query.set("day", choices.cday);
  const calendar = useApi(`library/calendar?${query}`);
  const data = calendar.data;
  return (
    <div className="min-w-0 space-y-6">
      <div className="rounded-xl border bg-card p-4 sm:max-w-md">
        <MultiPick id="c-source" label="Include" placeholder="No source picked" options={options.sources} value={picked}
          help="Simulator trades are on replayed past days, so they are left out by default"
          onChange={(v) => choose({ csource: options.sources.map((s) => s.id).filter((s) => v.includes(s)).join(",") || NONE })} />
      </div>
      {calendar.isError && !data ? <ErrorBox error={calendar.error} title="Could not build the calendar" onRetry={calendar.refresh} />
        : !data ? <Loading variant="cards" />
          : !data.summary ? <EmptyState icon={CalendarDays} title="No closed trades from these sources yet."
            text="Paper orders, forward tests (6), live orders (11) and simulator sessions (5) appear here once they close." />
            : <Calendar data={data} picked={choices.cday} onPick={(day) => choose({ cday: day })} />}
    </div>
  );
}
