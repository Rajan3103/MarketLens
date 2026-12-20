"use client";
// An amber "DEMO DATA" banner when the API shows made-up prices (no Dhan keys).
// Pass demo={true/false} when the page already knows; otherwise it asks /api/health (shared, cached).
// note: what the missing keys mean on this page. It replaces the standard text, so a page shows one message, not two.
// Without demo data (DEMO_MODE=false) the note alone is shown as "Dhan key not set".
import { FlaskConical, KeyRound } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useApi } from "@/lib/queries";
import useHydrated from "@/lib/useHydrated";

export default function DemoBanner({ demo, note }) {
  const health = useApi("health", { enabled: demo === undefined });
  const hydrated = useHydrated();                       // the cached answer is only used after the first paint
  const show = demo !== undefined ? demo : hydrated && Boolean(health.data?.demo);
  if (!show && note) {
    return (
      <Alert className="border-warning/50 bg-warning/10">
        <KeyRound aria-hidden="true" />
        <AlertTitle>Dhan key not set</AlertTitle>
        <AlertDescription className="text-foreground">{note}</AlertDescription>
      </Alert>
    );
  }
  if (!show) return null;
  return (
    <Alert className="border-demo/40 bg-demo/10 text-demo">
      <FlaskConical aria-hidden="true" />
      <AlertTitle>DEMO DATA</AlertTitle>
      <AlertDescription className="text-demo">
        {note || "The Dhan keys are not set, so these prices are made up for practice. Add DHAN_CLIENT_ID and "
          + "DHAN_ACCESS_TOKEN to .env for real prices."}
      </AlertDescription>
    </Alert>
  );
}
