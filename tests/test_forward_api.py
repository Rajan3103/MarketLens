"""TestClient tests for marketlens/api/routes/forward.py (Forward Test / Paper Trading, module 6).

No process is ever started and no database is needed: the forward-test functions are replaced
and background jobs run at once. The engine itself is tested in test_forward.py.
"""
import datetime as dt

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from marketlens import config
from marketlens.api import jobs as api_jobs
from marketlens.api import main as api_main
from marketlens.api.routes import forward as routes
from marketlens.trading import forward as fw

NO_DB = "postgresql+psycopg://u@127.0.0.1:9/x"
STRATEGIES = pd.DataFrame([{"id": 3, "name": "920 straddle", "kind": "options", "underlying": "NIFTY"},
                           {"id": 4, "name": "EMA SBIN", "kind": "indicator", "underlying": "SBIN"}])
RUNNING = {"run_id": 9, "day": dt.date(2026, 10, 28), "status": "running", "state": "in_trade",
           "state_text": "In trade", "message": "2 leg(s) open.", "pnl": -1234.5, "heartbeat_age": 12.4, "alive": True,
           "started_at": dt.datetime(2026, 10, 28, 3, 45, tzinfo=dt.timezone.utc), "stopped_at": None,
           "params": {"market_time": "10:05", "pid": 4321,
                      "legs": [{"leg": 1, "symbol": "NIFTY 25000 CE", "side": "SELL", "qty": 65, "pnl": -500}],
                      "trades": [{"leg": 2, "symbol": "NIFTY 25000 PE", "exit_reason": "SL", "paper_pnl": -734.5}]}}
HISTORY = pd.DataFrame({"date": [dt.date(2026, 10, 27), dt.date(2026, 10, 28)], "forward_pnl": [1500.0, -1234.5],
                        "state": ["done", "in_trade"], "trades": [2, 1], "slippage": [0.4, None],
                        "backtest_pnl": [1620.0, None], "difference": [-120.0, None]})


class FakeJob:
    """Stands in for JobContext: remembers progress."""
    def __init__(self):
        self.steps = []

    def progress(self, percent, message=None):
        self.steps.append((percent, message))


@pytest.fixture
def client(monkeypatch):
    seen = {"start": [], "stop": [], "status": RUNNING, "saved": [], "jobs": {}}
    monkeypatch.setattr(fw, "list_strategies", lambda url=None: STRATEGIES)
    monkeypatch.setattr(fw, "status", lambda sid, url=None: seen["status"])
    monkeypatch.setattr(fw, "start_process", lambda sid, capital=None: seen["start"].append((sid, capital)) or 4321)
    monkeypatch.setattr(fw, "request_stop", lambda sid, url=None: seen["stop"].append(sid) or bool(seen["status"]))

    def load_strategy(sid, url=None):
        if sid not in (3, 4):
            raise ValueError(f"No strategy with id {sid}")
        return ("options", "920 straddle", None) if sid == 3 else ("indicator", "EMA SBIN", None)
    monkeypatch.setattr(fw, "load_strategy", load_strategy)

    def history(sid, url=None, progress=None):
        progress(1, 2)
        progress(2, 2)
        return HISTORY
    monkeypatch.setattr(fw, "history", history)
    monkeypatch.setattr(fw, "save_indicator_strategy", lambda name, s, url=None: seen["saved"].append((name, s)) or 12)
    monkeypatch.setattr(fw, "ensure_demo_strategy", lambda url=None: 15)
    monkeypatch.setattr(api_main, "record_error", lambda *a, **k: None)

    def start_job(kind, work, params=None, url=None):
        job = FakeJob()
        seen["jobs"][kind] = {"result": api_jobs._jsonable(work(job, **(params or {}))), "steps": job.steps}
        return f"{kind}-1"
    monkeypatch.setattr(routes, "start_job", start_job)
    c = TestClient(api_main.create_app(url=NO_DB))
    c.seen = seen
    return c


def test_options_paper_and_no_keys(client, monkeypatch):
    monkeypatch.setattr(config, "DHAN_CLIENT_ID", "")
    body = client.get("/api/forward/options").json()
    assert body["paper"].startswith("Forward tests always use virtual money") and "TRADING_MODE" in body["paper"]
    assert "DHAN_CLIENT_ID" in body["key_note"] and body["timeframes"] == [1, 5, 15, 25, 60]
    assert [r["id"] for r in body["rules"]] == ["ema_cross", "rsi"] and body["quick"]["symbol"] == "NIFTYBEES"
    assert body["demo_name"] == fw.DEMO_STRATEGY_NAME and body["note"].startswith("Historical analysis")


def test_strategies(client, monkeypatch):
    body = client.get("/api/forward/strategies").json()
    assert body["db"] and body["has_demo"] is False
    assert body["rows"][0]["label"] == "920 straddle (options, NIFTY)"

    monkeypatch.setattr(fw, "list_strategies", lambda url=None: STRATEGIES.iloc[0:0])
    empty = client.get("/api/forward/strategies").json()                  # no strategies yet: an empty list, no error
    assert empty["db"] is True and empty["rows"] == []

    def down(url=None):
        raise OSError("connection refused")
    monkeypatch.setattr(fw, "list_strategies", down)
    body = client.get("/api/forward/strategies").json()
    assert body["db"] is False and body["rows"] == [] and "PostgreSQL" in body["text"]


def test_add_demo(client):
    body = client.post("/api/forward/demo").json()
    assert body["id"] == 15 and fw.DEMO_STRATEGY_NAME in body["text"]


def test_opened_strategy(client, monkeypatch):
    import marketlens.library as library
    saved = {3: {"name": "920 straddle", "params": {"source": "options_backtester"}},
             5: {"name": "Iron fly", "params": {"spot_at_save": 25000}},
             6: {"name": "ETF", "params": {"source": "etf_momentum"}}}

    def get_strategy(sid, url=None):
        if sid not in saved:
            raise ValueError(f"No strategy with id {sid}")
        return saved[sid]
    monkeypatch.setattr(library, "get_strategy", get_strategy)
    assert client.get("/api/forward/opened/3").json()["runnable"] is True
    builder = client.get("/api/forward/opened/5").json()
    assert builder["runnable"] is False and "Options Backtester first" in builder["text"]
    assert "cannot be forward tested" in client.get("/api/forward/opened/6").json()["text"]
    assert client.get("/api/forward/opened/7").status_code == 404


def test_status_running(client):
    s = client.get("/api/forward/status/3").json()
    assert s["found"] and s["running"] and s["state_text"] == "In trade" and s["pnl"] == -1234.5
    assert s["started_at"] == "28-Oct-2026 09:15" and s["market_time"] == "10:05" and s["heartbeat_age"] == 12
    assert s["trades_count"] == 1 and s["trades"][0]["exit_reason"] == "Stop loss" and s["legs"][0]["qty"] == 65
    assert s["stale"] is None and s["cli"].endswith("--strategy 3") and s["message_level"] == "info"


def test_status_not_started_and_stale(client):
    client.seen["status"] = None
    s = client.get("/api/forward/status/3").json()
    assert s == {"found": False, "running": False, "text": "Not started yet.",
                 "cli": "python -m marketlens.trading.forward --strategy 3"}
    client.seen["status"] = {**RUNNING, "alive": False, "heartbeat_age": 900.0, "state": "error"}
    s = client.get("/api/forward/status/3").json()
    assert s["running"] is False and "Press Start" in s["stale"] and s["message_level"] == "error"


def test_start_and_stop(client):
    client.seen["status"] = None
    body = client.post("/api/forward/start/4", json={"capital": 200000}).json()
    assert client.seen["start"] == [(4, 200000)] and "process 4321" in body["text"] and "forward_4.log" in body["text"]
    assert client.post("/api/forward/stop/4").status_code == 409            # not running
    client.seen["status"] = RUNNING
    again = client.post("/api/forward/start/3", json={"capital": 200000})
    assert again.status_code == 409 and "already running" in again.json()["error"]
    assert client.post("/api/forward/stop/3").json()["text"].startswith("Stop requested")
    assert client.post("/api/forward/start/99", json={}).status_code == 404 and len(client.seen["start"]) == 1
    assert client.post("/api/forward/start/3", json={"capital": 5}).status_code == 400


def test_history_job(client):
    assert client.post("/api/forward/history/3").json() == {"job_id": "forward_history-1"}
    job = client.seen["jobs"]["forward_history"]
    rows = job["result"]["rows"]
    assert rows[0] == {"date": "2026-10-27", "forward_pnl": 1500.0, "state": "done", "trades": 2, "slippage": 0.4,
                       "backtest_pnl": 1620.0, "difference": -120.0}
    assert rows[1]["backtest_pnl"] is None and any("day 2 of 2" in (m or "") for _, m in job["steps"])
    assert client.post("/api/forward/history/99").status_code == 404


def test_save_indicator(client):
    body = client.post("/api/forward/indicator", json={"name": " RSI SBIN ", "symbol": "sbin", "rule": "rsi",
                                                       "qty": 5, "timeframe": 15, "rsi_buy": 25, "rsi_sell": 75}).json()
    assert body["id"] == 12 and body["text"] == "Saved 'RSI SBIN' (id 12). Pick it in the Run tab."
    name, s = client.seen["saved"][0]
    assert (name, s.symbol, s.rule, s.timeframe, s.rsi_buy, s.rsi_sell) == ("RSI SBIN", "SBIN", "rsi", 15, 25, 75)
    client.post("/api/forward/indicator", json={"name": "EMA", "symbol": "reliance"})   # the rest = the form's defaults
    s = client.seen["saved"][1][1]
    assert (s.symbol, s.rule, s.qty) == ("RELIANCE", "ema_cross", 10)
    bad = client.post("/api/forward/indicator", json={"name": "x", "symbol": "SBIN", "fast": 20, "slow": 10})
    assert bad.status_code == 400 and "slow EMA" in bad.json()["error"]
    assert client.post("/api/forward/indicator", json={"name": "x", "symbol": "SBIN", "timeframe": 7}).status_code == 400


def test_database_down(client, monkeypatch):
    def down(*a, **k):
        raise OSError("connection refused")
    monkeypatch.setattr(fw, "status", down)
    monkeypatch.setattr(fw, "request_stop", down)
    monkeypatch.setattr(fw, "save_indicator_strategy", down)
    assert client.get("/api/forward/status/3").status_code == 503
    assert client.post("/api/forward/stop/3").status_code == 503
    assert client.post("/api/forward/indicator", json={"name": "x", "symbol": "SBIN"}).status_code == 503
