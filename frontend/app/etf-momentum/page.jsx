// Module 9: ETF Momentum Portfolio (the page itself is in EtfMomentum.jsx).
// It reads ?tab, ?strategy, ?claim, ?cfrom, ?cto and ?view from the address, so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import EtfMomentum from "./EtfMomentum";

export const metadata = { title: moduleFor("/etf-momentum").title };

// The page: everything is drawn in the browser from the API's answers.
export default function EtfMomentumPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <EtfMomentum />
    </Suspense>
  );
}
