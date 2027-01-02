// The menu, the Home page cards and the command palette (Ctrl+K) all come from this one list.
// icon:     a lucide-react icon name (drawn by components/ModuleIcon.jsx).
// web:      "ready" when the page is built in this web app, "soon" while it shows <ComingSoon>.
// tabs:     the page's tabs (?tab=id), with extra search words, so the palette can open a tab directly.
//           Tabs of a page that is not built yet are its planned tabs.
// keywords: more words the palette should find the page by.
// planned:  what the web page will do (shown by <ComingSoon>).

export const START_PAGES = [
  { title: "Home", href: "/modules", icon: "House", keywords: ["start", "home", "dashboard", "modules"] },
  { title: "Settings & Status", href: "/settings", icon: "Settings", web: "ready",
    keywords: ["keys", "database", "scheduler", "jobs", "backup", "paper", "live", "mode"] },
];

export const GROUPS = [
  {
    name: "Market & data",
    modules: [
      {
        num: 1, title: "Live Market Overview", href: "/market-overview", icon: "ChartCandlestick", web: "ready",
        description: "Index cards, Nifty 50 gainers and losers, breadth, sector heatmap and a price chart.",
        keywords: ["nifty", "bank nifty", "vix", "gainers", "losers", "breadth", "sector", "heatmap", "chart", "ma"],
        tabs: [],
        planned: ["Nifty, Bank Nifty, Fin Nifty, Sensex and India VIX cards",
          "Nifty 50 top gainers / losers and advance-decline breadth, refreshing in market hours",
          "Sector heatmap", "Price chart with 20 / 50-day averages and crossover signals"],
      },
      {
        num: 2, title: "Option Chain & Strategy Builder", href: "/option-chain", icon: "Link2", web: "ready",
        description: "Option chain with PCR, max pain and OI; build multi-leg strategies with payoff and Greeks.",
        keywords: ["pcr", "max pain", "oi", "greeks", "payoff", "straddle", "strangle"],
        tabs: [{ id: "chain", label: "Option chain", keywords: ["pcr", "max pain", "oi"] },
          { id: "builder", label: "Strategy builder", keywords: ["payoff", "greeks", "template", "legs"] }],
        planned: ["Live option chain with PCR, max pain, ATM straddle and expected move", "OI and change-in-OI charts",
          "Strategy builder with 12 templates, payoff today and at expiry, net Greeks, probability of profit",
          "Save, backtest or paper trade a strategy"],
      },
      {
        num: 3, title: "Historical Data Downloader", href: "/options-downloader", icon: "Download", web: "ready",
        description: "Download option-chain snapshots, expired options and price history into PostgreSQL.",
        keywords: ["download", "history", "candles", "expired", "dhan", "data"],
        tabs: [{ id: "chain", label: "Latest option chain", keywords: ["option chain", "snapshot"] },
          { id: "expired", label: "Expired options", keywords: ["1 minute", "atm"] },
          { id: "prices", label: "Stocks, ETFs & indices", keywords: ["daily prices", "yfinance"] },
          { id: "intraday", label: "Intraday candles", keywords: ["dhan", "minute"] }],
        planned: ["Expired options, 1-minute, ATM ± 10 strikes", "Stocks, ETFs and indices daily prices",
          "Dhan intraday candles", "What is stored, with resume for long downloads"],
      },
    ],
  },
  {
    name: "Options testing",
    modules: [
      {
        num: 4, title: "Options Backtester", href: "/options-backtester", icon: "FlaskConical", web: "ready",
        description: "Backtest multi-leg option strategies minute by minute on stored data.",
        keywords: ["backtest", "straddle", "legs", "sl", "target", "trailing", "re-entry"],
        tabs: [],
        planned: ["Strikes by ATM ± N, premium or delta; SL, target, trailing, re-entry per leg",
          "Range breakout entry and overall M2M rules", "Equity curve, drawdown, day / month heatmaps",
          "Trade list with exit reasons, Excel report"],
      },
      {
        num: 5, title: "Option Simulator", href: "/option-simulator", icon: "History", web: "ready",
        description: "Replay a past day minute by minute and practise trading it.",
        keywords: ["replay", "practice", "simulate"],
        tabs: [],
        planned: ["Play, pause, step and speed 1x-30x", "The option chain as it was at that minute",
          "Virtual orders with SL / target, live P&L and payoff", "Saved practice sessions"],
      },
      {
        num: 6, title: "Forward Test / Paper Trading", href: "/forward-test", icon: "NotebookPen", web: "ready",
        description: "Run a saved strategy on today's market with virtual money.",
        keywords: ["paper", "forward", "virtual"],
        tabs: [{ id: "run", label: "Run", keywords: ["start", "stop"] },
          { id: "history", label: "History vs backtest", keywords: ["days"] },
          { id: "quick", label: "Quick indicator strategy", keywords: ["ema", "rsi"] }],
        planned: ["Start / stop the background forward test", "Status, open legs and today's trades",
          "Day-by-day results next to the backtest"],
      },
    ],
  },
  {
    name: "Indicator & portfolio",
    modules: [
      {
        num: 7, title: "Signals & Indicator Strategy Builder", href: "/signals-builder", icon: "Ruler", web: "ready",
        description: "Indicator rules without code, backtest, scanner, Pine Script export and webhook alerts.",
        keywords: ["rsi", "macd", "ema", "sma", "supertrend", "indicator", "signals"],
        tabs: [{ id: "build", label: "Build & backtest", keywords: ["rules", "conditions", "indicator"] },
          { id: "scanner", label: "Scanner", keywords: ["scan", "watchlist"] },
          { id: "pine", label: "Pine Script", keywords: ["tradingview", "export"] },
          { id: "webhook", label: "Webhook alerts", keywords: ["chartink", "tradingview", "url"] }],
        planned: ["Conditions on SMA, EMA, RSI, MACD, Bollinger, Supertrend, VWAP, ATR (AND / OR)",
          "Backtest with entry / exit markers", "Scanner on Nifty 50 / 200, ETFs or a watchlist",
          "TradingView Pine Script v6 export and webhook alerts"],
      },
      {
        num: 8, title: "Momentum Engine Backtest", href: "/momentum-engine", icon: "Rocket", web: "ready",
        description: "Top-N Nifty 50 / 200 momentum portfolio against Nifty 50, after costs and tax; current ranks.",
        keywords: ["momentum", "portfolio", "nifty 200", "rebalance"],
        tabs: [{ id: "backtest", label: "Backtest", keywords: ["run", "results"] },
          { id: "ranks", label: "Current ranks", keywords: ["rank", "top", "score"] },
          { id: "history", label: "Rebalance history", keywords: ["rebalances", "runs"] }],
        planned: ["Momentum scores with trend, liquidity and index filters", "Top-N portfolio, monthly or weekly rebalance",
          "CAGR, drawdown, Sharpe and Sortino against Nifty 50"],
      },
      {
        num: 9, title: "ETF Momentum Portfolio", href: "/etf-momentum", icon: "ShoppingBasket", web: "ready",
        description: "Top-K ETF rotation after costs and capital gains tax, against Nifty 50.",
        keywords: ["etf", "rotation", "niftybees", "goldbees"],
        tabs: [{ id: "backtest", label: "Backtest", keywords: ["run"] },
          { id: "claim", label: "Check a claim", keywords: ["claim", "verify"] },
          { id: "sweep", label: "Parameter sweep", keywords: ["sweep", "optimise", "grid"] },
          { id: "signal", label: "Current signal", keywords: ["month end", "buy"] }],
        planned: ["Pick ETFs, top K, lookbacks and rebalance frequency", "Costs and Indian capital gains tax",
          "Check a claimed return; parameter sweep", "The current signal after each month end"],
      },
    ],
  },
  {
    name: "Control centre",
    modules: [
      {
        num: 10, title: "Personal Analytics & Strategy Library", href: "/analytics-library", icon: "LibraryBig",
        web: "ready",
        description: "Every strategy, holding, trade and journal note in one place.",
        keywords: ["library", "holdings", "journal", "strategies", "portfolio"],
        tabs: [{ id: "library", label: "Strategy library", keywords: ["strategies", "saved"] },
          { id: "holdings", label: "Holdings & P&L", keywords: ["positions", "allocation"] },
          { id: "risk", label: "Risk", keywords: ["beta", "value at risk", "var", "concentration", "volatility"] },
          { id: "journal", label: "Trade journal", keywords: ["notes", "tags"] },
          { id: "performance", label: "Combined performance", keywords: ["vs nifty"] },
          { id: "calendar", label: "Trade calendar", keywords: ["heatmap", "calendar", "green days", "streak"] },
          { id: "reality", label: "Backtest vs reality", keywords: ["drift", "forward test", "live vs backtest"] }],
        planned: ["Strategy library: open, duplicate, rename, delete, export / import",
          "Holdings and P&L with allocation by sector", "Trade journal with tags, rating and screenshots",
          "Combined performance against Nifty 50", "Risk: concentration, beta, value at risk",
          "Backtest vs reality: forward-test and live days against the backtest",
          "Trade calendar: P&L heatmap by day, month totals and streaks"],
      },
      {
        num: 11, title: "Live Algo Trading & Bot Monitor", href: "/live-trading", icon: "Bot", web: "ready",
        description: "Deploy strategies, watch them run, and stop everything when needed.",
        keywords: ["live", "deploy", "orders", "positions", "algo"],
        tabs: [{ id: "deploy", label: "Deploy", keywords: ["start", "strategy"] },
          { id: "monitor", label: "Monitor", keywords: ["positions", "orders", "confirm"] },
          { id: "limits", label: "Limits", keywords: ["kill switch", "kill", "stop", "square off", "loss"] },
          { id: "errors", label: "Errors", keywords: ["errors", "log"] }],
        planned: ["Deploy with lots multiplier, max loss and confirm / automatic orders", "Start, pause and stop per strategy",
          "Status cards, open positions, today's orders and confirmations", "Loss limits, kill switch and error log"],
      },
      {
        num: 12, title: "Telegram Bot Control Panel", href: "/telegram-panel", icon: "MessageCircle", web: "ready",
        description: "Telegram bot status, which messages are sent, price alerts and every message so far.",
        keywords: ["telegram", "bot", "alerts", "notifications"],
        tabs: [{ id: "status", label: "Bot status", keywords: ["commands", "test message", "botfather", "token"] },
          { id: "notifications", label: "Notifications", keywords: ["switches"] },
          { id: "alerts", label: "Price alerts", keywords: ["price", "oi", "pcr", "indicator"] },
          { id: "history", label: "Message history", keywords: ["messages", "sent", "failed"] }],
        planned: ["Alerts for entries, exits, stop losses, daily P&L and errors",
          "Commands: status, positions, P&L, stop a strategy, exit all", "Confirm / Reject buttons for live orders",
          "Price alerts"],
      },
    ],
  },
];

// Every module in one flat list.
export const MODULES = GROUPS.flatMap((group) => group.modules.map((m) => ({ ...m, group: group.name })));

// The module whose page lives at this address (or undefined).
export function moduleFor(href) {
  return MODULES.find((m) => m.href === href);
}

// The page at this address: a module, or a Start page (Home, Settings), or undefined.
export function pageFor(href) {
  return moduleFor(href) || START_PAGES.find((p) => p.href === href);
}

// Words for the web status.
export const WEB_STATUS = { ready: "Ready", soon: "Coming soon" };

// Everything the command palette can open: each page, then each tab ("ETF Momentum Portfolio › Parameter sweep").
export function paletteEntries() {
  const pages = [...START_PAGES.map((p) => ({ ...p, group: "Start" })), ...MODULES];
  return pages.flatMap((p) => [
    { id: p.href, href: p.href, title: p.num ? `${p.num}. ${p.title}` : p.title, group: p.group, icon: p.icon,
      keywords: p.keywords || [], soon: p.web === "soon" },
    ...(p.tabs || []).map((t) => ({ id: `${p.href}?tab=${t.id}`, href: `${p.href}?tab=${t.id}`,
      title: `${p.title} › ${t.label}`, group: p.group, icon: p.icon, keywords: [...(t.keywords || []), t.id, ...(p.keywords || [])],
      soon: p.web === "soon" })),
  ]);
}

// How well an entry fits what was typed, 0 (hidden) to 1: every typed word must be in its title or search words.
// A word that starts a word of the title counts most, so "etf sweep" finds the ETF page's sweep tab first.
export function paletteScore(title, search, keywords = []) {
  const name = title.toLowerCase();
  const extra = keywords.join(" ").toLowerCase();
  const typed = search.toLowerCase().split(/\s+/).filter(Boolean);
  let points = 0;
  for (const word of typed) {
    if (name.split(/[^a-z0-9&]+/).some((part) => part.startsWith(word))) points += 1;
    else if (extra.split(" ").some((part) => part.startsWith(word))) points += 0.7;
    else if (`${name} ${extra}`.includes(word)) points += 0.4;
    else return 0;
  }
  return typed.length ? points / typed.length : 1;
}
