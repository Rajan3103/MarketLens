"use client";
// Tab "Parameter sweep (30 backtests)": the settings above with top K = 1 to 5 and six lookback sets, as a background
// job whose progress bar counts "12 of 30". Then a heatmap of CAGR (lookbacks x top K), how wide the results spread,
// and the table of all 30 runs with the best one highlighted. Data: POST /api/etf/sweep.
import { Grid3x3 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import DataTable from "@/components/DataTable";
import DemoBanner from "@/components/DemoBanner";
import HistoricalNote from "@/components/HistoricalNote";
import PlotlyChart from "@/components/PlotlyChart";
import ProgressBar from "@/components/ProgressBar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiPost } from "@/lib/api";
import { useJob } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

const COLUMNS = [
  { key: "Lookbacks", label: "Lookbacks" }, { key: "Top K", label: "Top K", kind: "int" },
  { key: "CAGR %", label: "CAGR", kind: "pct_signed", colorSign: true }, { key: "Total return %", label: "Total return", kind: "pct" },
  { key: "Max drawdown %", label: "Max drawdown", kind: "pct" }, { key: "Sharpe", label: "Sharpe", kind: "number" },
  { key: "Final value (Rs)", label: "Final value", kind: "rs", decimals: 0 },
];

export default function SweepTab({ settings, ok, options }) {
  const [jobId, setJobId] = useStoredState("marketlens:etf-sweep-job", "");
  const [starting, setStarting] = useState(false);
  const { job } = useJob(jobId || null);
  const out = job?.status === "done" ? job.result : null;
  const running = Boolean(jobId) && job && !job.finished;
  const rows = (out?.rows || []).map((r, i) => ({ ...r, _row: i }));

  // Start the 30 backtests.
  const run = async () => {
    setStarting(true);
    try {
      setJobId((await apiPost("etf/sweep", { settings })).job_id);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4">
      <Card>
        <CardHeader><CardTitle>Parameter sweep</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <p className="text-sm text-muted-foreground">{options.texts.sweep_intro}</p>
          <Button onClick={run} disabled={!ok || starting || running}>
            <Grid3x3 aria-hidden="true" /> {running ? "Running…" : "Run the sweep (30 backtests)"}
          </Button>
        </CardContent>
      </Card>
      {jobId && <ProgressBar key={jobId} jobId={jobId} />}
      {out && (
        <div className="min-w-0 space-y-4">
          {out.is_demo && <DemoBanner demo />}
          <Card className="min-w-0">
            <CardContent className="pt-4"><PlotlyChart figure={out.chart} height={380} /></CardContent>
          </Card>
          <p className="text-sm">{out.summary} {out.best_text}</p>
          <DataTable columns={COLUMNS} rows={rows} rowKey={(r) => r._row} pageSize={30} downloadName="etf-parameter-sweep"
            highlightRow={(r) => r._row === out.best} initialSort={{ key: "CAGR %", dir: "desc" }} />
          <HistoricalNote />
        </div>
      )}
    </div>
  );
}
