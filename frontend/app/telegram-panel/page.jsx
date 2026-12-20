// Module 12: Telegram Bot Control Panel (the page itself is in TelegramPanel.jsx).
// It reads ?tab, the alert form's choices and the history filters from the address, so it sits inside <Suspense>.
import { Suspense } from "react";

import Loading from "@/components/Loading";
import { moduleFor } from "@/lib/modules";

import TelegramPanel from "./TelegramPanel";

export const metadata = { title: moduleFor("/telegram-panel").title };

// The page: everything is drawn in the browser from the API's answers.
export default function TelegramPanelPage() {
  return (
    <Suspense fallback={<Loading variant="cards" />}>
      <TelegramPanel />
    </Suspense>
  );
}
