"""Tests for marketlens/analytics.py (module 10: Backtest vs reality and Risk).

The calculations are checked with small hand-made numbers; the load functions use TEST_DATABASE_URL (skipped without
it) and never the real database.
"""
import datetime as dt

import numpy as np
import pandas as pd
import pytest

from marketlens import analytics as an
from marketlens import library as lib
from marketlens.broker.candles import IST
from marketlens.models import BacktestRun, BacktestTrade, DailyPrice, ForwardTestRun, Instrument, Order
from tests.test_library import options_strategy

DAY0 = dt.date(2026, 10, 1)


# n market days from DAY0 (weekdays only).
def days(n: int) -> list[dt.date]:
    return [d.date() for d in pd.bdate_range(DAY0, periods=n)]


# ---------------------------------------------------------------- day stats and verdict

def test_day_stats_by_hand():
    # running P&L 100, 50, 250, 150: the high is 250, the deepest fall 100
    s = an.day_stats([100, -50, 200, -100])
    assert s["days"] == 4 and s["win_rate_pct"] == 50 and s["total"] == 150 and s["avg_day"] == 37.5
    assert s["profit_factor"] == 2 and s["win_loss_ratio"] == 2                 # 300 / 150 and 150 / 75
    assert s["best_day"] == 200 and s["worst_day"] == -100 and s["max_dd"] == -100


def test_day_stats_edges():
    assert an.day_stats([]) is None
    only_wins = an.day_stats([10, 20])
    assert only_wins["profit_factor"] is None and only_wins["win_loss_ratio"] is None and only_wins["max_dd"] == 0
    # a first losing day counts from zero, not from the first day's value
    assert an.day_stats([-30, 10])["max_dd"] == -30


BACKTEST = an.day_stats([100, 100, 100, -50] * 5)          # 75 % winning days, profit factor 6


def test_verdict_rules():
    assert an.verdict(BACKTEST, None) is None
    assert an.verdict(None, an.day_stats([10] * 12))["status"] == "no_backtest"
    early = an.verdict(BACKTEST, an.day_stats([-10] * 3))
    assert early["status"] == "too_early" and early["label"] == "Too early (3 of 10 days)"
    assert an.verdict(BACKTEST, an.day_stats([90, 110, 100, -60] * 3))["status"] == "on_track"
    # 50 % winning days (25 points lower), profit factor 1 (below 0.7 x 6) and an average day below zero
    drift = an.verdict(BACKTEST, an.day_stats([50, -50, 40, -60] * 3))
    assert drift["status"] == "drifting" and len(drift["reasons"]) == 3
    assert "25 points lower" in drift["reasons"][0]


def test_daily_from_trades_and_rows():
    trades = pd.DataFrame([
        {"source": "live", "status": "closed", "strategy_id": 1, "date": DAY0, "net_pnl": 100.0},
        {"source": "live", "status": "closed", "strategy_id": 1, "date": DAY0, "net_pnl": -30.0},
        {"source": "live", "status": "open", "strategy_id": 1, "date": DAY0, "net_pnl": None},
        {"source": "paper", "status": "closed", "strategy_id": 1, "date": DAY0, "net_pnl": 999.0},
        {"source": "live", "status": "closed", "strategy_id": None, "date": DAY0, "net_pnl": 5.0}])
    live = an.daily_from_trades(trades, "live")
    assert list(live) == [1] and live[1].tolist() == [70.0]                     # two trades, one day
    assert an.daily_from_trades(trades, "forward") == {}
    strategies = [{"id": 1, "name": "A", "type": "Options"}, {"id": 2, "name": "B", "type": "ETF"},
                  {"id": 3, "name": "C", "type": "ETF"}]
    backtest = {1: pd.Series([10.0] * 20), 3: pd.Series([5.0] * 20)}
    rows = an.reality_rows(strategies, backtest, {1: pd.Series([10.0] * 12)}, live)
    assert [(r["name"], r["reality"]) for r in rows] == [("A", "forward"), ("A", "live")]
    assert rows[0]["verdict"]["status"] == "on_track" and rows[1]["verdict"]["status"] == "too_early"
    summary = an.reality_summary(rows, strategies, backtest)
    assert summary == {"compared": 2, "on_track": 1, "drifting": 0, "too_early": 1, "waiting": 1}


# ---------------------------------------------------------------- risk: concentration

# Holdings in holdings_view() layout (only the columns the risk tab reads).
def view(rows) -> pd.DataFrame:
    return pd.DataFrame([{"symbol": s, "sector": sec, "qty": q, "ltp": p, "current_value": abs(q) * p}
                         for s, sec, q, p in rows])


def test_concentration_by_hand():
    v = view([("TCS", "IT", 10, 500), ("INFY", "IT", 10, 300), ("HDFCBANK", "Banks", 10, 200)])  # 50 / 30 / 20 %
    c = an.concentration(v, an.DEFAULT_LIMITS)
    assert c["value"] == 10_000 and c["count"] == 3
    assert c["top_stock"] == {"name": "TCS", "pct": 50} and c["top_sector"] == {"name": "IT", "pct": 80}
    assert c["effective_holdings"] == round(1 / (0.25 + 0.09 + 0.04), 1)      # 2.6
    assert len(c["warnings"]) == 3                       # TCS, INFY over 20 %; IT over 35 %
    assert c["stocks"][2] == {"symbol": "HDFCBANK", "pct": 20, "over": False}
    loose = an.concentration(v, {"max_stock_pct": 60, "max_sector_pct": 90})
    assert loose["warnings"] == []
    assert an.concentration(v.iloc[:0], an.DEFAULT_LIMITS)["top_stock"] is None


def test_split_and_price_symbol():
    v = view([("TCS", "IT", 1, 10), ("NIFTY 25000 CE", "Index options", -65, 100)])
    stocks, derivatives = an.split_holdings(v)
    assert list(stocks["symbol"]) == ["TCS"] and list(derivatives["symbol"]) == ["NIFTY 25000 CE"]
    assert an.price_symbol("reliance-eq") == "RELIANCE" and an.price_symbol("TCS.NS") == "TCS"


# ---------------------------------------------------------------- risk: beta, volatility, value at risk

# Closes made from daily returns: the benchmark moves randomly, A moves twice as much, B the opposite way.
def closes(n=120) -> pd.DataFrame:
    rng = np.random.default_rng(7)
    market = rng.normal(0, 0.01, n)
    index = pd.to_datetime(days(n + 1))
    grow = lambda r: 100 * np.cumprod(np.r_[1, 1 + r])
    return pd.DataFrame({"NIFTYBEES": grow(market), "TCS": grow(2 * market), "INFY": grow(-market)}, index=index)


def test_market_risk_by_hand():
    data = closes()
    out = an.market_risk(view([("TCS", "IT", 10, 100)]), data)
    returns = data["TCS"].pct_change().dropna()
    assert out["beta"] == 2 and out["holdings"][0]["beta"] == 2 and out["coverage_pct"] == 100
    assert out["days"] == 120 and out["var95_pct"] == round(-np.percentile(returns, 5) * 100, 2)
    assert out["var95_rs"] == pytest.approx(out["var95_pct"] / 100 * 1000, abs=0.1)
    assert out["volatility_pct"] == round(returns.std() * np.sqrt(252) * 100, 2)
    assert out["worst_day_pct"] == round(returns.min() * 100, 2) and out["worst_day"] == returns.idxmin().date().isoformat()
    # half in a stock that moves twice the market, half in one that moves against it: beta 0.5
    both = an.market_risk(view([("TCS", "IT", 10, 100), ("INFY", "IT", 10, 100)]), data)
    assert both["beta"] == 0.5


def test_market_risk_short_and_missing_prices():
    data = closes()
    short = an.market_risk(view([("TCS", "IT", -10, 100)]), data)              # sold short: beta -2
    assert short["beta"] == -2 and short["holdings"][0]["weight_pct"] == -100
    missing = an.market_risk(view([("TCS", "IT", 10, 100), ("NEWCO", "Other", 10, 100)]), data)
    assert missing["coverage_pct"] == 50 and missing["missing"] == ["NEWCO"] and missing["beta"] == 2
    assert missing["var95_rs"] == pytest.approx(missing["var95_pct"] / 100 * 1000, abs=0.1)   # only the measured Rs 1,000
    few = an.market_risk(view([("TCS", "IT", 10, 100)]), closes(30))            # 30 days: too few
    assert few["beta"] is None and few["missing"] == ["TCS"]
    no_bench = an.market_risk(view([("TCS", "IT", 10, 100)]), data.drop(columns="NIFTYBEES"))
    assert no_bench["beta"] is None and no_bench["var95_pct"] is not None and not no_bench["has_benchmark"]


def test_risk_report_keeps_derivatives_apart():
    v = view([("TCS", "IT", 10, 100), ("NIFTY 25000 CE", "Index options", -65, 100)])
    out = an.risk_report(v, {"max_stock_pct": 90}, closes=closes())
    assert out["limits"] == {"max_stock_pct": 90, "max_sector_pct": 35.0}
    assert out["market"]["beta"] == 2 and out["derivatives"][0]["symbol"] == "NIFTY 25000 CE"
    assert out["concentration"]["count"] == 1 and out["prices_to"] == closes().index.max().date().isoformat()
    empty = an.risk_report(v.iloc[:0], closes=pd.DataFrame())
    assert empty["market"]["beta"] is None and empty["prices_to"] is None and empty["derivatives"] == []


# ---------------------------------------------------------------- database

def test_backtest_vs_reality_from_the_database(db_url, db_session):
    sid = options_strategy(db_url)
    old = BacktestRun(strategy_id=sid, period_start=DAY0, period_end=DAY0, status="done",
                      started_at=dt.datetime(2026, 9, 1, tzinfo=IST))
    last = BacktestRun(strategy_id=sid, period_start=DAY0, period_end=DAY0, status="done",
                       started_at=dt.datetime(2026, 9, 2, tzinfo=IST))
    db_session.add_all([old, last])
    db_session.flush()
    for n, day in enumerate(days(20)):                          # two legs a day: +60 and +40, or +60 and -110
        at = dt.datetime.combine(day, dt.time(9, 20), IST)
        for leg, pnl in ((1, 60), (2, 40 if n % 4 else -110)):
            db_session.add(BacktestTrade(run_id=last.id, leg_no=leg, symbol="NIFTY CE", side="SELL", qty=65,
                                         entry_time=at, entry_price=100, exit_time=at + dt.timedelta(hours=6),
                                         exit_price=90, pnl=pnl))
    db_session.add(BacktestTrade(run_id=old.id, leg_no=1, symbol="X", side="SELL", qty=1, entry_time=dt.datetime(
        2026, 9, 1, 9, 20, tzinfo=IST), entry_price=1, pnl=99_999))              # an older run is not used
    for n, day in enumerate(days(12)):
        db_session.add(ForwardTestRun(strategy_id=sid, trade_date=day, status="stopped", capital=500_000,
                                      pnl=-40 if n % 2 else 30))
    at = dt.datetime(2026, 10, 5, 10, 0, tzinfo=IST)
    db_session.add_all([
        Order(mode="live", strategy_id=sid, symbol="RELIANCE", side="BUY", product="INTRADAY", qty=1, status="FILLED",
              filled_qty=1, avg_fill_price=100, costs=1, filled_at=at),
        Order(mode="live", strategy_id=sid, symbol="RELIANCE", side="SELL", product="INTRADAY", qty=1, status="FILLED",
              filled_qty=1, avg_fill_price=110, costs=1, filled_at=at + dt.timedelta(hours=1))])
    db_session.commit()

    backtest = an.load_backtest_daily(db_url)[sid]
    assert len(backtest) == 20 and backtest.iloc[0] == -50 and backtest.iloc[1] == 100
    out = an.backtest_vs_reality(db_url)
    rows = {r["reality"]: r for r in out["rows"]}
    assert rows["forward"]["backtest"]["win_rate_pct"] == 75 and rows["forward"]["real"]["days"] == 12
    assert rows["forward"]["verdict"]["status"] == "drifting"                  # 50 % winning days, losing on average
    assert rows["live"]["real"]["total"] == 8 and rows["live"]["verdict"]["status"] == "too_early"
    assert out["summary"]["compared"] == 2 and out["rules"]["min_days"] == 10


def test_risk_closes_from_the_database(db_url, db_session):
    data = closes(80)
    for symbol in ("NIFTYBEES", "TCS"):
        inst = Instrument(symbol=symbol, instrument_type="EQUITY" if symbol == "TCS" else "ETF")
        db_session.add(inst)
        db_session.flush()
        for when, price in data[symbol].items():
            db_session.add(DailyPrice(instrument_id=inst.id, date=when.date(), open=price, high=price, low=price,
                                      close=price))
    db_session.commit()
    end = data.index.max().date()
    stored = an.load_closes(["TCS-EQ"], end, db_url)
    assert set(stored.columns) == {"NIFTYBEES", "TCS"} and len(stored) == 81
    out = an.risk_report(view([("TCS-EQ", "IT", 10, 100)]), closes=stored)
    assert out["market"]["beta"] == 2 and out["prices_to"] == end.isoformat()


def test_empty_database(db_url, db_session):
    assert an.backtest_vs_reality(db_url)["rows"] == []
    assert an.load_closes(["TCS"], url=db_url).empty
    assert lib.all_trades(db_url).empty


# ---------------------------------------------------------------- trade calendar

# Closed and open trades in all_trades() layout (only the columns the calendar reads).
def calendar_trades(rows) -> pd.DataFrame:
    return pd.DataFrame([{"date": d, "net_pnl": p, "status": "open" if p is None else "closed"} for d, p in rows])


def test_trade_calendar_by_hand():
    d = days(6)
    # day 1: +100 and -30 (two trades, +70); day 2: -50; day 3: -20; day 4: +10; day 5: +40; day 6: +5 and an open one
    trades = calendar_trades([(d[0], 100.0), (d[0], -30.0), (d[1], -50.0), (d[2], -20.0), (d[3], 10.0),
                              (d[4], 40.0), (d[5], 5.0), (d[5], None)])
    out = an.trade_calendar(trades)
    first = out["days"][0]
    assert first == {"date": d[0].isoformat(), "pnl": 70, "trades": 2, "wins": 1, "losses": 1}
    assert len(out["days"]) == 6 and out["days"][5]["trades"] == 1                 # the open trade is not counted
    s = out["summary"]
    assert s["trading_days"] == 6 and s["green_days"] == 4 and s["red_days"] == 2 and s["day_win_rate_pct"] == 66.7
    assert s["total"] == 55 and s["best_day"] == {"date": d[0].isoformat(), "pnl": 70}
    assert s["worst_day"]["pnl"] == -50 and s["green_streak"] == 3 and s["red_streak"] == 2
    assert s["trades_per_day"] == round(7 / 6, 1) and s["biggest_move"] == 70
    month = out["months"][0]
    assert month == {"month": "2026-10", "pnl": 55, "trades": 7, "green": 4, "red": 2, "days": 6}


def test_trade_calendar_months_newest_first_and_empty():
    trades = calendar_trades([(dt.date(2026, 9, 30), -10.0), (dt.date(2026, 10, 1), 0.0), (dt.date(2026, 11, 2), 25.0)])
    out = an.trade_calendar(trades)
    assert [m["month"] for m in out["months"]] == ["2026-11", "2026-10", "2026-09"]
    assert out["months"][1]["green"] == 0 and out["months"][1]["red"] == 0        # a flat day is neither
    assert an.trade_calendar(calendar_trades([(DAY0, None)])) == {"days": [], "months": [], "summary": None}
    assert an.trade_calendar(pd.DataFrame())["summary"] is None
