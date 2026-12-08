"use client";
// Everything below the legs: the payoff chart (today and at expiry, profit area green, loss area red, breakevens and
// the current spot marked), the cards (max profit / loss, risk : reward, probability of profit, net premium,
// breakevens), the Greeks, the margin, and Save / Backtest this / Paper trade.
// Data: POST /api/options/analyse (all maths in Python), asked again 0.4 s after the legs or spot stop changing.
import { FlaskConical, NotebookPen, Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useState } from "react";

import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import PlotlyChart from "@/components/PlotlyChart";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiPost } from "@/lib/api";
import { readChartTheme, withAlpha } from "@/lib/chartTheme";
import { formatNumber, formatRs } from "@/lib/format";
import { useApiMutation, useRequest } from "@/lib/queries";

// The value, but only after it has stopped changing for `ms` milliseconds.
function useSettled(value, ms = 400) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return settled;
}

// The payoff chart in the theme's colours, from the API's lines.
function PayoffChart({ payoff, breakevens }) {
  const { resolvedTheme } = useTheme();
  const figure = useMemo(() => {
    const t = readChartTheme();
    const x = payoff.prices;
    // the spot's label sits a line above the breakevens' labels, so close lines do not print over each other
    const vline = (at, color, dash, text, level) => ({
      shape: { type: "line", x0: at, x1: at, xref: "x", y0: 0, y1: 1, yref: "paper", line: { color, dash, width: 1.5 } },
      note: { x: at, xref: "x", y: 1, yref: "paper", yshift: level * 15, text, showarrow: false, yanchor: "bottom",
        font: { color, size: 11 } },
    });
    const lines = [vline(payoff.spot, t.foreground, "solid", `Spot ${formatNumber(payoff.spot, 0)}`, 1),
      ...breakevens.map((b) => vline(b, t.warning, "dot", formatNumber(b, 0), 0))];
    return {
      data: [
        { type: "scatter", x, y: payoff.profit, fill: "tozeroy", name: "Profit", line: { width: 0 },
          fillcolor: withAlpha(t.profit, 0.25), hoverinfo: "skip" },
        { type: "scatter", x, y: payoff.loss, fill: "tozeroy", name: "Loss", line: { width: 0 },
          fillcolor: withAlpha(t.loss, 0.25), hoverinfo: "skip" },
        { type: "scatter", x, y: payoff.expiry, name: "At expiry", line: { color: t.primary, width: 2.5 },
          hovertemplate: "%{x:,.0f}: Rs %{y:,.0f} at expiry<extra></extra>" },
        { type: "scatter", x, y: payoff.today, name: "Today", line: { color: t.warning, dash: "dash", width: 2 },
          hovertemplate: "%{x:,.0f}: Rs %{y:,.0f} today<extra></extra>" },
        { type: "scatter", x: [payoff.spot], y: [payoff.today_at_spot], mode: "markers", name: `Spot ${formatNumber(payoff.spot, 0)}`,
          marker: { size: 11, color: t.foreground, symbol: "diamond" },
          hovertemplate: "Spot %{x:,.0f}: Rs %{y:,.0f} today<extra></extra>" },
      ],
      layout: { legend: { orientation: "h", y: -0.2 }, margin: { t: 46, b: 40, l: 64, r: 10 }, hovermode: "x unified",
        xaxis: { title: payoff.x_title }, yaxis: { title: "Profit / loss (Rs)", zeroline: true, zerolinewidth: 1.5 },
        shapes: lines.map((l) => l.shape), annotations: lines.map((l) => l.note) },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resolvedTheme: read the colours again
  }, [payoff, breakevens, resolvedTheme]);
  return <PlotlyChart figure={figure} height={460} />;
}

// The cards, the Greeks and the margin.
function Tiles({ r }) {
  const g = r.greeks;
  const credit = r.net_premium_kind === "received";
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-6">
        <MetricCard label="Max profit" value={r.max_profit === null ? "Unlimited" : formatRs(r.max_profit, 0)} />
        <MetricCard label="Max loss" value={r.max_loss === null ? "Unlimited" : formatRs(r.max_loss, 0)}
          valueClassName={r.max_loss === null ? "text-loss" : ""} />
        <MetricCard label="Risk : reward" value={r.risk_reward === null ? "–" : `1 : ${formatNumber(r.risk_reward)}`}
          help="Max profit divided by max loss (only when both are limited)" />
        <MetricCard label="Probability of profit" value={`${formatNumber(r.pop_pct, 1)} %`}
          help={`Chance of a profit at the first expiry if prices move log-normally with IV ${formatNumber(r.iv_used, 1)}%`} />
        <MetricCard label="Net premium" value={formatRs(r.net_premium, 0)} change={credit ? 1 : -1}
          changeText={credit ? "received (credit)" : "paid (debit)"} />
        <MetricCard label="Breakevens" value={r.breakevens.length ? r.breakevens.map((b) => formatNumber(b, 0)).join(", ") : "none"}
          help="Underlying prices where the P&L at expiry is zero" />
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Net delta" value={`${g.delta > 0 ? "+" : ""}${formatNumber(g.delta, 1)}`}
          help="Like holding this many units of the underlying" />
        <MetricCard label="Net gamma" value={`${g.gamma > 0 ? "+" : ""}${formatNumber(g.gamma, 3)}`}
          help="Change in delta per 1-point move" />
        <MetricCard label="Net theta" value={`${formatRs(g.theta, 0, true)}/day`}
          help="Profit (+) or loss (-) from one day passing" />
        <MetricCard label="Net vega" value={`${formatRs(g.vega, 0, true)}`}
          help="Profit / loss if IV rises by 1 percentage point" />
      </div>
    </div>
  );
}

// Strategy name, Save to Strategy Library, Backtest this, Paper trade.
function UseStrategy({ body, defaultName, template }) {
  const router = useRouter();
  const [name, setName] = useState(null);
  const shownName = name ?? defaultName;
  const save = useApiMutation("options/strategies", { success: (answer) => answer.text });
  const payload = { ...body, name: shownName, template };
  // Save (or save again), then open the other page with ?strategy=<id>.
  const openWith = async (path) => {
    const answer = await save.mutateAsync(payload).catch(() => null);
    if (answer) router.push(`${path}?strategy=${answer.id}`);
  };
  return (
    <Card>
      <CardHeader><CardTitle>3. Use this strategy</CardTitle></CardHeader>
      <CardContent className="flex flex-wrap items-end gap-3">
        <FormField label="Strategy name" htmlFor="b-name" className="w-full sm:w-72">
          <Input id="b-name" value={shownName} onChange={(e) => setName(e.target.value)} maxLength={120} />
        </FormField>
        <Button onClick={() => save.mutate(payload)} disabled={save.isPending || !shownName.trim()}>
          <Save aria-hidden="true" /> Save to Strategy Library
        </Button>
        <Button variant="outline" onClick={() => openWith("/options-backtester")} disabled={save.isPending || !shownName.trim()}>
          <FlaskConical aria-hidden="true" /> Backtest this
        </Button>
        <Button variant="outline" onClick={() => openWith("/forward-test")} disabled={save.isPending || !shownName.trim()}>
          <NotebookPen aria-hidden="true" /> Paper trade
        </Button>
        <p className="w-full text-xs text-muted-foreground">
          Backtest this and Paper trade save the strategy first, then open that page with it (?strategy=id).
          Saving needs the database.
        </p>
      </CardContent>
    </Card>
  );
}

export default function Results({ underlying, spot, iv, legs, defaultName, template }) {
  const rows = useMemo(() => legs.map(({ id, ...leg }) => leg), [legs]);
  const body = useMemo(() => ({ underlying, spot: Number(spot), ...(iv ? { iv } : {}), legs: rows }),
    [underlying, spot, iv, rows]);
  const text = useSettled(JSON.stringify(body));
  const ready = Number(spot) > 0;
  const answer = useRequest(["options-analyse", text], () => apiPost("options/analyse", JSON.parse(text)),
    { repeat: false });
  const data = ready ? answer.data : null;
  const r = data?.result;

  if (!ready) return <ErrorBox title="Check the spot" message="Type the spot (index points) to see the payoff." />;
  if (answer.isError && !data) return <ErrorBox error={answer.error} onRetry={answer.refresh} />;
  if (!data) return <Loading variant="chart" text="Working out the payoff…" />;
  return (
    <div className="space-y-4">
      {data.problems.map((p) => (
        <Alert key={p} className="border-warning/50 bg-warning/10"><AlertDescription className="text-foreground">{p}</AlertDescription></Alert>
      ))}
      {!r && <p className="text-sm text-muted-foreground">No complete legs yet: pick a template, add a leg by rule, or fill in a row.</p>}
      {r && (
        <>
          <Tiles r={r} />
          <PayoffChart payoff={r.payoff} breakevens={r.breakevens} />
          {r.unlimited_loss_warning && (
            <Alert className="border-loss/50 bg-loss/10"><AlertDescription className="text-foreground">{r.unlimited_loss_warning}</AlertDescription></Alert>
          )}
          <MetricCard label={`Margin needed (${r.margin.source})`} value={formatRs(r.margin.amount, 0)}
            className="max-w-sm" help={r.margin.note ? `${r.margin.note}.` : undefined} />
          {r.margin.note && <p className="text-xs text-muted-foreground">Margin: {r.margin.note}.</p>}
          <HistoricalNote className="mt-0" />
          <UseStrategy body={body} defaultName={defaultName} template={template} />
        </>
      )}
    </div>
  );
}
