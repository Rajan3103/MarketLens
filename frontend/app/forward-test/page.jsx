// Module 6: Forward Test / Paper Trading (the page itself is in ForwardTest.jsx).
// It reads ?tab, ?strategy and ?hist from the address, so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import ForwardTest from "./ForwardTest";

export const metadata = { title: moduleFor("/forward-test").title };

// The page: everything is drawn in the browser from the API's answers.
export default function ForwardTestPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <ForwardTest />
    </Suspense>
  );
}
