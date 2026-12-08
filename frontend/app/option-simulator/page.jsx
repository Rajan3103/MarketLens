// Module 5: Option Simulator (the page itself is in OptionSimulator.jsx).
// It reads ?underlying, ?day, ?strategy and ?past from the address, so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import OptionSimulator from "./OptionSimulator";

export const metadata = { title: moduleFor("/option-simulator").title };

// The page: everything is drawn in the browser from the API's answers.
export default function OptionSimulatorPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <OptionSimulator />
    </Suspense>
  );
}
