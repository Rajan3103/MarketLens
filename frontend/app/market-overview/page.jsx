// Module 1: Live Market Overview (the page itself is in MarketOverview.jsx).
// It reads its choices from the address (?symbol=&period=), so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";

import MarketOverview from "./MarketOverview";

export const metadata = { title: "Live Market Overview" };

// The page: everything is drawn in the browser from the API's answers.
export default function MarketOverviewPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <MarketOverview />
    </Suspense>
  );
}
