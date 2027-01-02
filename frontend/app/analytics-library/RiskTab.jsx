"use client";
// Tab "Risk": how risky the shares and ETFs are (option and futures positions are listed apart). Concentration (biggest stock and sector, effective number of holdings,
// warnings over your limits) and, from the daily closes stored in the database, beta to Nifty 50, volatility,
// 1-day value at risk and the worst day. Dhan account when its key is set (a background job), else paper positions.
// The two limits live in the address (?maxstock=, ?maxsector=). Data: POST /api/library/risk.
import { RefreshCw, ShieldAlert, Wallet } from "lucide-react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import NumberInput, { numberProblem } from "@/components/NumberInput";
import ProgressBar from "@/components/ProgressBar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { apiPost } from "@/lib/api";
import { formatDate, formatInt, formatNumber, formatPct, formatRs, formatTimeIST } from "@/lib/format";
import { useJob, useRequest } from "@/lib/queries";
import useDelayed from "@/lib/useDelayed";
import useUrlChoices from "@/lib/useUrlChoices";

const DEFAULTS = { maxstock: 20, maxsector: 35 };
const LIMITS = { min: 1, max: 100 };
const limitOk = (n) => !numberProblem(n, LIMITS);

// Red text for a share over the limit.
const overClass = (r) => (r.over ? "num text-loss font-medium" : "num");
const STOCK_COLUMNS = [{ key: "symbol", label: "Symbol" },
  { key: "pct", label: "Share", render: (r) => <span className={overClass(r)}>{formatPct(r.pct, 2)}</span> }];
const SECTOR_COLUMNS = [{ key: "sector", label: "Sector" },
  { key: "pct", label: "Share", render: (r) => <span className={overClass(r)}>{formatPct(r.pct, 2)}</span> }];
const HOLDING_COLUMNS = [
  { key: "symbol", label: "Symbol" }, { key: "weight_pct", label: "Weight", kind: "pct" },
  { key: "beta", label: "Beta", kind: "number" }, { key: "volatility_pct", label: "Volatility (yearly)", kind: "pct" },
  { key: "days", label: "Days of prices", kind: "int" },
];
const DERIVATIVE_COLUMNS = [{ key: "symbol", label: "Symbol" }, { key: "sector", label: "Kind" },
  { key: "qty", label: "Qty", kind: "int" }, { key: "value", label: "Value", kind: "rs", decimals: 0 }];

// In simple words: how much the portfolio moves when Nifty 50 moves 1 %.
function betaWords(beta) {
  if (beta === null || beta === undefined) return "Needs stored daily prices (sync the equity and ETF universes).";
  return `When Nifty 50 moves 1 %, the portfolio moved about ${formatNumber(Math.abs(beta))} %`
    + (beta < 0 ? " the other way." : ".");
}

// The two limit boxes.
function LimitFields({ stock, setStock, sector, setSector }) {
  return (
    <div className="grid grid-cols-1 items-start gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2">
      <FormField label="Largest share of one stock" unit="%" htmlFor="r-stock" error={numberProblem(stock, LIMITS)}
        hint="A warning appears when one stock is more than this share of the portfolio.">
        <NumberInput id="r-stock" value={stock} onChange={setStock} min={LIMITS.min} max={LIMITS.max} step={1} />
      </FormField>
      <FormField label="Largest share of one sector" unit="%" htmlFor="r-sector" error={numberProblem(sector, LIMITS)}
        hint="A warning appears when one sector is more than this share.">
        <NumberInput id="r-sector" value={sector} onChange={setSector} min={LIMITS.min} max={LIMITS.max} step={1} />
      </FormField>
    </div>
  );
}

// Option and futures positions, listed apart (only = the account holds nothing else).
function Derivatives({ rows, only = false }) {
  return (
    <section className="space-y-2">
      {only && <EmptyState icon={Wallet} title="No shares or ETFs to measure."
        text="Only option and futures positions are open. Concentration, beta and value at risk are for shares and ETFs." />}
      <DataTable title="Options and futures (not in these numbers)" columns={DERIVATIVE_COLUMNS}
        rows={rows} rowKey={(r, i) => `${r.symbol}-${i}`} searchable={false} downloadName="risk-derivatives" />
      <p className="text-xs text-muted-foreground">
        Their risk depends on option prices and Greeks; see the Options Strategy Builder for their payoff.
      </p>
    </section>
  );
}

// The answer: tiles, warnings and the tables.
function Risk({ data }) {
  const c = data.concentration;
  const m = data.market;
  if (!c.count && !data.derivatives.length) return <EmptyState icon={Wallet} title="No open holdings or positions." />;
  if (!c.count) return <Derivatives rows={data.derivatives} only />;
  return (
    <div className="min-w-0 space-y-6">
      <p className="text-sm text-muted-foreground">
        Source: {data.source} Read {formatDate(data.as_of)} {formatTimeIST(data.as_of)}.
        {data.prices_to && ` Stored daily prices up to ${formatDate(data.prices_to)}.`}
      </p>
      <MetricGrid columns={4}>
        <MetricCard label={`Biggest stock: ${c.top_stock.name}`} value={formatPct(c.top_stock.pct, 1)}
          valueClassName={c.top_stock.pct > data.limits.max_stock_pct ? "text-loss" : ""} />
        <MetricCard label={`Biggest sector: ${c.top_sector.name}`} value={formatPct(c.top_sector.pct, 1)}
          valueClassName={c.top_sector.pct > data.limits.max_sector_pct ? "text-loss" : ""} />
        <MetricCard label={`Effective holdings (of ${formatInt(c.count)})`} value={formatNumber(c.effective_holdings, 1)}
          help="10 equal holdings count as 10; one big holding with small ones counts as close to 1" />
        <MetricCard label="Beta to Nifty 50" value={formatNumber(m.beta)} help={betaWords(m.beta)} />
        <MetricCard label="Value at risk (1 day, 95 %)" value={formatRs(m.var95_rs, 0)}
          help={`On 19 days out of 20 in the past year, the portfolio lost less than this${
            m.var95_pct === null ? "" : ` (${formatPct(m.var95_pct, 2)} of its value)`}`} />
        <MetricCard label="Volatility (yearly)" value={formatPct(m.volatility_pct, 1)}
          help="How much the daily value moved, scaled to a year; higher = bumpier" />
        <MetricCard label={m.worst_day ? `Worst day: ${formatDate(m.worst_day)}` : "Worst day"}
          value={formatRs(m.worst_day_rs, 0, true)} valueClassName={m.worst_day ? "text-loss" : ""}
          help={m.worst_day ? `${formatPct(m.worst_day_pct, 2, true)} of the value, with today's holdings` : undefined} />
        <MetricCard label="Measured" value={formatPct(m.coverage_pct, 1)}
          help="Share of the shares and ETFs with enough stored prices for beta and value at risk" />
      </MetricGrid>
      {c.warnings.length > 0 && (
        <Alert className="border-warning/50 bg-warning/10">
          <ShieldAlert className="text-warning" aria-hidden="true" />
          <AlertTitle>Over your limits</AlertTitle>
          <AlertDescription className="text-foreground">
            <ul className="list-disc pl-4">{c.warnings.map((w) => <li key={w}>{w}</li>)}</ul>
          </AlertDescription>
        </Alert>
      )}
      {m.missing.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Not measured (fewer than 60 days of stored prices): {m.missing.join(", ")}. Sync them in the Historical Data
          Downloader to include them.
        </p>
      )}
      <div className="grid min-w-0 grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <DataTable title="Share by stock" columns={STOCK_COLUMNS} rows={c.stocks} rowKey={(r) => r.symbol}
            searchable={false} downloadName="risk-stocks" />
        </div>
        <div className="min-w-0">
          <DataTable title="Share by sector" columns={SECTOR_COLUMNS} rows={c.sectors} rowKey={(r) => r.sector}
            searchable={false} downloadName="risk-sectors" />
        </div>
      </div>
      {m.holdings.length > 0 && (
        <DataTable title="Each share and ETF" columns={HOLDING_COLUMNS} rows={m.holdings} rowKey={(r, i) => `${r.symbol}-${i}`}
          downloadName="risk-holdings" />
      )}
      {data.derivatives.length > 0 && <Derivatives rows={data.derivatives} />}
      <p className="text-xs text-muted-foreground">{data.text}</p>
    </div>
  );
}

export default function RiskTab({ options }) {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const [stock, setStock] = useDelayed(choices.maxstock, (n) => choose({ maxstock: n }), limitOk);
  const [sector, setSector] = useDelayed(choices.maxsector, (n) => choose({ maxsector: n }), limitOk);
  const body = { max_stock_pct: choices.maxstock, max_sector_pct: choices.maxsector };
  // not again on every return to the browser tab: with a Dhan key each call starts a job
  const ask = useRequest(["library-risk", body.max_stock_pct, body.max_sector_pct], () => apiPost("library/risk", body),
    { repeat: false, refocus: false, keepSeconds: 60 });
  const jobId = ask.data?.job_id || null;
  const { job } = useJob(jobId);
  const data = ask.data?.result || (job?.status === "done" ? job.result : null);
  const working = ask.isFetching || Boolean(jobId && !job?.finished);
  return (
    <div className="min-w-0 space-y-4">
      {options.key_note && (
        <Alert className="border-warning/50 bg-warning/10">
          <AlertTitle>Dhan key not set</AlertTitle>
          <AlertDescription className="text-foreground">{options.key_note}</AlertDescription>
        </Alert>
      )}
      <LimitFields stock={stock} setStock={setStock} sector={sector} setSector={setSector} />
      <Button variant="outline" size="sm" onClick={() => ask.refresh()} disabled={working}>
        <RefreshCw aria-hidden="true" className={working ? "animate-spin" : ""} /> Refresh
      </Button>
      {jobId && job?.status !== "done" && <ProgressBar jobId={jobId} />}
      {ask.isError && <ErrorBox error={ask.error} title="Could not measure the risk" onRetry={ask.refresh} />}
      {data ? <Risk data={data} /> : !jobId && !ask.isError && <Loading variant="cards" />}
    </div>
  );
}
