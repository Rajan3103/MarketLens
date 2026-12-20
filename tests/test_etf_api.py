"""TestClient tests for marketlens/api/routes/etf.py (module 9, ETF Momentum Portfolio).

Prices are made up (demo_etf_data, 2018-2022) and jobs run at once with a stand-in, so no database is needed. The
last test saves and opens a strategy on TEST_DATABASE_URL (skipped when it is not set); never the real database.
"""
import datetime as dt

import pytest
from fastapi.testclient import TestClient

from marketlens import config
from marketlens.api import main as api_main
from marketlens.api.routes import downloader as files
from marketlens.api.routes import etf
from marketlens.momentum import etf_bt as eb

DATA = eb.demo_etf_data(start=dt.date(2018, 1, 1), end=dt.date(2022, 12, 30))
QUICK = {"start": "2019-06-01", "end": "2022-12-30", "top_k": 2}


class FakeJob:
    """Stands in for JobContext: remembers progress."""
    def __init__(self):
        self.steps = []

    def progress(self, percent, message=None):
        self.steps.append((percent, message))


@pytest.fixture
def client(monkeypatch, tmp_path):
    """The API without a database: made-up prices, jobs run at once, runs are not saved, reports go to tmp_path."""
    monkeypatch.setattr("marketlens.db.connection_status", lambda url=None: (True, "ok"))
    monkeypatch.setattr(api_main, "record_error", lambda *a, **k: None)
    monkeypatch.setattr(config, "DATABASE_URL", "postgresql+psycopg://nobody@127.0.0.1:1/never")   # never reached
    monkeypatch.setattr(etf, "get_data", lambda url=None: (DATA, "no stored prices"))
    monkeypatch.setattr(files, "EXPORT_DIR", tmp_path)
    monkeypatch.setattr("marketlens.backtest.store.save_run", lambda *a, **k: 41)
    finished = {}

    def start_job(kind, work, params=None, url=None):
        job = FakeJob()
        finished[kind] = {"result": work(job, **(params or {})), "steps": job.steps, "params": params}
        return f"{kind}-1"
    monkeypatch.setattr(etf, "start_job", start_job)
    c = TestClient(api_main.create_app())
    c.finished = finished
    return c


# The form: the ETF table with tax groups and first price days, DEMO text, defaults and choices.
def test_options(client):
    body = client.get("/api/etf/options").json()
    symbols = [e["symbol"] for e in body["etfs"]]
    assert "NIFTYBEES" in symbols and "LIQUIDBEES" in symbols
    gold = next(e for e in body["etfs"] if e["symbol"] == "GOLDBEES")
    assert gold["tax_group"] == "Gold / silver / international" and gold["prices_from"] == "2018-01-01"
    assert body["is_demo"] is True and body["demo_text"].startswith("DEMO DATA")
    assert body["defaults"]["start"] == "2018-01-01" and body["defaults"]["end"] == "2022-12-30"
    assert [x["days"] for x in body["lookbacks"]] == [21, 63, 126, 252] and body["rebalance"] == ["monthly", "weekly"]
    assert body["claim_defaults"]["claimed_pct"] == 670.0 and "not a live trading" in body["note"]


# Nothing stored (or no database): made-up DEMO prices, clearly labelled, and the page still works.
def test_demo_when_nothing_is_stored(monkeypatch):
    def empty(*a, **k):
        raise ValueError("No stored ETF prices")
    monkeypatch.setattr(eb, "load_etf_data", empty)
    monkeypatch.setattr(etf, "_cache", {})
    data, problem = etf.get_data(None)
    assert data.is_demo is True and problem == "No stored ETF prices" and not data.closes.empty


# Problems come back as sentences (shown above the tabs), never as a crash.
def test_validate(client):
    assert client.post("/api/etf/validate", json={"settings": QUICK}).json() == {"ok": True, "problems": []}
    bad = client.post("/api/etf/validate", json={"settings": {**QUICK, "top_k": 9}}).json()
    assert bad["ok"] is False and "top K must be 1 to 5" in bad["problems"][0]
    none = client.post("/api/etf/validate", json={"settings": {**QUICK, "symbols": ["LIQUIDBEES"]}}).json()
    assert "tick at least one ETF" in none["problems"][0]
    weights = client.post("/api/etf/validate", json={"settings": {**QUICK, "lookbacks": [63, 126], "weights": [1]}}).json()
    assert "one weight for each lookback" in weights["problems"][0]
    assert client.post("/api/etf/backtest", json={"settings": {**QUICK, "top_k": 0}}).status_code == 400


# The backtest job: tiles vs Nifty 50, comparison, yearly bars and table, holdings, rebalances, tax, lots, Excel.
def test_backtest_job(client):
    answer = client.post("/api/etf/backtest", json={"settings": QUICK})
    assert answer.json() == {"job_id": "etf_backtest-1"}
    job = client.finished["etf_backtest"]
    assert "url" not in job["params"]                              # the database address is never saved
    r = job["result"]
    assert r["is_demo"] is True and r["run_id"] == 41 and r["start"] >= "2019-06-01"
    s = r["summary"]
    comparison = {row["Measure"]: row for row in r["comparison"]}
    assert s["cagr_vs_benchmark"] == round(s["cagr_pct"] - comparison["CAGR %"][eb.BENCHMARK_NAME], 2)
    assert s["benchmark_max_drawdown_pct"] == comparison["Max drawdown %"][eb.BENCHMARK_NAME]
    assert s["final_value"] > 0 and s["orders"] > 0
    assert [b["name"] for b in r["yearly_chart"]["data"]] == ["Strategy", "Nifty 50"] and r["yearly"][0]["Year"] == 2019
    assert r["holdings"][-1]["ETF"] == "Cash" and r["rebalances"] and r["equity"] and r["drawdown"]
    assert r["lots_total"] == len(r["lots"]) and "leg_no" not in (r["lots"] or [{}])[0]
    assert r["columns"]["yearly"] == ["Year", "Strategy %", f"{eb.BENCHMARK_NAME} %", "Difference (points)"]
    assert r["columns"]["comparison"][0] == "Measure" and set(r["columns"]["holdings"]) == set(r["holdings"][0])
    assert (files.EXPORT_DIR / r["report_file"]).is_file()
    assert client.get(f"/api/etf/reports/{r['report_file']}").status_code == 200
    assert client.get("/api/etf/reports/nothing.xlsx").status_code == 404
    assert client.get("/api/etf/reports/a.csv").status_code == 400


# The late-start warning (pure function).
def test_late_start_note():
    assert etf.late_start_note(dt.date(2020, 1, 1), None).startswith("No ETF passed")
    assert "01-Jun-2020" in etf.late_start_note(dt.date(2020, 1, 1), dt.date(2020, 6, 1))
    assert etf.late_start_note(dt.date(2020, 1, 1), dt.date(2020, 1, 20)) is None


# Check a claim: three backtests next to the claim and Nifty 50, a bar chart and the explanation.
def test_claim_job(client):
    answer = client.post("/api/etf/claim", json={"settings": QUICK, "claimed_pct": 670, "start": "2019-01-01",
                                                 "end": "2022-12-30"})
    assert answer.status_code == 200
    r = client.finished["etf_claim"]["result"]
    lines = [row["Line"] for row in r["table"]]
    assert lines[0] == "Claim" and lines[1] == "My backtest: before costs and tax" and lines[-1] == eb.BENCHMARK_NAME
    assert r["table"][0]["Total return %"] == 670 and r["table"][0]["Final value of Rs 1 lakh"] == 770_000
    assert r["chart"]["data"][0]["y"][-1] == "Nifty 50" and len(r["chart"]["data"][0]["y"]) == len(lines) and len(r["lines"]) == 3 and "percentage points" in r["lines"][0]
    assert r["period_text"].startswith("My backtest ran")
    bad = client.post("/api/etf/claim", json={"settings": QUICK, "claimed_pct": 10, "start": "2022-01-01",
                                              "end": "2021-01-01"})
    assert bad.status_code == 400


# The sweep: 30 runs counted "n of 30", a heatmap, the spread sentence and the best row.
def test_sweep_job(client):
    assert client.post("/api/etf/sweep", json={"settings": QUICK}).status_code == 200
    job = client.finished["etf_sweep"]
    r = job["result"]
    assert r["runs"] == 30 and len(r["rows"]) == 30 and job["steps"][-1][1] == "30 of 30"
    best = r["rows"][r["best"]]
    assert best["CAGR %"] == max(row["CAGR %"] for row in r["rows"]) and "highlighted" in r["best_text"]
    assert r["chart"]["data"][0]["type"] == "heatmap" and r["summary"].startswith("CAGR ranges from")


# The current signal: the hold list with weights (adding up to 100 %) and every ETF's score.
def test_signal(client):
    r = client.post("/api/etf/signal", json={"settings": QUICK}).json()
    assert r["as_of"] == "2022-12-30" and r["last_month_end"] == "2022-11-30"
    assert round(sum(h["weight_pct"] for h in r["hold"]), 1) == 100.0
    assert {"symbol", "score", "rank", "passed", "abs_return_pct"} <= set(r["rows"][0])
    assert "not advice" in r["note"] and r["text"].startswith("Ranked at the close of 30-Dec-2022")


# Every route is listed in the API docs.
def test_routes_listed(client):
    paths = set(client.get("/openapi.json").json()["paths"])
    assert {"/api/etf/options", "/api/etf/validate", "/api/etf/backtest", "/api/etf/reports/{file}", "/api/etf/claim",
            "/api/etf/sweep", "/api/etf/signal", "/api/etf/strategies", "/api/etf/strategies/{strategy_id}"} <= paths


# ---------------------------------------------------------------- with the test database

@pytest.fixture
def db_client(db_url, monkeypatch):
    url = db_url
    monkeypatch.setattr(api_main, "record_error", lambda *a, **k: None)
    monkeypatch.setattr(etf, "get_data", lambda url=None: (DATA, ""))
    return TestClient(api_main.create_app(url=url))


# Save to the Strategy Library, open it again (?strategy=<id>), unknown ids are 404.
def test_save_and_open(db_client):
    saved = db_client.post("/api/etf/strategies", json={"name": "Web ETF top 2", "notes": "test", "settings": QUICK})
    assert saved.status_code == 200, saved.text
    sid = saved.json()["id"]
    opened = db_client.get(f"/api/etf/strategies/{sid}").json()
    assert opened["name"] == "Web ETF top 2" and opened["settings"]["top_k"] == 2 and opened["notes"] == "test"
    assert opened["settings"]["start"] == "2019-06-01"
    weekly = {"symbols": ["GOLDBEES", "MON100", "NIFTYBEES"], "top_k": 3, "lookbacks": [126], "weights": [1],
              "rebalance": "weekly", "safe_asset": "CASH", "start": "2021-06-01", "end": "2022-12-30"}
    sid = db_client.post("/api/etf/strategies", json={"name": "Gold rotation", "settings": weekly}).json()["id"]
    again = db_client.get(f"/api/etf/strategies/{sid}").json()["settings"]
    assert {k: again[k] for k in weekly if k != "symbols"} == {k: v for k, v in weekly.items() if k != "symbols"}
    assert set(weekly["symbols"]) <= set(again["symbols"])
    assert db_client.get("/api/etf/strategies/999999").status_code == 404
    assert db_client.post("/api/etf/strategies", json={"name": "x", "settings": {"top_k": 7}}).status_code == 400
