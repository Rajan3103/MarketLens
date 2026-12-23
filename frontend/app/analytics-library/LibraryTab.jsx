"use client";
// Tab "Strategy library": every saved strategy with its last backtest and its forward-test results, filtered by where
// it came from (?group=options|signals|momentum|etf). A click on a row opens its Sheet (?open=<id>). Below: the
// ready-made option strategies (straddles, strangles, spreads) to add with one click, then export and import as JSON.
// Data: GET /api/library/strategies.
import { LibraryBig } from "lucide-react";

import DataTable from "@/components/DataTable";
import EmptyState from "@/components/EmptyState";
import ErrorBox from "@/components/ErrorBox";
import Loading from "@/components/Loading";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useApi } from "@/lib/queries";
import useUrlChoices from "@/lib/useUrlChoices";

import ImportExport from "./ImportExport";
import ReadyMade from "./ReadyMade";
import StrategySheet from "./StrategySheet";

const DEFAULTS = { group: "all", open: 0 };
const COLUMNS = [
  { key: "name", label: "Name" }, { key: "type", label: "Type" }, { key: "made_in", label: "Made in" },
  { key: "created", label: "Created", kind: "date" },
  { key: "last_backtest", label: "Last backtest", kind: "date" },
  { key: "bt_total_pnl", label: "Backtest P&L", kind: "rs_signed", decimals: 0, colorSign: true },
  { key: "bt_cagr_pct", label: "CAGR", kind: "pct" }, { key: "bt_max_dd_pct", label: "Max DD", kind: "pct" },
  { key: "bt_sharpe", label: "Sharpe", kind: "number" }, { key: "bt_win_rate_pct", label: "Win", kind: "pct" },
  { key: "bt_trades", label: "Trades", kind: "int" }, { key: "bt_runs", label: "Runs", kind: "int" },
  { key: "fwd_days", label: "Forward days", kind: "int" },
  { key: "fwd_total_pnl", label: "Forward P&L", kind: "rs_signed", decimals: 0, colorSign: true },
  { key: "fwd_winning_days", label: "Winning days", kind: "int" },
  { key: "fwd_last_day", label: "Last forward day", kind: "date" }, { key: "fwd_status", label: "Forward status" },
  { key: "updated", label: "Updated", kind: "date", hidden: true },
  { key: "description", label: "Description", hidden: true }, { key: "id", label: "Id", kind: "text", hidden: true },
];

export default function LibraryTab({ options }) {
  const [choices, choose] = useUrlChoices(DEFAULTS);
  const list = useApi("library/strategies");
  const rows = list.data?.rows;
  if (list.isError && !rows) return <ErrorBox error={list.error} title="Could not read the saved strategies" onRetry={list.refresh} />;
  if (!rows) return <Loading variant="table" />;
  const groups = [{ id: "all", label: "All" }, ...options.groups];
  const shown = choices.group === "all" ? rows : rows.filter((r) => r.group === choices.group);
  return (
    <div className="min-w-0 space-y-6">
      {rows.length === 0 ? (
        <EmptyState icon={LibraryBig} title="No saved strategies yet"
          text="Add a ready-made strategy below, save one from the Options Backtester (4), Signals builder (7) or ETF Momentum (9), or import a JSON file." />
      ) : (
        <div className="min-w-0 space-y-3">
          <ToggleGroup type="single" variant="outline" value={choices.group} aria-label="Filter by source"
            className="max-w-full flex-wrap" spacing={1} onValueChange={(v) => v && choose({ group: v })}>
            {groups.map((g) => (
              <ToggleGroupItem key={g.id} value={g.id}>
                {g.label} <span className="num text-muted-foreground">
                  {g.id === "all" ? rows.length : rows.filter((r) => r.group === g.id).length}</span>
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <DataTable columns={COLUMNS} rows={shown} downloadName="strategy-library" onRowClick={(r) => choose({ open: r.id })}
            highlightRow={(r) => r.id === choices.open} emptyText="No saved strategy from this source." />
          <p className="text-xs text-muted-foreground">
            Click a strategy to open, copy, rename or delete it. Backtest columns = the last finished backtest linked to
            the strategy; forward columns = every paper forward-test day so far.
          </p>
        </div>
      )}
      <ReadyMade onOpen={(id) => choose({ open: id })} />
      <ImportExport rows={rows} />
      <StrategySheet id={choices.open} onClose={() => choose({ open: 0 })} onOpen={(id) => choose({ open: id })} />
    </div>
  );
}
