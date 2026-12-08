"use client";
// Tab "Scanner": which rules (the Build tab's or a saved strategy) and the watchlist (Nifty 50, Nifty 200, ETFs or
// My list with a text box), Scan (a background job with a progress bar and Cancel), then how many symbols the entry
// rule is true for today, the table with "Show only where it is true", and the historical note.
// The rules and the watchlist are kept in the address (?rules=, ?universe=). Data: POST /api/signals/scan.
import { Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import DataTable from "@/components/DataTable";
import HistoricalNote from "@/components/HistoricalNote";
import ProgressBar from "@/components/ProgressBar";
import SelectField from "@/components/SelectField";
import SwitchField from "@/components/SwitchField";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { apiPost } from "@/lib/api";
import { useApi, useJob } from "@/lib/queries";
import useStoredState from "@/lib/useStoredState";

const FIXED = {
  symbol: { label: "Symbol" }, date: { label: "Last candle", kind: "date" }, close: { label: "Close", kind: "number" },
  signal: { label: "Entry rule true?" }, note: { label: "Note" },
};

// The table's columns: the fixed ones, then one per indicator the rules use (its latest value).
function columnsOf(names) {
  return names.map((key) => (FIXED[key]
    ? { key, ...FIXED[key], ...(key === "signal" ? { render: (r) => (r.signal === null ? "–" : r.signal ? "Yes" : "No") } : {}) }
    : { key, label: key, kind: "number" }));
}

export default function ScanTab({ options, form, choices, choose }) {
  const saved = useApi("signals/strategies");
  const [myList, setMyList] = useStoredState("marketlens:signals-mylist", options.my_list);
  const [jobId, setJobId] = useStoredState("marketlens:signals-scan-job", "");
  const { job } = useJob(jobId || null);
  const [onlyTrue, setOnlyTrue] = useState(true);
  const rows = saved.data?.rows || [];
  const rulesChoices = [{ value: "current", label: "The rules on the Build tab" },
    ...rows.map((r) => ({ value: String(r.id), label: `Saved: ${r.name}` }))];
  const pick = rulesChoices.some((c) => c.value === choices.rules) ? choices.rules : "current";
  const universe = options.universes.some((u) => u.id === choices.universe) ? choices.universe : "nifty50";
  const running = Boolean(jobId) && !job?.finished;
  const result = job?.status === "done" ? job.result : null;
  const shown = result ? (onlyTrue ? result.rows.filter((r) => r.signal === true) : result.rows) : [];

  // Start the scan job (a 400 says what to fix).
  const scan = async () => {
    try {
      const body = { universe, symbols: myList, ...(pick === "current" ? { form } : { strategy_id: Number(pick) }) };
      const answer = await apiPost("signals/scan", body);
      setJobId(answer.job_id);
    } catch (err) {
      toast.error(err.message);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Scanner</CardTitle>
          <CardDescription>{options.scan_note}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <SelectField id="sc-rules" label="Rules" value={pick} options={rulesChoices} onChange={(v) => choose({ rules: v })} />
            <SelectField id="sc-universe" label="Watchlist" value={universe}
              options={options.universes.map((u) => ({ value: u.id, label: u.label }))} onChange={(v) => choose({ universe: v })} />
          </div>
          {universe === "mylist" && (
            <div className="space-y-1.5">
              <label htmlFor="sc-mylist" className="text-sm font-medium">My list (comma or new line separated)</label>
              <Textarea id="sc-mylist" value={myList} rows={3} onChange={(e) => setMyList(e.target.value)} className="num" />
            </div>
          )}
          <Button onClick={scan} disabled={running}><Search aria-hidden="true" /> {running ? "Scanning…" : "Scan"}</Button>
        </CardContent>
      </Card>
      {jobId && <ProgressBar jobId={jobId} />}
      {result && (
        <div className="space-y-3">
          <Alert className="border-profit/40 bg-profit/10">
            <AlertDescription className="text-foreground">{result.text}</AlertDescription>
          </Alert>
          <SwitchField id="sc-only" label="Show only where it is true" checked={onlyTrue} onChange={setOnlyTrue} />
          <DataTable columns={columnsOf(result.columns)} rows={shown} rowKey={(r) => r.symbol} downloadName="signal_scan"
            highlightRow={(r) => r.signal === true}
            emptyText={onlyTrue ? "The entry rule is not true today for any symbol." : "Nothing scanned."} />
        </div>
      )}
      <HistoricalNote />
    </div>
  );
}
