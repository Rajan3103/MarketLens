// Every word and number of the 3D story at /explore comes from this file.
//   - facts: numbers copied from README.md (explore/content.test.mjs fails when the README changes and these do not)
//   - numbers that MarketLens calculates (payoffs, backtests, the claim check) are NOT typed here: a stat with
//     `data: "claim.with_costs_pct"` is filled from explore/data.json, made by scripts/build_explore_data.py
//   - an example that is not a fact says "sample" or "illustrative"
// camera and target ([x, y, z]) say where the 3D camera stands and what it looks at for each chapter (see VIEWS).

// The name in the top bar.
export const brand = { name: "MARKETLENS", sub: "MARKET CONNECTOME" };

// Where the buttons go.
export const links = { github: "https://github.com/Rajan3103/MarketLens", dashboard: "/modules" };

// The fixed note under every payoff, backtest, equity line or signal (the same sentence as the dashboard's).
export const historicalNote = "Historical analysis for learning, not a live trading recommendation.";

// The words for search engines and shared links (app/explore/layout.jsx and app/explore/opengraph-image.jsx).
export const share = {
  title: "MarketLens: The Market Connectome",
  description: "A 3D tour of MarketLens, 12 modules for Indian markets (NSE / BSE): market data, option strategies, "
    + "backtests, signals, momentum and the safety rails. Paper trading by default.",
  imageAlt: "MarketLens: The Market Connectome. 12 modules, tested, paper trading by default.",
};

// The longer note at the end of the story.
export const disclaimer = "Historical analysis for learning. Not investment advice. Past backtests do not guarantee "
  + "future returns.";

// Numbers from README.md (SYS_DIAGNOSTICS and CAPABILITIES). Update them together with the README.
export const facts = {
  modules: 12,
  testsPassed: 1312,
  tables: 31,
  migrations: "0001 → 0016",
  schedulerJobs: 10,
  guardRules: 9,
  postgres: "PostgreSQL 18",
};

// The five accent colours (CSS variables --accent-<name> in explore.css).
export const ACCENTS = ["cyan", "emerald", "gold", "rose", "violet"];

// The module groups and their colour in the 3D scene and on the cards.
export const GROUPS = {
  "Market & Data": "cyan",
  "Options Testing": "violet",
  "Indicator & Portfolio": "emerald",
  "Control Centre": "gold",
};

// The labels of the HUD at the bottom of the screen and the top bar's buttons.
export const hud = {
  locus: "LOCUS",
  universe: "UNIVERSE",
  universeValue: "Nifty 200 • 13 ETFs • 5 indices",      // checked against data/universe and INDEX_CARDS
  ticks: "TICKS",
  engine: "ENGINE",
  engineValue: "PAPER MODE",
  chapter: "CHAPTER",
  prev: "← Prev",
  next: "Next →",
  autoTour: "▶ Auto-Tour",
  pause: "❚❚ Pause",
  modules: "◈ Modules",
  openModules: "Open Modules →",                          // the link to the real Modules page (/modules)
  code: "</> Code",
  pdf: "Project PDF",
  pulse: "↯ Market Pulse",
  orbit: "Free Orbit",
  sound: "♪",
  scrollHint: "SCROLL DOWN ↓ • USE ARROW KEYS • OR CLICK 'AUTO-TOUR'",
};

// Where the camera stands ([x, y, z]) and what it looks at, chapter by chapter. 1: the whole creature from far away;
// 2-4: close to the core; 5-16: just outside each module's tentacle tip (the same numbers as tipView() in
// explore/scene/layout.js, checked by explore/scene.test.mjs); 17-19: wide shots; 20: pulled far back.
const ORIGIN = [0, 0, 0];
const VIEWS = {
  1: { camera: [0, 30, 190], target: ORIGIN },
  2: { camera: [0, 6, 56], target: ORIGIN },
  3: { camera: [40, 14, 38], target: ORIGIN },
  4: { camera: [-42, -8, 40], target: ORIGIN },
  5: { camera: [80.3, -25.5, -6.8], target: [58.8, -23.1, 3.9] },
  6: { camera: [68.1, 8.2, 40.5], target: [43.5, 1.9, 36.2] },
  7: { camera: [39.1, 40.2, 60.2], target: [20, 25.3, 47.3] },
  8: { camera: [0.4, -23.6, 80.7], target: [-8.3, -21.2, 58.4] },
  9: { camera: [-41.5, 10.9, 67], target: [-36.9, 5.1, 42.4] },
  10: { camera: [-67.5, 37.3, 42], target: [-53.9, 23.4, 23] },
  11: { camera: [-76.2, -17, -2.8], target: [-53.6, -15.1, -11.1] },
  12: { camera: [-73.2, 15.6, -43.4], target: [-48.6, 8.5, -38.9] },
  13: { camera: [-38.9, 42.1, -66.7], target: [-20.3, 27.2, -53.1] },
  14: { camera: [-1.3, -16.7, -83.3], target: [7.9, -15.8, -60.8] },
  15: { camera: [34, 4.9, -70.7], target: [31, -1.3, -45.9] },
  16: { camera: [66.5, 41.7, -41], target: [52.7, 27.3, -22.3] },
  17: { camera: [120, 40, 120], target: ORIGIN },
  18: { camera: [-140, 60, 80], target: ORIGIN },
  19: { camera: [0, 110, 150], target: ORIGIN },
  20: { camera: [0, 60, 260], target: ORIGIN },
};

// The words of the Module 02 strike inspector (chapters/StrikeWidget.jsx). Its numbers are worked out in Python
// (marketlens/explore_data.py strike_data: Black-Scholes delta and theta, sample open interest) and read from
// explore/data.json, so the page does no option maths of its own.
export const strikeWidget = {
  title: (strike, type) => `STRIKE ${strike} ${type}`,
  badge: (ivPct) => `IV: ${ivPct}%`,
  sample: "sample",
  labels: { spot: "SPOT", distance: "DISTANCE FROM ATM", delta: "DELTA", theta: "THETA", oi: "OI", oiChange: "CHANGE IN OI" },
  chips: "Pick a strike",
  send: "↯ Send Tick to Core",
  sent: (strike) => `Tick sent from strike ${strike} to the core.`,
};

// The words of the Module 04 payoff widget (chapters/PayoffWidget.jsx). Every curve and number comes from
// explore/data.json (worked out in Python); the page only adds leg curves for Custom.
export const payoffWidget = {
  tabs: [
    { id: "short_straddle", label: "Straddle" },
    { id: "short_strangle", label: "Strangle" },
    { id: "iron_condor", label: "Iron Condor" },
    { id: "custom", label: "Custom" },
  ],
  chart: "Payoff at expiry",
  spot: "spot",
  legs: "Legs",
  premium: "premium (sample)",
  addLeg: "+ Add leg",
  removeLeg: "Remove",
  maxLegs: 4,
  stats: { maxProfit: "Max profit", maxLoss: "Max loss", breakevens: "Breakevens" },
  none: "None",
  unlimited: "Unlimited",
};

// The words of the Module 08 momentum chart (chapters/MomentumWidget.jsx); the lines come from explore/data.json.
export const momentumWidget = {
  topN: "Top N",
  choices: ["10", "20", "30"],
  nifty: "Nifty 50",
  illustrative: "illustrative",
  demo: "DEMO data",
  growth: "growth of 100",
  cagr: "CAGR",
};

// The words of the Module 09 "Check a claim" widget (chapters/ClaimWidget.jsx); the numbers come from data.json.
export const claimWidget = {
  title: "Check a claim",
  claimed: "Claimed",
  noCosts: "Same rules, no costs",
  withCosts: "With costs and tax",
  disclaimer: "someone's claim, checked by MarketLens; not a promise",
  period: "Period",
  demo: "DEMO data",
  ring: (date) => `The 5 ETFs around: the best 2 of them by momentum score on ${date} glow.`,
};

// The words of the chapter 17 kill switch widget (chapters/KillSwitchWidget.jsx). It is only a simulation: it never
// calls the API. Each sample strategy names the module (1 to 12) that runs it, so its tentacle dims when it stops.
export const killSwitchWidget = {
  hint: "CLICK ANY STRATEGY TO STOP IT, OR HIT THE KILL SWITCH (SIMULATION)",
  running: "RUNNING",
  stopped: "STOPPED",
  strategies: [
    { name: "Short Straddle #1", module: 11 },
    { name: "Iron Condor #2", module: 6 },
    { name: "Bull Call Spread", module: 5 },
    { name: "EMA Crossover", module: 7 },
    { name: "Momentum Top 20", module: 8 },
    { name: "ETF Rotation", module: 9 },
  ],
  sample: "Sample strategies (simulation): nothing here touches the API or a real order.",
  understand: "I understand",
  button: "KILL SWITCH",
  done: "All positions squared off (simulation)",
  reset: "Reset",
};

// The words of chapter 20's wide dashboard card (chapters/FinaleWidget.jsx). The mode chips, the data highway rate,
// the feed lines and metrics marked `sample` are illustrations, not live data; the other metrics are README facts.
export const finaleWidget = {
  paper: "◈ Paper Mode",
  live: "○ Live Mode (needs confirm)",
  simulation: "simulation",
  liveNote: "Display only (simulation): real orders need TRADING_MODE=live and your Confirm.",
  burst: "↯ Market Pulse Burst",
  rotate: "⇄ Rotate View",
  highway: "DATA HIGHWAY & ORDER FLOW",
  rate: "256 ticks/s · sample",
  active: "✓ Active",
  sample: "sample",
  feedTitle: "LIVE MARKET FEED · sample",
  dashboard: "Open the Modules page →",
  // One metric per module 01-12 (in order).
  metrics: [
    { value: "5", label: "Index cards" },
    { value: "12", label: "Templates" },
    { value: "ATM ± 10", label: "Strikes" },
    { value: "Minute", label: "By minute" },
    { value: "1x–30x", label: "Replay speed" },
    { value: "3", label: "Paper trades today", sample: true },
    { value: "8", label: "Indicators" },
    { value: "Top-N", label: "Stocks" },
    { value: "5", label: "ETFs in the ring" },
    { value: "24", label: "Journal entries", sample: true },
    { value: "2", label: "Waiting for Confirm", sample: true },
    { value: "/status", label: "Commands" },
  ],
  // The feed shows these sample lines one after another, every 2 seconds, keeping the newest 8.
  feed: [
    "[Signal ──► Module 11] NIFTY 24500 CE BUY · waiting for Confirm",
    "[Dhan ──► Module 01] NIFTY 50 quote refreshed",
    "[Scheduler ──► Module 03] Option chain snapshot saved",
    "[Module 07 ──► Module 11] EMA crossover on BANKNIFTY · waiting for Confirm",
    "[Module 06] Paper order filled · Iron Condor #2",
    "[Module 09] ETF ring re-ranked · top 2 unchanged",
    "[Guard ──► Module 11] Daily loss check passed",
    "[Module 11 ──► Module 12] Telegram: Confirm request sent",
    "[yfinance ──► Module 08] Daily prices up to date",
    "[Module 10] Trade journal entry added",
  ],
  feedMax: 8,
  feedMs: 2000,
};

// The loading screen (LoadingScreen.jsx): the brand, the boot lines that type out one after another, and the words for
// screen readers.
export const loader = {
  brand: "MARKETLENS",
  lines: ["[BOOT] Market connectome v1", "[DATA] 12 modules ready", "[MODE] PAPER", "[LINK] NSE · BSE"],
  label: "Loading the 3D story",
};

// One stat in a chapter's row: value, label and colour (an accent name).
function stat(value, label, color = "cyan") {
  return { value, label, color };
}

// A module chapter (05 to 16): its number, nickname, the README line, two tiles, its group and its widget.
function moduleChapter(n, { name, nickname, lead, body, tiles, group, interactive = null }) {
  const id = n + 4;
  const color = GROUPS[group];
  return {
    id,
    kicker: `${String(id).padStart(2, "0")} // MODULE ${String(n).padStart(2, "0")}`,
    title: `Module ${String(n).padStart(2, "0")}: ${nickname}`,
    name,
    module: n - 1,
    nickname,
    group,
    lead,
    body,
    stats: tiles.map(([value, label]) => stat(value, label, color)),
    accent: color,
    interactive,
    ...VIEWS[id],
  };
}

// A story chapter (01-04, 17-20).
function storyChapter(id, kicker, title, lead, body, stats, accent, extra = {}) {
  return {
    id,
    kicker: `${String(id).padStart(2, "0")} // ${kicker}`,
    title,
    lead,
    body,
    stats,
    accent,
    interactive: null,
    ...VIEWS[id],
    ...extra,
  };
}

// The 20 chapters, in order.
export const chapters = [
  storyChapter(1, "THE MARKET NEVER SLEEPS", "Thousands of Instruments. One Lens.",
    "Indian markets move every second. MarketLens watches them for you.",
    "Quotes, option chains, signals, backtests and orders, all in one place. Everything starts in paper mode, "
      + "with virtual money.",
    [stat(String(facts.modules), "Modules", "cyan"), stat("NSE + BSE", "Markets", "violet"),
      stat("PAPER", "By default", "emerald")],
    "cyan"),

  storyChapter(2, "THE RETAIL TRAP", "Why Manual Trading Breaks Down.",
    "Too many screens. Too little time.",
    "Charts in one tab, the chain in another, orders in a third. Exits come from fear, entries come late, and "
      + "nothing is written down, so nothing is learned.",
    [stat("6+", "Tabs open (illustrative)", "rose"), stat("Seconds", "Late on entries", "gold"),
      stat("0", "Journal entries", "rose")],
    "rose"),

  storyChapter(3, "DATA FLOWS IN", "Every Tick Has a Path.",
    "Three sources feed one database.",
    "Dhan API v2 brings quotes and option chains. yfinance brings free daily prices. TradingView and Chartink "
      + "send webhook alerts. Every price lands in PostgreSQL.",
    [stat("3", "Sources", "cyan"), stat("1-min", "Candles", "violet"), stat(facts.postgres, "Database", "emerald")],
    "cyan"),

  storyChapter(4, "THE CLEANING LAYER", "Bad Prices Never Reach a Backtest.",
    "Broken prices are found and repaired before they count.",
    "Yahoo's known price errors, like split mistakes and bad holiday rows, are repaired and logged. Made-up DEMO "
      + "data is always labelled and never mixed with real prices.",
    [stat(String(facts.tables), "Tables", "cyan"), stat(facts.migrations, "Migrations", "violet"),
      stat("DEMO", "Always labelled", "gold")],
    "emerald"),

  moduleChapter(1, {
    name: "Live Market Overview", nickname: "The Market Radar", group: "Market & Data",
    lead: "Nifty, Bank Nifty, Fin Nifty, Sensex and VIX at a glance, with movers, breadth and a sector heatmap.",
    body: "A price chart with 20, 50 and 200-day averages, RSI, Bollinger Bands and volume. It refreshes by itself "
      + "in market hours.",
    tiles: [["5", "Index cards"], ["20/50/200", "Day averages"]],
  }),
  moduleChapter(2, {
    name: "Option Chain & Strategy Builder", nickname: "The Chain Reader", group: "Market & Data",
    lead: "PCR, max pain, ATM straddle, expected move and OI charts, then build a strategy on the chain.",
    body: "12 templates, payoff today and at expiry, net Greeks, probability of profit and margin.",
    tiles: [["Expected move", "ATM straddle"], ["12", "Templates"]],
    interactive: "strike",
  }),
  moduleChapter(3, {
    name: "Historical Data Downloader", nickname: "The Archivist", group: "Market & Data",
    lead: "Chain snapshots, expired options, daily prices and intraday candles, saved for testing.",
    body: "Expired options come minute by minute for ATM ± 10 strikes. A stopped download carries on where it left "
      + "off.",
    tiles: [["1-min", "Expired options"], ["ATM ± 10", "Strikes"]],
  }),
  moduleChapter(4, {
    name: "Options Backtester", nickname: "The Time Machine", group: "Options Testing",
    lead: "Minute-by-minute tests of multi-leg option strategies on stored data.",
    body: "Strikes by ATM ± N, premium or delta. Stop loss, target, trailing, lock, re-entry, range breakout and "
      + "overall M2M. Equity, drawdown, heatmaps and an Excel report.",
    tiles: [["Minute", "By minute"], ["Multi-leg", "Strategies"]],
    interactive: "payoff",
  }),
  moduleChapter(5, {
    name: "Option Simulator", nickname: "The Replay Room", group: "Options Testing",
    lead: "Replay a past day with the option chain as it was, and practise trading it.",
    body: "Play at 1x to 30x speed. Virtual orders with stop loss, target and real costs.",
    tiles: [["1x–30x", "Replay speed"], ["Virtual", "Orders"]],
  }),
  moduleChapter(6, {
    name: "Forward Test / Paper Trading", nickname: "The Proving Ground", group: "Options Testing",
    lead: "A saved strategy runs every minute on today's market, with virtual money.",
    body: "It runs in the background. Its days are compared with the backtest, so you see if the idea holds up.",
    tiles: [["Every", "Minute"], ["Virtual", "Money"]],
  }),
  moduleChapter(7, {
    name: "Signals & Indicator Strategy Builder", nickname: "The Signal Smith", group: "Indicator & Portfolio",
    lead: "Build AND / OR rules on indicators without writing code.",
    body: "SMA, EMA, RSI, MACD, Bollinger, Supertrend, VWAP and ATR. A scanner, a TradingView Pine Script v6 export "
      + "and TradingView / Chartink webhook alerts.",
    tiles: [["8", "Indicators"], ["Pine v6", "Export"]],
  }),
  moduleChapter(8, {
    name: "Momentum Engine Backtest vs Nifty", nickname: "The Momentum Engine", group: "Indicator & Portfolio",
    lead: "Hold the top-N Nifty 50 or Nifty 200 stocks, and compare with Nifty 50.",
    body: "A hold-while-in-top-M buffer, equal or inverse-volatility weights, and NIFTYBEES with dividends as the "
      + "benchmark. Yahoo's price errors are repaired first.",
    tiles: [["Top-N", "Stocks"], ["10 yrs", "in ~6 s"]],
    interactive: "momentum",
  }),
  {
    ...moduleChapter(9, {
      name: "ETF Momentum Portfolio", nickname: "The ETF Rotator", group: "Indicator & Portfolio",
      lead: "Someone says a strategy made 670%. MarketLens checks it.",
      body: "The same rules run over the same period, first without costs, then with brokerage, taxes, slippage and "
        + "Indian capital gains tax. Someone's claim, checked by MarketLens; not a promise.",
      tiles: [],
      interactive: "claim",
    }),
    // Filled from explore/data.json (claim): the claim as typed, and what the same rules really did.
    stats: [
      { value: null, data: "claim.claimed_pct", format: "pct", label: "Claimed", color: "gold" },
      { value: null, data: "claim.no_costs_pct", format: "pct", label: "Same rules, no costs", color: "cyan" },
      { value: null, data: "claim.with_costs_pct", format: "pct", label: "With costs and tax", color: "emerald" },
    ],
    period: { data: "claim.period" },
  },
  moduleChapter(10, {
    name: "Personal Analytics & Strategy Library", nickname: "The Ledger", group: "Control Centre",
    lead: "Every strategy, holding, trade and journal note in one place.",
    body: "Open any saved strategy anywhere, keep a trade journal, and see your combined performance against "
      + "Nifty 50.",
    tiles: [["Journal", "With tags"], ["vs Nifty 50", "Performance"]],
  }),
  moduleChapter(11, {
    name: "Live Algo Trading & Bot Monitor", nickname: "The Autopilot", group: "Control Centre",
    lead: "Deploy, start, pause and stop strategies, and watch every order.",
    body: "Live trading needs a backtest and 10 forward-test days first. Status cards, Confirm / Reject, loss "
      + "limits, the kill switch, square off and the error log.",
    tiles: [["10 days", "Forward test first"], ["Confirm", "Every live order"]],
  }),
  moduleChapter(12, {
    name: "Telegram Bot Control Panel", nickname: "The Messenger", group: "Control Centre",
    lead: "Your bot on Telegram: status, positions, P&L, pause, stop and square off.",
    body: "Notification switches, price alerts on price, % change, an indicator rule, OI or PCR, and every message "
      + "saved as sent, failed or skipped.",
    tiles: [["/status", "Commands"], ["Every", "Message saved"]],
  }),

  storyChapter(17, "THE KILL SWITCH", "Pull the Plug. Everything Stops.",
    "One switch stops every strategy.",
    "At the daily loss limit the kill switch turns on by itself. Live orders wait for your Confirm. Live trading "
      + "opens only after a saved backtest and 10 forward-test days.",
    [stat("Daily", "Loss limit", "rose"), stat("Confirm", "Every live order", "gold"),
      stat("10 days", "Forward test first", "emerald")],
    "rose", { interactive: "killSwitch" }),

  storyChapter(18, "GUARD RAILS", "Nine Rules Between You and a Bad Day.",
    "Safety is built in, not added later.",
    "Every rule below is in the code and covered by tests.",
    [stat(String(facts.guardRules), "Guard rules", "gold"), stat("PAPER", "By default", "emerald"),
      stat("0", "Keys in code", "cyan")],
    "gold", {
      rules: [
        "Keys only in .env, never in code, logs, job records or API answers",
        "PAPER by default; real orders only with TRADING_MODE=live",
        "Every live order waits for your Confirm (Telegram or the web page)",
        "The order service checks every order: market hours, Dhan login, lot sizes, capital, positions, loss, rate",
        "Kill switch at the daily loss limit; manual kill and square off need a tick box and a second click",
        "Live deploy only with a saved backtest and 10 forward-test days",
        "A password for the web app and the API",
        "No look-ahead in every backtest (tested); costs, slippage and Indian tax included",
        "DEMO data is always labelled, and never mixed with real prices",
      ],
    }),

  storyChapter(19, "PRODUCTION VERIFICATION", "Engineered, Tested, Logged.",
    "Every calculation has a test. Every error is logged.",
    "Python tests run without the internet and never touch the real database. Errors go to the log file, the "
      + "error table and Telegram.",
    [stat(facts.testsPassed.toLocaleString("en-IN"), "Tests passed", "emerald"),
      stat(String(facts.schedulerJobs), "Scheduled jobs", "cyan"), stat("0", "Look-ahead (tested)", "violet")],
    "emerald"),

  storyChapter(20, "THE LIVING MARKET CONNECTOME", "All 12 Modules Working as One.",
    "Data, testing, signals and safety, connected.",
    "Prices flow in, strategies are tested, signals wait for your Confirm, and every step is recorded.",
    [stat(facts.testsPassed.toLocaleString("en-IN"), "Tests passed", "emerald"),
      stat(String(facts.tables), "Tables", "cyan"), stat(String(facts.schedulerJobs), "Scheduled jobs", "gold")],
    "cyan", { interactive: "finale", badge: "12 MODULES SYNCHRONIZED" }),
];

// The first screen until the 3D scene and the chapters are shown (app/explore/page.jsx).
export const intro = {
  kicker: "00 // MARKETLENS",
  title: "The Market Connectome.",
  lead: "12 modules for Indian markets, one living picture.",
  body: "A 3D tour of MarketLens: data, options, signals, momentum and the safety rails, chapter by chapter.",
};
