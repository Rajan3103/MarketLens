"use client";
// The bar at the top of every page: (phones) the menu button, the page title as a breadcrumb, the NSE market
// status with the IST time, PAPER / LIVE and DEMO DATA badges, a dot that says whether the API answers (checked
// every 30 s), the search button (Ctrl K) and the theme toggle.
import { ChevronRight, Menu, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import ThemeToggle from "@/components/ThemeToggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { formatDate, formatTimeIST } from "@/lib/format";
import { pageFor } from "@/lib/modules";
import { useApi } from "@/lib/queries";
import useNow from "@/lib/useNow";

const MARKET_DOT = { open: "bg-profit", pre_open: "bg-warning", closed: "bg-muted-foreground", holiday: "bg-muted-foreground" };

// "Control centre › 11. Live Algo Trading" (just the title on phones).
function Breadcrumb() {
  const pathname = usePathname();
  const page = pageFor(pathname);
  const title = page ? (page.num ? `${page.num}. ${page.title}` : page.title)
    : pathname === "/ui-kit" ? "UI kit" : "MarketLens";
  return (
    <nav aria-label="Breadcrumb" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        {page?.group && (
          <li className="hidden items-center gap-1 text-muted-foreground lg:flex">
            <Link href="/" className="rounded-sm hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
              {page.group}
            </Link>
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </li>
        )}
        <li className="truncate font-semibold" aria-current="page">{title}</li>
      </ol>
    </nav>
  );
}

// "● Open · 11:02 IST" with the reason and the next opening in a tooltip.
function MarketPill() {
  const { data, isError } = useApi("market/status", { refreshSeconds: 60 });
  const now = useNow();
  if (isError || !data) return null;
  const next = data.next_open ? `Next open: ${formatDate(data.next_open)} ${formatTimeIST(data.next_open)}` : "";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" aria-label={`NSE market ${data.label}. ${data.reason}. ${next}`}
          className="hidden items-center gap-2 rounded-full border px-3 py-1 text-xs outline-none
            focus-visible:ring-3 focus-visible:ring-ring/50 sm:flex">
          <span className={`size-2 rounded-full ${MARKET_DOT[data.state] || "bg-muted-foreground"}`} aria-hidden="true" />
          <span className="font-medium">NSE {data.label}</span>
          <span className="num text-muted-foreground">{formatTimeIST(now ?? data.now)}</span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        <p>{data.reason}</p>
        {next && <p>{next}</p>}
        {data.warning && <p className="mt-1 font-medium">{data.warning}</p>}
      </TooltipContent>
    </Tooltip>
  );
}

// PAPER or LIVE, DEMO DATA, and the API dot, from GET /api/health every 30 seconds.
function HealthBadges() {
  const { data, isError, error } = useApi("health", { refreshSeconds: 30 });
  const reachable = !isError && Boolean(data);
  const dbDown = reachable && data.database !== "ok";
  const dot = isError ? "bg-loss" : !data ? "bg-muted-foreground" : dbDown ? "bg-warning" : "bg-profit";
  const words = isError ? `API not reachable: ${error?.message || ""}` : !data ? "Checking the API…"
    : dbDown ? "API answers, but the database is down" : "API reachable";
  return (
    <div className="flex items-center gap-2">
      {reachable && (data.mode === "LIVE"
        ? <Badge className="bg-live text-live-foreground" title="Orders use real money">LIVE</Badge>
        : <Badge className="bg-paper text-paper-foreground" title="Orders use virtual money only">PAPER</Badge>)}
      {reachable && data.demo && (
        <Badge className="hidden bg-demo text-demo-foreground sm:inline-flex" title="No Dhan keys: made-up prices">DEMO DATA</Badge>
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <button type="button" aria-label={words}
            className="flex size-7 items-center justify-center rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            <span className={`size-2.5 rounded-full ${dot} ${reachable ? "" : "animate-pulse"}`} aria-hidden="true" />
          </button>
        </TooltipTrigger>
        <TooltipContent>{words}</TooltipContent>
      </Tooltip>
    </div>
  );
}

export default function TopBar({ onOpenMenu, onOpenSearch }) {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur md:px-6">
      <Button variant="ghost" size="icon" className="md:hidden" onClick={onOpenMenu} aria-label="Open the menu">
        <Menu />
      </Button>
      <Breadcrumb />
      <div className="ml-auto flex items-center gap-2">
        <MarketPill />
        <HealthBadges />
        <Button variant="outline" size="sm" onClick={onOpenSearch} aria-label="Search pages (Ctrl K)"
          className="gap-2 text-muted-foreground">
          <Search aria-hidden="true" />
          <span className="hidden lg:inline">Search</span>
          <kbd className="hidden rounded border bg-muted px-1.5 font-mono text-[0.7rem] lg:inline">Ctrl K</kbd>
        </Button>
        <ThemeToggle />
      </div>
    </header>
  );
}
