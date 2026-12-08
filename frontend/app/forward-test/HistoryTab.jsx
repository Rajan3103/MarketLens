"use client";
// Tab "History vs backtest": pick a strategy (?hist=<id>); the API builds its day-by-day forward-test P&L next to the
// backtest of the same days as a background job (the backtest can take a while), with a progress bar and Cancel.
// Then a grouped bar chart (forward test vs backtest, Rs per day), the table with the same columns as Streamlit
// (P&L in whole rupees, slippage with 2 decimals; profit green, loss red) and why the two differ.
// The job id of each strategy is kept in this browser, so leaving the tab and coming back shows the same result.
// Data: POST /api/forward/history/{id} (job), GET /api/jobs/{job_id}.
import { RefreshCw } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useMemo } from "react";
import { toast } from "sonner";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import PlotlyChart from "@/components/PlotlyChart";
import ProgressBar from "@/components/ProgressBar";
import SelectField from "@/components/SelectField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiPost } from "@/lib/api";
import { readChartTheme } from "@/lib/chartTheme";
import { useJob } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

const COLUMNS = [
  { key: "date", label: "Date", kind: "date" },
  { key: "forward_pnl", label: "Forward P&L", kind: "rs_signed", decimals: 0, colorSign: true },
  { key: "state", label: "State" }, { key: "trades", label: "Trades", kind: "int" },
  { key: "slippage", label: "Avg slippage / order (Rs per unit)", kind: "number", decimals: 2 },
  { key: "backtest_pnl", label: "Backtest P&L", kind: "rs_signed", decimals: 0, colorSign: true },
  { key: "difference", label: "Difference", kind: "rs_signed", decimals: 0, colorSign: true },
];
const NO_JOBS = {};

// Forward test vs backtest, one pair of bars per day, in the theme's colours.
function HistoryChart({ rows }) {
  const { resolvedTheme } = useTheme();
  const figure = useMemo(() => {
    const t = readChartTheme();
    const x = rows.map((r) => r.date);
    return {
      data: [
        { type: "bar", x, y: rows.map((r) => r.forward_pnl), name: "Forward test (paper)", marker: { color: t.primary },
          hovertemplate: "%{x}: Rs %{y:,.0f} forward test<extra></extra>" },
        { type: "bar", x, y: rows.map((r) => r.backtest_pnl), name: "Backtest, same days", marker: { color: t.warning },
          hovertemplate: "%{x}: Rs %{y:,.0f} backtest<extra></extra>" },
      ],
      layout: { barmode: "group", legend: { orientation: "h", y: -0.25 }, margin: { t: 20, b: 50, l: 64, r: 10 },
        xaxis: { title: "Date", type: "category" }, yaxis: { title: "Daily P&L (Rs)", zeroline: true } },
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- resolvedTheme: read the colours again
  }, [rows, resolvedTheme]);
  return <PlotlyChart figure={figure} height={320} />;
}

export default function HistoryTab({ options, strategies, choices, choose }) {
  const rows = strategies.data?.rows || [];
  const ids = rows.map((r) => r.id);
  const id = ids.includes(choices.hist) ? choices.hist : ids[0] || 0;
  const [jobs, setJobs] = useStoredState("marketlens:forward-history-jobs", NO_JOBS);
  const jobId = (jobs || NO_JOBS)[id] || null;
  const { job } = useJob(jobId);

  // Build the history of a strategy (again): start the job and remember its id.
  const build = async (sid) => {
    try {
      const answer = await apiPost(`forward/history/${sid}`);
      setJobs({ ...(jobs || NO_JOBS), [sid]: answer.job_id });
    } catch (err) {
      toast.error(err.message);
    }
  };
  // The first time a strategy is shown, build its history (like the Streamlit page did when it was picked).
  useEffect(() => {
    if (id && !jobId) build(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the strategy or its job changes
  }, [id, jobId]);

  const result = job?.status === "done" ? job.result : null;
  return (
    <div className="space-y-4">
      {strategies.data && !strategies.data.db && <ErrorBox title="Could not read the Strategy Library" message={strategies.data.text} />}
      {strategies.data?.db && !rows.length && <EmptyState title="No strategies yet" text={options.empty_help} />}
      {rows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Forward test vs backtest, day by day</CardTitle>
            <CardDescription>Each forward-test day next to the backtest of the same day, in Rs after costs.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <SelectField id="fw-hist" label="Strategy" value={id} className="min-w-0 flex-1 basis-72"
                options={rows.map((r) => ({ value: r.id, label: r.label }))} onChange={(v) => choose({ hist: Number(v) })} />
              <Button variant="outline" onClick={() => build(id)} disabled={Boolean(jobId) && !job?.finished}>
                <RefreshCw aria-hidden="true" /> Build again
              </Button>
            </div>
            {jobId && <ProgressBar jobId={jobId} />}
            {result && (result.rows.length ? (
              <>
                <HistoryChart rows={result.rows} />
                <DataTable columns={COLUMNS} rows={result.rows} rowKey={(r) => r.date} downloadName={`forward_history_${id}`}
                  initialSort={{ key: "date", dir: "desc" }} />
                <p className="text-sm text-muted-foreground">{options.history_help}</p>
              </>
            ) : <EmptyState title="No forward-test days yet." text="Start it in the Run tab; each market day it runs adds a row here." />)}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
