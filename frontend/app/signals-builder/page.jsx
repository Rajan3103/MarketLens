// Module 7: Signals & Indicator Strategy Builder (the page itself is in SignalsBuilder.jsx).
// It reads ?tab, ?strategy, ?rules, ?universe and ?result from the address, so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import SignalsBuilder from "./SignalsBuilder";

export const metadata = { title: moduleFor("/signals-builder").title };

// The page: everything is drawn in the browser from the API's answers.
export default function SignalsBuilderPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <SignalsBuilder />
    </Suspense>
  );
}
