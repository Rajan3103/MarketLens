"use client";
// Home (/modules): a greeting with today's date in India, tiles for Nifty 50, Bank Nifty, India VIX
// (GET /api/market/snapshot) and running strategies / today's P&L (GET /api/live/status), the last 3 pages you
// visited, "About MarketLens" (ProjectInfo.jsx) and a link to the 3D story (/explore). The 12 modules are in the menu. A tile whose route fails is hidden, with a small note saying why.
import { Clock, Orbit } from "lucide-react";
import Link from "next/link";

import EmptyState from "@/components/EmptyState";
import HistoricalNote from "@/components/HistoricalNote";
import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import ModuleIcon from "@/components/ModuleIcon";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, formatInt, formatNumber, formatRelative, formatRs, pnlClass } from "@/lib/format";
import { pageFor } from "@/lib/modules";
import { useApi, useJob } from "@/lib/queries";
import useRecentPages from "@/lib/recentPages";
import useNow, { istHour, istWeekday } from "@/lib/useNow";

import ProjectInfo from "./ProjectInfo";

const INDEX_TILES = [["NIFTY", "Nifty 50"], ["BANKNIFTY", "Bank Nifty"], ["INDIAVIX", "India VIX"]];

// "Good morning" … with the weekday and date in India (grey shapes until the browser knows the time).
function Greeting() {
  const now = useNow();
  if (now === null) {
    return <div className="space-y-2"><Skeleton className="h-8 w-64" /><Skeleton className="h-4 w-48" /></div>;
  }
  const hour = istHour(now);
  const hello = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  return (
    <div>
      <h1 className="text-2xl font-bold sm:text-3xl">{hello}</h1>
      <p className="num text-muted-foreground">{istWeekday(now)}, {formatDate(new Date(now))} · India time</p>
    </div>
  );
}

// The Nifty 50, Bank Nifty and India VIX tiles. The first snapshot of the day is fetched as a background job.
function useIndexCards() {
  const snap = useApi("market/snapshot", { refreshSeconds: 60 });
  const job = useJob(snap.data?.snapshot ? null : snap.data?.job_id);
  const snapshot = snap.data?.snapshot || (job.job?.status === "done" ? job.job.result : null);
  const failed = snap.isError ? snap.error.message : job.job?.status === "failed" ? job.job.error : null;
  return { cards: snapshot?.indices || [], loading: !snapshot && !failed, failed, source: snapshot?.source };
}

// The tiles row, with a note for anything that could not be shown.
function Tiles() {
  const index = useIndexCards();
  const live = useApi("live/status", { refreshSeconds: 60 });
  const today = live.data?.today;
  const liveFailed = live.isError ? live.error.message
    : today && today.running === null ? "the database is not reachable" : null;
  const notes = [index.failed && `Index prices are not shown: ${index.failed}`,
    liveFailed && `Strategies and today's P&L are not shown: ${liveFailed}`].filter(Boolean);
  return (
    <section aria-label="Today at a glance" className="space-y-2">
      <MetricGrid columns={5}>
        {!index.failed && INDEX_TILES.map(([symbol, name]) => {
          const card = index.cards.find((c) => c.symbol === symbol);
          if (index.loading) return <MetricCard key={symbol} label={name} loading />;
          if (!card) return null;
          return <MetricCard key={symbol} label={name} value={formatNumber(card.last)} change={card.pct_change}
            invert={card.inverse} help={card.inverse ? "A rise in VIX means more fear: shown as bad news" : undefined} />;
        })}
        {!liveFailed && (live.isPending ? (
          <>
            <MetricCard label="Running strategies" loading />
            <MetricCard label="Today's P&L" loading />
          </>
        ) : today && (
          <>
            <MetricCard label="Running strategies" value={formatInt(today.running)}
              help={`${live.data.mode} mode. Open Live Algo Trading to deploy or stop strategies.`} />
            <MetricCard label={`Today's P&L (${live.data.mode})`} value={formatRs(today.pnl, 0, true)}
              valueClassName={pnlClass(today.pnl)} help="All strategies together, after costs" />
          </>
        ))}
      </MetricGrid>
      {index.source && <p className="text-xs text-muted-foreground">Prices: {index.source}</p>}
      {notes.map((n) => <p key={n} className="text-xs text-muted-foreground" role="note">{n}</p>)}
    </section>
  );
}

// The last 3 pages you opened (remembered in this browser).
function ContinueList() {
  const { recent } = useRecentPages();
  const now = useNow();
  const pages = recent.map((r) => ({ ...r, page: pageFor(r.href) })).filter((r) => r.page).slice(0, 3);
  return (
    <section aria-labelledby="continue-heading" className="space-y-3">
      <h2 id="continue-heading" className="text-lg font-semibold">Continue where you left off</h2>
      {pages.length === 0 ? (
        <EmptyState icon={Clock} title="Nothing yet" text="Pages you open will show up here." className="py-6" />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-3">
          {pages.map(({ href, at, page }) => (
            <li key={href}>
              <Link href={href} className="flex items-center gap-3 rounded-xl border bg-card p-3 outline-none
                hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50">
                <ModuleIcon name={page.icon} className="size-4 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{page.num ? `${page.num}. ` : ""}{page.title}</span>
                  <span className="block text-xs text-muted-foreground">{now ? formatRelative(at, now) : " "}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

// The whole page, top to bottom.
export default function HomeDashboard() {
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <Greeting />
        <Button asChild variant="outline">
          <Link href="/explore"><Orbit aria-hidden="true" /> Explore the 3D tour</Link>
        </Button>
      </div>
      <Tiles />
      <ContinueList />
      <ProjectInfo />
      <HistoricalNote />
    </div>
  );
}
