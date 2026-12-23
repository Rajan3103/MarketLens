// "About MarketLens" on the start page (/modules): what the project is, its numbers, the four areas it covers, how
// the pieces talk to each other, the safety rules, a typical way to use it and what it is built with.
// It only shows text (no API calls). The numbers come from explore/content.js `facts`, which a test keeps equal to
// the README. The 12 modules themselves are in the menu on the left.
import { ArrowRight, Database, Globe, Server, ShieldCheck, Workflow } from "lucide-react";
import Link from "next/link";

import MetricCard from "@/components/MetricCard";
import MetricGrid from "@/components/MetricGrid";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { facts } from "@/explore/content";
import { GROUPS } from "@/lib/modules";

// What each group of modules is for, in one or two sentences (the names match lib/modules.js GROUPS).
const AREAS = {
  "Market & data": "Watch the market (index cards, gainers and losers, sector heatmap), read the live option chain "
    + "with Greeks and build multi-leg strategies, and download history (daily prices, expired options, intraday "
    + "candles) into the database.",
  "Options testing": "Backtest option strategies minute by minute with stop losses, targets and re-entries, replay a "
    + "past day in the simulator, and forward-test a strategy on paper before trusting it.",
  "Indicator & portfolio": "Build indicator rules without code (with a scanner and TradingView Pine Script export), "
    + "and test momentum portfolios of Nifty stocks and ETFs with monthly rebalancing.",
  "Control centre": "Keep every strategy in one library, follow holdings, trades and your journal, deploy strategies "
    + "with risk limits and a kill switch, and get alerts and confirm orders from Telegram.",
};

// How a request travels: browser → web app → API → database, with the outside services around it.
const FLOW = [
  { icon: Globe, title: "Web app (this page)", text: "Next.js on http://localhost:3000. It only shows things; it never "
      + "holds keys or does the maths." },
  { icon: Server, title: "Python API", text: "FastAPI on port 8000. Every calculation (payoffs, Greeks, backtests, "
      + "signals, costs) runs here, with pytest tests." },
  { icon: Database, title: "PostgreSQL database", text: `${facts.postgres}, ${facts.tables} tables (migrations `
      + `${facts.migrations}): prices, option data, strategies, trades, journal and logs.` },
  { icon: Workflow, title: "Background services", text: `The scheduler runs ${facts.schedulerJobs} jobs in India `
      + "time (daily prices, option chain snapshots, price alerts, reports, a weekly backup); the live runner and the Telegram bot "
      + "run on their own." },
];

// Where the data comes from.
const SOURCES = [
  ["Yahoo Finance (yfinance)", "free daily prices for stocks, ETFs and indices; no key needed"],
  ["Dhan broker API", "live option chain, intraday candles, expired options and real orders (needs keys in .env)"],
  ["TradingView and Chartink", "webhook alerts that can start paper (or live) orders"],
  ["Telegram", "alerts, daily reports and Confirm / Reject buttons for orders"],
];

// The safety rules the whole project follows (README "GUARD" lines).
const SAFETY = [
  "Paper trading by default: real orders only when TRADING_MODE=live is set in .env.",
  "Every real order, stop or kill switch asks you to confirm first.",
  "Every order is checked first: market hours, the Dhan login, lot sizes and capital per trade.",
  "A kill switch stops trading at your daily loss limit; live deploy needs a backtest and 10 forward-test days.",
  "Keys and passwords stay in .env on your computer; the browser never sees them.",
  "Without keys every page still works, with DEMO data clearly labelled.",
  "Results are historical analysis for learning, not a live trading recommendation.",
];

// A typical way to use MarketLens, start to finish, with a link to the page for each step.
const STEPS = [
  ["Download history", "/options-downloader", "Get daily prices and option data into the database."],
  ["Test an idea", "/options-backtester", "Backtest an option strategy (or an indicator or momentum rule)."],
  ["Practise", "/forward-test", "Run it on paper with live prices and watch it for a few weeks."],
  ["Keep it", "/analytics-library", "Save it in the Strategy Library and compare it with the others."],
  ["Go live, carefully", "/live-trading", "Deploy with risk limits, the kill switch and Telegram alerts."],
];

// What MarketLens is built with.
const STACK = ["Python 3.13", "FastAPI", "pandas", "SQLAlchemy + Alembic", "PostgreSQL", "APScheduler",
  "python-telegram-bot", "Next.js 16", "React 19", "Tailwind CSS 4", "TanStack Query and Table", "Plotly",
  "Lightweight Charts", "three.js (3D tour)", "pytest", "Playwright"];

// One titled card (all the sections below use it).
function Section({ title, description, children }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export default function ProjectInfo() {
  return (
    <section aria-labelledby="about-heading" className="space-y-6">
      <div className="space-y-2">
        <h2 id="about-heading" className="text-lg font-semibold">About MarketLens</h2>
        <p className="max-w-3xl text-sm text-muted-foreground">
          MarketLens is a research and trading workbench for Indian markets (NSE / BSE). It brings market data,
          option strategies, backtests, indicator signals, momentum portfolios and paper or live trading together in
          one place, so an idea can go from a first test to a careful deployment without leaving the app.
          Pick a module from the menu on the left to start.
        </p>
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">NSE / BSE</Badge>
          <Badge variant="outline">Paper trading by default</Badge>
          <Badge variant="outline">Dhan broker</Badge>
          <Badge variant="outline">Runs on your own computer</Badge>
        </div>
      </div>

      <MetricGrid columns={4}>
        <MetricCard label="Modules" value={String(facts.modules)} help="All 12 are built and in the menu" />
        <MetricCard label="Database tables" value={String(facts.tables)} help={`Migrations ${facts.migrations}`} />
        <MetricCard label="Scheduled jobs" value={String(facts.schedulerJobs)} help="Run by python -m marketlens.scheduler" />
        <MetricCard label="Automatic tests" value={`${facts.testsPassed.toLocaleString("en-IN")}+`}
          help="Python tests (pytest); the web app has its own unit and browser tests too" />
      </MetricGrid>

      <Section title="What you can do" description="The 12 modules in four areas (open them from the menu).">
        <ul className="grid gap-4 md:grid-cols-2">
          {GROUPS.map((group) => (
            <li key={group.name} className="space-y-1 rounded-lg border p-4">
              <p className="font-semibold">
                {group.name} <span className="text-xs font-normal text-muted-foreground">· {group.modules.length} modules</span>
              </p>
              <p className="text-sm text-muted-foreground">{AREAS[group.name]}</p>
            </li>
          ))}
        </ul>
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="How it works" description="Four parts that talk to each other on your computer.">
          <ol className="space-y-3">
            {FLOW.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="text-sm"><span className="font-medium">{title}.</span>{" "}
                  <span className="text-muted-foreground">{text}</span></span>
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm font-medium">Where the data comes from</p>
          <ul className="mt-2 space-y-1 text-sm">
            {SOURCES.map(([name, what]) => (
              <li key={name}><span className="font-medium">{name}:</span> <span className="text-muted-foreground">{what}</span></li>
            ))}
          </ul>
        </Section>

        <Section title="Safety first" description="The rules every page follows.">
          <ul className="space-y-2">
            {SAFETY.map((rule) => (
              <li key={rule} className="flex gap-2 text-sm">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-profit" aria-hidden="true" />
                <span>{rule}</span>
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <Section title="A typical way to use it" description="From an idea to a careful deployment, step by step.">
        <ol className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {STEPS.map(([title, href, text], i) => (
            <li key={href}>
              <Link href={href} className="group flex h-full flex-col gap-1 rounded-lg border p-3 outline-none
                hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50">
                <span className="num text-xs text-muted-foreground">Step {i + 1}</span>
                <span className="font-medium">{title}</span>
                <span className="text-xs text-muted-foreground">{text}</span>
                <span className="mt-auto flex items-center gap-1 pt-1 text-xs font-medium text-primary">
                  Open <ArrowRight className="size-3 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Built with">
        <ul className="flex flex-wrap gap-2">
          {STACK.map((name) => <li key={name}><Badge variant="secondary">{name}</Badge></li>)}
        </ul>
      </Section>
    </section>
  );
}
