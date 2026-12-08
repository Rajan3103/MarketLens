// Module 4: Options Backtester (the page itself is in OptionsBacktester.jsx).
// It reads ?strategy= and the result tab from the address, so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import OptionsBacktester from "./OptionsBacktester";

export const metadata = { title: moduleFor("/options-backtester").title };

// The page: everything is drawn in the browser from the API's answers.
export default function OptionsBacktesterPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <OptionsBacktester />
    </Suspense>
  );
}
