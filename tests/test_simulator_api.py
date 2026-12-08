"""TestClient tests for marketlens/api/routes/simulator.py (Option Simulator, module 5).

No database: the stored day is the hand-made one from test_options_bt_rules (Mon 5-Jan-2026, spot 26,010, strikes
25,900 / 26,000 / 26,100), with the 26000 CE candles from test_replay:
    0: 100   1: 100   2: (o100 h110 l95 c105)   3: (o105 h125 l104 c118)   then 118
Saving and past sessions are replaced. The engine itself is tested in test_replay.py.
"""
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from marketlens import config
from marketlens.api import main as api_main
from marketlens.api.routes import simulator as routes
from marketlens.backtest.options_bt import DayArrays
from marketlens.simulator import replay as rp
from test_options_bt_rules import DAY, EXPIRY, day_frame
from test_replay import CANDLES

NO_DB = "postgresql+psycopg://u@127.0.0.1:9/x"
NO_COSTS = {"brokerage_per_order": 0, "include_taxes": False, "slippage_value": 0}


@pytest.fixture
def client(monkeypatch):
    """The API with one stored day (5-Jan-2026); saving gives session 5."""
    monkeypatch.setattr(rp, "available_days", lambda u, url=None: [DAY])
    monkeypatch.setattr(rp, "available_expiries", lambda u, d, url=None: [EXPIRY])
    monkeypatch.setattr(rp, "load_day", lambda u, d, e=None, url=None: DayArrays.from_frame(day_frame(CANDLES), DAY, EXPIRY))
    saved = {}

    def save_session(sim, notes="", url=None):
        saved["notes"] = notes
        sim.saved_id = 5
        return 5
    monkeypatch.setattr(rp, "save_session", save_session)
    monkeypatch.setattr(api_main, "record_error", lambda *a, **k: None)
    c = TestClient(api_main.create_app(url=NO_DB))
    c.saved = saved
    return c


# Load the day at 09:17 with lot size 10 and no costs; returns the state.
def start(client, **extra) -> dict:
    answer = client.post("/api/simulator/live", json={"underlying": "NIFTY", "day": DAY.isoformat(), "start": "09:17",
                                                      "lot_size": 10, "costs": NO_COSTS, **extra})
    assert answer.status_code == 200, answer.text
    return answer.json()


def test_options_without_keys(client, monkeypatch):
    monkeypatch.setattr(config, "DHAN_CLIENT_ID", "")
    body = client.get("/api/simulator/options").json()
    assert body["speeds"] == [1, 2, 5, 10, 30] and body["first"] == "09:16" and body["last"] == "15:30"
    assert "DHAN_CLIENT_ID" in body["key_note"] and body["note"].startswith("Historical analysis")


def test_days_and_expiries(client, monkeypatch):
    days = client.get("/api/simulator/days?underlying=nifty").json()
    assert days["db"] and days["days"] == ["2026-01-05"] and "1 NIFTY days stored" in days["text"]
    exp = client.get("/api/simulator/expiries?underlying=NIFTY&day=2026-01-05").json()
    assert exp["expiries"] == [{"value": "2026-01-06", "label": "Tue 06-Jan-2026"}]
    assert client.get("/api/simulator/days?underlying=XYZ").status_code == 400
    assert client.get("/api/simulator/expiries?day=5-1-2026").status_code == 400

    def down(*a, **k):
        raise OSError("connection refused")
    monkeypatch.setattr(rp, "available_days", down)
    monkeypatch.setattr(rp, "available_expiries", down)
    body = client.get("/api/simulator/days").json()
    assert body["db"] is False and body["days"] == [] and "PostgreSQL" in body["text"]
    assert client.get("/api/simulator/expiries?day=2026-01-05").status_code == 503


def test_no_days_stored(client, monkeypatch):
    monkeypatch.setattr(rp, "available_days", lambda u, url=None: [])
    body = client.get("/api/simulator/days?underlying=BANKNIFTY").json()
    assert body["days"] == [] and "No BANKNIFTY option minutes are stored yet" in body["text"]


def test_start_shows_only_the_known_minute(client):
    s = start(client)
    assert (s["time"], s["minute"], s["finished"], s["lot_size"]) == ("09:17", 2, False, 10)
    assert s["title"] == "NIFTY · Mon 05-Jan-2026 · expiry 06-Jan-2026 · lot 10" and s["token"]
    assert s["spot"] == 26010 and s["pnl"] == 0 and s["positions"] == [] and s["payoff"] is None
    assert s["atm"] == 26000 and [r["strike"] for r in s["chain"] if r["atm"]] == [26000]
    assert {"ce_ltp", "ce_iv", "ce_delta", "ce_oi", "pe_ltp", "pe_iv", "pe_delta", "pe_oi"} <= set(s["chain"][0])
    ce = next(q for q in s["quotes"] if q["strike"] == 26000)
    assert ce["CE"] == 100                                       # the 09:16 candle's close: nothing later
    assert len(s["candles"]) == 1 and s["candles"][0]["time"].startswith("2026-01-05T09:15")
    assert s["curve"][0]["pnl"] == 0 and s["summary"] is None
    # the session can be read again (after a refresh)
    assert client.get(f"/api/simulator/live/{s['token']}").json()["time"] == "09:17"


def test_order_step_sl_exit_and_save(client):
    s = start(client)
    token = s["token"]
    s = client.post(f"/api/simulator/live/{token}/order",
                    json={"side": "SELL", "strike": 26000, "option_type": "CE", "lots": 1, "sl": 20}).json()
    pos = s["positions"][0]
    assert (pos["side"], pos["entry_price"], pos["sl"], pos["status"], pos["entry_time"]) == ("SELL", 100, 120, "OPEN", "09:17")
    assert s["open_count"] == 1 and s["open_positions"][0]["id"] == 1
    assert s["payoff"]["x_title"] == "NIFTY (index points)" and len(s["payoff"]["prices"]) == 161
    s = client.post(f"/api/simulator/live/{token}/clock", json={"step": 1}).json()    # 09:18: close 105
    assert s["time"] == "09:18" and s["pnl"] == -50 and s["positions"][0]["status"] == "OPEN"
    s = client.post(f"/api/simulator/live/{token}/clock", json={"minute": 4}).json()  # candle 3 high 125 -> SL 120
    pos = s["positions"][0]
    assert (pos["status"], pos["ltp_or_exit"], pos["exit_time"]) == ("SL", 120, "09:18")
    assert s["pnl"] == -200 and s["payoff"] is None
    # back in time with trades: refused with the reason
    back = client.post(f"/api/simulator/live/{token}/clock", json={"time": "09:16"})
    assert back.status_code == 400 and "new session" in back.json()["error"]
    # another trade, then exit all
    client.post(f"/api/simulator/live/{token}/order", json={"side": "BUY", "strike": 26000, "option_type": "PE"})
    s = client.post(f"/api/simulator/live/{token}/exit", json={}).json()
    assert s["open_count"] == 0 and s["positions"][1]["status"] == "EXIT_ALL"
    saved = client.post(f"/api/simulator/live/{token}/save", json={"notes": " practice "}).json()
    assert saved["id"] == 5 and "Saved as session 5" in saved["text"] and saved["state"]["saved_id"] == 5
    assert client.saved["notes"] == "practice"


def test_exit_one_and_bad_orders(client):
    token = start(client)["token"]
    client.post(f"/api/simulator/live/{token}/order", json={"side": "BUY", "strike": 26000, "option_type": "CE"})
    s = client.post(f"/api/simulator/live/{token}/exit", json={"position_id": 1}).json()
    assert s["positions"][0]["status"] == "MANUAL"
    again = client.post(f"/api/simulator/live/{token}/exit", json={"position_id": 1})
    assert again.status_code == 400 and "No open position 1" in again.json()["error"]
    bad = client.post(f"/api/simulator/live/{token}/order", json={"side": "HOLD", "strike": 26000, "option_type": "CE"})
    assert bad.status_code == 400
    assert client.post(f"/api/simulator/live/{token}/order",
                       json={"side": "BUY", "strike": 26000, "option_type": "CE", "lots": 0}).status_code == 400
    assert client.post(f"/api/simulator/live/{token}/clock", json={}).status_code == 400


def test_back_in_time_without_trades_and_day_end(client):
    token = start(client)["token"]
    assert client.post(f"/api/simulator/live/{token}/clock", json={"time": "09:20"}).json()["time"] == "09:20"
    assert client.post(f"/api/simulator/live/{token}/clock", json={"step": -3}).json()["time"] == "09:17"
    client.post(f"/api/simulator/live/{token}/order", json={"side": "SELL", "strike": 26000, "option_type": "PE"})
    s = client.post(f"/api/simulator/live/{token}/clock", json={"minute": 999}).json()   # past 15:30 -> 15:30
    assert s["time"] == "15:30" and s["finished"] and "closed at 15:30" in s["day_over"]
    assert s["positions"][0]["status"] == "DAY_END"
    assert s["summary"]["trades"] == 1 and s["summary"]["closed"] == 1
    late = client.post(f"/api/simulator/live/{token}/order", json={"side": "BUY", "strike": 26000, "option_type": "CE"})
    assert late.status_code == 400 and "day is over" in late.json()["error"]


def test_start_refused(client, monkeypatch):
    def nothing(*a, **k):
        raise ValueError("No NIFTY option minutes stored for 03-Jan-2020")
    monkeypatch.setattr(rp, "load_day", nothing)
    answer = client.post("/api/simulator/live", json={"day": "2020-01-03"})
    assert answer.status_code == 409 and "Historical Data Downloader" in answer.json()["error"]

    def down(*a, **k):
        raise OSError("connection refused")
    monkeypatch.setattr(rp, "load_day", down)
    assert client.post("/api/simulator/live", json={"day": "2020-01-03"}).status_code == 503
    assert client.post("/api/simulator/live", json={"day": "2020-01-03", "costs": {"nope": 1}}).status_code == 400
    assert client.post("/api/simulator/live", json={"day": "2020-01-03", "capital": 5}).status_code == 400
    assert client.post("/api/simulator/live", json={"day": "2020-01-03", "start": "9am"}).status_code == 400


def test_gone_session(client):
    for answer in (client.get("/api/simulator/live/nope"),
                   client.post("/api/simulator/live/nope/clock", json={"step": 1}),
                   client.post("/api/simulator/live/nope/save", json={})):
        assert answer.status_code == 404 and "Load the day again" in answer.json()["error"]


def test_old_sessions_are_dropped(client, monkeypatch):
    monkeypatch.setattr(routes, "MAX_LIVE", 2)
    first = start(client)["token"]
    start(client)
    start(client)
    assert client.get(f"/api/simulator/live/{first}").status_code == 404


def test_save_when_database_down(client, monkeypatch):
    token = start(client)["token"]

    def down(*a, **k):
        raise OSError("connection refused")
    monkeypatch.setattr(rp, "save_session", down)
    answer = client.post(f"/api/simulator/live/{token}/save", json={})
    assert answer.status_code == 503 and "database" in answer.json()["error"]


def test_handoff(client, monkeypatch):
    import marketlens.library as library
    strategies = {3: {"id": 3, "name": "9:20 straddle", "params": {"underlying": "BANKNIFTY",
                                                                     "source": "options_backtester"}, "legs": []}}

    def get_strategy(sid, url=None):
        if sid not in strategies:
            raise ValueError(f"No strategy with id {sid}")
        return strategies[sid]
    monkeypatch.setattr(library, "get_strategy", get_strategy)
    monkeypatch.setattr(routes, "backtest_trades", lambda sid, day, url: (
        [{"symbol": "BANKNIFTY 50000 CE", "side": "SELL", "entry_time": "09:20", "pnl": 120.0}], 11))
    body = client.get("/api/simulator/handoff?strategy=3").json()
    assert body["underlying"] == "BANKNIFTY" and body["day"] is None and body["trades"] == []
    assert "Pick a day below" in body["text"]
    body = client.get("/api/simulator/handoff?strategy=3&day=2026-01-05").json()
    assert body["day"] == "2026-01-05" and body["run_id"] == 11 and body["trades"][0]["side"] == "SELL"
    assert body["text"] == "From the Options Backtester: Mon 05-Jan-2026 · 9:20 straddle"
    assert client.get("/api/simulator/handoff?strategy=4").status_code == 404


def test_backtest_trades_of_one_day(monkeypatch):
    """The last run linked to the strategy, only the trades that entered on that day, times as HH:MM (IST)."""
    import datetime as dt

    from marketlens.backtest.engine import BacktestResult, Trade
    from marketlens.broker.candles import IST

    class Session:
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

        def scalar(self, query):
            return 11
    monkeypatch.setattr("marketlens.db.get_session", lambda url=None: Session())

    def at(day, h, m):
        return dt.datetime.combine(day, dt.time(h, m), IST)
    d1, d2 = dt.date(2026, 1, 5), dt.date(2026, 1, 6)
    trades = [Trade("NIFTY 26000 CE", "SELL", 65, at(d1, 9, 20), 100.0, at(d1, 15, 15), 80.0),
              Trade("NIFTY 26000 CE", "SELL", 65, at(d2, 9, 20), 100.0, at(d2, 15, 15), 90.0)]
    result = BacktestResult.build(trades, 500_000, d1, d2, name="x")
    monkeypatch.setattr("marketlens.backtest.store.load_run", lambda run_id, url=None: result)
    rows, run_id = routes.backtest_trades(3, d1, None)
    assert run_id == 11 and len(rows) == 1 and (rows[0]["entry_time"], rows[0]["exit_time"]) == ("09:20", "15:15")


def test_past_sessions_and_orders(client, monkeypatch):
    import datetime as dt
    monkeypatch.setattr(rp, "list_sessions", lambda limit=50, url=None: pd.DataFrame(
        [{"id": 5, "underlying": "NIFTY", "day": dt.date(2026, 1, 5), "pnl": -200.0, "orders": 2}]))
    monkeypatch.setattr(rp, "session_orders", lambda sid, url=None: pd.DataFrame(
        [{"time": dt.datetime(2026, 1, 5, 9, 17), "symbol": "NIFTY 26000 CE", "side": "SELL", "qty": 10,
          "price": 100.0, "reason": "OPEN", "costs": 0.0, "pnl": None}]))
    past = client.get("/api/simulator/past").json()
    assert past["db"] and past["rows"][0]["day"] == "2026-01-05"
    orders = client.get("/api/simulator/past/5/orders").json()["rows"]
    assert orders[0]["time"].startswith("2026-01-05T09:17") and orders[0]["pnl"] is None

    def down(*a, **k):
        raise OSError("connection refused")
    monkeypatch.setattr(rp, "list_sessions", down)
    monkeypatch.setattr(rp, "session_orders", down)
    assert client.get("/api/simulator/past").json()["db"] is False
    assert client.get("/api/simulator/past/5/orders").status_code == 503
