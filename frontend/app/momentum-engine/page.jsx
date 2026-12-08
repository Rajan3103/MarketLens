// Module 8: Momentum Engine Backtest vs Nifty (the page itself is in MomentumEngine.jsx).
// It reads ?tab, ?strategy, ?run and ?result from the address, so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import MomentumEngine from "./MomentumEngine";

export const metadata = { title: moduleFor("/momentum-engine").title };

// The page: everything is drawn in the browser from the API's answers.
export default function MomentumEnginePage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <MomentumEngine />
    </Suspense>
  );
}
