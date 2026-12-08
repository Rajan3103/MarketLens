// Module 3: Historical Data Downloader (the page itself is in Downloader.jsx).
// It reads its tab and choices from the address (?tab=expired&underlying=…), so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import Downloader from "./Downloader";

export const metadata = { title: moduleFor("/options-downloader").title };

// The page: everything is drawn in the browser from the API's answers.
export default function OptionsDownloaderPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <Downloader />
    </Suspense>
  );
}
