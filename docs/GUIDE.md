# MarketLens — the full guide

> The short overview is the [README](../README.md). This guide has every setup step, setting and module in detail.

Market Analytics System with an Algorithmic Trading Framework for Indian markets (NSE / BSE),
similar in spirit to AlgoTest and StockMock.

MarketLens downloads index, stock, ETF and options data into PostgreSQL, shows live market
dashboards, builds and backtests option strategies minute by minute, replays past days for
practice, and forward-tests strategies on the live market with virtual money. It also builds
indicator strategies (with TradingView Pine Script export and webhook alerts), backtests an ETF
momentum portfolio after costs and capital gains tax, and keeps every strategy, trade and journal
note in one Strategy Library. It has a live **Dhan** broker behind an order service that checks
risk rules before every order (daily loss kill switch, lot sizes, capital, open positions, Dhan login)
and asks for your Telegram confirmation for live orders; page 11 deploys strategies and monitors them.
A Telegram bot
answers commands and sends every alert. Next: your own server (Ubuntu 24.04 ARM64).

You use it in your browser: a web app (Next.js, `frontend/`) that gets everything from a Python API
(`marketlens/api/`). You start the two in two terminals (step 8).

> Everything in this app is historical analysis for learning.
> It is **not** investment advice or a live trading recommendation.

**Safety first:** trading is **paper (virtual money) by default**. Real orders are only possible
with `TRADING_MODE=live` in `.env`, and with `AUTO_TRADE=false` (the default) every live order waits
for your Confirm. Every page works without API keys, using clearly
labelled **DEMO** data.

---

## What works today

The menu has **Home**, **Settings & Status** and 12 modules in 4 groups.
✅ = ready · 🛠️ = partly ready · 📋 = upcoming

| Group | # | Module | What it does | Status |
| --- | --- | --- | --- | --- |
| Start | – | Home, Settings & Status | Module overview; which keys are set, PAPER/LIVE mode, database test button | ✅ |
| **Market & data** | 1 | Live Market Overview | Nifty, Bank Nifty, Fin Nifty, Sensex, India VIX cards; Nifty 50 gainers/losers and breadth (auto-refresh in market hours); sector heatmap; chart with moving averages, RSI and volume for any symbol, with a TradingView-style period strip (1 day, 5 days, 1 month … All time, each with its % change; 1 day and 5 days in 5- and 15-minute candles) (pick from a dropdown of every index, Nifty 200 stock and ETF, search, or type any NSE symbol) | ✅ |
| | 2 | Option Chain & Strategy Builder | Chain with PCR, max pain, ATM straddle, expected move, OI charts. Builder with 12 templates, editable legs, payoff today / at expiry, net Greeks, probability of profit, margin (Dhan or approximate); save / backtest / paper trade | ✅ |
| | 3 | Historical Data Downloader | Separate **From date** and **To date** pickers; option-chain snapshots, expired options (1-minute, ATM±10), stocks / ETFs / indices daily, Dhan intraday candles; "What is stored" | ✅ |
| **Options testing** | 4 | Options Backtester | Multi-leg strategies on stored 1-minute option data (see below); 5 ready templates; equity curve, drawdown, day / month heatmaps, trade list with exit reasons, Excel / CSV | ✅ |
| | 5 | Option Simulator | Replay a stored day minute by minute and trade it with virtual money | ✅ |
| | 6 | Forward Test / Paper Trading | Run a saved strategy every minute on live Dhan (or DEMO) prices through the paper broker, as a background process; history vs backtest | ✅ (paper only) |
| **Indicator & portfolio** | 7 | Signals & Indicator Strategy Builder | Indicator rules without code (AND / OR); backtest with entry / exit markers; scanner; Pine Script v6 export with webhook alerts; webhook receiver (FastAPI) that saves alerts, sends Telegram messages and places paper orders for "auto" strategies | ✅ |
| | 8 | Momentum Engine Backtest | Top-N Nifty 50 / 200 momentum portfolio vs Nifty 50 after costs and tax, buffer, inverse-volatility weights, current ranks, rebalance history | ✅ |
| | 9 | ETF Momentum Portfolio | Top-K ETF rotation backtest after costs and capital gains tax, vs Nifty 50; check a claimed return; parameter sweep; current signal | ✅ |
| **Control centre** | 10 | Personal Analytics & Strategy Library | Strategy library (open anywhere, duplicate, rename, delete, JSON export / import), holdings & P&L, risk, trade journal, combined performance vs Nifty 50, trade calendar, backtest vs reality | ✅ |
| | 11 | Live Algo Trading & Bot Monitor | Dhan live broker (orders, super orders, books, exit-all) behind safety checks; daily login check and 08:45 Telegram reminder; order service with risk checks, kill switch and Telegram confirmations; live runner and Bot Monitor page (deploy, Start / Pause / Stop, status cards, orders, positions, Confirm / Reject, loss limits, kill switch, error log) | ✅ |
| | 12 | Telegram Bot Control Panel | Bot with commands (`/status`, `/positions`, `/orders`, `/pnl`, `/pause`, `/stop`, `/squareoff`, `/addalert` ...) and Confirm / Reject buttons, answering only your chat; every message saved (sent / failed / skipped); notification switches; price alerts (price, % change, indicator, OI / PCR); page 12 with test message, alerts and message history | ✅ |

### Highlights of the ready modules

**4. Options Backtester**
- Underlying (NIFTY, BANKNIFTY, FINNIFTY, SENSEX), date range, weekly/monthly and current/next
  expiry, entry and exit time, days of the week, skip expiry day.
- **Strategy type** radio: **Short straddle** (ATM call + put), **Short strangle** (CE ATM+1 … ATM+10
  and PE ATM-1 … ATM-10 from drop-downs) or **Premium based** (enter a CE and a PE premium; at the
  entry time the strikes nearest those premiums are sold), or **Custom legs** for anything else.
- Legs: buy/sell, CE/PE, lots; strike by **ATM ± N**, **closest premium** or **closest delta**.
- Per leg: **SL and target** in %, points or Rs (checked on each minute's high/low; if both are
  touched in one minute the SL is assumed and noted), **trailing SL**, **lock profit**,
  **re-entry** (at cost, or re-execute with a new strike) and "move other legs' SL to cost".
- Strategy level: **range breakout** entry (on the index or each leg's own price),
  **overall M2M** stop loss / target / lock / trailing.
- **No look-ahead:** a decision at 09:20 uses the close of the 09:19 candle.
- Fast: one year of NIFTY 1-minute data with a 4-leg strategy runs in about 25–30 seconds.
- Ready templates: 9:20 short straddle, 0.20-delta short strangle, Rs 50 premium strangle,
  iron condor, breakout option buying.
- Buttons: Save to Strategy Library, Open a day in the Simulator, Start forward test.

**8. Momentum Engine Backtest**
- Nifty 50 or Nifty 200, from / to dates, **top N**, **"keep while in the top M"** buffer (cuts trading),
  monthly or weekly rebalance, **equal or inverse-volatility weights**, capital, and the ranking filters
  (3 / 6 / 12-month momentum skipping the last month, 200-day average, traded value, big one-day moves,
  Nifty 50 above its 200-day average else LIQUIDBEES or cash).
- **No look-ahead:** ranked at a month's (week's) last close, traded at the next day's close (tested).
- Equity-delivery costs, slippage and capital gains tax (shared with module 9 in `momentum/portfolio.py`).
- Results against **Nifty 50 buy-and-hold with dividends (NIFTYBEES)**, the fair comparison since the
  stocks' prices include dividends too, plus the `^NSEI` price index and the Nifty 200 Momentum 30 ETFs
  (`MOMENTUM` / `MOM30IETF`) when stored: value and drawdown charts, CAGR / drawdown / Sharpe / Sortino
  table, year by year, holdings, every rebalance, trades, tax by year.
- Yahoo's price errors are repaired before ranking and listed under the results: x10 / x100 errors around
  unit splits (NIFTYBEES, Dec-2019), `^NSEI` rows on NSE holidays (71 of them, with wrong values) and
  one-day bad prints (e.g. `^NSEI` 11,382 on 06-Apr-2020 when it was about 8,100).
- Tabs **Backtest** (progress bar, background job), **Current ranks** (historical model output, not
  advice) and **Rebalance history** (buys and sells on each date of a saved run).
- Missing prices are listed with their dates and downloaded with one button (`sync_prices()`, including
  the older history when the stored prices start too late); a start too early for the stored history gets a
  warning with the earliest fair start.
- Real data, Jan-2016 to Nov-2026, Nifty 200, top 20 monthly: about 6 s; weekly with inverse-volatility
  weights about 15-20 s. Nifty 50 in the same test: 11.4 % a year (price), 12.3 % with dividends, worst fall
  -38 % (Mar-2020), which matches the real index.
- Save to the Strategy Library; the library's **Open in backtester** opens it here (`?strategy=<id>`).

**5. Option Simulator**
- Play, Pause, +1 / +5 minutes, speed 1x–30x, jump to a time, time slider.
- Shows only what was known at that minute: index candles so far, option chain with LTP / IV /
  delta / OI, mini payoff chart of open positions.
- Virtual orders with optional SL / target that trigger as the replay moves; Exit all;
  costs from `costs.py`; live P&L curve; end-of-day summary; sessions saved and listed.

**6. Forward Test / Paper Trading**
- Runs a strategy saved from the backtester (same rule code, so live and backtest behave the
  same) or a simple indicator strategy, every minute in market hours.
- Runs as a background process, so it keeps going when the browser is closed:
  `python -m marketlens.trading.forward --strategy <id>`.
- Status (waiting for entry time / watching for breakout / in trade / done for the day),
  open legs, today's trades with exit reasons, day-by-day history next to the backtest.

**7. Signals & Indicator Strategy Builder**
- **Build & backtest:** condition rows like "EMA(9) crosses above EMA(21)" or "RSI(14) > 50", joined
  with AND / OR, on SMA, EMA, RSI, MACD, Bollinger, Supertrend, VWAP, ATR and prices. Any NSE symbol,
  daily or 1–60 minute candles, SL / target %, costs. A rule true at a candle close fills at the next
  open. Chart with the indicators and entry / exit markers, plus the full results report.
- **Scanner:** where the entry rule is true on the latest daily candle across Nifty 50, Nifty 200,
  ETFs or your own list (a historical signal, not a recommendation).
- **Pine Script export:** the same rules as TradingView Pine Script v6 (inputs for every setting,
  Indian costs, alert() calls with MarketLens webhook JSON and a secret placeholder). Every
  generated script is checked by a validator; download as .pine; 5-step TradingView guide.
- **Webhook alerts:** your webhook address (this computer now, your server's address later), whether
  `WEBHOOK_SECRET` is set, the JSON for TradingView and Chartink, and the last 50 events.
- **Save to Strategy Library**, optionally with **Auto**: webhook alerts naming the strategy then
  place paper orders by themselves.
- **Webhook receiver** (part of the backend API, `python -m marketlens.api`): checks the secret (401 if wrong),
  ignores the same alert repeated within 10 s, saves every event and a signal, sends a Telegram
  message, and places a paper order for "auto" strategies.

**9. ETF Momentum Portfolio**
- Tick the ETFs (all from `data/universe/etfs.csv`), top K (1–5), lookbacks (1 / 3 / 6 / 12 months)
  with weights, score (return, return / volatility, Sharpe-style), monthly or weekly rebalance,
  absolute momentum filter (an ETF must itself be rising, else its slot goes to LIQUIDBEES or cash),
  start date and capital.
- **No look-ahead:** ranked at the close of the last trading day of the month / week, traded at the
  next day's close (Yahoo's ETF open prices are unreliable, so they are not used).
- **Costs at every rebalance:** brokerage, STT (0.001% on equity-ETF sells; none on gold, silver,
  international or liquid ETFs), exchange, SEBI, stamp duty, GST, DP charge and slippage, with
  whole units only. **Capital gains tax** with today's Indian rules (equity 20% / 12.5% above
  Rs 1.25 lakh; gold / silver / international at your slab or 12.5% after 12 months; liquid at your
  slab), losses set off and carried forward; all rates are settings.
- **Check a claim:** type e.g. "670% from Nov-2016": the same settings run without costs, with costs
  and with tax, next to the claim and Nifty 50, with how many points costs and tax took.
- Results vs Nifty 50 (NIFTYBEES with dividends): metrics table, equity curve, drawdown, yearly
  returns, holdings, every rebalance, tax by financial year, sold lots, Excel report.
- **Parameter sweep** (K = 1..5 × six lookback sets) to see how fragile the result is;
  **current signal** from the last stored close; **Save to Strategy Library**.
- **Data repairs:** Yahoo stored a few days of NIFTYBEES, BANKBEES, PSUBNKBEES, GOLDBEES and MON100
  at 1/10 or 1/100 of the price around unit splits; these are repaired using only earlier prices.
  LIQUIDBEES' interest is paid as extra units that Yahoo's prices only partly show, so by default
  it earns a fixed yearly yield you set (5%).

**10. Personal Analytics & Strategy Library**
- **Strategy library:** every saved strategy (options, indicator, momentum, ETF) with its type, where it
  was made, created date, last backtest (P&L, CAGR, drawdown, Sharpe, win rate) and forward-test results.
  Buttons: Open in backtester (Options / Signals / ETF page, filled in), Open in simulator, Start forward
  test, Deploy live (module 11), Duplicate, Rename, Delete (with a confirm tick; refused while a forward
  test runs), Export / Import as JSON.
- **Ready-made option strategies:** 14 strategies to add with one click (or **Add all**): long straddle,
  short and long strangle (ATM ± 2), iron butterfly, bull call / bear put / bull put / bear call spreads, call
  ratio spread (1x2) and the Options Backtester's 5 templates (9:20 straddle, delta strangle, premium strangle,
  iron condor, breakout buying). Each is saved on NIFTY with the last year as its period; open it in the
  Options Backtester to change those and run it.
- **Holdings & P&L:** Dhan holdings and today's positions when the keys are set, paper positions
  otherwise: invested, current value, day P&L, open and total P&L, allocation by sector. One snapshot a
  day goes into `holdings_snapshots` for the portfolio value chart.
- **Risk:** the shares and ETFs of the same account: the biggest stock and sector, the effective number of
  holdings (10 equal holdings = 10), warnings over your limits (one stock above 20 %, one sector above 35 %,
  both changeable), and, from about a year of daily closes stored in the database, each stock's beta and
  volatility, the portfolio's beta to Nifty 50 (NIFTYBEES), its yearly volatility, the 1-day 95 % value at
  risk (in Rs and %) and its worst day. Stocks with fewer than 60 days of stored prices are named and left out;
  option and futures positions are listed apart. With Dhan keys it runs as a background job.
- **Trade journal:** every trade from paper orders, forward tests, live orders and the simulator, rebuilt
  as round trips (open -> close, average price, costs shared by quantity). Filters by source, strategy,
  dates, symbol, tag and result; notes, tags (setup / mistake / emotion, or your own), a 1-5 rating and a
  screenshot (saved in `data/journal/`). Stats by tag, weekday and strategy.
- **Performance:** combined realised P&L curve vs Nifty 50, drawdown, monthly and daily heatmaps, win rate,
  best / worst days, profit factor and costs (simulator trades optional, as they are replayed past days).
- **Trade calendar:** your closed trades as a month-by-month calendar (Monday first). Each day is green or
  red, with a stronger colour for a bigger day, and shows its net P&L and number of trades; each month shows
  its total and its green / red days. Tiles: net P&L, green and red days, trades a day, best and worst day, the
  longest green and red streaks. Click a day to list its trades (and open the same day in the Trade journal).
  Sources as in Performance (simulator off by default).
- **Backtest vs reality:** each strategy's forward-test (paper) and live days next to its last backtest:
  winning days %, profit factor, average win / average loss, average day, worst day and drawdown. Verdict:
  *Too early* under 10 real days; *Drifting* when winning days are 15+ points lower, the profit factor is below
  70 % of the backtest's, or the average day loses money where the backtest made money; otherwise *On track*.

**11. Live Algo Trading**
- **Dhan live broker:** MARKET / LIMIT / SL / SL-M orders, modify, cancel, super orders (entry + target +
  stop loss), order book, trade book, positions, holdings, funds, exit-all. Every call first checks the
  Dhan keys and `TRADING_MODE=live`; F&O quantities are rounded down to whole lots; tokens never reach the logs.
- **Daily Dhan login:** paste / TOTP / API-key consent / renew, a check that the token lasts until 15:30,
  and a Telegram reminder at 08:45 on weekdays (setup step 11).
- **Order service:** every signal is saved, checked (kill switch, daily and strategy loss, market open,
  Dhan login, lot sizes, capital per trade, open positions, orders per second) and only then sent;
  live orders wait for your Telegram Confirm when `AUTO_TRADE=false` (setup step 13).
- **Kill switch:** switches on when today's loss reaches `MAX_DAILY_LOSS_RS`, blocks new orders for the
  rest of the day (exits still allowed) and, if you chose so, closes every position.
- **Deploy (page 11):** pick a strategy from the library; **live** deployment needs a saved backtest and at
  least 10 forward-test days (the page shows what is missing). Lots multiplier, the strategy's own max loss,
  confirm or automatic orders, and Start / Pause / Stop per strategy.
- **Live runner** (`python -m marketlens.trading.live_runner`): runs every deployed strategy each minute with
  the forward tester's rule code (the same rules as the backtest), but every order goes through the order
  service. A heartbeat every minute; a strategy deployed for paper is paused if `TRADING_MODE` becomes live.
- **Bot Monitor:** a big PAPER (blue) / LIVE (red) banner with AUTO_TRADE and the kill switch; status cards
  (Dhan login, live runner, webhook server, Telegram bot, scheduler, database); running strategies with
  today's P&L, open positions, today's orders, orders waiting for Confirm / Reject; loss-limit progress bars;
  "Kill switch" and "Square off everything" buttons (each asks you to confirm first); the error log with filters.
  Refreshes every 10 s in market hours.

---

## Setup, step by step (Windows + VS Code, or Ubuntu)

You need **Python 3.11 or newer**, **Git** and **PostgreSQL**. Check Python and Git in a
terminal (VS Code: menu **Terminal > New Terminal**):

```bash
python --version
git --version
```

### 1. Get the code

```bash
git clone https://github.com/Rajan3103/MarketLens.git
cd MarketLens
```

### 2. Make a virtual environment (a private box for this project's packages)

```bash
python -m venv .venv
```

Turn it on. You must do this every time you open a new terminal:

```bash
# Windows (PowerShell)
.venv\Scripts\Activate.ps1
# Ubuntu / Mac
source .venv/bin/activate
```

You will see `(.venv)` at the start of the line when it is on.
If PowerShell says scripts are disabled, run this once and try again:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

### 3. Install the packages

```bash
pip install -r requirements.txt
```

The same `requirements.txt` works on Windows and Ubuntu. Every package has a comment saying
what it is for.

### 4. Add your keys (optional)

Copy `.env.example` to a new file called `.env` and fill in what you have. Each line in
`.env.example` has a comment saying what it is for. The `.env` file stays on your computer
and is never uploaded. Restart the API (terminal 1) after changing it.

| Setting | What it is for | Without it |
| --- | --- | --- |
| `DHAN_CLIENT_ID`, `DHAN_ACCESS_TOKEN` | Live option chain, expired options data, margin and live orders. Dhan is the only broker. The token lasts 24 hours (step 11) | Clearly labelled DEMO data; live orders refused |
| `DHAN_API_KEY`, `DHAN_API_SECRET` (optional) | Daily login through Dhan's consent page instead of pasting a token (step 11) | Use paste or TOTP |
| `DATABASE_URL`, `TEST_DATABASE_URL` | Your PostgreSQL database and a separate test database | Database pages show how to fix it |
| `TRADING_MODE`, `AUTO_TRADE` | `paper` (default) or `live`; `AUTO_TRADE=false` (default) = you confirm every live order | Paper; confirm each order |
| `PAPER_CAPITAL` | Virtual money for the paper broker (default 500000) | Rs 5,00,000 |
| `MAX_DAILY_LOSS_RS`, `MAX_OPEN_POSITIONS`, `MAX_ORDERS_PER_SECOND`, `MAX_CAPITAL_PER_TRADE_RS`, `MAX_STRATEGY_LOSS_RS`, `SQUARE_OFF_ON_KILL`, `CONFIRM_TIMEOUT_MIN` | Risk limits (order service) | Safe defaults |
| `WEBHOOK_SECRET` | Checks TradingView / Chartink alerts sent to the webhook receiver (module 7) | The receiver refuses every alert |
| `API_PORT` | Port of the backend API, which also receives the webhook alerts (default 8000; the old name `WEBHOOK_PORT` still works) | 8000 |
| `DASHBOARD_PASSWORD` | The password of the web app: every page first shows the login page (step 8). Checked with `hmac.compare_digest`; **Log out** is at the top right; at most 5 wrong tries per minute per IP. Set it before running on a server | No login; Settings & Status warns |
| `SESSION_SECRET` | Signs the web app's login cookie (12 hours, httpOnly). At least 32 random characters: `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Needed when `DASHBOARD_PASSWORD` is set | With a password, the API refuses to start |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | Webhook alerts (module 7), the 08:45 login reminder, order and kill-switch messages, Confirm / Reject buttons for live orders, and the bot's commands (step 16) | No messages are sent (they are still saved in `notifications`); confirm live orders on the command line |

**Settings & Status** shows which keys are still missing.

### 5. Set up the database (PostgreSQL)

MarketLens keeps its data in **PostgreSQL** (17 or newer; 18 works). Install it from
https://www.postgresql.org/download/ (Windows) or with `sudo apt install postgresql`
(Ubuntu), and remember the password you choose for the `postgres` user.

Put that password in `.env` (replace `YOUR_PASSWORD`):

```
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/marketlens
TEST_DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/marketlens_test
```

Then create the database and all its tables with one command:

```bash
python scripts/init_db.py
```

It creates the database if it is missing, runs the Alembic migrations and prints every table
with its row count. It is safe to run again. **Settings & Status** also has a
*Test database connection* button.

**After every `git pull`, bring the tables up to date:**

```bash
alembic upgrade head
```

Migrations so far:

| Migration | What it adds |
| --- | --- |
| 0001 | The first 24 tables (instruments, prices, options, strategies, backtests, orders, positions, ...) |
| 0002 | `price_bars` for index / stock / futures candles; futures contracts |
| 0003 | `download_progress` (resume long downloads); DEMO flags |
| 0004 | Backtest trades keep their symbol and costs |
| 0005 | Backtest trades keep a note (e.g. "SL and target both touched: assumed SL") |
| 0006 | Simulator orders keep symbol, costs and reason |
| 0007 | Orders and positions keep symbol, Security ID, segment, tag, costs (paper broker) |
| 0008 | One forward-test row per strategy per day, with state, message and heartbeat |
| 0009 | Trade journal: link to the trade, source, 1-5 rating; daily whole-account holdings snapshots |
| 0010 | Order status `WAITING_CONFIRMATION` (live orders waiting for your Confirm); `kill_switch_events` |
| 0011 | `live_deployments` (strategies deployed on page 11) and `service_heartbeats` (background processes) |
| 0012 | `background_jobs`: progress and results of slow work started through the API |
| 0013 | `portfolio_holdings` also keeps the holdings after every rebalance of a saved backtest run (`run_id`, `rebalance_date`, price, value) |
| 0014 | `notifications`: status `skipped`, `source`, `event`; `price_alerts`: % change, indicator, OI and PCR alerts, `params`, last value |
| 0015 | `app_settings`: settings changed from the app (not secrets), e.g. which Telegram messages are on |
| 0016 | `scheduler_runs`: every run of a scheduled job (ok / failed / skipped and its result) |

When `marketlens/models.py` changes, make and apply a new migration:

```bash
alembic revision --autogenerate -m "what changed"
alembic upgrade head
```

### 6. Download prices into the database

```bash
python scripts/sync_prices.py --universe etfs --years 10
python scripts/sync_prices.py --universe nifty200 --years 10
```

The momentum ranking (module 8) also needs the **Nifty 50 index** for its "only buy when Nifty 50 is
above its 200-day average" filter. Download it once (later runs of the line add the missing days):

```bash
python -c "import datetime as d; from marketlens.ingest.prices import sync_prices; print(sync_prices(['^NSEI'], d.date(2014, 1, 1)))"
```

The Momentum Engine page can also do this for you: its **Download missing prices** button syncs the stocks,
Nifty 50, NIFTYBEES and the Nifty 200 Momentum 30 ETFs (`MOMENTUM`, `MOM30IETF`) from the first day the
settings need. A normal sync only adds days *after* what is stored; to add OLDER history (e.g. a backtest
from 2016 needs prices from late 2014), use `--backfill`:

```bash
python scripts/sync_prices.py --universe nifty200 --years 12 --backfill
```

It downloads the days before the first stored day; if Yahoo has adjusted the prices since (split, bonus),
the whole history of that symbol is downloaded again so old and new prices match.

The first run downloads everything (about 1.5 minutes for Nifty 200 × 10 years); later runs
only fetch the missing days. Run it after market close each day. The stock lists live in
`data/universe/`; NSE changes the Nifty lists twice a year, so refresh them with:

```bash
python scripts/update_universe.py
```

### 7. Download option data (for the backtester and simulator)

```bash
python scripts/download_options.py index    --underlying NIFTY --from 2026-09-01 --to 2026-10-23
python scripts/download_options.py expired  --underlying NIFTY --from 2026-09-01 --to 2026-10-23
python scripts/download_options.py snapshot --underlying NIFTY
```

`expired` stores minute bars for ATM-10 .. ATM+10, calls and puts (change with `--width`,
`--types CE`, `--flag monthly`). Long downloads can be stopped with `Ctrl + C` and run again:
finished days are skipped. Without Dhan keys the same commands store clearly marked DEMO data;
the first real Dhan download deletes it. The same downloads are on page **3** with progress bars.

### 8. Run the app (two terminals)

MarketLens is two programs: the **Python API** does the work, the **web app** shows the pages. The first time, install
Node.js and the web app's packages (see [Frontend](#frontend-web-app-nextjs) below). Then, every time:

| Terminal 1: the Python API | Terminal 2: the web app |
| --- | --- |
| `cd MarketLens` | `cd MarketLens/frontend` |
| `.venv\Scripts\Activate.ps1` (Ubuntu: `source .venv/bin/activate`) | |
| `python -m marketlens.api` | `npm run dev` |
| keeps running; reloads when you save a `.py` file | keeps running; reloads when you save a `.jsx` file |

Open **http://localhost:3000**: it starts with the 3D tour of the project. Click **Open Modules →** (top right) to
reach the Home page (**http://localhost:3000/modules**): today's tiles, "Continue where you left off" and
**About MarketLens** (what it does, how it works, the safety rules, a typical workflow). Open the 12 modules from
the menu on the left. Press `Ctrl + C` in each terminal to stop.
When a page says the API is not running, look at terminal 1.

**The login:** with an empty `DASHBOARD_PASSWORD` in `.env` the app opens at once. To protect it (always do this on a
server), set both lines in `.env` and restart terminal 1:

```
DASHBOARD_PASSWORD=<your password>
SESSION_SECRET=<what python -c "import secrets; print(secrets.token_urlsafe(48))" printed>
```

Every page then opens the login page first and takes you back to the page you wanted. You stay logged in for 12 hours
in that browser, or until you press **Log out** (the account button at the top right). After 5 wrong passwords in a minute you must wait a
little. The password is checked by the API, so `/api` addresses answer 401 without the login too.

### 9. Run a forward test in the background (module 6)

Start it from page **6** (Start / Stop buttons), or from a terminal.

**Practise now with the built-in DEMO strategy** (the 9:20 NIFTY short straddle, SL 25% per leg,
always on DEMO prices). `demo` adds it to the Strategy Library the first time:

```bash
python -m marketlens.trading.forward --strategy demo --once --at "2026-10-28 09:18"   # one cycle at a set time
python -m marketlens.trading.forward --strategy demo                                  # every minute, today
```

**Later, use your own strategy:** replace `demo` with its id (shown on page 6, e.g. 3):

```bash
python -m marketlens.trading.forward --strategy 3            # runs every minute in market hours
python -m marketlens.trading.forward --strategy 3 --once     # one cycle, for testing
```

`--at` works with DEMO prices only. The log is in `logs/forward_<id>.log`.

### 10. Receive TradingView / Chartink alerts (module 7)

1. Put a long random secret in `.env` (at least 24 characters). Make one with:

   ```powershell
   python -c "import secrets; print(secrets.token_urlsafe(32))"
   ```

   and add the line `WEBHOOK_SECRET=<what it printed>` to `.env`.

2. Start the backend API, which also receives the alerts (a second terminal; it runs until `Ctrl + C`):

   ```bash
   python -m marketlens.api
   ```

   (`python -m marketlens.webhook.server` still works: it starts the same server.)
   Check it: open http://localhost:8000/webhook/health (it answers `{"status": "ok", ...}`).

3. Send a fake alert from PowerShell (replace `YOUR_SECRET` with your `WEBHOOK_SECRET`):

   ```powershell
   $body = @{ secret = "YOUR_SECRET"; strategy = "EMA cross"; symbol = "RELIANCE"; action = "BUY"; qty = 10; price = 2501.5; note = "test alert" } | ConvertTo-Json
   Invoke-RestMethod -Uri "http://localhost:8000/webhook/tradingview" -Method Post -ContentType "application/json" -Body $body
   ```

   The answer is `status: ok` with the new signal's id. Sending it again within 10 seconds answers
   `duplicate`; a wrong secret answers **401**. The event appears on page 7, tab **Webhook alerts**.
   A Chartink-style alert: `-Uri "http://localhost:8000/webhook/chartink?secret=YOUR_SECRET"` with
   `@{ stocks = "RELIANCE,TCS"; trigger_prices = "2501.5,3900.1"; scan_name = "EMA cross" }`.

**Why real TradingView alerts only work after the server step:** TradingView sends webhooks from the
internet, so the address must be public, use **port 80 (http) or 443 (https)**, and HTTPS is
strongly recommended so the secret is encrypted on the way. `localhost` is only reachable from your
own computer. On your server (with its static IP, a domain name and an HTTPS certificate) the
same receiver runs behind HTTPS and TradingView can reach it. Until then, test with the fake alerts
above.

### 11. Daily Dhan login (needs you every morning, because of 2FA)

A Dhan access token lasts **24 hours**. Dhan's login always needs you (password + 2FA, or the code
from your authenticator app), so MarketLens never logs in by itself. **Every trading day before 09:00**,
do ONE of these:

| Way | What you do | Command |
| --- | --- | --- |
| Paste a web token | web.dhan.co → My Profile → Access DhanHQ APIs → generate an Access Token, copy it | `python -m marketlens.broker.session paste` |
| PIN + TOTP (TOTP switched on in Dhan) | Type your PIN and the 6-digit code from your authenticator app (never saved) | `python -m marketlens.broker.session totp` |
| API key + secret (`DHAN_API_KEY`, `DHAN_API_SECRET` in `.env`, valid 12 months) | Open the printed Dhan page, log in with 2FA, paste the `tokenId` from the address bar | `python -m marketlens.broker.session consent` |
| Renew yesterday's web token (before it expires) | Nothing else | `python -m marketlens.broker.session renew` |

Then check it (it must say `active`) and restart the app and background processes:

```bash
python -m marketlens.broker.session check
```

Each new token is tested first and then written to the `DHAN_ACCESS_TOKEN` line of `.env` only (the
other lines stay as they are). Every check is saved in the `broker_sessions` table. The token is never
written to a log. `python -m marketlens.broker.session steps` prints these steps again.

**08:45 Telegram reminder** (needs `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`): on weekdays it checks
the login and sends the steps above if the token is missing, expired, or expires before 15:30. Keep it
running in its own terminal:

```bash
python -m marketlens.broker.session remind --daily
```

or let the computer start it at 08:45 (it checks once and stops):

```powershell
# Windows (run once in PowerShell; use the full path of your MarketLens folder)
schtasks /Create /TN "MarketLens Dhan login reminder" /SC WEEKLY /D MON,TUE,WED,THU,FRI /ST 08:45 /TR "C:\Users\YOU\MarketLens\.venv\Scripts\python.exe -m marketlens.broker.session remind" /F
```

```bash
# Ubuntu (crontab -e; the server clock must be on India time, or change 45 8 to UTC 15 3)
45 8 * * 1-5 cd /home/ubuntu/MarketLens && .venv/bin/python -m marketlens.broker.session remind
```

On Windows, Task Scheduler starts in `C:\Windows\System32`: set **Start in** to your MarketLens folder
in the task's Actions tab, so `.env` is found.

### 12. Live trading (only when you are ready)

Orders go through `get_broker()` (`marketlens/broker/factory.py`): the **paper broker** unless
`TRADING_MODE=live` in `.env`, then the **Dhan broker** (`marketlens/broker/dhan_broker.py`). The Dhan
broker can place, modify and cancel MARKET / LIMIT / SL / SL-M orders, place **super orders** (entry +
target + stop loss, Dhan's replacement for bracket orders), read the order book, trade book, positions,
holdings and funds, and **exit all**. Before **every** call it checks that the Dhan keys are set and
`TRADING_MODE=live`; otherwise nothing is sent. F&O quantities are rounded **down** to whole lots
(less than one lot is refused), symbols are matched to Dhan's Security ID with the instrument master,
and live orders are also saved in the `orders` table (mode `live`) for the journal (page 10).

Dhan only accepts orders from your **whitelisted static IP** (web.dhan.co → Access DhanHQ APIs),
which is why live trading is meant to run on your server. Webhook "auto" orders (module 7) stay
paper-only until they are moved onto the order service below.

### 13. The order service (risk checks before every order)

Strategies send signals through `submit_signal()` (`marketlens/trading/order_service.py`). It saves the
signal, runs the risk checks and only then sends the order through `get_broker()`. Every leg must pass,
otherwise **no** leg is sent:

| Rule | Setting in `.env` |
| --- | --- |
| Market open (09:15-15:30, Monday to Friday) | — |
| Dhan login valid until 15:30 today (live only) | — (see step 11) |
| F&O quantity is a whole number of lots | — |
| Money one new order may use (qty × price) | `MAX_CAPITAL_PER_TRADE_RS` |
| Positions open at the same time | `MAX_OPEN_POSITIONS` |
| One strategy's loss today (a strategy's own `max_loss_rs` wins) | `MAX_STRATEGY_LOSS_RS` |
| Total loss today → **kill switch** | `MAX_DAILY_LOSS_RS`, `SQUARE_OFF_ON_KILL` |
| Orders per second | `MAX_ORDERS_PER_SECOND` |

Orders that only reduce or close a position skip the money rules, so you can always get out. When the
daily loss limit is hit, the kill switch blocks every new order for the rest of the day (and closes all
positions if `SQUARE_OFF_ON_KILL=true`). In **live** mode with `AUTO_TRADE=false` the order waits as
`WAITING_CONFIRMATION` and Telegram asks you to Confirm / Reject (cancelled after `CONFIRM_TIMEOUT_MIN`).
When the Telegram bot (step 16) is not running, use the command line:

```bash
python -m marketlens.trading.order_service status
python -m marketlens.trading.order_service confirm 12     # 12 = the signal number in the message
python -m marketlens.trading.order_service reject 12
python -m marketlens.trading.order_service kill --square-off
python -m marketlens.trading.order_service unkill
```

Every step is written to `logs/marketlens.log`, orders to `orders`, messages to `notifications` and
errors to `error_log`. Run `alembic upgrade head` once (migrations 0010 and 0011).

### 14. Deploy a strategy and run the live runner (page 11)

1. Forward-test the strategy on page 6 for at least **10 market days** and save a backtest of it
   (both are needed for LIVE; PAPER deployment is allowed at once).
2. Page **11 → Deploy**: pick it, choose the lots multiplier, its max loss for the day and *Confirm each on
   Telegram* or *Automatic* (automatic also needs `AUTO_TRADE=true`), then **Deploy**.
3. Start the runner once (the page has a button, or keep a terminal open):

```bash
python -m marketlens.trading.live_runner           # every deployed strategy, every minute
python -m marketlens.trading.live_runner --once    # one cycle, to try it
```

The runner writes `logs/live_runner.log` and checks in every minute (the *Live runner* card turns red
when it stops). **Pause** = no new orders, positions stay; **Stop** = that strategy's positions are closed,
then it stops. In live confirm mode, stop-loss and target exits also wait for your Confirm, and an exit
that comes before you confirmed its entry cancels that entry. A strategy cannot be deployed while its
forward test runs, because both use the same paper account.

### 15. The backend API (used by the web app)

```bash
python -m marketlens.api                 # http://127.0.0.1:8000 (API_PORT); restarts when you save a .py file
python -m marketlens.api --no-reload     # without restarting (the default on the server)
```

Open **http://127.0.0.1:8000/docs**: every endpoint is listed there with a *Try it out* button.

| Endpoint | Answer |
| --- | --- |
| `GET /api/health` | `{status, version, database: ok/fail, mode: PAPER/LIVE, demo: true/false}` |
| `GET /api/settings/status` | which keys are set (never their values), trading mode, database, the page's warnings |
| `GET /api/settings/other` | the non-secret settings (database addresses with the password hidden) |
| `POST /api/settings/db-check` | check the database again |
| `GET /api/settings/backups` | newest backup in data/backups, how many are kept (8) |
| `GET /api/scheduler/jobs` | each scheduled job: when, next run (IST), last run, status, result; scheduler running or not; holidays |
| `POST /api/scheduler/jobs/{name}/run` | run one job now as a **background job** (follow `/api/jobs/{job_id}`) |
| `GET /api/home` | the Home page's text and the 12 modules |
| `GET /api/market/status` | Open / Pre-open (09:00-09:15) / Closed / Holiday, IST time, next opening; warns when `data/nse_holidays.csv` has run out |
| `GET /api/market/symbols?q=relia` | type-ahead over Nifty 50 / 200, ETFs and indices: symbol, name, kind (at most 20) |
| `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` | the web app's login cookie (only when `DASHBOARD_PASSWORD` is set) |
| `GET /api/market/snapshot` | index cards, Nifty 50 top 5 gainers / losers and breadth. Fetching takes about 8 s, so it runs as a **background job**: you get the last snapshot at once plus a `job_id` to follow (kept 55 s) |
| `GET /api/market/sectors?window=1 week` | sector heatmap (1 day / 1 week / 1 month): table and treemap (kept 5 minutes) |
| `GET /api/market/history?symbol=RELIANCE.NS&period=1y&fast=20&slow=50&ma200=true&bollinger=true` | daily OHLC, volume, both averages, MA200, RSI 14, Bollinger Bands, crossover signals and the 3-panel chart (Plotly JSON); prices kept 60 s |
| `GET /api/market/history/download?symbol=...&period=1y&fast=20&slow=50&format=csv` | the same rows as a CSV or Excel (`format=xlsx`) file |
| `GET /api/jobs/{job_id}`, `POST /api/jobs/{job_id}/cancel` | progress, message and result of a background job; cancel it |
| `GET /api/momentum/options` | default momentum settings and the form's choices |
| `POST /api/momentum/data-check` | which stored prices are missing for these settings (and a warning when the history starts too late) |
| `POST /api/momentum/backtest` | run a momentum backtest as a **background job**; the job's result is the whole report with a `run_id` |
| `POST /api/momentum/sync-prices` | download the missing prices with `sync_prices()` (**background job**) |
| `GET /api/momentum/ranks?universe=nifty200&top_n=20` | today's ranks (historical model output, not advice); `settings=<JSON>` or `strategy_id=` to rank with other settings |
| `GET /api/momentum/runs`, `GET /api/momentum/runs/{run_id}/rebalances` | saved momentum runs; buys and sells on each rebalance |
| `POST /api/momentum/strategies`, `GET /api/momentum/strategies/{id}` | save the settings in the Strategy Library; open a saved one |
| `GET /api/live/status` | module 11 banner and status cards: PAPER / LIVE, AUTO_TRADE, kill switch, Dhan login (with renew steps), runner heartbeat, API, Telegram, scheduler, database |
| `GET /api/live/strategies`, `GET /api/live/strategies/{id}/check` | runnable library strategies and what each still needs for live (saved backtest, 10 forward-test days) |
| `POST /api/live/deploy`, `GET /api/live/deployments`, `POST /api/live/deployments/{id}/status` | deploy (lots multiplier, max loss, auto / confirm); start, pause, stop |
| `GET /api/live/monitor`, `POST /api/live/signals/{id}/confirm`, `.../reject` | running strategies, open positions, today's orders, waiting orders; Confirm / Reject |
| `GET /api/live/limits`, `POST /api/live/kill` (`{"confirm": "KILL"}`), `POST /api/live/unkill`, `POST /api/live/square-off` (`{"confirm": "SQUARE OFF"}`) | loss limits; kill switch; square off everything |
| `POST /api/live/runner/start`, `POST /api/live/login/check`, `GET /api/live/errors?days=1&level=ERROR&module=&text=` | start the live runner; check today's Dhan login; the error log |
| `POST /webhook/tradingview`, `POST /webhook/chartink`, `GET /webhook/health` | the webhook receiver (step 10) |

Errors always come back as `{"error": "<plain-English message>"}` (400 when the request is wrong, 500 when
something broke); the Python details go to `logs/marketlens.log` and `error_log`, never to the browser.
A new group of endpoints is a new file in `marketlens/api/routes/` with a `router`: it is added
automatically. `marketlens/api/schemas.py` turns pandas tables (`df_to_records`) and Plotly charts
(`fig_to_json`) into JSON, so the web app can show them.

**Slow work** (downloads, backtests, sweeps) runs as a background job (`marketlens/api/jobs.py`): an endpoint
calls `start_job(kind, work, params)` and answers at once with a `job_id`; the work reports
`job.progress(percent, message)` (and stops there when you press Cancel); the page follows
`GET /api/jobs/{job_id}` once a second. Progress and results are kept in the `background_jobs` table; a job
still running when the API restarts is marked failed.

---

### 16. Create your bot with @BotFather and find your chat ID

The bot sends you every alert and answers commands such as `/status` or `/stop`. It only ever answers
**your** chat (`TELEGRAM_CHAT_ID`); messages from anyone else are ignored and written to the error log.

1. **Make the bot.** In Telegram, search for **@BotFather** (the one with the blue tick) and press *Start*.
   Send `/newbot`, then a display name (e.g. *MarketLens*) and a username that ends in `bot`
   (e.g. `marketlens_yourname_bot`).
2. **Copy the token.** BotFather answers with a token like `1234567890:AAH...`. Put it in `.env`:
   ```
   TELEGRAM_BOT_TOKEN=1234567890:AAH...
   ```
   The token is a password: never put it in code or share it. If it leaks, send `/revoke` to BotFather and
   put the new one in `.env`.
3. **Say hello to your bot.** Open `t.me/<your bot's username>`, press *Start* and send any message (e.g. `hi`).
   A bot cannot write to you before you have written to it.
4. **Find your chat ID.** With the bot *not* running (a running bot reads the messages first), run:
   ```bash
   python -c "import json, urllib.request; from marketlens import config; r = json.load(urllib.request.urlopen(f'https://api.telegram.org/bot{config.TELEGRAM_BOT_TOKEN}/getUpdates')); print(sorted({u['message']['chat']['id'] for u in r['result'] if 'message' in u}))"
   ```
   It prints something like `[987654321]`. (Empty list? Send the bot another message and run it again.)
   Put the number in `.env`:
   ```
   TELEGRAM_CHAT_ID=987654321
   ```
   (A group chat's ID starts with a minus sign: copy it with the minus.)
5. **Test it.** Open page 12 (Telegram Bot Control Panel) and press **Send test message**; it should arrive at
   once. The *Message history* tab shows every message with its status (sent / failed / skipped).
6. **Start the bot** in its own terminal (it keeps running; Ctrl+C stops it):
   ```bash
   python -m marketlens.alerts.bot
   ```
   Send `/start` to see the commands. Page 11 and page 12 show the bot as alive while it runs. To check price
   alerts every minute in market hours, run `python -m marketlens.alerts.price_alerts watch` in another terminal.

| Command | What it does |
| --- | --- |
| `/status` | PAPER / LIVE, AUTO_TRADE, Dhan login, kill switch, live runner, last data update, running strategies |
| `/positions`, `/orders`, `/pnl`, `/strategies`, `/report` | open positions; today's orders (waiting ones with ✅ Confirm / ❌ Reject); P&L against the loss limits; deployments; today's report |
| `/pause NAME`, `/resume NAME` | pause / resume one deployed strategy (the start of its name is enough) |
| `/alerts`, `/addalert NIFTY above 25500`, `/delalert 3` | price alerts |
| `/stop` | kill switch ON: no new orders today (exits still go through) |
| `/resume_all` | asks first; then kill switch OFF and paused strategies running again |
| `/squareoff` | asks first; then closes every position, kill switch ON, every strategy stopped |
| `/login` | today's Dhan login, with the renew steps when it is not valid |

The "yes" buttons of `/resume_all` and `/squareoff` work for 2 minutes only. Which messages you get (signals,
fills, SL hits, errors, the 15:50 daily report, webhook alerts) is chosen on page 12; live orders waiting for
your Confirm, the kill switch and price alerts are always sent.

---

### 17. Run the daily jobs automatically (scheduler)

One process runs every routine job at its time (India time). Start it in its own terminal and leave it running
(on your server later, as a service):

```bash
python -m marketlens.scheduler                      # Ctrl+C stops it
python -m marketlens.scheduler --list               # each job, its next run and its last result
python -m marketlens.scheduler --run sync_prices    # run one job now (add --force on a holiday)
```

| Time (IST) | Job |
| --- | --- |
| 08:30 Mon-Fri | refresh the Nifty 50 / 200 lists and the Dhan instrument master |
| 08:45 Mon-Fri | check today's Dhan login; Telegram reminder when it is not valid |
| 09:00 Mon-Fri | sync daily prices: Nifty 200 stocks, ETFs, Nifty 50, the Momentum 30 ETFs |
| 09:20, first trading day of the month | momentum and ETF rebalance signals on Telegram (historical model output, not advice) |
| every 5 min, 09:15-15:30 | NIFTY and BANKNIFTY option chain snapshots (needs Dhan) |
| every 1 min, 09:15-15:30 | price alerts |
| 15:45 Mon-Fri | today's 1-minute option data for the backtester: NIFTY, BANKNIFTY, FINNIFTY, SENSEX, ATM-10 .. ATM+10 (needs Dhan) |
| 15:50 Mon-Fri | end-of-day report on Telegram: P&L by strategy, orders, forward test vs backtest, alerts, top movers |
| 16:00 Mon-Fri | holdings snapshot (paper, and your Dhan account when the keys are set) |
| Sunday 10:00 | PostgreSQL backup with `pg_dump` into `data/backups/` (the newest 8 are kept) |

- Market jobs skip weekends and the NSE holidays in `data/nse_holidays.csv`. Add next year's dates from NSE's
  holiday circular every December (the 2026 list was copied from two broker sites; check it against NSE).
- Every run is saved and shown on **Settings & Status → Scheduled jobs**, with a **Run now** button. A failed
  job is also written to the error log (and told on Telegram). Jobs that need Dhan say *skipped* without keys.
- The backup finds `pg_dump` on PATH or in `C:\Program Files\PostgreSQL\<version>\bin`; otherwise set
  `PG_DUMP_PATH` in `.env`. The password is passed to pg_dump privately (never on the command line).
  `data/backups/` is in `.gitignore`: backups hold all your data, keep them off GitHub. Restore one with
  `pg_restore --clean --dbname=marketlens data/backups/<file>.dump`.

---

## Frontend (web app, Next.js)

Every page of MarketLens is in `frontend/` (Next.js, React and Tailwind CSS): Home, Settings & Status and the 12
modules. `Ctrl + K` opens a search box that jumps to any page or tab.

**How the pieces talk:** your browser opens http://localhost:3000 (the web app). When a page needs data
it asks `/api/...`; the web app forwards that to the Python backend API on http://127.0.0.1:8000, which
reads the database and answers in JSON. The browser never talks to Python directly, and never sees a key.

### 1. Install Node.js (once)

Download the **LTS** version from https://nodejs.org (Windows: the `.msi` installer, keep the defaults).
On Ubuntu:

```bash
curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
sudo apt install -y nodejs
```

Check it in a new terminal: `node --version` must show **v20.9 or newer** (Next.js 16 needs it), and
`npm --version` must answer.

### 2. Install the web app's packages (once, and after `git pull` changes `package.json`)

```bash
cd frontend
npm install
```

This fills `frontend/node_modules/` (large, never uploaded). To point the app at another backend address,
copy `frontend/.env.local.example` to `frontend/.env.local` and change `BACKEND_URL`.

### 3. Every day

Start the two terminals of step 8. The top bar shows **PAPER** (blue) or **LIVE** (red) and **DEMO DATA** from
`/api/health`; it shows **API NOT RUNNING** when terminal 1 is not running.

| Command (in `frontend/`) | What it does |
| --- | --- |
| `npm run dev` | the web app for development, http://localhost:3000 |
| `npm run lint` | checks the code for mistakes (ESLint) |
| `npm test` | quick checks of small functions in `lib/` and `explore/` (no browser) |
| `npm run build`, then `npm run start` | a production build (checks every page can be built) and running it, faster than `dev` |
| `npm run test:e2e` | opens every page in a test browser (see *Running tests*) |
| `npm run screenshots` | saves a picture of every page in `frontend/tests/screenshots/` (see *Running tests*) |

### 4. The UI kit (the building blocks of every page)

Every page uses the same pieces from `frontend/components/`, so they look and behave the same. Open
**http://localhost:3000/ui-kit** (with `npm run dev`) to see each one working, in light and dark.

| Piece | What it is |
| --- | --- |
| `PageHeader`, `HelpNote` | the page's title and number, and "What this page does / How to read it" |
| `MetricGrid`, `MetricCard` | number cards: a label, a value and a change in green / red |
| `DataTable` | sorting, pages, numbers in Rs and % (Indian grouping), CSV download, optional row buttons |
| `PriceChart`, `EquityChart`, `PayoffChart`, `PlotlyChart` | candles; account value and drawdown; option payoff; any chart the Python code made |
| `WhenVisible` | draws a chart only when you scroll near it, so pages open fast (the chart pieces above use it) |
| `BacktestResults` | a whole backtest: cards, equity and drawdown, heatmaps, by weekday, the trade list |
| `Tabs` | the open tab is kept in the address (`?tab=chain`), so reloads and shared links open it |
| `FormField`, `NumberInput`, `SelectField`, `SwitchField`, `DateRangeField`, `TickerSearch`, `CostFields` | form inputs, each with its label and unit |
| `ProgressBar` | a plain bar, or `jobId=...` to follow a background job every second (with Cancel) |
| `DownloadButton` | saves a CSV / Excel file made by an API endpoint |
| `DangerButton` | for things that send real orders, stop strategies or cannot be undone: always asks you to confirm |
| `DemoBanner`, `HistoricalNote`, `Loading`, `EmptyState`, `ErrorBox` | the DEMO warning, the fixed learning note, waiting, nothing to show yet, and problems |

| `frontend/lib/` | What it is |
| --- | --- |
| `modules.js` | the list behind the menu, the Home cards and the search box |
| `queries.js` | `useApi` (read), `useApiMutation` (send), `useJob` (follow a background job) |
| `api.js` | `apiGet` / `apiPost` with readable error messages |
| `format.js` | Rs, %, numbers and dates in the Indian style |
| `useUrlChoices.js`, `useStoredState.js` | choices kept in the address; choices kept in this browser |

The theme is **"Trading terminal"**: black (dark, the default) or warm white (light), square corners and orange
accents. The browser-tab icon is `frontend/app/icon.svg`.
Colours come from `frontend/app/globals.css` (names such as `profit`, `loss`, `paper`, `warning`); use those names
instead of new colours, so light and dark both work. `npm run check-contrast` checks that they are readable.

Design rules every page follows:

- Dates look like 16-Nov-2026, times are IST, amounts are grouped the Indian way (Rs 5,00,000). Texts made in Python use
  `indian()` from `marketlens/fmt.py`.
- A profit or loss has a sign or an arrow, never only a colour.
- On a phone (375 px) the page never scrolls sideways (only a table inside its card) and buttons are at least 40 px
  tall; the rules are in `globals.css`.
- Everything works with Tab and Enter, the place you are at has a visible outline, Escape closes dialogs and Ctrl+K
  opens the search everywhere.

---

### 5. /explore: the 3D story

`/explore` (http://localhost:3000/explore, and what http://localhost:3000 opens) is a public, scroll-driven 3D tour of MarketLens: a glowing "connectome"
with one tentacle per module and 20 chapters you scroll (or step with the arrow keys) through. Some chapters have a
small widget: the strike inspector (module 2), the payoff builder (module 4), the momentum chart (module 8), the claim
check (module 9), the kill switch simulation (chapter 17) and a dashboard card at the end (chapter 20).

- It needs **no login and no keys**, and it **never calls the API**. Its words and README numbers are in
  `frontend/explore/content.js`; every number MarketLens works out (payoffs, Greeks, backtests, the claim check) is in
  `frontend/explore/data.json`, made by Python.
- It uses the **three** package (3D drawing with WebGL) **only on this page**: three.js is loaded with `import()` when
  /explore opens, so the dashboard pages never download it.
- Phones and weak computers get a lighter scene, "reduce motion" in the system settings is respected, and on a
  computer that cannot draw 3D every chapter and widget still works on a plain background.
- Search engines may only read /explore (`frontend/app/robots.js`); the dashboard stays private. Set `SITE_URL` in
  `frontend/.env.local` when the site is public, so shared links show the right address and picture.

Refresh its numbers after new prices or code changes (from the MarketLens folder, virtual environment on):

```bash
python scripts/build_explore_data.py
```

Its checks run with the others: `npm test` (the `explore/*.test.mjs` files) and `npm run test:e2e` (/explore on a
desktop and a phone: no errors, no sideways scroll, 40 px buttons, Tab, Escape and the arrow keys).

## Where the data comes from

| Data | Source | Key needed | Used by |
| --- | --- | --- | --- |
| Daily prices of Nifty 200 stocks, ETFs and indices | Yahoo Finance (yfinance), stored in `daily_prices` | No | Signals backtest and scanner (7), momentum ranking (8), ETF portfolio (9), Nifty 50 comparison (10) |
| 1-minute index candles and expired option minutes | Dhan, stored in `price_bars` / `intraday_option_prices` | Dhan | Options backtester (4), simulator (5) |
| Live quotes and option chains | Dhan (not stored) | Dhan | Pages 1, 2 and 6 |
| Security IDs | Dhan's public scrip master (`data/dhan/`) | No | Every Dhan request |
| Stock / ETF lists | `data/universe/*.csv` | No | Downloads, scanner, momentum, ETF page |

Without Dhan keys, the minute data and live quotes are **DEMO** (made up) and every page that shows
them says so. Page **3 → What is stored** lists what is in your database, and
**Settings & Status** shows which keys are missing.

---

## A typical workflow

1. **Download** option minutes for a period (page 3 or `download_options.py`).
2. **Build** a strategy in page 2 (payoff, Greeks) or start from a template in page 4.
3. **Backtest** it on page 4; study the equity curve, heatmaps and exit reasons.
4. **Replay** an interesting day in the Simulator (page 5) and practise trading it.
5. **Save** it to the Strategy Library and **forward-test** it on page 6 with virtual money.
6. Compare forward-test days with the backtest of the same days (page 6, History tab).
7. **Journal** your trades on page 10 (notes, tags, rating, screenshot) and read the stats by tag,
   weekday and strategy to see what works for you.
8. Check your **combined performance** against Nifty 50 on page 10, and reopen, copy or share any
   strategy from the Strategy Library (JSON export / import).
9. Only when you are ready: do the daily Dhan login (step 11), set `TRADING_MODE=live` and keep
   `AUTO_TRADE=false`, so every order passes the risk checks and waits for your Confirm (steps 12-13).

For ETF investing: sync the ETF prices (step 6), backtest on page **9**, check how sensitive the
result is in the **Parameter sweep** tab, compare any claimed return in **Check a claim**, and look
at the **Current signal** after each month end.

---

## Running tests

Tests check every calculation with small hand-made data, so they need no internet and no keys.
With the virtual environment turned on, run this from the MarketLens folder:

```bash
python -m pytest -rs
```

Today: **1352 passed, 28 skipped** (the skipped ones are option-pricing cases at the price
limit, where implied volatility cannot be measured). Add `-v` to see each test by name.

- Database tests use **`TEST_DATABASE_URL`**, a separate database that the tests empty and
  refill. They never touch `DATABASE_URL`. If it is empty or unreachable those tests are skipped.
- Every API route is tested with FastAPI's TestClient, also with no keys at all (`tests/test_no_keys.py`).
- `tests/test_web_pages.py` reads the web pages' code: every module page has its help note and every number box says
  its unit.
- Test files live in `tests/` and their names start with `test_`.

**The web app's checks** (in `frontend/`):

```bash
npm run lint                        # mistakes in the code (ESLint)
npm test                            # 102 checks of small functions: number formats, the login redirect, the search,
                                    # and /explore (chapter maths, payoff sums, texts, what the login check skips)
npm run build                       # every page can be built
npx playwright install chromium     # once: downloads the test browser (on Ubuntu add --with-deps)
npm run test:e2e                    # opens every page in that browser
```

`npm run test:e2e` (`frontend/tests/smoke.spec.js`) opens every page of the menu and each of its tabs, 1440 px wide
and 375 px wide (a phone). It fails when a page shows an error box or a "Coming soon" card, or when the browser
reports an error. It starts everything it needs by itself and stops it afterwards: the API in DEMO mode on port 8100
(`scripts/demo_api.py`: no keys, paper mode, made-up prices, `TEST_DATABASE_URL`) and a production build of the web app
on port 3100. Your own API and web app can keep running. Do not run it at the same time as pytest, because both use the
test database. When a test fails it runs once more with a recording (a *trace*) in `frontend/test-results/`; the
output shows the command that opens it.

It also runs `design.spec.js`: the keyboard works on every page, phone pages do not scroll sideways, buttons are big
enough, and no page asks the API for the same thing again and again. Both files also open the 3D story (/explore):
it loads without errors, no chapter scrolls sideways at 375 px, Tab reaches the top bar, Escape closes its dialogs, and
the right arrow goes to chapter 2.

**Pictures of every page** (e.g. for a report): `npm run screenshots` takes about 3 minutes and saves every page and tab,
dark and light, at desktop and phone width, in `frontend/tests/screenshots/` (not in Git), plus 7 chapters of /explore
(dark only). It **empties the test
database** and fills it with made-up sample data, so the prices and results in the pictures are not real. Do not run it at
the same time as pytest or `npm run test:e2e`.

**Save the results as CSV** (for reports or a research paper):

```bash
python scripts/test_report.py
```

It runs every test and writes into `reports/tests/` (date and time in each name, so earlier runs
are kept): `test_results_<when>.csv` (one row per test: file, test, what it checks, status,
seconds, message), `test_summary_<when>.csv` (totals per test file and an ALL row) and
`test_run_<when>.csv` (date, Python, operating system, git commit, totals).

---

## Folder layout

```
MarketLens/
├── marketlens/             # all the Python code
│   ├── config.py           # reads keys and settings from .env
│   ├── db.py, models.py    # PostgreSQL connection and all tables
│   ├── costs.py            # brokerage, STT, exchange, SEBI, stamp duty, GST, DP charge, slippage (shares, F&O, ETFs)
│   ├── export.py           # CSV / Excel downloads
│   ├── overview.py         # module 1: cards, movers, breadth, sector heatmap
│   ├── home.py, settings_info.py, auth.py   # what Home and Settings show; the login
│   ├── utils.py, logger.py # @retry / RateLimiter, logging
│   ├── fmt.py              # indian(): 5,00,000
│   ├── broker/             # data clients (Dhan or DEMO), instruments, base.py (Broker interface),
│   │                       # paper.py (PaperBroker), dhan_broker.py (live Dhan orders), factory.py
│   │                       # (paper unless TRADING_MODE=live), session.py (daily login, 08:45 reminder)
│   ├── ingest/             # downloads into PostgreSQL: prices, candles, option data;
│   │                       # clean.py (repairs 10x / 100x price errors in Yahoo data)
│   ├── options/            # pricing (Black-Scholes, IV, Greeks), expiries, chain, strategies, strike_select
│   ├── backtest/           # metrics, engine (Trade, BacktestResult), store, charts, report,
│   │                       # present.py (a result as JSON for the web app), options_bt.py (the options backtester and its rules)
│   ├── simulator/          # replay.py (replay clock and virtual trading)
│   ├── trading/            # forward.py (forward-test runner), orders.py (webhook signal -> paper order),
│   │                       # order_service.py (risk checks, kill switch, confirmations),
│   │                       # live_runner.py (deployed strategies), monitor.py (page 11 data)
│   ├── signals/            # indicators, rules.py (conditions), backtest.py (backtest, chart, scanner),
│   │                       # pine.py (Pine Script v6 export + validator)
│   ├── api/                # backend API (FastAPI): main.py (create_app, errors, /api/health), schemas.py
│   │                       # (answer shapes, df_to_records, fig_to_json), jobs.py (background jobs),
│   │                       # routes/ (one file per page: market, options, backtest, live, library, ...)
│   ├── webhook/            # payload.py (webhook format, checks, addresses, events), server.py (webhook router)
│   ├── alerts/             # telegram.py (send + save every message), price_alerts.py (price / indicator / OI alerts)
│   ├── momentum/           # ranking.py (scores, filters), portfolio.py (cash, lots, costs, tax, shared),
│   │                       # portfolio_bt.py (stock momentum backtest, module 8), etf_bt.py (ETF rotation, module 9)
│   ├── library.py          # module 10: strategy library, trades as round trips, journal, holdings, performance
│   └── scheduler/          # jobs.py (every scheduled job, NSE holidays, run records); python -m marketlens.scheduler
├── migrations/             # Alembic migrations 0001 .. 0016
├── frontend/               # the web app (Next.js, see Frontend above)
│   ├── app/                # one folder per page: market-overview/ ... telegram-panel/, settings/, login/, ui-kit/
│   ├── components/         # the UI kit (PageHeader, DataTable, ...); ui/ = small parts (button, card, ...)
│   ├── lib/                # modules.js (menu), api.js, queries.js (useApi, useJob), format.js, ...
│   ├── explore/            # the 3D story at /explore: scene/ (three.js), chapters/ (cards, widgets), hud/,
│   │                       # content.js (words), data.json (numbers from scripts/build_explore_data.py)
│   ├── tests/              # smoke.spec.js, design.spec.js (browser tests), screenshots.*.js
│   └── package.json        # packages and commands (npm run dev, lint, build, test:e2e)
├── scripts/                # init_db.py, sync_prices.py, update_universe.py, download_options.py,
│                           # test_report.py, demo_api.py (the API for the browser tests),
│                           # build_explore_data.py (frontend/explore/data.json)
├── tests/                  # automatic tests (python -m pytest)
├── data/universe/          # nifty50.csv, nifty200.csv, etfs.csv
├── data/                   # local downloads, forward-test minutes, journal screenshots (not uploaded)
├── logs/                   # log files (not uploaded)
├── requirements.txt        # packages, each with a comment
└── .env.example            # template for your private keys
```

---

## Upcoming features

The order may change; each item is built with the same rules (keys in `.env` only, paper by
default, DEMO data without keys, tests for every calculation).

### 7. Signals & Indicator Strategy Builder (remaining)
- Forward-testing rules built on this page (module 6 runs EMA-cross / RSI strategies today).
- A public HTTPS address for the webhook receiver (part of the server step).

### 8. Momentum Engine Backtest
- ✅ Done: the ranking engine (`marketlens/momentum/ranking.py`). Scores over 63 / 126 / 252
  days (skipping the last 21) by plain return, volatility-adjusted return or Sharpe; filters for
  price above its 200-day average, minimum traded value (Rs crore), biggest one-day move; buys
  only when Nifty 50 is above its 200-day average, else holds LIQUIDBEES or cash. Uses only the
  prices up to the chosen date (tested). Needs Nifty 50 prices: sync `^NSEI` once.
- ✅ Done: the portfolio backtest (`portfolio_bt.py`) and the web page with ranks and rebalance history.
- Next: paper-trade the current picks each month (like the forward test), and a parameter sweep.

### 9. ETF Momentum Portfolio (remaining)
- Turning the current signal into paper rebalancing orders (and a monthly reminder).

### 10. Personal Analytics & Strategy Library (remaining)
- Live fills in the journal: live orders are saved today (mode `live`), but their fills are not yet
  read back from Dhan's trade book.

### 11. Live Algo Trading & Bot Monitor
- ✅ Done: the **Dhan live broker** (same `Broker` interface as the paper broker, chosen by
  `get_broker()` only when `TRADING_MODE=live`), the daily login check and the 08:45 reminder.
- ✅ Done: the **order service** with risk checks before every order, the kill switch and
  Telegram Confirm / Reject for live orders (setup step 13).
- ✅ Done: the **live runner** and the **Bot Monitor page** (setup step 14).
- Webhook "auto" orders (module 7) running through the order service.
- Fills read back from Dhan's trade book, so live P&L per strategy uses real fill prices (today the runner
  counts its own strategies at the live price when the order was sent; manual live trades are not split
  per strategy).
- Dhan only accepts orders from a whitelisted static IP, so live trading will run on the server.

### 12. Telegram Bot Control Panel
- ✅ Done: every message is sent through `marketlens/alerts/telegram.py` and saved in `notifications` with
  its status (**sent**, **failed** with the reason, or **skipped** when the Telegram keys are not set), its
  source and its event. Sources: the order service (signal waiting, order placed / filled / rejected /
  cancelled, **SL hit**, kill switch), webhook alerts, forward-test paper orders, the live runner (strategy
  stopped / paused), every ERROR in the error log (the same error at most once in 30 minutes) and the
  08:45 login reminder.
- ✅ Done: price alerts (`marketlens/alerts/price_alerts.py`): price above / below, % change today, an
  indicator rule (the same rules as the Signals builder, on daily candles), and OI or PCR of the nearest
  NIFTY / BANKNIFTY / FINNIFTY / SENSEX expiry (needs Dhan; never triggered on DEMO data). A triggered alert
  is told on Telegram and switched off.

  ```bash
  python -c "from marketlens.alerts.price_alerts import add_alert; print(add_alert('NIFTY', 'ABOVE', 25500))"
  python -m marketlens.alerts.price_alerts list
  python -m marketlens.alerts.price_alerts check            # once
  python -m marketlens.alerts.price_alerts watch --every 60 # in market hours, with a heartbeat
  python -m marketlens.alerts.price_alerts delete 3
  ```
- ✅ Done: the bot (`python -m marketlens.alerts.bot`, step 16) and page 12 (bot status, test message, which
  messages are on, price alerts with Check now, message history).
- ✅ Done: the scheduler checks the price alerts every minute in market hours (setup step 17).
- Next: starting the bot with the scheduler (today: `python -m marketlens.alerts.bot` in its own terminal).

### Platform
- **Server deployment** (Ubuntu 24.04 ARM64, static IP for Dhan orders) with the app and background
  processes running all day.
- Index futures in the backtester; changing lot sizes over history.

### Known limits today
- Forward tests and the simulator need the strategy to be running before the entry time
  (the minutes before the start are not recorded).
- The paper broker's "money used" is simple (quantity × average price); real option-selling
  margin is much higher.
- One lot size is used for a whole backtest (today's lot size unless you set one).
- The ETF backtest applies today's capital gains tax rules to every year (the rules changed in
  2018, 2023 and 2024); surcharge and the 8-year limit on carried-forward losses are not modelled.
- LIQUIDBEES earns a fixed yearly yield you set (5% by default) in the ETF backtest, because Yahoo's
  prices miss part of its daily interest; the real yield moved between about 3% and 6% a year.
- The DP charge (Rs 12.5 + GST per scrip sold from demat) is Dhan's published rate when this was
  written; check it on Dhan's pricing page. It also applies to paper delivery sells.
- Holdings snapshots (page 10) are saved by the scheduler at 16:00 on weekdays and when the page is opened;
  a day when neither ran has no point on the value chart. Day P&L is left blank when yesterday's close is not known.
- The order service refuses orders on weekends and on the NSE holidays in `data/nse_holidays.csv`; after the
  last date in that file only weekends are known, so add next year's list each December. Paper P&L for the loss limits uses the last saved prices of each position.
- If one leg of a multi-leg order is rejected after another was sent, you get a warning; the sent leg
  is not undone automatically.
- The daily Dhan login always needs you (2FA): MarketLens reminds you but never logs in by itself.

---

## Adding a new page

Example: a page "My Page" at http://localhost:3000/my-page.

1. **The calculation, in Python:** a file in `marketlens/`, with a test in `tests/`. Pages never calculate.
2. **The API route:** `marketlens/api/routes/my_page.py` with a `router`. It is found and added automatically:

   ```python
   """My Page, for the web app."""
   from fastapi import APIRouter

   router = APIRouter(prefix="/api/my-page", tags=["my-page"])


   # What the page shows.
   @router.get("/numbers")
   def numbers() -> dict:
       return {"rows": [{"symbol": "TCS", "close": 3450.5}]}
   ```

   Test it with the TestClient in `tests/test_my_page_api.py` (copy a short one, e.g. `tests/test_market_api.py`) and
   add its address to the list in `tests/test_no_keys.py`. Work slower than 2 seconds belongs in a background job
   (`start_job`, see step 15).
3. **The page:** `frontend/app/my-page/page.jsx` (the title) and `MyPage.jsx` (what you see). Copy the smallest one,
   `frontend/app/telegram-panel/`, and keep its shape:

   ```jsx
   "use client";
   // My Page: the closing prices. Data: GET /api/my-page/numbers.
   import { LineChart } from "lucide-react";

   import DataTable from "@/components/DataTable";
   import ErrorBox from "@/components/ErrorBox";
   import HistoricalNote from "@/components/HistoricalNote";
   import Loading from "@/components/Loading";
   import PageHeader from "@/components/PageHeader";
   import { useApi } from "@/lib/queries";

   const HELP = { what: "Shows the last closing price of each stock.", how: "One row per stock, prices in Rs." };
   const COLUMNS = [{ key: "symbol", label: "Symbol" }, { key: "close", label: "Close", kind: "rs" }];

   // The whole page.
   export default function MyPage() {
     const numbers = useApi("my-page/numbers");
     return (
       <div className="space-y-6">
         <PageHeader icon={LineChart} number={13} title="My Page" help={HELP} />
         {numbers.isError ? <ErrorBox error={numbers.error} onRetry={numbers.refresh} />
           : !numbers.data ? <Loading variant="table" />
             : <DataTable columns={COLUMNS} rows={numbers.data.rows} rowKey={(r) => r.symbol} />}
         <HistoricalNote />
       </div>
     );
   }
   ```
4. **The menu:** add it to a group in `frontend/lib/modules.js` (number, title, address, icon, description,
   `web: "ready"`) and to `MODULES` in `marketlens/home.py`. An icon is the name of a [Lucide](https://lucide.dev/icons)
   icon, also added to `frontend/components/ModuleIcon.jsx`. The tests that count 12 modules then need 13.
5. **Check it:** `python -m pytest`, then in `frontend/`: `npm run lint`, `npm run build` and `npm run test:e2e`, which opens the
   new page by itself because it is in the menu.
