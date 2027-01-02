```console
╔══════════════════════════════════════════════════════════════════════════════════════════╗
║  ┌──(marketlens㉿nse)-[~/algo-desk]                                                      ║
║  └─$ ./launch_marketlens.sh --market NSE --mode PAPER --broker DHAN --version 0.11.0     ║
║                                                                                          ║
║  ███╗   ███╗ █████╗ ██████╗ ██╗  ██╗███████╗████████╗██╗     ███████╗███╗   ██╗███████╗  ║
║  ████╗ ████║██╔══██╗██╔══██╗██║ ██╔╝██╔════╝╚══██╔══╝██║     ██╔════╝████╗  ██║██╔════╝  ║
║  ██╔████╔██║███████║██████╔╝█████╔╝ █████╗     ██║   ██║     █████╗  ██╔██╗ ██║███████╗  ║
║  ██║╚██╔╝██║██╔══██║██╔══██╗██╔═██╗ ██╔══╝     ██║   ██║     ██╔══╝  ██║╚██╗██║╚════██║  ║
║  ██║ ╚═╝ ██║██║  ██║██║  ██║██║  ██╗███████╗   ██║   ███████╗███████╗██║ ╚████║███████║  ║
║  ╚═╝     ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝╚═╝  ╚═╝╚══════╝   ╚═╝   ╚══════╝╚══════╝╚═╝  ╚═══╝╚══════╝  ║
║                                                                                          ║
║  [SYSTEM INITIALIZED]: MarketLens — Market Analytics & Algorithmic Trading Framework     ║
║                        for Indian markets (NSE / BSE). Paper by default.                 ║
╚══════════════════════════════════════════════════════════════════════════════════════════╝
```

<div align="center">

[![Python](https://img.shields.io/badge/🐍_Core-Python_3.13-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/⚡_Backend-FastAPI_0.168-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Next.js](https://img.shields.io/badge/⚛_Frontend-Next.js_16_React_19-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![PostgreSQL](https://img.shields.io/badge/🐘_Database-PostgreSQL_18-4169E1?style=for-the-badge&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Dhan](https://img.shields.io/badge/🏦_Broker-Dhan_API_v2-6C3FC5?style=for-the-badge)](https://dhanhq.co/docs/v2/)
[![Telegram](https://img.shields.io/badge/🔔_Alerts-Telegram_Bot-26A5E4?style=for-the-badge&logo=telegram&logoColor=white)](https://core.telegram.org/bots)
[![Tests](https://img.shields.io/badge/🧪_Tests-1352_passed-2EA44F?style=for-the-badge&logo=pytest&logoColor=white)](#-test_suite--quality-gates)
[![Mode](https://img.shields.io/badge/🛡_Mode-PAPER_by_default-1565C0?style=for-the-badge)](#-safety_protocols--risk-controls)

</div>

---

### 🖥 `SYS_DIAGNOSTICS // SYSTEM STATUS`

```console
$ python -m marketlens.scheduler --list && python -m pytest -q
[BOOT]        MarketLens v0.11.0  ·  Python 3.13  ·  PostgreSQL 18  ·  Asia/Kolkata
[MODULES]     12 / 12 READY      (web app: http://localhost:3000 → 3D tour · Home at /modules)
[DATABASE]    31 tables  ·  Alembic migrations 0001 → 0016
[API]         FastAPI · 159 operations in 19 areas · http://127.0.0.1:8000/docs
[BROKER]      Dhan API v2        → live orders behind risk checks  (PAPER unless TRADING_MODE=live)
[MARKET_DATA] Dhan quotes / option chains · yfinance daily + intraday prices (DEMO data when keys are missing)
[SERVICES]    API · live runner · scheduler (10 jobs) · Telegram bot · price-alert watcher
[TESTS]       1352 passed · 28 skipped · network and real database never touched
[STATUS]      ✅ OPERATIONAL — historical analysis for learning, not a live trading recommendation
```

---

### 🧭 `OVERVIEW // WHAT IS MARKETLENS`

MarketLens is a research and trading workbench for Indian markets (NSE / BSE) that runs on your own computer.
It brings market data, option strategies, backtests, indicator signals, momentum portfolios and paper or live
trading together in one web app, so an idea can go from a first test to a careful deployment without leaving it.

- **Frontend:** a Next.js web app (http://localhost:3000). It only shows things; it never holds keys or does the maths.
- **Backend:** a Python package (`marketlens/`) with a FastAPI server (port 8000), background jobs, a scheduler,
  a live runner and a Telegram bot. Every calculation lives here, with pytest tests.
- **Database:** PostgreSQL 18 (31 tables) for prices, option data, strategies, trades, the journal and logs.
- **Data:** Yahoo Finance (free daily and intraday prices, no key) and the Dhan broker API (live option chain,
  intraday candles, expired options, orders; needs keys). Without keys every page still works, with DEMO data
  clearly labelled.

---

### ⚡ `CAPABILITIES // CORE MODULES`

```console
📊 MARKET & DATA
[MOD-01] 📈 Live Market Overview
         └─ Nifty / Bank Nifty / Fin Nifty / Sensex / VIX cards, Nifty 50 movers & breadth, sector heatmap,
            price chart for any symbol: dropdown of 227 indices / Nifty 200 stocks / ETFs, search, or any typed
            NSE symbol · TradingView-style period strip (1 day … All time, each with its % change; 1 day and
            5 days in 5- / 15-minute candles) · 20/50/200-day averages, RSI, Bollinger, volume, crossovers
[MOD-02] 🔗 Option Chain & Strategy Builder
         └─ PCR, max pain, ATM straddle, expected move, OI charts · 12 templates, payoff today / at expiry,
            net Greeks, probability of profit, margin
[MOD-03] 📥 Historical Data Downloader
         └─ Chain snapshots, expired options (1-min, ATM ± 10), daily prices, Dhan intraday candles, resume ·
            separate From date and To date pickers

🧪 OPTIONS TESTING
[MOD-04] 🧪 Options Backtester
         └─ Minute-by-minute multi-leg tests: ATM ± N / premium / delta strikes, leg SL / target / trailing /
            lock, re-entry, range breakout, overall M2M · equity, drawdown, heatmaps, Excel report
[MOD-05] ⏪ Option Simulator
         └─ Replay a past day 1x–30x with the chain as it was; virtual orders with SL / target and costs
[MOD-06] 📝 Forward Test / Paper Trading
         └─ A saved strategy runs every minute on today's market with virtual money (background process)

📐 INDICATOR & PORTFOLIO
[MOD-07] 📐 Signals & Indicator Strategy Builder
         └─ AND / OR rules on SMA, EMA, RSI, MACD, Bollinger, Supertrend, VWAP, ATR · scanner ·
            TradingView Pine Script v6 export · TradingView / Chartink webhook alerts
[MOD-08] 🚀 Momentum Engine Backtest vs Nifty
         └─ Top-N Nifty 50 / 200 stocks, hold-while-in-top-M buffer, equal or inverse-volatility weights,
            NIFTYBEES (with dividends) benchmark, Yahoo price-error repair · 10 years in ~6 s
[MOD-09] 🧺 ETF Momentum Portfolio
         └─ Top-K ETF rotation after costs and Indian capital gains tax · claim checker · parameter sweep

🎛 CONTROL CENTRE
[MOD-10] 📚 Personal Analytics & Strategy Library
         └─ Every strategy, holding, trade and journal note · combined performance vs Nifty 50 ·
            risk (concentration, beta, 1-day value at risk) · backtest vs reality (forward-test and
            live days against the backtest, with a verdict) · trade calendar (P&L heatmap by day) ·
            14 ready-made option strategies to add in one click (straddles, strangles, iron butterfly,
            bull / bear call and put spreads, call ratio spread and the backtester's 5 templates)
[MOD-11] 🤖 Live Algo Trading & Bot Monitor
         └─ Deploy (live needs a backtest + 10 forward-test days), Start / Pause / Stop, status cards,
            orders, Confirm / Reject, loss limits, kill switch, square off, error log
[MOD-12] 💬 Telegram Bot Control Panel
         └─ /status /positions /pnl /pause /stop /squareoff … · notification switches · price alerts
            (price, % change, indicator rule, OI, PCR) · every message saved (sent / failed / skipped)
```

---

### 🧩 `ARCHITECTURE // HOW IT FITS`

```console
                ┌───────────────────────────────────────────────────────────┐
   you ───────▶ │ Next.js web app  :3000      frontend/ (React 19)          │
                │ / → 3D tour (/explore, public) · Home (/modules) · login  │
                │ Settings & Status · 12 modules · Trading terminal theme   │
                └─────────────────────────────┬─────────────────────────────┘
                                              │ /api/*  /webhook/*  (forwarded by next.config.mjs)
                                              ▼
                ┌───────────────────────────────────────────────────────────┐
                │ marketlens/  (engines, risk, costs, tax, data cleaning)   │
                │  ├─ FastAPI  :8000  159 operations · jobs · webhooks      │
                │  ├─ live runner      every deployed strategy, each minute │
                │  ├─ scheduler        10 jobs (APScheduler, Asia/Kolkata)  │
                │  └─ Telegram bot     commands · Confirm / Reject buttons  │
                └───────┬──────────────────┬──────────────────┬─────────────┘
                        ▼                  ▼                  ▼
                ┌───────────────┐  ┌───────────────┐  ┌────────────────────┐
                │ PostgreSQL 18 │  │ Dhan API v2   │  │ yfinance · Telegram │
                │ 31 tables     │  │ orders · data │  │ prices  · messages  │
                └───────────────┘  └───────────────┘  └────────────────────┘
```

**One request, start to finish:** you pick a ticker on the Live Market Overview → the page asks
`/api/market/history` → Next.js forwards it to FastAPI on port 8000 → Python downloads or reads the prices,
works out the averages, RSI and crossovers → the answer comes back as JSON and the page draws the chart.
Anything slower than 2 seconds starts a **background job**: the page gets a `job_id` and shows a progress bar
that asks `/api/jobs/{job_id}` until the result is ready.

---

### 🎨 `FRONTEND // THE WEB APP (frontend/)`

```console
[STACK]     Next.js 16 (app router, JavaScript) · React 19 · Tailwind CSS 4 · shadcn/ui on Radix
[DATA]      TanStack Query (requests, cache, refresh every 60 s in market hours) · TanStack Table (tables)
[CHARTS]    lightweight-charts (candles, TradingView style) · Plotly (payoffs, heatmaps, equity)
[3D]        three.js, loaded only on /explore
[OTHER]     cmdk (Ctrl+K palette, ticker search) · react-day-picker (dates) · sonner (toasts) ·
            next-themes (dark / light) · date-fns · lucide-react (icons)
[THEME]     "Trading terminal": black (dark, default) or warm white (light), square corners, orange accents
```

**Pages**

| Address | What it is |
|---|---|
| `/` | Sends you to the 3D tour (a redirect in `next.config.mjs`) |
| `/explore` | The public 3D story of the project: 20 chapters, no login, no API calls. **Open Modules →** goes to Home |
| `/modules` | **Home**: greeting, index tiles, running strategies and today's P&L, "Continue where you left off", About MarketLens (what it does, how it works, safety, a typical workflow, the tech stack) |
| `/settings` | Settings & Status: which keys are set (never their values), database, scheduler jobs, backups |
| `/market-overview` … `/telegram-panel` | The 12 modules (one folder each in `frontend/app/`) |
| `/login` | Shown first when `DASHBOARD_PASSWORD` is set |
| `/ui-kit` | Every shared component working, in light and dark (for development) |

**How it works**

- **Talking to the backend:** the browser only talks to http://localhost:3000. `next.config.mjs` forwards
  `/api/*` and `/webhook/*` to the Python API (`BACKEND_URL` in `frontend/.env.local`, default
  http://127.0.0.1:8000), so there are no cross-site problems and the browser never needs the keys.
- **Login:** `proxy.js` sends every dashboard page to `/login` when `DASHBOARD_PASSWORD` is set (a signed
  httpOnly cookie). `/explore`, `/login` and the tab icon stay public.
- **The menu and the palette:** `lib/modules.js` is the one list of pages and tabs: the sidebar, Home and the
  Ctrl+K command palette all read it.
- **Choices in the address:** `lib/useUrlChoices.js` keeps a page's choices in the URL
  (`/market-overview?symbol=TCS.NS&period=ytd`), so Back works and a link reopens the same view.
- **Shared components** (`frontend/components/`, see them at `/ui-kit`): `PageHeader`, `MetricCard`,
  `DataTable`, `PriceChart`, `PayoffChart`, `EquityChart`, `TickerSearch`, `DateFromToField`, `ProgressBar`,
  `DemoBanner`, `HistoricalNote`, `DangerButton` (confirm dialogs), `ErrorBox`, `EmptyState` and more.
  Pages use these instead of one-off markup.
- **Colours:** every colour is a variable in `frontend/app/globals.css` (`primary`, `profit`, `loss`, `paper`,
  `demo`, chart colours …) for both themes. `npm run check-contrast` checks they are readable (WCAG 4.5 : 1).
  The browser-tab icon is `frontend/app/icon.svg`.
- **Helpers** (`frontend/lib/`): `queries.js` (`useApi`, `useJob`, `useApiMutation`), `format.js` (Indian
  number formats: Rs 1,23,456.50, 12.35 %, IST times), `chartTheme.js`, `tickers.js`, `recentPages.js`.

```bash
$ cd frontend
$ npm run dev               # development server with instant reload: http://localhost:3000
$ npm run build && npm start   # the production build
$ npm run lint              # ESLint
$ npm test                  # 102 unit checks (lib/ and explore/)
$ npm run test:e2e          # Playwright: every page and /explore, desktop and phone width
$ npm run check-contrast    # theme colours readable in light and dark
```

---

### 🐍 `BACKEND // THE PYTHON ENGINE (marketlens/)`

```console
[STACK]     Python 3.13 · FastAPI + uvicorn · pandas / numpy · SQLAlchemy 2 + Alembic · psycopg 3
[DATA]      yfinance (free daily + intraday history) · dhanhq (Dhan API v2) · openpyxl (Excel files)
[SERVICES]  APScheduler (daily jobs, Asia/Kolkata) · python-telegram-bot · plotly (server-side figures)
[TESTS]     pytest + FastAPI TestClient · TEST_DATABASE_URL only · no internet in tests
```

**The packages**

| Folder | What it does |
|---|---|
| `config.py` | Reads `.env` (keys, trading mode, limits). The only place keys are read |
| `models.py` · `db.py` | The 31 tables and the database connection |
| `data.py` · `ingest/` | Price downloads (yfinance, Dhan), cleaning (Yahoo price-error repair), storing |
| `overview.py` · `symbols.py` | Market overview maths (cards, breadth, sectors, indicators, period returns) and symbol search |
| `options/` | Black-Scholes, implied volatility, Greeks, chain maths (PCR, max pain), strategy payoffs |
| `backtest/` | The options backtester (legs, strikes, SL / target / trailing, re-entry), metrics, Excel reports |
| `simulator/` | Replaying a past day with the chain as it was |
| `signals/` | Indicators, AND / OR rules, scanner, Pine Script v6 export |
| `momentum/` | Ranking, portfolios with costs and Indian tax, stock and ETF backtests, claim checker |
| `costs.py` | Brokerage, STT, exchange, SEBI, stamp duty, GST, DP charge, slippage |
| `library.py` | Strategy library, ready-made strategies, holdings, trade journal, combined performance |
| `analytics.py` | Risk (concentration, beta, volatility, value at risk), backtest vs reality, trade calendar |
| `trading/` | Order service (every risk check), forward test, live runner, monitor |
| `broker/` | Dhan data and orders, the paper broker, daily login check, DEMO data when keys are missing |
| `alerts/` | Telegram messages, the bot, price alerts |
| `webhook/` | TradingView / Chartink alert receiver |
| `scheduler/` | The 10 daily jobs (`python -m marketlens.scheduler`) |
| `api/` | The FastAPI app: `main.py`, `routes/` (one file per area), `jobs.py` (background jobs), `schemas.py` |

**Rules the backend follows:** every calculation is in Python with a pytest test; every API route has a
TestClient test; errors always come back as `{"error": "..."}` (no tracebacks); anything slower than 2 seconds
runs as a background job; every backtest, signal and scanner answer carries the note *"Historical analysis for
learning, not a live trading recommendation."*

---

### 🌌 `/explore // THE 3D STORY`

A public, scroll-driven 3D tour of MarketLens at **http://localhost:3000/explore**, and what
**http://localhost:3000** opens. A glowing "connectome" with one tentacle per module, 20 chapters and small
live widgets (strike inspector, payoff builder, momentum chart, claim check, kill switch simulation, a dashboard
card). The **Open Modules →** button in its top bar goes to Home (`/modules`). No login, no keys, and it never
calls the API.

```bash
$ python scripts/build_explore_data.py   # refresh frontend/explore/data.json (payoffs, Greeks, backtests, claim check)
$ cd frontend
$ npm test                               # includes the explore/*.test.mjs checks
$ npm run test:e2e                       # includes /explore on desktop and phone (smoke + keyboard + layout)
# [OUTPUT]: every number on the page comes from data.json (made by Python) or content.js (README facts)
```

- It uses the **three** package (WebGL), loaded **only on /explore**: dashboard pages never download it.
- Phones and weak devices get a lighter scene, reduced motion is respected, and without WebGL every chapter still works.
- Its colours live only in `frontend/explore/explore.css` (space colours, separate from the app theme).
- Search engines may index only /explore (`app/robots.js`); the dashboard stays private.

---

### 🛡 `SAFETY_PROTOCOLS // RISK CONTROLS`

```console
[GUARD-01] 🔐 Keys only in .env (git-ignored) · never in code, logs, job records or API answers
[GUARD-02] 📄 PAPER by default · real orders only with TRADING_MODE=live
[GUARD-03] ✋ AUTO_TRADE=false → every live order waits for your ✅ Confirm (Telegram or the web page)
[GUARD-04] 🧮 Order service checks every order: market hours, Dhan login, lot sizes, capital per trade,
           open positions, per-strategy loss, rate limit
[GUARD-05] 🛑 Kill switch at MAX_DAILY_LOSS_RS (optional automatic square-off) · manual kill / square off
           need a tick box AND a second click
[GUARD-06] 🚦 Live deploy only with a saved backtest + 10 forward-test days
[GUARD-07] 🔒 DASHBOARD_PASSWORD for the web app and the API (signed httpOnly cookie, 5 tries/min per IP)
[GUARD-08] 🧪 No look-ahead in every backtest (tested) · costs, slippage and Indian tax included
[GUARD-09] 🏷 DEMO data is always labelled, and never mixed with real prices
```

---

### 📁 `DIRECTORY_TREE // REPOSITORY MAP`

```console
MarketLens/
├── 📁 marketlens/               # the backend: all shared Python code (see BACKEND above)
│   ├── 📄 config.py             # reads .env (keys, mode, limits)
│   ├── 📄 models.py · db.py     # 31 PostgreSQL tables · connection
│   ├── 📄 overview.py           # market overview maths · period returns for the chart strip
│   ├── 📄 symbols.py            # symbol search and the grouped symbol lists
│   ├── 📄 library.py            # strategy library, ready-made strategies, journal
│   ├── 📄 analytics.py          # risk · backtest vs reality · trade calendar
│   ├── 📄 costs.py              # brokerage, STT, exchange, SEBI, stamp, GST, DP charge, slippage
│   ├── 📁 broker/               # Dhan data + orders, paper broker, daily login, DEMO data
│   ├── 📁 ingest/               # prices, candles, options; clean.py (Yahoo error repair)
│   ├── 📁 options/              # Black-Scholes, IV, Greeks, chain maths, strategies
│   ├── 📁 backtest/             # options backtester, metrics, charts, Excel report
│   ├── 📁 simulator/            # past-day replay
│   ├── 📁 signals/              # indicators, rules, Pine Script export
│   ├── 📁 momentum/             # ranking, portfolio (costs + tax), stock & ETF backtests
│   ├── 📁 trading/              # order service, forward test, live runner, monitor
│   ├── 📁 alerts/               # telegram.py, bot.py, price_alerts.py
│   ├── 📁 api/                  # FastAPI app, routes/ (16 files), background jobs
│   ├── 📁 webhook/              # TradingView / Chartink receiver
│   └── 📁 scheduler/            # jobs.py (10 jobs) · python -m marketlens.scheduler
├── 📁 frontend/                 # the web app: Next.js 16 (see FRONTEND above)
│   ├── 📁 app/                  # one folder per page: modules/ (Home), settings/, the 12 modules, login/,
│   │                            #   explore/, ui-kit/ · globals.css (theme) · icon.svg (tab icon)
│   ├── 📁 components/           # the shared UI kit (see it at /ui-kit) · shell/ (menu, top bar) · ui/
│   ├── 📁 lib/                  # modules.js (the menu), queries.js (API), format.js, tickers.js …
│   ├── 📁 explore/              # the public 3D story (scene/, chapters/, hud/, content.js, data.json)
│   ├── 📁 tests/                # browser tests (Playwright)
│   ├── 📄 next.config.mjs       # / → /explore, /api and /webhook forwarded to the Python API
│   └── 📄 proxy.js              # the login check
├── 📁 migrations/               # Alembic 0001 … 0016
├── 📁 scripts/                  # init_db, sync_prices, update_universe, download_options, test_report,
│                                # build_explore_data (refreshes frontend/explore/data.json)
├── 📁 tests/                    # pytest suite (1355 tests)
├── 📁 data/                     # universe lists (Nifty 50 / 200, ETFs), nse_holidays.csv
│                                # (downloads & backups git-ignored)
├── 📁 docs/GUIDE.md             # the full step-by-step guide
├── 📄 requirements.txt          # every Python package with a comment
└── 📄 .env.example              # template for your private keys
```

---

### 🚀 `QUICKSTART // RUNNING MARKETLENS`

You need **Python 3.13**, **PostgreSQL 18** and **Node.js 20.9+**. Commands are for Windows PowerShell; the
Ubuntu version is in brackets.

#### 1️⃣ Clone & Configure Environment

```bash
$ git clone https://github.com/Rajan3103/MarketLens.git
$ cd MarketLens
$ python -m venv .venv
$ .venv\Scripts\Activate.ps1       # Windows      (Ubuntu: source .venv/bin/activate)
$ pip install -r requirements.txt
$ copy .env.example .env           # Windows      (Ubuntu: cp .env.example .env)
# [OUTPUT]: fill DATABASE_URL first; every other key is optional (pages show DEMO data without them)
```

#### 2️⃣ Create the Database & Load Prices (PostgreSQL 18)

```bash
$ python scripts/init_db.py                                        # creates the database + all tables
$ alembic upgrade head                                             # later: bring tables up to date
$ python scripts/sync_prices.py --universe nifty200 --years 12 --backfill
$ python scripts/sync_prices.py --universe etfs --years 10
# [OUTPUT]: Done: 200 symbols: 523,037 rows saved, ...  (about 2 minutes the first time)
```

#### 3️⃣ Launch MarketLens: Two Terminals

```bash
# terminal 1: the backend (Python API, virtual environment on)
$ cd MarketLens
$ .venv\Scripts\Activate.ps1
$ python -m marketlens.api                  # http://127.0.0.1:8000/docs lists every endpoint

# terminal 2: the frontend (web app)
$ cd MarketLens/frontend
$ npm install                               # once, and when package.json changes
$ npm run dev                               # open http://localhost:3000
# [OUTPUT]: the 3D tour opens · "Open Modules →" goes to Home (/modules) · the 12 modules are in the menu
#           · a login page first when DASHBOARD_PASSWORD is set (the tour needs no login)
```

#### 4️⃣ Background Services (leave running, each in its own terminal)

```bash
$ python -m marketlens.scheduler                    # 10 daily jobs: prices, login check, reports, backup
$ python -m marketlens.trading.live_runner          # runs every deployed strategy (add --once to test)
$ python -m marketlens.alerts.bot                   # Telegram commands + Confirm / Reject buttons
$ python -m marketlens.alerts.price_alerts watch    # price alerts every minute in market hours
```

Press `Ctrl + C` in a terminal to stop that part. After pulling new code, **restart the API** (terminal 1) so
new addresses are found.

> 📖 Every step in detail (Dhan daily login, live trading, BotFather, webhooks, frontend): **[docs/GUIDE.md](docs/GUIDE.md)**

---

### 🔑 `CONFIG // .ENV KEYS`

```bash
# ---- required ----
DATABASE_URL=postgresql+psycopg://marketlens:CHANGE_ME@localhost:5432/marketlens
TEST_DATABASE_URL=postgresql+psycopg://marketlens:CHANGE_ME@localhost:5432/marketlens_test

# ---- trading (safe defaults) ----
TRADING_MODE=paper            # paper | live
AUTO_TRADE=false              # false = you confirm every live order
MAX_DAILY_LOSS_RS=2000        # kill switch level · also MAX_OPEN_POSITIONS, MAX_CAPITAL_PER_TRADE_RS ...

# ---- optional: unlock real data, alerts and orders ----
DHAN_CLIENT_ID=               # live chain, intraday data, orders (token lasts 24 h)
DHAN_ACCESS_TOKEN=
TELEGRAM_BOT_TOKEN=           # @BotFather (see docs/GUIDE.md step 16)
TELEGRAM_CHAT_ID=
WEBHOOK_SECRET=               # TradingView / Chartink alerts (24+ characters)
DASHBOARD_PASSWORD=           # the web app asks for it on its login page (empty = no login)
SESSION_SECRET=               # 32+ random characters; signs the login cookie
API_PORT=8000
PG_DUMP_PATH=                 # only if pg_dump is not found by itself

# ---- frontend/.env.local (optional) ----
BACKEND_URL=http://127.0.0.1:8000   # where the web app finds the Python API
```

Set `DASHBOARD_PASSWORD`, `SESSION_SECRET` and `WEBHOOK_SECRET` before the app can be reached from another computer.

---

### ⏰ `SCHEDULER // DAILY JOBS (IST)`

```console
08:30  Mon–Fri   refresh Nifty 50 / 200 lists + Dhan instrument master
08:45  Mon–Fri   check today's Dhan login → Telegram reminder if not valid
09:00  Mon–Fri   sync daily prices (stocks, ETFs, Nifty 50, Momentum 30 ETFs)
09:20  1st trading day of the month   momentum + ETF rebalance signals → Telegram
*/5    09:15–15:30   NIFTY / BANKNIFTY option chain snapshots (Dhan)
*/1    09:15–15:30   price alerts
15:45  Mon–Fri   today's 1-minute option data (NIFTY, BANKNIFTY, FINNIFTY, SENSEX, ATM ± 10)
15:50  Mon–Fri   end-of-day report → Telegram (P&L, forward vs backtest, top movers)
16:00  Mon–Fri   holdings snapshot
10:00  Sunday    pg_dump backup → data/backups (newest 8 kept)
# NSE holidays from data/nse_holidays.csv are skipped · every run is shown on Settings & Status
```

---

### 📊 `DB_SCHEMA // DATA MODEL`

```sql
-- 31 tables · PostgreSQL 18 · Alembic 0001 → 0016
-- MARKET DATA     instruments · daily_prices · price_bars · option_contracts · option_quotes
--                 intraday_option_prices · download_progress
-- STRATEGIES      strategies · strategy_legs · backtest_runs · backtest_trades · forward_test_runs
--                 simulator_sessions · simulator_trades · portfolio_holdings · holdings_snapshots
-- TRADING         signals · orders · positions · live_deployments · kill_switch_events · broker_sessions
-- ALERTS          price_alerts · notifications · webhook_events
-- OPERATIONS      background_jobs · scheduler_runs · service_heartbeats · app_settings · error_log
-- JOURNAL         trade_journal

-- orders (main columns; every order, paper or live, from every page and runner)
CREATE TABLE orders (
    id               BIGSERIAL    PRIMARY KEY,
    mode             VARCHAR      NOT NULL DEFAULT 'paper',     -- paper | live
    signal_id        BIGINT       REFERENCES signals(id)    ON DELETE SET NULL,
    strategy_id      INTEGER      REFERENCES strategies(id) ON DELETE SET NULL,
    symbol           VARCHAR,                                   -- RELIANCE · NIFTY 25000 CE 03-Nov-2026
    side             VARCHAR      NOT NULL,                     -- BUY | SELL
    order_type       VARCHAR      NOT NULL DEFAULT 'MARKET',
    product          VARCHAR      NOT NULL DEFAULT 'INTRADAY',
    qty              INTEGER      NOT NULL,
    status           VARCHAR      NOT NULL DEFAULT 'PENDING',   -- FILLED · REJECTED · WAITING_CONFIRMATION ...
    broker_order_id  VARCHAR,                                   -- Dhan's id (live)
    placed_at        TIMESTAMPTZ  NOT NULL DEFAULT now()
);
```

---

### 💻 `REST & WEBHOOK API // ENDPOINT CHEATSHEET`

159 operations in 19 areas: auth 3 · backtest 9 · downloader 18 · etf 9 · forward 9 · health 1 · home 1 ·
jobs 2 · library 20 · live 17 · market 8 · momentum 9 · options 9 · scheduler 2 · settings 5 · signals 11 ·
simulator 12 · telegram 11 · webhook 3. The main ones:

```http
GET    /api/health                          --> status, version, database, PAPER / LIVE, DEMO
GET    /api/settings/status                 --> which keys are set (never their values)
GET    /api/settings/other                  --> non-secret settings (database password hidden)
POST   /api/settings/db-check               --> check the database again
GET    /api/settings/backups                --> last backup, how many kept
GET    /api/scheduler/jobs                  --> each job: when, next run (IST), last run, status, result
POST   /api/scheduler/jobs/{name}/run       --> run one job now (background job)
GET    /api/home                            --> Home text and the 12 modules
POST   /api/auth/login | /logout, GET /me   --> web login cookie (when DASHBOARD_PASSWORD is set)
GET    /api/jobs/{job_id}                   --> progress, message, result of a background job
POST   /api/jobs/{job_id}/cancel            --> stop it at its next step

GET    /api/market/status                   --> Open / Pre-open / Closed / Holiday, next open (IST)
GET    /api/market/symbols?q=relia          --> type-ahead: stocks, ETFs, indices (max 20)
GET    /api/market/symbols/lists            --> every symbol in groups (indices, Nifty 50, Next 150, ETFs)
GET    /api/market/snapshot                 --> index cards, movers, breadth (background job)
GET    /api/market/sectors?window=1 week    --> sector heatmap
GET    /api/market/history?symbol=TCS.NS&period=1d   --> candles (1d = 5-min, 5d = 15-min, else daily),
                                                averages, RSI, Bollinger, crossovers
GET    /api/market/history/download         --> CSV / Excel
GET    /api/market/performance?symbol=TCS.NS --> % change over 1 day … All time (the period strip)

GET    /api/library/strategies              --> every saved strategy with its last backtest
GET    /api/library/ready-made              --> the 14 ready-made option strategies (added or not)
POST   /api/library/ready-made              --> add some or all of them to the library
POST   /api/library/risk                    --> risk of the holdings (job with Dhan keys)
GET    /api/library/reality                 --> forward-test / live days vs the last backtest
GET    /api/library/calendar?day=           --> P&L per day and month; day= adds that day's trades

GET    /api/momentum/options                --> default settings and choices
POST   /api/momentum/backtest               --> background job → full report with run_id
GET    /api/momentum/ranks                  --> today's ranks (historical model output, not advice)
POST   /api/momentum/strategies             --> save to the Strategy Library

GET    /api/live/status                     --> PAPER / LIVE banner + status cards
POST   /api/live/deploy                     --> deploy (lots, max loss, auto / confirm)
POST   /api/live/deployments/{id}/status    --> running | paused | stopping
GET    /api/live/monitor                    --> running strategies, positions, orders, waiting orders
POST   /api/live/signals/{id}/confirm       --> send a waiting live order (or /reject)
POST   /api/live/kill  {"confirm":"KILL"}   --> kill switch ON (also /unkill)
POST   /api/live/square-off                 --> close everything, stop every strategy
GET    /api/live/errors?level=ERROR         --> error log with filters

POST   /webhook/tradingview                 --> TradingView alert → signal (WEBHOOK_SECRET required)
POST   /webhook/chartink                    --> Chartink scan alert
# Every route with "Try it out": http://127.0.0.1:8000/docs · errors are always {"error": "..."}
```

---

### 🧪 `TEST_SUITE // QUALITY GATES`

```bash
# backend
$ python -m pytest                       # 1352 passed, 28 skipped
$ python -m pytest tests/test_momentum_portfolio.py -v
$ python scripts/test_report.py          # results as CSV + XML in reports/tests/ (for the research paper)

# frontend
$ cd frontend
$ npm run lint && npm test && npm run build   # npm test: 102 checks (lib/ and explore/)
$ npx playwright install chromium         # once: the browser for the next line
$ npm run test:e2e                       # 80 passed: every page and /explore, desktop and phone width, no keys
$ npm run screenshots                    # every page and 7 /explore chapters (made-up data) in frontend/tests/screenshots/
# [OUTPUT]: tests never use the internet or the real database (TEST_DATABASE_URL only)
```

Run pytest and `npm run test:e2e` one after the other, not at the same time: both use the test database.

---

### 🛠 `TROUBLESHOOTING // COMMON FIXES`

```console
"period must be one of …" or a missing address     → the API runs old code: Ctrl + C in terminal 1, start it again
Activate.ps1 is blocked or python is not found       → run .venv\Scripts\python.exe -m marketlens.api directly
"address already in use" (port 8000 or 3000)          → another copy is running: close it, or stop it in Task Manager
A page says "the API is not running"                  → start terminal 1 (python -m marketlens.api)
The browser tab still shows the old icon              → Ctrl + F5 (the browser keeps icons for a while)
Prices stop at an old date                            → start the scheduler, or run scripts/sync_prices.py
"Dhan key not set" / DEMO DATA                        → add DHAN_CLIENT_ID and DHAN_ACCESS_TOKEN to .env
```

---

### 🗺 `ROADMAP // PENDING`

```console
[ ] NSE holiday list for 2027 in data/nse_holidays.csv (the list ends on 25-Dec-2026)
[ ] Point-in-time Nifty 200 membership for the momentum engine (removes survivorship bias)
[ ] Paper-trade the monthly momentum / ETF picks automatically
[ ] Server deployment (Ubuntu 24.04 ARM64): services, HTTPS for webhooks, static IP for Dhan orders
[ ] CI on GitHub Actions (tests on every push) · ruff for Python linting
```

---

### ⚠️ `DISCLAIMER // READ FIRST`

```console
MarketLens is a learning and research project. Backtests, signals, ranks and reports are historical
analysis for learning, not a live trading recommendation. Trading in equities and derivatives carries
risk of loss. Keep TRADING_MODE=paper until you understand every rule, and never trade money you cannot
afford to lose.
```

---

### 📄 `LICENSE // ALL RIGHTS RESERVED`

```console
No open-source license has been chosen yet, so all rights are reserved by the author.
MarketLens © 2026 Karthig Rajan S. Built with Python, FastAPI, Next.js, PostgreSQL, Dhan API & Telegram.
```
