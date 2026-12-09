"use client";
// Tab "Check a claim": type a claimed total return (e.g. 670 %) and its period; the settings above run over that
// period before costs, after costs and after tax (a background job), next to the claim and Nifty 50. Shows the table,
// a bar chart, what costs and tax took, and the explanation. The claim and its dates live in the address
// (?claim=, ?cfrom=, ?cto=). Data: POST /api/etf/claim.
import { SearchCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import DataTable from "@/components/DataTable";
import DateRangeField from "@/components/DateRangeField";
import DemoBanner from "@/components/DemoBanner";
import FormField from "@/components/FormField";
import HistoricalNote from "@/components/HistoricalNote";
import NumberInput from "@/components/NumberInput";
import PlotlyChart from "@/components/PlotlyChart";
import ProgressBar from "@/components/ProgressBar";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { apiPost } from "@/lib/api";
import { useJob } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

const COLUMNS = [
  { key: "Line", label: "Line" }, { key: "Total return %", label: "Total return", kind: "pct" },
  { key: "CAGR %", label: "CAGR", kind: "pct" }, { key: "Final value of Rs 1 lakh", label: "Final value of Rs 1 lakh", kind: "rs", decimals: 0 },
];

export default function ClaimTab({ settings, ok, options, choices, choose }) {
  const [jobId, setJobId] = useStoredState("marketlens:etf-claim-job", "");
  const [starting, setStarting] = useState(false);
  const { job } = useJob(jobId || null);
  const out = job?.status === "done" ? job.result : null;
  const running = Boolean(jobId) && job && !job.finished;
  const from = choices.cfrom || options.claim_defaults.start;
  const to = choices.cto || options.claim_defaults.end;

  // Start the three backtests.
  const check = async () => {
    setStarting(true);
    try {
      const answer = await apiPost("etf/claim", { settings, claimed_pct: choices.claim, start: from, end: to });
      setJobId(answer.job_id);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="min-w-0 space-y-4">
      <Card>
        <CardHeader><CardTitle>Check a claim</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm text-muted-foreground">{options.texts.claim_intro}</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
            <FormField label="Claimed total return" unit="%" htmlFor="etf-claim">
              <NumberInput id="etf-claim" value={choices.claim} min={-100} max={100000} step={10} unit="%"
                onChange={(n) => choose({ claim: n === "" ? 0 : n })} />
            </FormField>
            <DateRangeField id="etf-claim-dates" label="Period of the claim" value={{ from, to }}
              min={options.first_day} max={options.last_day}
              onChange={(r) => choose({ cfrom: r.from || from, cto: r.to || to })} />
          </div>
          <Button onClick={check} disabled={!ok || starting || running}>
            <SearchCheck aria-hidden="true" /> {running ? "Running three backtests…" : "Check the claim"}
          </Button>
        </CardContent>
      </Card>
      {jobId && <ProgressBar key={jobId} jobId={jobId} />}
      {out && (
        <div className="min-w-0 space-y-4">
          {out.is_demo && <DemoBanner demo />}
          <p className="num text-sm text-muted-foreground">{out.period_text}</p>
          {out.late_note && (
            <Alert className="border-warning/50 bg-warning/10">
              <TriangleAlert aria-hidden="true" />
              <AlertDescription className="text-foreground">{out.late_note}</AlertDescription>
            </Alert>
          )}
          <DataTable columns={COLUMNS} rows={out.table} searchable={false} downloadName="etf-claim-check" rowKey={(r) => r.Line}
            highlightRow={(r) => r.Line === "Claim"} />
          <Card className="min-w-0">
            <CardContent className="pt-4"><PlotlyChart figure={out.chart} height={340} /></CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Where the return went</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <ul className="list-disc space-y-1 pl-5 text-sm">{out.lines.map((l) => <li key={l}>{l}</li>)}</ul>
              <p className="text-xs text-muted-foreground">{out.caption}</p>
            </CardContent>
          </Card>
          <HistoricalNote />
        </div>
      )}
    </div>
  );
}
