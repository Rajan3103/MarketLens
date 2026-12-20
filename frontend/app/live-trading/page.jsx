// Module 11: Live Algo Trading & Bot Monitor (the page itself is in LiveTrading.jsx).
// It reads ?tab, ?strategy and the error filters from the address, so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import LiveTrading from "./LiveTrading";

export const metadata = { title: moduleFor("/live-trading").title };

// The page: everything is drawn in the browser from the API's answers.
export default function LiveTradingPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <LiveTrading />
    </Suspense>
  );
}
