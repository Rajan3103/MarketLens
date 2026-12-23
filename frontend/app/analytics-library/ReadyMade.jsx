"use client";
// "Ready-made option strategies": straddles, strangles, iron condor and butterfly, the four spreads and the ratio
// spread, as Options Backtester settings. "Add" saves one in your library (then "Open" shows it in the side sheet,
// where "Open in Options Backtester" runs it); "Add all" saves every one not there yet.
// Data: GET /api/library/ready-made; POST /api/library/ready-made {keys}.
import { Plus } from "lucide-react";

import DataTable from "@/components/DataTable";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useApi, useApiMutation } from "@/lib/queries";

export default function ReadyMade({ onOpen }) {
  const list = useApi("library/ready-made");
  const add = useApiMutation("library/ready-made",
    { success: (a) => a.text, invalidate: ["library/ready-made", "library/strategies"] });
  const rows = list.data?.rows;
  const waiting = (rows || []).filter((r) => !r.strategy_id);
  const columns = [
    // the name, with what it does underneath (wrapped, so the Add buttons stay in view)
    { key: "name", label: "Strategy", render: (r) => (
      <div className="min-w-56 max-w-md whitespace-normal">
        <p className="font-medium">{r.name}</p>
        <p className="text-xs text-muted-foreground">{r.description}</p>
      </div>
    ) },
    { key: "legs", label: "Legs", render: (r) => <span className="num text-xs">{r.legs}</span> },
  ];
  // "Add" when it is not in the library yet, else "Open" (the strategy's side sheet).
  const actions = [{ label: "Add or open", render: (r) => (r.strategy_id ? (
    <Button variant="outline" size="sm" aria-label={`Open ${r.name}`} onClick={() => onOpen(r.strategy_id)}>Open</Button>
  ) : (
    <Button size="sm" disabled={add.isPending} aria-label={`Add ${r.name}`} onClick={() => add.mutate({ keys: [r.key] })}>
      <Plus aria-hidden="true" /> Add
    </Button>
  )) }];
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle>Ready-made option strategies</CardTitle>
        <CardDescription>{list.data?.text || "Straddles, strangles, spreads and more, ready to backtest."}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {list.isError && !rows && <ErrorBox error={list.error} title="Could not read the ready-made strategies" onRetry={list.refresh} />}
        {!rows && !list.isError && <Loading variant="table" />}
        {rows && (
          <>
            <Button variant="outline" disabled={!waiting.length || add.isPending} onClick={() => add.mutate({ keys: [] })}>
              <Plus aria-hidden="true" /> {waiting.length ? `Add all ${waiting.length}` : "All are in your library"}
            </Button>
            <DataTable columns={columns} rows={rows} rowKey={(r) => r.key} pageSize={20} rowActions={actions}
              downloadName="ready-made-strategies" />
            <p className="text-xs text-muted-foreground">
              Strikes count from ATM: ATM+2 is two strikes above. Each one is saved on {list.data.underlying} with the
              last year as its backtest period; change both in the Options Backtester before you run it.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  );
}
