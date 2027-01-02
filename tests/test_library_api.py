"""TestClient tests for marketlens/api/routes/library.py (module 10, Analytics & Strategy Library).

Most use made-up trades and no database; the last ones use TEST_DATABASE_URL (skipped when it is not set), never the
real database. Screenshots go to a temporary folder.
"""
import datetime as dt
import json

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from marketlens import config
from marketlens import library as lib
from marketlens.api import main as api_main
from marketlens.api.routes import library as routes
from marketlens.broker.candles import IST
from tests.test_library import options_strategy

NO_DB = "postgresql+psycopg://nobody@127.0.0.1:1/never"
PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 20
T0 = dt.datetime(2026, 10, 27, 10, 0, tzinfo=IST)

STRATEGIES = {
    1: {"id": 1, "name": "Straddle 920", "kind": "options", "description": None, "tags": [], "is_active": True,
        "params": {"source": "options_backtester", "underlying": "NIFTY"}, "legs": []},
    2: {"id": 2, "name": "ETF top 2", "kind": "etf", "description": None, "tags": [], "is_active": True,
        "params": {"source": "etf_momentum"}, "legs": []},
}


# Three closed trades and one open one, in all_trades() layout.
def fake_trades() -> pd.DataFrame:
    rows = []
    for n, (source, pnl, day) in enumerate([("paper", 1200.0, 26), ("forward", -500.0, 27), ("simulator", 300.0, 20),
                                             ("paper", None, 28)]):
        when = dt.datetime(2026, 10, day, 9, 20, tzinfo=IST)
        rows.append({"key": f"order:{n + 1}", "source": source, "mode": "paper", "strategy_id": 1,
                     "strategy": "Straddle 920", "symbol": "RELIANCE", "side": "BUY", "qty": 10, "entry_time": when,
                     "entry_price": 100.0, "exit_time": when if pnl is not None else pd.NaT,
                     "exit_price": 110.0 if pnl is not None else None, "gross_pnl": pnl, "costs": 10.0,
                     "net_pnl": pnl, "status": "closed" if pnl is not None else "open", "date": when.date()})
    return pd.DataFrame(rows, columns=lib.TRADE_COLUMNS)


# The API without keys or a database, with screenshots in tmp_path.
@pytest.fixture
def client(monkeypatch, tmp_path):
    monkeypatch.setattr("marketlens.db.connection_status", lambda url=None: (True, "ok"))
    monkeypatch.setattr(api_main, "record_error", lambda *a, **k: None)
    monkeypatch.setattr(routes, "has_keys", lambda: False)
    monkeypatch.setattr(lib, "JOURNAL_DIR", tmp_path / "journal")
    return TestClient(api_main.create_app(url=NO_DB))


# Four made-up trades (paper +1200, forward -500, simulator +300, one open); saved notes are remembered in .saved.
@pytest.fixture
def trades(client, monkeypatch):
    notes = {"order:1": {"key": "order:1", "notes": "plan followed", "tags": ["setup:Breakout", "old"], "rating": 4,
                         "screenshot": None}}

    def save(trade, text="", tags=None, rating=None, screenshot_path=None, url=None):
        old = notes.get(trade["key"], {})
        notes[trade["key"]] = {"key": trade["key"], "notes": text, "tags": tags, "rating": rating,
                               "screenshot": screenshot_path or old.get("screenshot")}
        return 1
    monkeypatch.setattr(lib, "all_trades", lambda url=None: fake_trades())
    monkeypatch.setattr(lib, "load_journal", lambda url=None: pd.DataFrame(notes.values()))
    monkeypatch.setattr(lib, "save_journal", save)
    monkeypatch.setattr(lib, "nifty_closes", lambda start, end, url=None: None)
    client.saved = notes
    return client


def test_options(client, monkeypatch):
    monkeypatch.setattr(config, "DHAN_CLIENT_ID", "")
    monkeypatch.setattr(config, "DHAN_ACCESS_TOKEN", "")
    monkeypatch.setattr(config, "TRADING_MODE", "paper")
    body = client.get("/api/library/options").json()
    assert body["mode"]["live"] is False and "PAPER" in body["mode"]["text"]
    assert "DHAN_CLIENT_ID" in body["key_note"] and "PAPER positions" in body["key_note"]
    assert [g["label"] for g in body["groups"]] == ["Options", "Signals", "Momentum", "ETF"]
    assert body["capital"] == float(config.PAPER_CAPITAL) and "Breakout" in body["tag_groups"]["setup"]


def test_database_down_is_a_readable_503(client):
    for path in ("strategies", "strategies/1", "journal", "performance", "export?ids=1"):
        answer = client.get(f"/api/library/{path}")
        assert answer.status_code == 503 and "PostgreSQL" in answer.json()["error"], path


# The detail Sheet: settings, legs, and which 'Open in' links work for an options and an ETF strategy.
def test_strategy_details_and_links(client, monkeypatch):
    monkeypatch.setattr(lib, "get_strategy", lambda sid, url=None: {**STRATEGIES[sid], "created_at": T0, "updated_at": T0})
    body = client.get("/api/library/strategies/1").json()
    links = {x["id"]: x for x in body["links"]}
    assert links["backtest"]["href"] == "/options-backtester?strategy=1"
    assert links["simulator"]["href"] == "/option-simulator?strategy=1"
    assert links["forward"]["href"] == "/forward-test?strategy=1" and links["live"]["href"] == "/live-trading?strategy=1"
    assert {"name": "underlying", "value": "NIFTY"} in body["settings"]
    etf = {x["id"]: x for x in client.get("/api/library/strategies/2").json()["links"]}
    assert etf["backtest"]["href"] == "/etf-momentum?strategy=2"
    assert etf["simulator"]["href"] is None and etf["simulator"]["why"]
    assert etf["forward"]["href"] is None and etf["live"]["href"] == "/live-trading?strategy=2"


# Each kind of strategy opens on the page that made it, with ?strategy=<id>.
@pytest.mark.parametrize("source, page", [
    ("options_backtester", "options-backtester"), ("strategy_builder", "options-backtester"),
    ("signals_builder", "signals-builder"), ("momentum_engine", "momentum-engine"), ("etf_momentum", "etf-momentum")])
def test_backtest_link(source, page):
    assert routes.links_for(7, source)[0]["href"] == f"/{page}?strategy=7"


# Groups become one line per value; legs are left out only when they have their own table.
def test_setting_rows():
    params = {"legs": [1], "costs": {"dp_charge": 12.5}, "on": True, "top_k": None}
    assert routes.setting_rows(params, True) == [{"name": "costs: dp charge", "value": "12.5"},
                                                 {"name": "on", "value": "Yes"}, {"name": "top k", "value": "–"}]
    assert routes.setting_rows(params, False)[0] == {"name": "legs", "value": "[1]"}


# Every source the library knows belongs to one filter; a missing backtest page always says why.
def test_every_source_has_a_group_and_page():
    for source in lib.SOURCES:
        can = lib.actions_for(source)
        assert routes.group_of(source) != "other" and bool(can["backtest"]) != ("backtest" in can["why"])
    assert routes.group_of(None) == "other"


@pytest.mark.parametrize("text, message", [
    ("{nope", "Not a JSON"), ('{"format": "x"}', "not exported"),
    (json.dumps({"format": lib.EXPORT_FORMAT, "strategies": [{"name": "A", "kind": "crypto"}]}), "unknown type"),
    (json.dumps({"format": lib.EXPORT_FORMAT, "strategies": [{"name": "A", "kind": "options", "legs": [{"lots": 1}]}]}),
     "leg without"),
    (json.dumps({"format": lib.EXPORT_FORMAT, "strategies": [{"name": "A", "kind": "options", "legs": {"a": 1}}]}),
     "cannot read")])
def test_import_refuses_a_bad_file(client, text, message):
    for path in ("import/preview", "import"):
        answer = client.post(f"/api/library/{path}", json={"text": text})
        assert answer.status_code == 400 and message in answer.json()["error"]


def test_export_needs_ids(client):
    assert client.get("/api/library/export?ids=").status_code == 400
    assert client.get("/api/library/export?ids=a").status_code == 400


# Paper holdings: 2 TCS bought at 3000, now 3100, yesterday 3050 -> P&L 200 (3.33 %), today 100.
def test_paper_holdings(client, monkeypatch):
    rows = pd.DataFrame([{"symbol": "TCS", "kind": "Holding", "qty": 2, "avg_price": 3000.0, "ltp": 3100.0,
                          "prev_close": 3050.0, "realized_pnl": 0.0, "opened_today": False, "strategy": "Swing",
                          "source": "PAPER"}])
    saved = []
    monkeypatch.setattr(lib, "paper_rows", lambda url=None: rows)
    monkeypatch.setattr(lib, "stored_prev_close", lambda r, day=None, url=None: r)
    monkeypatch.setattr(lib, "save_snapshot", lambda view, mode, day=None, url=None: saved.append(mode))
    monkeypatch.setattr(lib, "snapshot_history", lambda mode, url=None: pd.DataFrame(
        {"date": [dt.date(2026, 10, 27), dt.date(2026, 10, 28)], "invested": [6000.0] * 2, "value": [6100.0, 6200.0]}))
    body = client.post("/api/library/holdings").json()
    out = body["result"]
    assert body["job_id"] is None and out["mode"] == "paper" and saved == ["paper"]
    assert out["totals"]["invested"] == 6000 and out["totals"]["current_value"] == 6200
    assert out["totals"]["day_pnl"] == 100 and out["totals"]["total_pnl_pct"] == 3.33
    assert out["rows"][0]["symbol"] == "TCS" and out["allocation"][0]["share_pct"] == 100
    assert out["allocation_chart"]["data"][0]["type"] == "pie" and len(out["history_chart"]["data"]) == 2

    # an empty account saves no snapshot; a snapshot that cannot be saved is only a warning
    monkeypatch.setattr(lib, "save_snapshot", lambda *a, **k: 1 / 0)
    assert client.post("/api/library/holdings").json()["result"]["warnings"]
    monkeypatch.setattr(lib, "paper_rows", lambda url=None: rows.iloc[:0])
    empty = client.post("/api/library/holdings").json()["result"]
    assert empty["rows"] == [] and empty["warnings"] == [] and empty["totals"]["total_pnl_pct"] is None


# With Dhan keys the read is a background job; its params carry no key and no database address.
def test_dhan_holdings_are_a_job(client, monkeypatch):
    class FakeDhan:
        def get_holdings(self):
            return pd.DataFrame()

        def get_positions(self):
            return pd.DataFrame()

        def get_quote(self, symbols):
            return {}
    started, steps = {}, []
    monkeypatch.setattr(routes, "has_keys", lambda: True)
    monkeypatch.setattr(routes, "start_job", lambda kind, work, params=None, url=None:
                        started.update(kind=kind, work=work, params=params) or "job-1")
    assert client.post("/api/library/holdings").json() == {"job_id": "job-1", "result": None}
    assert started["params"] == {}
    monkeypatch.setattr("marketlens.broker.dhan_data.DhanDataClient", FakeDhan)
    monkeypatch.setattr(lib, "dhan_rows", lambda h, p: pd.DataFrame([
        {"symbol": s, "kind": "Holding", "qty": 1, "avg_price": 100.0, "ltp": 110.0, "prev_close": 105.0,
         "realized_pnl": 0.0, "opened_today": False, "strategy": "", "source": "DHAN"} for s in ("TCS", "INFY")]))
    monkeypatch.setattr(lib, "add_quotes", lambda rows, quote: [quote([s]) for s in rows["symbol"]] and rows)
    monkeypatch.setattr(lib, "stored_prev_close", lambda r, day=None, url=None: r)
    monkeypatch.setattr(lib, "save_snapshot", lambda *a, **k: None)
    monkeypatch.setattr(lib, "snapshot_history", lambda mode, url=None: pd.DataFrame())

    class Job:
        def progress(self, percent, text=None):
            steps.append(text)
    out = started["work"](Job())
    assert out["mode"] == "live" and out["totals"]["total_pnl"] == 20 and "Price 2 of 2" in steps


def test_journal_filters_totals_and_stats(trades):
    body = trades.get("/api/library/journal").json()
    assert body["total"] == 4 and body["totals"]["trades"] == 4 and body["totals"]["closed"] == 3
    assert body["totals"]["net_pnl"] == 1000 and body["totals"]["win_rate_pct"] == 66.7 and body["totals"]["costs"] == 40
    assert body["first_day"] == "2026-10-20" and body["last_day"] == "2026-10-28"
    row = next(r for r in body["rows"] if r["key"] == "order:1")
    assert row["rating"] == 4 and row["tag_groups"]["setup"] == ["Breakout"] and row["source_label"] == "Paper"
    assert set(body["stats"]) == {"tag", "weekday", "strategy"}
    assert body["stats"]["strategy"]["columns"][0] == "Strategy" and body["stats"]["strategy"]["chart"]
    assert trades.get("/api/library/journal?sources=forward,simulator").json()["totals"]["trades"] == 2
    assert trades.get("/api/library/journal?result=win&symbol=relia").json()["totals"]["trades"] == 2
    assert trades.get("/api/library/journal", params={"tags": "setup:Breakout\nold"}).json()["totals"]["trades"] == 1
    assert trades.get("/api/library/journal", params={"strategies": "Nobody"}).json()["rows"] == []
    assert trades.get("/api/library/journal?start=2026-10-27&end=2026-10-27").json()["totals"]["trades"] == 1
    assert trades.get("/api/library/journal?result=maybe").status_code == 400
    assert trades.get("/api/library/journal?sources=mars").status_code == 400


def test_journal_without_trades(trades, monkeypatch):
    monkeypatch.setattr(lib, "all_trades", lambda url=None: pd.DataFrame(columns=lib.TRADE_COLUMNS))
    body = trades.get("/api/library/journal").json()
    assert body["total"] == 0 and body["totals"] is None


def test_save_note(trades):
    note = {"key": "order:1", "notes": "edited", "setup": ["Pullback"], "mistake": ["FOMO entry"], "rating": 0}
    assert trades.post("/api/library/journal", json=note).json()["text"] == "Saved."
    saved = trades.saved["order:1"]
    assert saved["notes"] == "edited" and saved["rating"] is None                    # 0 stars = no rating
    assert set(saved["tags"]) == {"setup:Pullback", "mistake:FOMO entry", "old"}     # a tag outside the groups stays
    assert trades.post("/api/library/journal", json={**note, "rating": 6}).status_code in (400, 422)
    assert trades.post("/api/library/journal", json={**note, "key": "order:99"}).status_code == 404


# Upload keeps the note, the picture comes back, and the answer never shows the folder on disk.
def test_screenshot(trades, tmp_path):
    url = "/api/library/journal/screenshot"
    assert trades.get(f"{url}?key=order:1").status_code == 404
    answer = trades.post(f"{url}?key=order:1&name=chart.PNG", content=PNG)
    assert answer.status_code == 200 and answer.json()["screenshot"].endswith(".png")
    assert trades.saved["order:1"]["notes"] == "plan followed" and trades.saved["order:1"]["rating"] == 4
    picture = trades.get(f"{url}?key=order:1")
    assert picture.content == PNG and picture.headers["content-type"] == "image/png"
    assert str(tmp_path) not in trades.get("/api/library/journal").text
    assert trades.post(f"{url}?key=order:1&name=a.png", content=b"<html>").status_code == 400
    assert trades.post(f"{url}?key=order:1&name=a.exe", content=PNG).status_code == 400
    assert trades.post(f"{url}?key=order:1&name=a.png", content=PNG + b"0" * (10 * 1024 * 1024)).status_code == 413
    outside = tmp_path / "secret.png"                                    # a saved path outside data/journal
    outside.write_bytes(PNG)
    trades.saved["order:1"]["screenshot"] = str(outside)
    assert trades.get(f"{url}?key=order:1").status_code == 404


def test_performance(trades, monkeypatch):
    body = trades.get("/api/library/performance?capital=100000").json()
    m = body["metrics"]
    assert m["total_pnl"] == 700 and m["return_pct"] == pytest.approx(0.7) and m["costs"] == 20 and m["trades"] == 2
    assert body["benchmarks"] == [] and "NIFTYBEES" in body["benchmark_note"]
    assert body["month_heatmap"] and body["day_heatmap"] and len(body["by_source"]) == 2
    assert body["equity"][-1]["value"] == 100_700
    assert m["best_day"] == 1200 and m["worst_day"] == -500
    everything = trades.get("/api/library/performance?sources=paper,forward,live,simulator").json()
    assert everything["metrics"]["total_pnl"] == 1000                # with the simulator trade of +300
    assert trades.get("/api/library/performance?sources=").json()["empty"] is True
    assert trades.get("/api/library/performance?capital=5").status_code == 400
    closes = pd.Series([100.0, 110.0], index=[dt.date(2026, 10, 26), dt.date(2026, 10, 27)])
    monkeypatch.setattr(lib, "nifty_closes", lambda start, end, url=None: closes)
    body = trades.get("/api/library/performance").json()
    assert body["benchmark_note"] is None and body["benchmarks"][0]["points"]


# ---------------------------------------------------------------- with the test database

def test_library_round_trip(db_url, db_session):
    sid = options_strategy(db_url)
    client = TestClient(api_main.create_app(url=db_url))
    row = client.get("/api/library/strategies").json()["rows"][0]
    assert row["id"] == sid and row["group"] == "options"
    copy = client.post(f"/api/library/strategies/{sid}/duplicate", json={"name": "Copy A"}).json()
    assert copy["name"] == "Copy A" and "Copied to" in copy["text"]
    assert client.post(f"/api/library/strategies/{copy['id']}/rename", json={"name": "Copy B"}).json()["name"] == "Copy B"
    assert client.post(f"/api/library/strategies/{copy['id']}/rename", json={"name": "Straddle 920"}).status_code == 400

    file = client.get(f"/api/library/export?ids={sid},{copy['id']}&format=json")
    assert "marketlens_strategies_" in file.headers["content-disposition"]
    preview = client.post("/api/library/import/preview", json={"text": file.text}).json()["rows"]
    assert len(preview) == 2 and all(p["taken"] and p["legs"] == 2 for p in preview)
    added = client.post("/api/library/import", json={"text": file.text}).json()["added"]
    assert {a["name"] for a in added} == {"Straddle 920 (2)", "Copy B (2)"}

    wrong = client.post(f"/api/library/strategies/{copy['id']}/delete", json={"name": "copy b"})
    assert wrong.status_code == 400 and "exact name" in wrong.json()["error"]
    assert "Deleted" in client.post(f"/api/library/strategies/{copy['id']}/delete", json={"name": "Copy B"}).json()["text"]
    assert client.get(f"/api/library/strategies/{copy['id']}").status_code == 404
    assert client.get("/api/library/export?ids=9999").status_code in (400, 404)


def test_empty_database(db_url, db_session, monkeypatch):
    monkeypatch.setattr(routes, "has_keys", lambda: False)
    client = TestClient(api_main.create_app(url=db_url))
    assert client.get("/api/library/strategies").json()["rows"] == []
    assert client.get("/api/library/journal").json()["total"] == 0
    assert client.get("/api/library/performance").json()["empty"] is True
    assert client.post("/api/library/holdings").json()["result"]["rows"] == []


def test_ready_made_api(db_url, db_session):
    client = TestClient(api_main.create_app(url=db_url))
    rows = client.get("/api/library/ready-made").json()["rows"]
    assert len(rows) == 14 and all(r["strategy_id"] is None for r in rows)
    assert any(r["name"] == "Long strangle (ATM ± 2)" and r["legs"] == "BUY CE ATM+2 · BUY PE ATM-2" for r in rows)
    answer = client.post("/api/library/ready-made", json={"keys": ["long_strangle"]}).json()
    assert answer["added"][0]["name"] == "Long strangle (ATM ± 2)" and answer["text"].startswith("Added 1")
    assert client.post("/api/library/ready-made", json={"keys": ["long_strangle"]}).json()["added"] == []
    listed = client.get("/api/library/strategies").json()["rows"]
    assert [r["name"] for r in listed] == ["Long strangle (ATM ± 2)"]
    bad = client.post("/api/library/ready-made", json={"keys": ["nope"]})
    assert bad.status_code == 400 and "Unknown ready-made" in bad.json()["error"]


def test_ready_made_without_database(client):
    answer = client.get("/api/library/ready-made")
    assert answer.status_code == 503


# ---------------------------------------------------------------- backtest vs reality and risk

def test_reality(client, monkeypatch):
    from marketlens import analytics
    answer = {"rows": [{"strategy_id": 1, "reality": "forward"}], "summary": {"compared": 1}, "rules": {}}
    monkeypatch.setattr(analytics, "backtest_vs_reality", lambda url=None: answer)
    body = client.get("/api/library/reality").json()
    assert body["rows"] == answer["rows"] and body["note"] == routes.NOTE and "Days are compared" in body["text"]


def test_reality_without_database(client):
    assert client.get("/api/library/reality").status_code == 503


# Paper risk: TCS worth Rs 6,200 and one sold option; stored prices are not there, so beta is blank.
def test_paper_risk(client, monkeypatch):
    rows = pd.DataFrame([
        {"symbol": s, "kind": "Position", "qty": q, "avg_price": 3000.0, "ltp": p, "prev_close": None,
         "realized_pnl": 0.0, "opened_today": False, "strategy": "", "source": "PAPER"}
        for s, q, p in (("TCS", 2, 3100.0), ("NIFTY 25000 CE", -65, 100.0))])
    monkeypatch.setattr(lib, "paper_rows", lambda url=None: rows)
    monkeypatch.setattr(lib, "stored_prev_close", lambda r, day=None, url=None: r)
    monkeypatch.setattr("marketlens.analytics.load_closes", lambda symbols, end=None, url=None: pd.DataFrame())
    body = client.post("/api/library/risk", json={"max_stock_pct": 30}).json()
    out = body["result"]
    assert body["job_id"] is None and out["mode"] == "paper" and out["note"] == routes.NOTE
    assert out["limits"] == {"max_stock_pct": 30, "max_sector_pct": 35}
    assert out["concentration"]["count"] == 1 and out["concentration"]["warnings"]       # TCS is 100 % (over 30)
    assert out["market"]["beta"] is None and out["market"]["missing"] == ["TCS"]
    assert out["derivatives"][0]["symbol"] == "NIFTY 25000 CE"
    assert client.post("/api/library/risk", json={"max_stock_pct": 0}).status_code == 400


# With Dhan keys the risk read is a background job, like the holdings.
def test_dhan_risk_is_a_job(client, monkeypatch):
    started = {}
    monkeypatch.setattr(routes, "has_keys", lambda: True)
    monkeypatch.setattr(routes, "start_job", lambda kind, work, params=None, url=None:
                        started.update(kind=kind, work=work, params=params) or "job-2")
    assert client.post("/api/library/risk", json={}).json() == {"job_id": "job-2", "result": None}
    assert started["kind"] == "library_risk" and started["params"] == {}
    monkeypatch.setattr(routes, "read_view", lambda live, today, url=None, progress=None: lib.holdings_view(
        pd.DataFrame(columns=lib.HOLDING_COLUMNS)))
    steps = []

    class Job:
        def progress(self, percent, text=None):
            steps.append(text)
    out = started["work"](Job())
    assert out["mode"] == "live" and out["concentration"]["count"] == 0 and steps


def test_reality_and_risk_on_an_empty_database(db_url, db_session, monkeypatch):
    monkeypatch.setattr(routes, "has_keys", lambda: False)
    client = TestClient(api_main.create_app(url=db_url))
    assert client.get("/api/library/reality").json()["rows"] == []
    out = client.post("/api/library/risk", json={}).json()["result"]
    assert out["concentration"]["count"] == 0 and out["market"]["beta"] is None


# The four made-up trades: paper +1200 (26 Oct), forward -500 (27 Oct), simulator +300 (20 Oct), one open.
def test_calendar(trades):
    body = trades.get("/api/library/calendar").json()
    assert [d["date"] for d in body["days"]] == ["2026-10-26", "2026-10-27"]       # simulator left out by default
    assert body["summary"]["total"] == 700 and body["months"][0]["month"] == "2026-10"
    assert body["day_trades"] is None and body["note"] == routes.NOTE
    day = trades.get("/api/library/calendar?day=2026-10-26").json()
    assert [t["key"] for t in day["day_trades"]] == ["order:1"] and day["day"] == "2026-10-26"
    assert day["day_trades"][0]["source_label"] == "Paper" and "screenshot" in day["day_trades"][0]
    assert trades.get("/api/library/calendar?day=2026-10-21").json()["day_trades"] == []
    sim = trades.get("/api/library/calendar?sources=simulator").json()
    assert sim["summary"]["total"] == 300
    assert trades.get("/api/library/calendar?sources=crypto").status_code == 400
    assert trades.get("/api/library/calendar?day=soon").status_code == 400


def test_calendar_without_trades(trades, monkeypatch):
    monkeypatch.setattr(lib, "all_trades", lambda url=None: fake_trades().iloc[:0])
    body = trades.get("/api/library/calendar?day=2026-10-26").json()
    assert body["days"] == [] and body["summary"] is None and body["day_trades"] == []


def test_calendar_without_database(client):
    assert client.get("/api/library/calendar").status_code == 503
