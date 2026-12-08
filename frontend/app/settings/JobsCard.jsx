"use client";
// The "Scheduled jobs" card: is the scheduler running, every job (when it runs, next run, last run, status and
// result) in a table, a "Run now" button per job with a confirm dialog and a progress bar, and the holiday note.
// Data: GET /api/scheduler/jobs; Run now: POST /api/scheduler/jobs/{id}/run (a background job, followed with
// GET /api/jobs/{job_id}).
import { CalendarDays, Play } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import CodeBlock from "@/components/CodeBlock";
import DataTable from "@/components/DataTable";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import ProgressBar from "@/components/ProgressBar";
import RelativeTime from "@/components/RelativeTime";
import StatusDot from "@/components/StatusDot";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useApi, useApiMutation } from "@/lib/queries";

// Scheduler process state -> dot colour.
const SCHEDULER_DOT = { alive: "ok", stale: "error", never: "off", unknown: "off" };
// Job status -> dot colour and words (the words are always shown, so colour is never the only sign).
const JOB_DOT = {
  ok: ["ok", "ok"], failed: ["error", "failed"], skipped: ["off", "skipped"], running: ["warn", "running"],
  "never run": ["off", "never run"], unknown: ["off", "unknown"],
};

// The table's columns (times as "in 2 h" / "5 min ago" with the exact IST time in a tooltip).
const COLUMNS = [
  { key: "job", label: "Job" },
  { key: "when", label: "When it runs" },
  { key: "next_run", label: "Next run", render: (row) => <RelativeTime value={row.next_run} /> },
  { key: "last_run", label: "Last run", render: (row) => <RelativeTime value={row.last_run} /> },
  { key: "status", label: "Status", render: (row) => {
    const [dot, words] = JOB_DOT[row.status] || ["off", row.status];
    return <StatusDot status={dot} label={words} pulse={row.status === "running"} />;
  } },
  { key: "result", label: "Result" },
];

// The confirm dialog for "Run now" (the job runs even on a holiday or outside market hours).
function ConfirmRun({ job, onCancel, onConfirm }) {
  return (
    <AlertDialog open={Boolean(job)} onOpenChange={(open) => { if (!open) onCancel(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Run “{job?.job}” now?</AlertDialogTitle>
          <AlertDialogDescription>
            It runs straight away in the background, even on a holiday or outside market hours, exactly like its
            scheduled run ({job?.when}). It may send Telegram messages or download data. Its result is saved with
            the other runs.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={() => onConfirm(job)}>
            <Play aria-hidden="true" /> Run now
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export default function JobsCard() {
  const jobs = useApi("scheduler/jobs", { refreshSeconds: 60 });
  const [asking, setAsking] = useState(null);           // the job waiting for "Run now?" to be confirmed
  const [running, setRunning] = useState(null);         // {jobId, name} of the run being followed
  const start = useApiMutation((body) => `scheduler/jobs/${body.id}/run`, {
    success: (answer) => `${answer.name}: started`,
    onSuccess: (answer) => setRunning({ jobId: answer.job_id, name: answer.name }),
  });

  // When the run has finished: say how it went and read the table again (it now shows this run).
  function finished(job) {
    const result = job.result || {};
    if (job.status === "done") {
      const say = result.status === "failed" ? toast.error : result.status === "skipped" ? toast.info : toast.success;
      say(`${running?.name}: ${result.status}`, { description: result.result });
    }
    jobs.refresh();
  }

  const data = jobs.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Scheduled jobs</CardTitle>
        <CardDescription>
          The daily jobs of <code className="font-mono">python -m marketlens.scheduler</code> (India time, NSE
          trading days). Run one now with its ▶ button.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {jobs.isError && <ErrorBox error={jobs.error} onRetry={jobs.refresh} />}
        {!data && !jobs.isError && <Loading variant="table" text="Reading the jobs…" />}
        {data && (
          <>
            <div className="space-y-2">
              <StatusDot status={SCHEDULER_DOT[data.scheduler.state] || "off"} label={data.scheduler.text}
                pulse={data.scheduler.state === "alive"} />
              {data.scheduler.state !== "alive" && data.database && (
                <CodeBlock code={data.scheduler.start_command} label="Start it in its own terminal" inline />
              )}
            </div>

            {running && (
              <ProgressBar key={running.jobId} jobId={running.jobId} onDone={finished} />
            )}

            <DataTable rows={data.jobs} columns={COLUMNS} downloadName="scheduled_jobs" pageSize={25}
              rowActions={[{ label: "Run now", icon: Play, onClick: (row) => setAsking(row),
                hidden: () => !data.database }]} />

            <div className="flex gap-2 text-sm text-muted-foreground">
              <CalendarDays className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              <p>{data.holidays.note}</p>
            </div>
          </>
        )}
      </CardContent>
      <ConfirmRun job={asking} onCancel={() => setAsking(null)}
        onConfirm={(job) => { setAsking(null); setRunning(null); start.mutate({ id: job.id }); }} />
    </Card>
  );
}
