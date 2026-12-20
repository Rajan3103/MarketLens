"use client";
// Tab "Trade journal": every trade (paper, forward test, live, simulator) with its tags and rating, filters kept in
// the address, four totals, and "What works and what does not" by tag, weekday and strategy (?stats=). A click on a
// trade opens its Sheet (?trade=<key>). Data: GET /api/library/journal (filters and maths are done there).
import { FilterX, NotebookPen, Star } from "lucide-react";

import DataTable from "@/components/DataTable";
import DateRangeField from "@/components/DateRangeField";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import PlotlyChart from "@/components/PlotlyChart";
import SelectField from "@/components/SelectField";
import Tabs from "@/components/Tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, formatInt, formatPct, formatRs, formatTimeIST, isEmpty, pnlClass } from "@/lib/format";
import { useApi } from "@/lib/queries";
import useUrlChoices from "@/lib/useUrlChoices";

import MultiPick from "./MultiPick";
import TradeSheet from "./TradeSheet";
import useDelayed from "@/lib/useDelayed";

const DEFAULTS = { jsource: "", jstrategy: "", jfrom: "", jto: "", jresult: "all", jsymbol: "", jtag: "", trade: "" };
const KINDS = { Trades: "int", Wins: "int", "Win rate %": "pct", "Net P&L": "rs_signed", "Average P&L": "rs_signed",
  Best: "rs_signed", Worst: "rs_signed" };
const STATS = [["tag", "By tag"], ["weekday", "By weekday"], ["strategy", "By strategy"]];

// Several picks in one address value: one per line (a strategy name may hold a comma).
const split = (text) => (text ? text.split("\n") : []);
const asOptions = (names) => names.map((n) => ({ id: n, label: n }));

// A rating as stars (and as words for screen readers).
function Stars({ rating }) {
  if (!rating) return <span className="text-muted-foreground">–</span>;
  return (
    <span className="inline-flex text-warning" role="img" aria-label={`${rating} of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden="true" className={`size-3.5 ${n <= rating ? "fill-current" : "opacity-30"}`} />
      ))}
    </span>
  );
}

// "26-Oct-2026 10:00 IST", or a dash.
const moment = (value) => (isEmpty(value) ? "–" : `${formatDate(value)} ${formatTimeIST(value)}`);

// The tags of a trade as badges.
const tagBadges = (r) => (r.tags.length ? (
  <span className="flex gap-1">{r.tags.map((t) => <Badge key={t} variant="secondary">{t}</Badge>)}</span>
) : "–");

const COLUMNS = [
  { key: "date", label: "Date", kind: "date" }, { key: "source_label", label: "Source" },
  { key: "strategy", label: "Strategy" }, { key: "symbol", label: "Symbol" }, { key: "side", label: "Side" },
  { key: "qty", label: "Qty", kind: "int" },
  { key: "net_pnl", label: "Net P&L", kind: "rs_signed", colorSign: true },
  { key: "rating", label: "Rating", render: (r) => <Stars rating={r.rating} /> },
  { key: "tags_text", label: "Tags", render: tagBadges },
  { key: "status", label: "Status" },
  { key: "entry_time", label: "Entry", render: (r) => moment(r.entry_time) },
  { key: "entry_price", label: "Entry price", kind: "rs" },
  { key: "exit_time", label: "Exit", render: (r) => moment(r.exit_time) },
  { key: "exit_price", label: "Exit price", kind: "rs" },
  { key: "gross_pnl", label: "Gross P&L", kind: "rs_signed", colorSign: true }, { key: "costs", label: "Costs", kind: "rs" },
  { key: "notes", label: "Notes", render: (r) => <span className="block max-w-64 truncate">{r.notes || "–"}</span> },
  { key: "screenshot", label: "Screenshot", render: (r) => (r.screenshot ? "Yes" : "–") },
  { key: "mode", label: "Mode", hidden: true },
];

// One grouping: the bar chart and its table, or why it is empty.
function Stats({ stats, by }) {
  if (!stats?.rows.length) {
    return <EmptyState title="Nothing to group yet." text={by === "tag" ? "Add tags to trades above." : ""} />;
  }
  const columns = stats.columns.map((c) => ({ key: c, label: c, kind: KINDS[c] || "text", colorSign: KINDS[c] === "rs_signed" }));
  return (
    <div className="min-w-0 space-y-4">
      <PlotlyChart figure={stats.chart} />
      <DataTable columns={columns} rows={stats.rows} rowKey={(r) => r[stats.columns[0]]} searchable={false} downloadName={`stats-by-${by}`} />
    </div>
  );
}

// The filter boxes (every choice is in the address).
function Filters({ choices, choose, data, options }) {
  const [symbol, setSymbol] = useDelayed(choices.jsymbol, (text) => choose({ jsymbol: text }));
  // Back to every trade.
  const clear = () => {
    setSymbol("");
    choose({ ...DEFAULTS, trade: choices.trade });
  };
  return (
    <section aria-label="Filters" className="space-y-3 rounded-xl border bg-card p-4">
      <div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MultiPick id="j-source" label="Source" placeholder="All sources" options={options.sources}
          value={split(choices.jsource)} onChange={(v) => choose({ jsource: v.join("\n") })} />
        <MultiPick id="j-strategy" label="Strategy" placeholder="All strategies" options={asOptions(data.strategies)}
          value={split(choices.jstrategy)} onChange={(v) => choose({ jstrategy: v.join("\n") })} />
        <MultiPick id="j-tag" label="Tag" placeholder="All tags" options={asOptions(data.tags)}
          value={split(choices.jtag)} onChange={(v) => choose({ jtag: v.join("\n") })} />
        <DateRangeField id="j-dates" label="From – To" min={data.first_day} max={data.last_day}
          value={{ from: choices.jfrom || data.first_day, to: choices.jto || data.last_day }}
          onChange={(r) => choose({ jfrom: r.from, jto: r.to })} />
        <SelectField id="j-result" label="Result" value={choices.jresult} onChange={(v) => choose({ jresult: v })}
          options={options.results.map((r) => ({ value: r.id, label: r.label }))} />
        <FormField label="Symbol contains" htmlFor="j-symbol">
          <Input id="j-symbol" value={symbol} onChange={(e) => setSymbol(e.target.value)} placeholder="e.g. NIFTY" />
        </FormField>
      </div>
      <Button variant="ghost" size="sm" onClick={clear}><FilterX aria-hidden="true" /> Clear filters</Button>
    </section>
  );
}

export default function JournalTab({ options }) {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const query = new URLSearchParams({ sources: split(choices.jsource).join(","), strategies: choices.jstrategy,
    tags: choices.jtag, symbol: choices.jsymbol, result: choices.jresult });
  if (choices.jfrom) query.set("start", choices.jfrom);
  if (choices.jto) query.set("end", choices.jto);
  const journal = useApi(`library/journal?${query}`);
  const data = journal.data;

  if (!data) {
    return journal.isError ? <ErrorBox error={journal.error} title="Could not read the trades" onRetry={journal.refresh} />
      : <Loading variant="table" />;
  }
  if (!data.total) {
    return <EmptyState icon={NotebookPen} title="No trades yet"
      text="Paper orders, forward tests (6), live orders (11) and simulator sessions (5) appear here." />;
  }
  const t = data.totals;
  return (
    <div className="min-w-0 space-y-6">
      <Filters choices={choices} choose={choose} data={data} options={options} />
      {journal.isError && <ErrorBox error={journal.error} title="Could not apply the filters" onRetry={journal.refresh} />}
      <MetricGrid columns={4}>
        <MetricCard label="Trades" value={formatInt(t.trades)} help={`${formatInt(t.closed)} of them are closed`} />
        <MetricCard label="Net P&L (closed)" value={formatRs(t.net_pnl, 0, true)} valueClassName={pnlClass(t.net_pnl)} />
        <MetricCard label="Win rate" value={formatPct(t.win_rate_pct, 1)} />
        <MetricCard label="Costs" value={formatRs(t.costs, 0)} />
      </MetricGrid>
      <div className="min-w-0 space-y-2">
        <DataTable columns={COLUMNS} rows={data.rows} rowKey={(r) => r.key} downloadName="trade-journal"
          initialSort={{ key: "date", dir: "desc" }} emptyText="No trades match these filters."
          onRowClick={(r) => choose({ trade: r.key })} highlightRow={(r) => r.key === choices.trade} />
        <p className="text-xs text-muted-foreground">Click a trade to add notes, tags, a rating and a screenshot.</p>
      </div>
      <section className="min-w-0 space-y-3">
        <h2 className="text-lg font-semibold">What works and what does not</h2>
        <p className="text-sm text-muted-foreground">Closed trades in the filter above.</p>
        <Tabs param="stats" tabs={STATS.map(([by, label]) => ({ id: by, label, content: <Stats stats={data.stats[by]} by={by} /> }))} />
      </section>
      <TradeSheet trade={data.rows.find((r) => r.key === choices.trade)} options={options}
        onClose={() => choose({ trade: "" })} onSaved={journal.refresh} />
    </div>
  );
}
