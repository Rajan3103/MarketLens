"use client";
// Card "What is stored": one row per data set and instrument with its first date, last date and row count, DEMO
// or real, a "Show" filter of the data sets, Refresh, and the totals (records and the database's size).
// Data: GET /api/downloader/stored.
import { Database, RefreshCw } from "lucide-react";
import { useState } from "react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import FormField from "@/components/FormField";
import Loading from "@/components/Loading";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { formatInt } from "@/lib/format";
import { useApi } from "@/lib/queries";

const COLUMNS = [
  { key: "data", label: "Data" }, { key: "instrument", label: "Instrument" }, { key: "timeframe", label: "Timeframe" },
  { key: "first", label: "First date", kind: "date" }, { key: "last", label: "Last date", kind: "date" },
  { key: "rows", label: "Rows", kind: "int" },
  { key: "demo", label: "DEMO / real",
    render: (r) => <span className={r.demo === "DEMO" ? "font-medium text-warning" : "text-muted-foreground"}>{r.demo}</span> },
];

export default function StoredCard() {
  const stored = useApi("downloader/stored");
  const s = stored.data;
  const [hidden, setHidden] = useState([]);
  const shown = (s?.datasets || []).filter((d) => !hidden.includes(d));
  const rows = (s?.rows || []).filter((r) => shown.includes(r.data));
  const records = rows.reduce((sum, r) => sum + r.rows, 0);    // a count of what is shown, not a calculation

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Database className="size-4" aria-hidden="true" /> What is stored</CardTitle>
        <CardDescription>What the backtester, simulator and momentum engine can use, without downloading again.</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" onClick={stored.refresh} disabled={stored.isFetching}>
            <RefreshCw className={stored.isFetching ? "animate-spin" : ""} aria-hidden="true" /> Refresh
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="space-y-4">
        {stored.isError && <ErrorBox error={stored.error} onRetry={stored.refresh} />}
        {!s && !stored.isError && <Loading variant="table" />}
        {s && !s.db && <ErrorBox title="The database is not reachable" message={s.text} onRetry={stored.refresh} />}
        {s?.db && !s.rows.length && <EmptyState title="The database is empty so far" text="Download something above." />}
        {s?.db && s.rows.length > 0 && (
          <>
            <FormField label="Show">
              <ToggleGroup type="multiple" variant="outline" size="sm" value={shown} aria-label="Data sets to show"
                onValueChange={(v) => setHidden(s.datasets.filter((d) => !v.includes(d)))} className="flex-wrap">
                {s.datasets.map((d) => <ToggleGroupItem key={d} value={d}>{d}</ToggleGroupItem>)}
              </ToggleGroup>
            </FormField>
            <DataTable columns={COLUMNS} rows={rows} pageSize={25} downloadName="what_is_stored"
              rowKey={(r) => `${r.data}|${r.instrument}|${r.timeframe}|${r.demo}`} />
            <p className="text-xs text-muted-foreground">
              {formatInt(rows.length)} rows · {formatInt(records)} stored records in total
              {s.size ? ` · database size ${s.size}` : ""}.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
