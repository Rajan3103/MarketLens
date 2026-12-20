"use client";
// Small pieces the four tabs share:
//   useDownloadJobs()  the job id of each kind of download, kept in this browser, so leaving the page and
//                      coming back picks the progress bar up again
//   JobBlock           the progress bar of a remembered job, then its result (and a Dismiss button)
//   KeyNotSet          the "Dhan key not set" card
//   SliderField        a labelled slider that writes its value when released
//   dayText(n)         today + n days as "2026-12-08" (this computer's calendar)
import { KeyRound, X } from "lucide-react";
import { useState } from "react";

import FormField from "@/components/FormField";
import ProgressBar from "@/components/ProgressBar";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { toText } from "@/components/DateRangeField";
import { useJob } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

const JOBS_KEY = "marketlens:downloader-jobs";
const NO_JOBS = {};

// Today + n days (n may be negative) as "YYYY-MM-DD".
export function dayText(n = 0) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return toText(d);
}

// The remembered job ids: { expired, export, prices, candles } -> "job id". remember(kind, id) / forget(kind).
export function useDownloadJobs() {
  const [jobs, setJobs] = useStoredState(JOBS_KEY, NO_JOBS);
  const remember = (kind, id) => setJobs({ ...(jobs || {}), [kind]: id });
  const forget = (kind) => {
    const { [kind]: _gone, ...rest } = jobs || {};
    setJobs(rest);
  };
  return { jobs: jobs || NO_JOBS, remember, forget };
}

// True while the job with this id is still working (false when there is none or it has finished).
export function useJobRunning(jobId) {
  const { job } = useJob(jobId);
  return Boolean(jobId) && !job?.finished;
}

// The progress bar of a remembered job; when it is done, children(result) shows what it made.
export function JobBlock({ jobId, onDone, onDismiss, children }) {
  const { job } = useJob(jobId);
  if (!jobId) return null;
  return (
    <div className="space-y-3">
      <ProgressBar jobId={jobId} onDone={onDone} />
      {job?.status === "done" && job.result && children?.(job.result)}
      {job?.finished && (
        <Button variant="ghost" size="sm" onClick={onDismiss}><X aria-hidden="true" /> Dismiss</Button>
      )}
    </div>
  );
}

// "Dhan key not set": shown on the Dhan parts. blocked = DEMO_MODE is off, so they cannot run at all.
export function KeyNotSet({ note, blocked }) {
  if (!note || !blocked) return null;                     // in DEMO mode the banner at the top says it
  return (
    <Alert className="border-warning/50 bg-warning/10">
      <KeyRound aria-hidden="true" />
      <AlertTitle>Dhan key not set</AlertTitle>
      <AlertDescription className="text-foreground">
        {blocked
          ? "Add DHAN_CLIENT_ID and DHAN_ACCESS_TOKEN to .env (or set DEMO_MODE=true to practise with DEMO data) "
            + "and restart the API. Daily prices and the stored data below still work."
          : note}
      </AlertDescription>
    </Alert>
  );
}

// A slider with its label (showing the value) that reports the value when the user lets go.
export function SliderField({ id, label, value, onCommit, min, max, unit, help, className = "" }) {
  const [shown, setShown] = useState([value]);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {                                  // the address changed (Back): follow it
    setSeen(value);
    setShown([value]);
  }
  return (
    <FormField label={`${label}: ${shown[0]}`} unit={unit} help={help} htmlFor={id} className={className}>
      <Slider id={id} min={min} max={max} step={1} value={shown} onValueChange={setShown}
        onValueCommit={(v) => onCommit(v[0])} aria-label={label} className="py-2" />
    </FormField>
  );
}
