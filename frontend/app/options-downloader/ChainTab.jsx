"use client";
// Tab "Latest option chain": Underlying, Expiry (with its weekday), strikes each side of ATM (5-20), Refresh; four
// cards (spot, ATM strike, PCR, days to expiry); the chain with the ATM row coloured; "Save snapshot to
// database"; the whole chain as CSV / Excel (with underlying, expiry, spot and source on every row).
// Data: GET /api/downloader/chain (Refresh asks Dhan again at once), POST /api/downloader/chain/snapshot.
import { useQueryClient } from "@tanstack/react-query";
import { RefreshCw, Save } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import DataTable from "@/components/DataTable";
import DownloadButton from "@/components/DownloadButton";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import SelectField from "@/components/SelectField";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet } from "@/lib/api";
import { formatDate, formatInt, formatNumber, formatTimeIST } from "@/lib/format";
import { useApi, useApiMutation } from "@/lib/queries";

import { KeyNotSet, SliderField } from "./shared";

// The 11 columns: OI and change in OI as whole numbers, coloured change, IV in %, deltas with 3 decimals.
function columnsOf(chain) {
  const kinds = { ce_oi: "int", pe_oi: "int", ce_oi_change: "int", pe_oi_change: "int", strike: "number" };
  return chain.columns.map(({ key, label }) => ({
    key, label: key.endsWith("_iv") ? `${label} %` : label, kind: kinds[key] || "number",
    colorSign: key.endsWith("oi_change"),
    ...(key.endsWith("oi_change") && { render: (row) => (row[key] > 0 ? "+" : "") + formatInt(row[key]) }),
    ...(key.endsWith("delta") ? { render: (row) => <span className="num">{formatNumber(row[key], 3)}</span> } : {}),
    ...(key === "strike" ? { render: (row) => <span className="num font-semibold">{formatNumber(row.strike, 0)}</span> } : {}),
  }));
}

export default function ChainTab({ choices, choose, status }) {
  const blocked = !status.dhan;
  const path = blocked ? null : `downloader/chain?${new URLSearchParams({ underlying: choices.underlying,
    width: String(choices.width), ...(choices.expiry ? { expiry: choices.expiry } : {}) })}`;
  const chain = useApi(path);
  const queryClient = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const data = chain.data?.underlying === choices.underlying ? chain.data : null;
  const snapshot = useApiMutation("downloader/chain/snapshot", { success: (a) => a.text, invalidate: ["downloader/stored"] });

  // Refresh: the API asks Dhan for a new chain now; the answer replaces the one on screen.
  const refresh = async () => {
    setRefreshing(true);
    try {
      queryClient.setQueryData(["api", path], await apiGet(`${path}&refresh=true`));
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-4">
      <KeyNotSet note={status.key_note} blocked={blocked} />
      {!blocked && (
        <Card>
          <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
            <SelectField id="dl-underlying" label="Underlying" value={choices.underlying}
              options={status.underlyings.map((u) => ({ value: u.name, label: u.label }))}
              onChange={(v) => choose({ underlying: v, expiry: "" })} />
            <SelectField id="dl-expiry" label="Expiry" value={data?.expiry || ""} placeholder="Loading…"
              options={(data?.expiries || []).map((e) => ({ value: e.date, label: e.label }))}
              onChange={(v) => choose({ expiry: v })} />
            <SliderField id="dl-width" label="Strikes each side of ATM" value={choices.width} min={5} max={20}
              unit="strikes" onCommit={(v) => choose({ width: v })} />
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={refresh} disabled={refreshing || !data}>
                <RefreshCw className={refreshing ? "animate-spin" : ""} aria-hidden="true" /> Refresh chain
              </Button>
              {data?.as_of && (
                <span className="text-xs text-muted-foreground">
                  Updated <span className="num">{formatDate(data.as_of)} {formatTimeIST(data.as_of)}</span>
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      )}
      {!blocked && chain.isError && !data && <ErrorBox error={chain.error} onRetry={chain.refresh} />}
      {!blocked && !data && !chain.isError && <Loading variant="table" text="Loading the option chain…" />}
      {data && (
        <>
          <MetricGrid columns={4}>
            <MetricCard label="Spot" value={formatNumber(data.spot)} help="The underlying index, in index points" />
            <MetricCard label="ATM strike" value={formatNumber(data.atm, 0)} help="The strike nearest the spot" />
            <MetricCard label="PCR (put OI / call OI)" value={formatNumber(data.pcr)}
              help="Total put open interest divided by total call open interest, over the whole chain" />
            <MetricCard label="Days to expiry" value={String(data.days_left)} help={data.expiry_label} />
          </MetricGrid>
          <DataTable columns={columnsOf(data)} rows={data.rows} rowKey={(r) => r.strike} pageSize={50}
            searchable={false} highlightRow={(r) => r.is_atm} downloadName={`${data.file_name}_shown`} />
          <p className="text-xs text-muted-foreground">
            {data.demo ? "DEMO chain (made up for practice). " : `Source: ${data.source}. `}
            The highlighted row is the ATM strike. OI in contracts, IV in %, prices in Rs.
          </p>
          <Card>
            <CardHeader>
              <CardTitle>Keep this chain</CardTitle>
              <CardDescription>
                Save a snapshot (every strike&apos;s price, OI and IV now) to the database, or download the whole
                chain as a file.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3">
              <Button onClick={() => snapshot.mutate({ underlying: data.underlying, expiry: data.expiry })}
                disabled={snapshot.isPending}>
                <Save aria-hidden="true" /> {snapshot.isPending ? "Saving…" : "Save snapshot to database"}
              </Button>
              <DownloadButton path="downloader/chain/download" formats={["csv", "xlsx"]}
                params={{ underlying: data.underlying, expiry: data.expiry }} />
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
