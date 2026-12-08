// Module 2: Option Chain & Strategy Builder (the page itself is in OptionChain.jsx).
// It reads its tab and choices from the address (?tab=builder&underlying=…), so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import OptionChain from "./OptionChain";

export const metadata = { title: moduleFor("/option-chain").title };

// The page: everything is drawn in the browser from the API's answers.
export default function OptionChainPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <OptionChain />
    </Suspense>
  );
}
