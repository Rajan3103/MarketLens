"use client";
// Sector heatmap: % change of the Nifty sector indices over 1 day, 1 week or 1 month, as a Plotly treemap on a
// red - grey - green scale centred at 0 (PlotlyChart applies the theme's colours). Hover shows the % change.
// Data: GET /api/market/sectors?window=... (yfinance). Asks again every 60 seconds only while the market is Open.
import { LayoutGrid } from "lucide-react";

import ErrorBox from "@/components/ErrorBox";
import PlotlyChart from "@/components/PlotlyChart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useApi } from "@/lib/queries";

export const WINDOWS = [["1d", "1 day"], ["1w", "1 week"], ["1m", "1 month"]];

export default function SectorHeatmap({ open, windowId, onWindow }) {
  const windowName = (WINDOWS.find(([id]) => id === windowId) || WINDOWS[0])[1];
  const { data, isError, error, refresh } = useApi(`market/sectors?window=${encodeURIComponent(windowName)}`,
    { refreshSeconds: open ? 60 : 0 });
  const shown = data && data.window === windowName ? data : null;

  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><LayoutGrid className="size-4" aria-hidden="true" /> Sector heatmap</CardTitle>
        <CardDescription>Nifty sector indices: green rose, red fell, grey about flat</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Change over</span>
          <ToggleGroup type="single" variant="outline" size="sm" value={windowId} aria-label="Change over"
            onValueChange={(v) => v && onWindow(v)}>
            {WINDOWS.map(([id, label]) => <ToggleGroupItem key={id} value={id}>{label}</ToggleGroupItem>)}
          </ToggleGroup>
        </div>
        {isError && !shown && <ErrorBox error={error} onRetry={refresh} />}
        {!shown && !isError && <Skeleton role="status" aria-label="Fetching sector indices" className="h-[25.5rem] w-full rounded-xl" />}
        {shown && (shown.chart
          ? <PlotlyChart figure={shown.chart} height={360} />
          : <p className="text-sm text-muted-foreground">No sector data available right now.</p>)}
        {shown && <p className="text-xs text-muted-foreground">{shown.note}</p>}
      </CardContent>
    </Card>
  );
}
