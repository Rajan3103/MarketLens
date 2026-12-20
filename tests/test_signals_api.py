"""TestClient tests for marketlens/api/routes/signals.py (Signals & Indicator Strategy Builder, module 7).

No database and no internet: the candles are 300 made-up daily bars from 5-Jan-2026,
saving, the scan and the webhook events are replaced, and background jobs run at once. The rules, backtest and
Pine export are tested in test_signal_rules.py and test_pine.py.
"""
import datetime as dt

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from marketlens import config
from marketlens.api import jobs as api_jobs
from marketlens.api import main as api_main
from marketlens.api.routes import downloader as files
from marketlens.api.routes import signals as routes
from marketlens.signals import backtest as sb
from marketlens.signals import rules as sr
from marketlens.webhook import payload as wh
from test_signal_rules import candles

NO_DB = "postgresql+psycopg://u@127.0.0.1:9/x"


class FakeJob:
    """Stands in for JobContext: remembers progress."""
    def __init__(self):
        self.steps = []

    def progress(self, percent, message=None):
        self.steps.append((percent, message))


@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr(files, "EXPORT_DIR", tmp_path / "exports")
    rng = np.random.default_rng(1)
    closes = 100 + rng.normal(0, 1.5, 300).cumsum()
    data = candles([(c, c + 1, c - 1, c) for c in closes])
    data.attrs["source"] = "DEMO"
    seen = {"jobs": {}}
    monkeypatch.setattr(sb, "load_candles", lambda *a, **k: data)
    monkeypatch.setattr(sb, "scan", lambda s, symbols, **k: seen.setdefault("scan", (s, symbols)) is not None and pd.DataFrame(
        {"symbol": ["AAA", "BBB"], "date": [dt.date(2026, 12, 7), None], "close": [1.0, None], "signal": [True, None],
         "note": ["", "no data"], "EMA(9)": [1.1, None]}))
    monkeypatch.setattr(sr, "save_signal_strategy",
                        lambda name, s, url=None, auto=False: seen.setdefault("saved", (name, s, auto)) and 12)
    monkeypatch.setattr(sr, "list_signal_strategies", lambda url=None: pd.DataFrame(
        [{"id": 12, "name": "EMA cross", "params": {}}], columns=["id", "name", "params"]))
    monkeypatch.setattr("marketlens.backtest.store.save_run", lambda sid, params, result, url=None: 41)
    monkeypatch.setattr("marketlens.library.link_run", lambda run_id, sid, url=None: seen.setdefault("linked", (run_id, sid)))
    monkeypatch.setattr(wh, "recent_events", lambda limit=50, url=None: pd.DataFrame(
        [{"received": dt.datetime(2026, 12, 8, 10, 0), "source": "tradingview", "processed": True, "error": None,
          "message": {"secret": "***", "action": "BUY"}}]))
    monkeypatch.setattr(api_main, "record_error", lambda *a, **k: None)

    def start_job(kind, work, params=None, url=None):
        job = FakeJob()
        seen["jobs"][kind] = {"result": api_jobs._jsonable(work(job, **(params or {}))), "steps": job.steps}
        return f"{kind}-1"
    monkeypatch.setattr(routes, "start_job", start_job)
    c = TestClient(api_main.create_app(url=NO_DB))
    c.seen = seen
    return c


# The starting form over the fake candles' dates.
def form(client, **changes) -> dict:
    f = client.get("/api/signals/options").json()["form"]
    return {**f, "start": "2026-01-05", "end": "2027-02-26", **changes}


def test_options(client, monkeypatch):
    monkeypatch.setattr(config, "DHAN_CLIENT_ID", "")
    body = client.get("/api/signals/options").json()
    f = body["form"]
    assert f["symbol"] == "RELIANCE" and f["timeframe"] == "1 day" and f["entry_join"] == "AND"
    assert f["entry"] == [{"left": {"kind": "ema", "length": 9}, "op": "crosses_above", "right": {"kind": "ema", "length": 21}}]
    st = next(o for o in body["operands"] if o["id"] == "supertrend")
    assert [(x["name"], x["unit"]) for x in st["fields"]] == [("length", "candles"), ("mult", "×")]
    assert {"id": "crosses_above", "label": "crosses above"} in body["operators"]
    assert [u["id"] for u in body["universes"]] == ["nifty50", "nifty200", "etfs", "mylist"]
    assert "DHAN_CLIENT_ID" in body["key_note"] and body["note"].startswith("Historical analysis")


def test_describe(client):
    d = client.post("/api/signals/describe", json={"form": form(client, sl_pct=2, target_pct=5)}).json()
    assert d["ok"] and d["sentence"].startswith("Buy 10 RELIANCE at the next candle's open when all of these are true")
    assert "EMA(9) crosses above EMA(21)" in d["sentence"] and "at a 2% stop loss, or at a 5% target" in d["sentence"]
    short = client.post("/api/signals/describe", json={"form": form(client, side="short", exit=[], timeframe="15 min")}).json()
    assert short["sentence"].startswith("Sell short") and "at the end of each day" in short["sentence"]
    bad = client.post("/api/signals/describe", json={"form": form(client, entry=[])}).json()
    assert bad == {"ok": False, "problem": "Fix this first: Add at least one entry condition"}
    worse = client.post("/api/signals/describe", json={"form": form(client, entry=[
        {"left": {"kind": "ema", "length": 0}, "op": ">", "right": {"kind": "close"}}])}).json()
    assert worse["ok"] is False and "lengths must be 1 or more" in worse["problem"]


# A second condition is joined with AND; a number can stand on the right.
def test_two_conditions(client):
    entry = [*form(client)["entry"], {"left": {"kind": "close"}, "op": ">", "right": {"kind": "number", "value": 500}}]
    d = client.post("/api/signals/describe", json={"form": form(client, entry=entry)}).json()
    assert d["ok"] and "EMA(9) crosses above EMA(21)" in d["sentence"] and "Close > 500" in d["sentence"]
    client.post("/api/signals/run", json={"form": form(client, entry=entry)})
    assert "EMA(9) crosses above EMA(21) AND Close > 500" in client.seen["jobs"]["signals_backtest"]["result"]["rules"]


def test_page_keys_are_dropped(client):
    """The page adds its own keys (uid) and keeps unused settings; only the ones each indicator uses count."""
    row = {"uid": 5, "left": {"kind": "rsi", "length": 14, "mult": 2, "uid": 1}, "op": "<", "right": {"kind": "number", "value": 30}}
    d = client.post("/api/signals/describe", json={"form": form(client, entry=[row])}).json()
    assert d["ok"] and "RSI(14) < 30" in d["sentence"]


def test_run_job(client):
    assert client.post("/api/signals/run", json={"form": form(client)}).json() == {"job_id": "signals_backtest-1"}
    job = client.seen["jobs"]["signals_backtest"]
    r = job["result"]
    assert r["run_id"] == 41 and r["source"] == "DEMO" and r["candle_count"] == 300 and r["is_demo"] is True
    assert r["metrics"] and r["equity"] and r["rules"].startswith("RELIANCE 1 day: EMA(9) crosses above EMA(21)")
    chart = r["chart"]
    assert len(chart["candles"]) == 300 and chart["candles"][0]["time"] == "2026-01-05"
    assert [line["name"] for line in chart["on_price"]] == ["EMA(9)", "EMA(21)"] and chart["below"] == []
    assert chart["markers"] and {m["side"] for m in chart["markers"]} == {"BUY", "SELL"}
    assert any("Loading RELIANCE" in (m or "") for _, m in job["steps"])
    assert client.post("/api/signals/run", json={"form": form(client, symbol="")}).status_code == 400


# The Excel report of the run downloads; other names are refused; no trades still gives a report.
def test_excel_report(client):
    client.post("/api/signals/run", json={"form": form(client)})
    name = client.seen["jobs"]["signals_backtest"]["result"]["report_file"]
    report = client.get(f"/api/signals/reports/{name}")
    assert name.endswith(".xlsx") and report.status_code == 200 and report.content[:2] == b"PK"   # a zip = an Excel file
    assert client.get("/api/signals/reports/x.csv").status_code == 400
    assert client.get("/api/signals/reports/gone.xlsx").status_code == 404


def test_rsi_goes_below_the_price(client):
    rsi = [{"left": {"kind": "rsi", "length": 14}, "op": "crosses_above", "right": {"kind": "number", "value": 30}}]
    client.post("/api/signals/run", json={"form": form(client, entry=rsi, exit=[])})
    chart = client.seen["jobs"]["signals_backtest"]["result"]["chart"]
    assert chart["on_price"] == [] and chart["below"][0]["name"] == "RSI(14)"


def test_save(client):
    body = client.post("/api/signals/strategies", json={"name": " EMA cross ", "form": form(client), "auto": True,
                                                        "run_id": 41}).json()
    assert body["id"] == 12 and "with auto paper orders" in body["text"] and "10. Strategy Library" in body["text"]
    name, s, auto = client.seen["saved"]
    assert (name, s.symbol, auto) == ("EMA cross", "RELIANCE", True) and client.seen["linked"] == (41, 12)
    assert client.post("/api/signals/strategies", json={"name": "", "form": form(client)}).status_code == 400


def test_saved_strategies_and_open(client, monkeypatch):
    import marketlens.library as library
    assert client.get("/api/signals/strategies").json() == {"db": True, "rows": [{"id": 12, "name": "EMA cross"}]}
    params = sr.SignalStrategy("TCS", "1 day", dt.date(2025, 1, 1), dt.date(2025, 12, 31), "long",
                               [{"left": {"kind": "close"}, "op": ">", "right": {"kind": "sma", "length": 50}}],
                               sl_pct=3).to_params()
    saved = {12: {"name": "Close over SMA", "params": {**params, "auto": True}},
             13: {"name": "ETF", "params": {"source": "etf_momentum"}}}
    monkeypatch.setattr(library, "get_strategy", lambda sid, url=None: saved[sid] if sid in saved else (_ for _ in ()).throw(
        ValueError(f"No strategy with id {sid}")))
    body = client.get("/api/signals/strategies/12").json()
    assert body["form"]["symbol"] == "TCS" and body["form"]["sl_pct"] == 3 and body["auto"] is True
    assert body["form"]["entry"][0]["right"] == {"kind": "sma", "length": 50}
    assert client.get("/api/signals/strategies/13").status_code == 400
    assert client.get("/api/signals/strategies/14").status_code == 404


def test_scan(client):
    body = client.post("/api/signals/scan", json={"form": form(client), "universe": "mylist",
                                                  "symbols": "reliance, tcs\ninfy"}).json()
    assert body == {"job_id": "signals_scan-1", "symbols": 3}
    assert client.seen["scan"][1] == ["RELIANCE", "TCS", "INFY"]
    r = client.seen["jobs"]["signals_scan"]["result"]
    assert r["hits"] == 1 and r["total"] == 2 and r["rows"][0]["EMA(9)"] == 1.1
    assert r["text"].startswith("Entry rule true today for 1 of 2 symbols")
    client.post("/api/signals/scan", json={"form": form(client), "universe": "nifty50"})
    assert len(client.seen["scan"][1]) >= 1                                 # still the first call's list (setdefault)
    assert client.post("/api/signals/scan", json={"form": form(client), "universe": "mylist", "symbols": " "}).status_code == 400
    assert client.post("/api/signals/scan", json={"form": form(client), "universe": "world"}).status_code == 400
    assert client.post("/api/signals/scan", json={"universe": "nifty50"}).status_code == 400


def test_scan_nifty_50(client):
    body = client.post("/api/signals/scan", json={"form": form(client), "universe": "nifty50"}).json()
    assert body["symbols"] == 50 and len(client.seen["scan"][1]) == 50


def test_pine(client):
    body = client.post("/api/signals/pine", json={"form": form(client)}).json()
    assert body["ok"] and body["code"].startswith("//@version=6") and body["problems"] == []
    assert body["checked"].startswith("Checked") and body["file_name"] == "reliance_marketlens.pine"
    assert client.post("/api/signals/pine", json={"form": form(client, entry=[])}).json()["ok"] is False
    t = client.post("/api/signals/pine/template", json={"fast": 10, "slow": 30}).json()
    assert "//@version=6" in t["code"] and t["file_name"] == "ma_crossover_10_30.pine"
    assert client.post("/api/signals/pine/template", json={"fast": 30, "slow": 10}).status_code == 400


def test_webhook(client, monkeypatch):
    monkeypatch.setattr(config, "WEBHOOK_SECRET", "")
    body = client.get("/api/signals/webhook?name=EMA%20cross&side=short").json()
    assert body["tradingview_url"].endswith("/webhook/tradingview") and "secret=" in body["chartink_url"]
    assert body["secret"]["state"] == "not set" and '"action": "SELL"' in body["tradingview_message"]
    assert '"strategy": "EMA cross"' in body["tradingview_message"] and "stocks" in body["chartink_example"]
    assert body["events"]["rows"][0]["message"] == '{"secret": "***", "action": "BUY"}'
    monkeypatch.setattr(config, "WEBHOOK_SECRET", "short")
    assert client.get("/api/signals/webhook").json()["secret"]["state"] == "short"
    monkeypatch.setattr(config, "WEBHOOK_SECRET", "x" * 40)
    answer = client.get("/api/signals/webhook").json()
    assert answer["secret"]["state"] == "set" and "x" * 40 not in str(answer)


def test_database_down(client, monkeypatch):
    def down(*a, **k):
        raise OSError("connection refused")
    monkeypatch.setattr(sr, "list_signal_strategies", down)
    monkeypatch.setattr(wh, "recent_events", down)
    monkeypatch.setattr(sr, "save_signal_strategy", down)
    assert client.get("/api/signals/strategies").json() == {"db": False, "rows": []}
    events = client.get("/api/signals/webhook").json()["events"]
    assert events["db"] is False and "not reachable" in events["text"]
    assert client.post("/api/signals/strategies", json={"name": "x", "form": form(client)}).status_code == 503
