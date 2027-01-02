"""Backtest vs reality, the risk dashboard and the trade calendar (module 10: tabs "Backtest vs reality", "Risk",
"Trade calendar").

1. Backtest vs reality: for every saved strategy that has run on paper (forward test) or live, its day-by-day
   results next to its last backtest. Days, not single trades, are compared, because a multi-leg option strategy
   makes several trades a day. The measures that do not depend on the lot size (winning days %, profit factor,
   average winning day / average losing day) decide the verdict: "On track", "Drifting" (with the reasons) or
   "Too early" (fewer than MIN_DAYS days).
2. Risk: the shares and ETFs of the Holdings tab (Dhan or paper) with how concentrated they are (top stock, top sector,
   effective number of holdings, limit warnings), and, from the daily closes stored in the database, each stock's
   beta and volatility, the portfolio's beta to Nifty 50 (NIFTYBEES), its volatility, the 1-day 95 % value at
   risk (historical) and its worst day. Option and futures positions are listed apart: they need option prices.
3. Trade calendar: your closed trades day by day (P&L after costs, number of trades), month totals, green and
   red days, streaks, best and worst day.

The pure functions take tables and return dicts / tables, so they are tested without a database; the load
functions take `url` (tests use TEST_DATABASE_URL). Historical analysis for learning, not a live trading
recommendation.
"""
import datetime as dt

import numpy as np
import pandas as pd

from marketlens.logger import get_logger

log = get_logger(__name__)

# ---------------------------------------------------------------- 1. backtest vs reality

MIN_DAYS = 10              # fewer real days than this: "Too early" (the same 10 days the live deploy asks for)
WIN_RATE_GAP = 15          # real winning days this many points below the backtest: drifting
PROFIT_FACTOR_SHARE = 0.7  # real profit factor below 70 % of the backtest's: drifting
REALITY = {"forward": "Forward test (paper)", "live": "Live"}


def day_stats(daily) -> dict | None:
    """daily: P&L per day in Rs (after costs), oldest first. None when there is no day.
    win_rate_pct = share of days that made money; profit_factor = money made on winning days / money lost on
    losing days (None when no day lost); win_loss_ratio = average winning day / average losing day;
    max_dd = the deepest fall of the running P&L from its high (0 or below), in Rs."""
    daily = pd.Series(daily, dtype=float).dropna()
    if daily.empty:
        return None
    wins, losses = daily[daily > 0], daily[daily < 0]
    running = daily.cumsum()
    peak = running.cummax().clip(lower=0)
    lost = float(-losses.sum())
    return {"days": int(len(daily)), "win_rate_pct": round(len(wins) / len(daily) * 100, 1),
            "avg_day": round(float(daily.mean()), 2), "total": round(float(daily.sum()), 2),
            "best_day": round(float(daily.max()), 2), "worst_day": round(float(daily.min()), 2),
            "max_dd": round(float((running - peak).min()), 2),
            "profit_factor": round(float(wins.sum()) / lost, 2) if lost > 0 else None,
            "win_loss_ratio": round(float(wins.mean()) / float(-losses.mean()), 2) if len(wins) and len(losses) else None}


def verdict(backtest: dict | None, real: dict | None) -> dict | None:
    """How the real days compare with the backtest: status on_track / drifting / too_early / no_backtest,
    a short label and the reasons. None when there are no real days."""
    if real is None:
        return None
    if backtest is None:
        return {"status": "no_backtest", "label": "No backtest to compare",
                "reasons": ["Run a backtest of this strategy (its page in the library) to compare."]}
    if real["days"] < MIN_DAYS:
        return {"status": "too_early", "label": f"Too early ({real['days']} of {MIN_DAYS} days)",
                "reasons": [f"Compare again after {MIN_DAYS} days; a few days say little."]}
    reasons = []
    gap = backtest["win_rate_pct"] - real["win_rate_pct"]
    if gap >= WIN_RATE_GAP:
        reasons.append(f"Winning days {real['win_rate_pct']:.0f} % against {backtest['win_rate_pct']:.0f} % "
                       f"in the backtest ({gap:.0f} points lower).")
    bt_pf, real_pf = backtest["profit_factor"], real["profit_factor"]
    if bt_pf is not None and bt_pf > 1 and real_pf is not None and real_pf < PROFIT_FACTOR_SHARE * bt_pf:
        reasons.append(f"Profit factor {real_pf:.2f} against {bt_pf:.2f} in the backtest.")
    if backtest["avg_day"] > 0 and real["avg_day"] < 0:
        reasons.append("Losing money on an average day where the backtest made money.")
    if reasons:
        return {"status": "drifting", "label": "Drifting from the backtest", "reasons": reasons}
    return {"status": "on_track", "label": "On track", "reasons": ["Close to the backtest so far."]}


def daily_from_trades(trades: pd.DataFrame, source: str) -> dict:
    """Closed trades of one source ("live", "forward") -> {strategy_id: P&L per day}."""
    closed = trades[(trades["source"] == source) & (trades["status"] == "closed") & trades["strategy_id"].notna()]
    if closed.empty:
        return {}
    grouped = closed.groupby([closed["strategy_id"].astype(int), "date"])["net_pnl"].sum().astype(float)
    return {int(sid): part.droplevel(0).sort_index() for sid, part in grouped.groupby(level=0)}


def reality_rows(strategies: list[dict], backtest: dict, forward: dict, live: dict) -> list[dict]:
    """strategies: [{id, name, type}]; backtest / forward / live: {strategy_id: P&L per day}.
    One row per strategy and real source (forward test, live) that has days."""
    rows = []
    for s in strategies:
        bt = day_stats(backtest.get(s["id"], []))
        for source, days in (("forward", forward), ("live", live)):
            real = day_stats(days.get(s["id"], []))
            if real is None:
                continue
            rows.append({"strategy_id": s["id"], "name": s["name"], "type": s["type"], "reality": source,
                         "reality_label": REALITY[source], "backtest": bt, "real": real, "verdict": verdict(bt, real)})
    return rows


def reality_summary(rows: list[dict], strategies: list[dict], backtest: dict) -> dict:
    """The numbers on the tiles: compared rows, on track, drifting, too early, and backtests still waiting."""
    status = [r["verdict"]["status"] for r in rows]
    compared = {r["strategy_id"] for r in rows}
    return {"compared": len(rows), "on_track": status.count("on_track"), "drifting": status.count("drifting"),
            "too_early": status.count("too_early") + status.count("no_backtest"),
            "waiting": sum(1 for s in strategies if s["id"] in backtest and s["id"] not in compared)}


# The saved strategies as [{id, name, type}].
def load_strategies(url: str | None = None) -> list[dict]:
    from sqlalchemy import select

    from marketlens.db import get_session
    from marketlens.library import KINDS
    from marketlens.models import Strategy
    with get_session(url) as session:
        return [{"id": s.id, "name": s.name, "type": KINDS.get(s.kind, s.kind)}
                for s in session.scalars(select(Strategy).order_by(Strategy.name, Strategy.id))]


# The last finished backtest of each strategy that saved its trades -> {strategy_id: P&L per exit day}.
def load_backtest_daily(url: str | None = None) -> dict:
    from sqlalchemy import select

    from marketlens.broker.candles import IST
    from marketlens.db import get_session
    from marketlens.models import BacktestRun, BacktestTrade
    with get_session(url) as session:
        last = {}
        for run in session.scalars(select(BacktestRun).where(BacktestRun.strategy_id.is_not(None),
                                                             BacktestRun.status == "done")
                                   .order_by(BacktestRun.started_at, BacktestRun.id)):
            last[run.strategy_id] = run.id                  # oldest first, so the last one wins
        if not last:
            return {}
        rows = session.execute(select(BacktestTrade.run_id, BacktestTrade.entry_time, BacktestTrade.exit_time,
                                      BacktestTrade.pnl)
                               .where(BacktestTrade.run_id.in_(list(last.values())),
                                      BacktestTrade.pnl.is_not(None))).all()
    by_run = {run_id: sid for sid, run_id in last.items()}
    out = {}
    if rows:
        table = pd.DataFrame(rows, columns=["run_id", "entry", "exit", "pnl"])
        when = pd.to_datetime(table["exit"].fillna(table["entry"]), utc=True).dt.tz_convert(IST)
        table["date"] = when.dt.date
        table["pnl"] = table["pnl"].astype(float)
        for run_id, part in table.groupby("run_id"):
            out[by_run[run_id]] = part.groupby("date")["pnl"].sum().sort_index()
    return out


# Forward-test days (the P&L the forward test saved for each market day) -> {strategy_id: P&L per day}.
def load_forward_daily(url: str | None = None) -> dict:
    from sqlalchemy import select

    from marketlens.db import get_session
    from marketlens.models import ForwardTestRun
    with get_session(url) as session:
        rows = session.execute(select(ForwardTestRun.strategy_id, ForwardTestRun.trade_date, ForwardTestRun.pnl)
                               .where(ForwardTestRun.trade_date.is_not(None), ForwardTestRun.pnl.is_not(None))).all()
    if not rows:
        return {}
    table = pd.DataFrame(rows, columns=["sid", "date", "pnl"])
    table["pnl"] = table["pnl"].astype(float)
    return {int(sid): part.groupby("date")["pnl"].sum().sort_index() for sid, part in table.groupby("sid")}


# The whole tab: rows, tiles and the rules used.
def backtest_vs_reality(url: str | None = None) -> dict:
    from marketlens.library import all_trades
    strategies = load_strategies(url)
    backtest = load_backtest_daily(url)
    forward = load_forward_daily(url)
    live = daily_from_trades(all_trades(url), "live")
    rows = reality_rows(strategies, backtest, forward, live)
    return {"rows": rows, "summary": reality_summary(rows, strategies, backtest),
            "rules": {"min_days": MIN_DAYS, "win_rate_gap": WIN_RATE_GAP, "profit_factor_share": PROFIT_FACTOR_SHARE}}


# ---------------------------------------------------------------- 2. risk

RISK_DAYS = 250            # about one year of trading days for beta, volatility and value at risk
MIN_RETURNS = 60           # a stock needs at least this many daily returns to be measured
BENCHMARK = "NIFTYBEES"    # Nifty 50 (the same benchmark as the Performance tab)
DERIVATIVES = ("Index options", "Stock options", "Index futures", "Stock futures")
DEFAULT_LIMITS = {"max_stock_pct": 20.0, "max_sector_pct": 35.0}


def split_holdings(view: pd.DataFrame) -> tuple[pd.DataFrame, pd.DataFrame]:
    """Holdings view (library.holdings_view) -> (shares and ETFs, option and futures positions)."""
    if view.empty:
        return view, view
    derivative = view["sector"].isin(DERIVATIVES)
    return view[~derivative].copy(), view[derivative].copy()


def price_symbol(symbol: str) -> str:
    """The stored-price symbol of a holding: RELIANCE-EQ and RELIANCE.NS -> RELIANCE."""
    text = str(symbol or "").strip().upper()
    for ending in ("-EQ", "-BE", ".NS", ".BO"):
        if text.endswith(ending):
            text = text[: -len(ending)]
    return text


def concentration(view: pd.DataFrame, limits: dict) -> dict:
    """Shares of the current value: the biggest holding and sector, the effective number of holdings
    (1 / sum of squared weights: 10 equal holdings = 10, one big one = close to 1) and the limit warnings."""
    total = float(view["current_value"].sum()) if len(view) else 0.0
    if total <= 0:
        return {"value": 0.0, "count": 0, "top_stock": None, "top_sector": None, "effective_holdings": None,
                "warnings": [], "stocks": [], "sectors": []}
    stocks = (view.groupby("symbol")["current_value"].sum() / total * 100).sort_values(ascending=False)
    sectors = (view.groupby("sector")["current_value"].sum() / total * 100).sort_values(ascending=False)
    warnings = [f"{s} is {p:.1f} % of the portfolio (your limit: {limits['max_stock_pct']:g} %)."
                for s, p in stocks.items() if p > limits["max_stock_pct"]]
    warnings += [f"{s} is {p:.1f} % of the portfolio (your sector limit: {limits['max_sector_pct']:g} %)."
                 for s, p in sectors.items() if p > limits["max_sector_pct"]]
    return {"value": round(total, 2), "count": int(len(stocks)),
            "top_stock": {"name": stocks.index[0], "pct": round(float(stocks.iloc[0]), 2)},
            "top_sector": {"name": sectors.index[0], "pct": round(float(sectors.iloc[0]), 2)},
            "effective_holdings": round(1 / float(((stocks / 100) ** 2).sum()), 1), "warnings": warnings,
            "stocks": [{"symbol": s, "pct": round(float(p), 2), "over": bool(p > limits["max_stock_pct"])}
                       for s, p in stocks.items()],
            "sectors": [{"sector": s, "pct": round(float(p), 2), "over": bool(p > limits["max_sector_pct"])}
                        for s, p in sectors.items()]}


def _beta(returns: pd.Series, market: pd.Series) -> float | None:
    both = pd.concat([returns, market], axis=1).dropna()
    if len(both) < MIN_RETURNS or both.iloc[:, 1].var() == 0:
        return None
    return round(float(both.iloc[:, 0].cov(both.iloc[:, 1]) / both.iloc[:, 1].var()), 2)


def market_risk(stocks: pd.DataFrame, closes: pd.DataFrame, benchmark: str = BENCHMARK) -> dict:
    """stocks: shares and ETFs with symbol, qty, ltp, current_value; closes: daily closes by stored symbol (the
    benchmark column included). Weights = signed value (qty x latest price) / total value. Each stock's beta and
    yearly volatility; the portfolio's daily returns (today's weights over the past RISK_DAYS days), its beta,
    volatility, 1-day 95 % value at risk (the 5th-worst-percent day) and its worst day, in % and Rs."""
    closes = closes.sort_index().tail(RISK_DAYS + 1)
    returns = closes.pct_change(fill_method=None).iloc[1:]
    market = returns[benchmark] if benchmark in returns else None
    gross = float(stocks["current_value"].sum()) if len(stocks) else 0.0
    table, weights = [], {}
    for row in stocks.itertuples():
        key = price_symbol(row.symbol)
        signed = float(row.qty) * float(row.ltp)
        weight = signed / gross if gross else 0.0
        series = returns[key].dropna() if key in returns else pd.Series(dtype=float)
        measured = len(series) >= MIN_RETURNS
        if measured:
            weights[key] = weights.get(key, 0.0) + weight
        table.append({"symbol": row.symbol, "weight_pct": round(weight * 100, 2), "days": int(len(series)),
                      "beta": _beta(series, market) if measured and market is not None else None,
                      "volatility_pct": round(float(series.std() * np.sqrt(252) * 100), 2) if measured else None,
                      "measured": measured})
    covered = sum(abs(w) for w in weights.values())
    out = {"holdings": table, "coverage_pct": round(covered * 100, 1), "missing": [t["symbol"] for t in table if not t["measured"]],
           "days": 0, "beta": None, "volatility_pct": None, "var95_pct": None, "var95_rs": None,
           "worst_day_pct": None, "worst_day_rs": None, "worst_day": None, "has_benchmark": market is not None}
    if not weights:
        return out
    scale = {k: w / covered for k, w in weights.items()}               # the measured part, scaled to 100 %
    part = returns[list(scale)].dropna()
    if len(part) < MIN_RETURNS:
        return out
    portfolio = (part * pd.Series(scale)).sum(axis=1)
    value = gross * covered                                            # Rs behind the measured part
    var_pct = float(-np.percentile(portfolio, 5) * 100)
    worst = portfolio.idxmin()
    out.update({"days": int(len(portfolio)), "beta": _beta(portfolio, market) if market is not None else None,
                "volatility_pct": round(float(portfolio.std() * np.sqrt(252) * 100), 2),
                "var95_pct": round(var_pct, 2), "var95_rs": round(var_pct / 100 * value, 2),
                "worst_day_pct": round(float(portfolio.min() * 100), 2),
                "worst_day_rs": round(float(portfolio.min()) * value, 2),
                "worst_day": pd.Timestamp(worst).date().isoformat()})
    return out


# Stored daily closes of the holdings and the benchmark over the last ~year and a half (Yahoo errors repaired).
def load_closes(symbols: list[str], end: dt.date | None = None, url: str | None = None) -> pd.DataFrame:
    from marketlens.ingest.clean import repair_scale_errors
    from marketlens.ingest.prices import load_prices
    end = end or dt.date.today()
    wanted = sorted({price_symbol(s) for s in symbols} | {BENCHMARK})
    try:
        closes = load_prices(wanted, end - dt.timedelta(days=550), end, url=url)
    except Exception as err:
        log.info("No stored prices for the risk tab: %s", err)
        return pd.DataFrame()
    if closes.empty:
        return closes
    closes, _, _ = repair_scale_errors(closes)
    return closes


def risk_report(view: pd.DataFrame, limits: dict | None = None, closes: pd.DataFrame | None = None,
                url: str | None = None) -> dict:
    """The whole Risk tab from a holdings view: concentration and market risk of the shares and ETFs, and the
    option / futures positions listed apart (a sold option leg is not a 'holding' whose share means much)."""
    limits = {**DEFAULT_LIMITS, **(limits or {})}
    stocks, derivatives = split_holdings(view)
    if closes is None:
        closes = load_closes(list(stocks["symbol"]), url=url) if len(stocks) else pd.DataFrame()
    market = market_risk(stocks, closes) if len(stocks) else market_risk(stocks, pd.DataFrame())
    prices_to = closes.index.max().date().isoformat() if len(closes) else None
    return {"limits": limits, "concentration": concentration(stocks, limits), "market": market,
            "prices_to": prices_to, "derivatives": [
                {"symbol": r.symbol, "qty": float(r.qty), "value": float(r.current_value), "sector": r.sector}
                for r in derivatives.itertuples()]}


# ---------------------------------------------------------------- 3. trade calendar

def _streak(signs: list[int], want: int) -> int:
    """The longest run of `want` (1 = green day, -1 = red day) in a list of day signs."""
    best = run = 0
    for s in signs:
        run = run + 1 if s == want else 0
        best = max(best, run)
    return best


def trade_calendar(trades: pd.DataFrame) -> dict:
    """Closed trades (all_trades layout) -> a calendar: one entry per day with trades (P&L after costs, trades,
    winners, losers), the months that have trades (newest first, with their totals), and the tiles: green and red
    days, day win rate, best and worst day, the longest green and red streaks (days with trades, in a row) and the
    average number of trades on a trading day. A day is counted on the day its trades closed."""
    closed = trades[trades["status"] == "closed"] if len(trades) else trades
    if closed.empty:
        return {"days": [], "months": [], "summary": None}
    table = closed.assign(pnl=closed["net_pnl"].astype(float))
    daily = table.groupby("date").agg(pnl=("pnl", "sum"), trades=("pnl", "size"),
                                      wins=("pnl", lambda p: int((p > 0).sum())),
                                      losses=("pnl", lambda p: int((p < 0).sum()))).sort_index()
    days = [{"date": d.isoformat(), "pnl": round(float(r.pnl), 2), "trades": int(r.trades), "wins": int(r.wins),
             "losses": int(r.losses)} for d, r in daily.iterrows()]
    months = {}
    for day in days:
        key = day["date"][:7]
        m = months.setdefault(key, {"month": key, "pnl": 0.0, "trades": 0, "green": 0, "red": 0, "days": 0})
        m["pnl"] += day["pnl"]
        m["trades"] += day["trades"]
        m["days"] += 1
        m["green"] += day["pnl"] > 0
        m["red"] += day["pnl"] < 0
    for m in months.values():
        m["pnl"] = round(m["pnl"], 2)
    signs = [1 if p > 0 else -1 if p < 0 else 0 for p in daily["pnl"]]
    best, worst = daily["pnl"].idxmax(), daily["pnl"].idxmin()
    green, red = signs.count(1), signs.count(-1)
    summary = {"trading_days": len(days), "green_days": green, "red_days": red,
               "day_win_rate_pct": round(green / len(days) * 100, 1), "total": round(float(daily["pnl"].sum()), 2),
               "best_day": {"date": best.isoformat(), "pnl": round(float(daily.loc[best, "pnl"]), 2)},
               "worst_day": {"date": worst.isoformat(), "pnl": round(float(daily.loc[worst, "pnl"]), 2)},
               "green_streak": _streak(signs, 1), "red_streak": _streak(signs, -1),
               "trades_per_day": round(float(daily["trades"].mean()), 1),
               "biggest_move": round(float(daily["pnl"].abs().max()), 2)}
    return {"days": days, "months": sorted(months.values(), key=lambda m: m["month"], reverse=True), "summary": summary}
