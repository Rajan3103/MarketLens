// Module 10: Personal Analytics & Strategy Library (the page itself is in AnalyticsLibrary.jsx).
// It reads ?tab and every filter from the address, so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import AnalyticsLibrary from "./AnalyticsLibrary";

export const metadata = { title: moduleFor("/analytics-library").title };

// The page: everything is drawn in the browser from the API's answers.
export default function AnalyticsLibraryPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <AnalyticsLibrary />
    </Suspense>
  );
}
