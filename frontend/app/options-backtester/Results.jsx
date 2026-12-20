"use client";
// The results of a finished run: run number, days traded and skipped, why trades exited, the Excel report, then the
// shared BacktestResults tabs (Summary, Equity & drawdown, Calendar, By weekday, Trades, Yearly) plus two of this page's own:
// "Skipped days" (and why) and "Daily best / worst M2M". Under them the "Use this strategy" card: name and Save to
// Strategy Library, a Day picker with "Open this day in the Simulator", and "Start forward test".
// Every number comes from the job's result (POST /api/backtest/run); saving is POST /api/backtest/strategies.
import { CalendarX2, NotebookPen, Rewind, Save, TrendingUpDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import BacktestResults from "@/components/BacktestResults";
import DataTable from "@/components/DataTable";
import DownloadButton from "@/components/DownloadButton";
import EmptyState from "@/components/EmptyState";
import FormField from "@/components/FormField";
import SelectField from "@/components/SelectField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatInt } from "@/lib/format";
import { useApiMutation } from "@/lib/queries";

const SKIPPED = [{ key: "date", label: "Day", kind: "date" }, { key: "reason", label: "Why it was skipped" }];
const MTM = [
  { key: "date", label: "Day", kind: "date" }, { key: "expiry", label: "Expiry", kind: "date" },
  { key: "entered_at", label: "Entered at" }, { key: "spot_at_entry", label: "Spot at entry", kind: "number" },
  { key: "max_profit", label: "Best M2M", kind: "rs_signed", colorSign: true }, { key: "max_profit_at", label: "at" },
  { key: "max_loss", label: "Worst M2M", kind: "rs_signed", colorSign: true }, { key: "max_loss_at", label: "at" },
  { key: "pnl_at_exit_before_costs", label: "P&L at exit (before costs)", kind: "rs_signed", colorSign: true },
  { key: "trades", label: "Trades", kind: "int" },
];

// The page's two extra result tabs (BacktestResults shows the HistoricalNote under every tab, these included).
function extraTabs(r) {
  return [
    { id: "skipped", label: `Skipped days (${r.skipped_count})`, icon: CalendarX2, content: (
      <div className="space-y-3">
        {r.skipped_days.length
          ? <DataTable columns={SKIPPED} rows={r.skipped_days} rowKey={(row) => row.date} downloadName="skipped_days" />
          : <EmptyState title="No day was skipped" text="Every chosen weekday with stored data was traded." />}
      </div>
    ) },
    { id: "mtm", label: "Daily best / worst M2M", icon: TrendingUpDown, content: (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">Each day&apos;s best and worst mark-to-market of the whole strategy, in Rs before costs.</p>
        <DataTable columns={MTM} rows={r.mtm} rowKey={(row) => row.date} downloadName="daily_m2m"
          initialSort={{ key: "date", dir: "desc" }} />
      </div>
    ) },
  ];
}

// "Use this strategy": save it, open one day in the Simulator, or start a forward test (each saves first).
function UseStrategy({ r }) {
  const router = useRouter();
  const [name, setName] = useState(null);
  const shownName = name ?? r.name.slice(0, 80);
  const [day, setDay] = useState(null);
  const shownDay = day ?? r.sim_days.at(-1)?.date ?? "";
  const save = useApiMutation("backtest/strategies", { success: (a) => a.text });
  const payload = { name: shownName, form: r.form, run_id: r.run_id };
  const busy = save.isPending || !shownName.trim();
  // Save (or save again under the same name), then open the other page with ?strategy=<id>.
  const openWith = async (path) => {
    const answer = await save.mutateAsync(payload).catch(() => null);
    if (answer) router.push(`${path}${path.includes("?") ? "&" : "?"}strategy=${answer.id}`);
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle>Use this strategy</CardTitle>
        <CardDescription>The Simulator and Forward test buttons save the strategy first, then open it there.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-4 *:min-w-64 *:flex-1">
        <div className="space-y-3 rounded-xl border p-4">
          <FormField label="Strategy name" htmlFor="bt-name">
            <Input id="bt-name" value={shownName} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </FormField>
          <Button onClick={() => save.mutate(payload)} disabled={busy}><Save aria-hidden="true" /> Save to Strategy Library</Button>
        </div>
        <div className="space-y-3 rounded-xl border p-4">
          <SelectField id="bt-day" label="Day" value={shownDay} options={r.sim_days.map((d) => ({ value: d.date, label: d.label }))}
            onChange={setDay} placeholder="No traded day" />
          <Button variant="outline" disabled={busy || !shownDay}
            onClick={() => openWith(`/option-simulator?day=${shownDay}`)}>
            <Rewind aria-hidden="true" /> Open this day in the Simulator
          </Button>
        </div>
        <div className="space-y-3 rounded-xl border p-4">
          <p className="text-sm text-muted-foreground">Run the same rules on today&apos;s live market with virtual money.</p>
          <Button variant="outline" disabled={busy} onClick={() => openWith("/forward-test")}>
            <NotebookPen aria-hidden="true" /> Start forward test
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function Results({ r }) {
  return (
    <div className="min-w-0 space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">
          Run {r.run_id ? `#${r.run_id} saved` : "not saved"} · {formatInt(r.days_traded)} days traded ·{" "}
          {formatInt(r.skipped_count)} days skipped
        </p>
        <span className="flex-1" />
        {r.report_file && <DownloadButton path={`backtest/reports/${r.report_file}`} formats={["xlsx"]} />}
      </div>
      {r.exit_reasons.length > 0 && (
        <p className="text-sm">
          <span className="font-medium">Why trades exited: </span>
          {r.exit_reasons.map((e) => `${e.reason} ${formatInt(e.count)}`).join(" · ")}
        </p>
      )}
      <BacktestResults result={r} extraTabs={extraTabs(r)} />
      <UseStrategy key={r.run_id ?? r.name} r={r} />
    </div>
  );
}
