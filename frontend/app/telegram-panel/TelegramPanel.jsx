"use client";
// Telegram Bot Control Panel (module 12), the web version of dashboards/telegram_panel.py: four tabs
// (?tab=status|notifications|alerts|history). Data: /api/telegram/... The bot token and chat ID never reach the
// browser; the API only says whether they are set.
import { Bell, Bot, ChartLine, KeyRound, MessageCircle, ScrollText } from "lucide-react";

import ErrorBox from "@/components/ErrorBox";
import HistoricalNote from "@/components/HistoricalNote";
import Loading from "@/components/Loading";
import PageHeader from "@/components/PageHeader";
import Tabs from "@/components/Tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useApi } from "@/lib/queries";

import AlertsTab from "./AlertsTab";
import HistoryTab from "./HistoryTab";
import NotificationsTab from "./NotificationsTab";
import StatusTab from "./StatusTab";

const HELP = {
  what: "Telegram bot status and a test message, which messages are sent, price alerts and the history of every message.",
  how: "Alert levels in Rs (price), % (change today), contracts (OI) or a ratio (PCR), times IST; message statuses: sent, "
    + "failed (with the reason) or skipped (keys not set / switched off).",
};

// One line above every tab while the Telegram keys are missing.
function KeyNotice({ status }) {
  if (status.configured) return null;
  const missing = [!status.token_set && "TELEGRAM_BOT_TOKEN", !status.chat_set && "TELEGRAM_CHAT_ID"].filter(Boolean).join(", ");
  return (
    <Alert className="border-warning/50 bg-warning/10">
      <KeyRound className="text-warning" aria-hidden="true" />
      <AlertTitle>Telegram key not set <span className="font-mono text-xs wrap-anywhere">({missing})</span></AlertTitle>
      <AlertDescription className="text-foreground">
        Messages are not sent; they are still saved in the history as “skipped”. The steps are on the Bot status tab.
      </AlertDescription>
    </Alert>
  );
}

export default function TelegramPanel() {
  const query = useApi("telegram/status", { refreshSeconds: 10 });
  const status = query.data;
  return (
    <div className="min-w-0 space-y-6">
      <PageHeader icon={MessageCircle} number={12} title="Telegram Bot Control Panel" help={HELP}
        description="Your bot, the messages it sends, and price alerts." />
      {query.isError && (
        <ErrorBox error={query.error} onRetry={query.refresh}
          title={status ? "The status below is old: the API did not answer" : "Could not read the Telegram status"} />
      )}
      {!status && !query.isError && <Loading variant="cards" />}
      {status && <KeyNotice status={status} />}
      {status && (status.db.ok ? (
        <Tabs tabs={[
          { id: "status", label: "Bot status", icon: Bot, content: <StatusTab status={status} updatedAt={query.dataUpdatedAt} /> },
          { id: "notifications", label: "Notifications", icon: Bell, content: <NotificationsTab /> },
          { id: "alerts", label: "Price alerts", icon: ChartLine, content: <AlertsTab /> },
          { id: "history", label: "Message history", icon: ScrollText, content: <HistoryTab /> },
        ]} />
      ) : (
        <ErrorBox title="The database is not connected"
          message={`Alerts and the message history cannot be shown. Start PostgreSQL and check DATABASE_URL in .env. ${status.db.text}`} />
      ))}
      <HistoricalNote />
    </div>
  );
}
