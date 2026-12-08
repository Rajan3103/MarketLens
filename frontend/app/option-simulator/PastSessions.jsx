"use client";
// "Past sessions": the saved sessions (newest first); pick one (or press "Show orders" on its row) to see its
// orders. The picked session is kept in the address (?past=<id>).
// Data: GET /api/simulator/past and GET /api/simulator/past/{id}/orders.
import { ListOrdered } from "lucide-react";
import { useEffect } from "react";

import DataTable from "@/components/DataTable";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import SelectField from "@/components/SelectField";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDate, formatRs } from "@/lib/format";
import { useApi } from "@/lib/queries";

const SESSIONS = [
  { key: "id", label: "Session", kind: "int" }, { key: "underlying", label: "Underlying" },
  { key: "day", label: "Day", kind: "date" }, { key: "pnl", label: "P&L", kind: "rs_signed", colorSign: true },
  { key: "orders", label: "Orders", kind: "int" }, { key: "stopped_at", label: "Stopped at" },
  { key: "demo", label: "DEMO", render: (r) => (r.demo ? "DEMO" : "") }, { key: "saved", label: "Saved", kind: "relative" },
  { key: "notes", label: "Notes" },
];
const ORDERS = [
  { key: "time", label: "Time", kind: "time" }, { key: "symbol", label: "Symbol" }, { key: "side", label: "Side" },
  { key: "qty", label: "Qty", kind: "int" }, { key: "price", label: "Price", kind: "number" },
  { key: "reason", label: "Reason" }, { key: "costs", label: "Costs", kind: "rs" },
  { key: "pnl", label: "P&L", kind: "rs_signed", colorSign: true },
];

export default function PastSessions({ picked, onPick, saves }) {
  const past = useApi("simulator/past");
  const { refetch } = past;                                              // (the same function on every render)
  useEffect(() => { if (saves) refetch(); }, [saves, refetch]);          // ask again after each save
  const rows = past.data?.rows || [];
  const id = rows.some((r) => r.id === picked) ? picked : 0;
  const orders = useApi(id ? `simulator/past/${id}/orders` : null);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Past sessions</CardTitle>
        <CardDescription>Sessions you saved, newest first. Pick one to see its orders.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {past.isLoading && <Loading text="Reading past sessions…" />}
        {past.isError && <ErrorBox error={past.error} onRetry={past.refresh} />}
        {past.data && !past.data.db && <p className="text-sm text-muted-foreground">{past.data.text}</p>}
        {past.data?.db && (
          <DataTable columns={SESSIONS} rows={rows} emptyText="No saved sessions yet." downloadName="simulator_sessions"
            highlightRow={(r) => r.id === id} pageSize={25}
            rowActions={[{ label: "Show orders", icon: ListOrdered, onClick: (r) => onPick(r.id) }]} />
        )}
        {rows.length > 0 && (
          <SelectField id="sim-past" label="Show the orders of session" value={id || ""} placeholder="Pick a session"
            className="max-w-md" onChange={(v) => onPick(Number(v))}
            options={rows.map((r) => ({ value: r.id, label: `#${r.id} · ${r.underlying} ${formatDate(r.day)} · ${formatRs(r.pnl, 0, true)}` }))} />
        )}
        {id > 0 && orders.isLoading && <Loading text="Reading the orders…" />}
        {id > 0 && orders.isError && <ErrorBox error={orders.error} onRetry={orders.refresh} />}
        {id > 0 && orders.data && (
          <DataTable columns={ORDERS} rows={orders.data.rows} title={`Orders of session ${id}`} rowKey={(r, i) => i}
            emptyText="This session has no orders." downloadName={`simulator_session_${id}_orders`} />
        )}
      </CardContent>
    </Card>
  );
}
