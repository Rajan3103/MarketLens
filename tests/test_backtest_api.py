"""TestClient tests for marketlens/api/routes/backtest.py (Options Backtester, module 4).

No database: the option minutes come from 5 made-up DEMO days (FiveDays below), saving a
run / a strategy is replaced, and background jobs run at once. The engine itself is tested in test_options_bt*.py.
"""
import datetime as dt

import pytest
from fastapi.testclient import TestClient

from marketlens import config
from marketlens.api import jobs as api_jobs
from marketlens.api import main as api_main
from marketlens.api.routes import backtest as routes
from marketlens.api.routes import downloader as files
from marketlens.backtest import options_bt as ob
from test_options_bt import YearOfMinutes

NO_DB = "postgresql+psycopg://u@127.0.0.1:9/x"


class FiveDays(YearOfMinutes):
    """The first 5 trading days of 2025 (made-up DEMO minutes)."""

    def __init__(self):
        super().__init__()
        self.days = self.days[:5]


class NoData:
    """A database with no option minutes."""

    def __init__(self, *args, **kw):
        pass

    def trading_days(self, start, end):
        return []

    def load_day(self, day, expiry):
        raise AssertionError("nothing should be loaded")


class FakeJob:
    """Stands in for JobContext: remembers progress."""
    def __init__(self):
        self.steps = []

    def progress(self, percent, message=None):
        self.steps.append((percent, message))


@pytest.fixture
def client(monkeypatch, tmp_path):
    """The API with 5 stored DEMO days (2-8 Jan 2025), jobs that run at once, reports in a temporary folder."""
    data = FiveDays()
    monkeypatch.setattr(ob, "StoredOptionData", lambda *a, **k: data)
    monkeypatch.setattr("marketlens.backtest.store.save_run", lambda *a, **k: 7)
    monkeypatch.setattr(api_main, "record_error", lambda *a, **k: None)
    monkeypatch.setattr(files, "EXPORT_DIR", tmp_path / "exports")
    finished = {}

    def start_job(kind, work, params=None, url=None):
        job = FakeJob()
        result = api_jobs._jsonable(work(job, **(params or {})))     # as the real job stores it (JSON only)
        finished[kind] = {"result": result, "steps": job.steps, "params": params}
        return f"{kind}-1"
    monkeypatch.setattr(routes, "start_job", start_job)
    c = TestClient(api_main.create_app(url=NO_DB))
    c.finished, c.data = finished, data
    return c


# The starting form over the stored days, as the page gets it.
def start_form(client) -> dict:
    return client.get("/api/backtest/options").json()["form"]


def test_options_and_starting_form(client):
    body = client.get("/api/backtest/options").json()
    form = body["form"]
    assert form["underlying"] == "NIFTY" and form["start"] == "2025-01-01" and form["end"] == "2025-01-07"
    assert form["quick_kind"] == "straddle" and [leg["option_type"] for leg in form["legs"]] == ["CE", "PE"]
    assert form["legs"][0]["sl"] == 25 and form["legs"][0]["target"] == 0 and form["m2m_sl"] == 0
    assert form["entry_time"] == "09:20" and form["weekdays"] == [0, 1, 2, 3, 4] and form["lot_size"] == 0
    assert [k["id"] for k in body["quick_kinds"]] == ["straddle", "strangle", "premium", "custom"]
    assert {r["id"]: r["unit"] for r in body["strike_rules"]} == {"ATM": "strikes", "PREMIUM": "Rs", "DELTA": ""}
    assert len(body["templates"]) == len(ob.TEMPLATES) and body["strangle_offsets"] == list(range(1, 11))
    assert "not a live trading recommendation" in body["note"]


def test_stored_days(client, monkeypatch):
    body = client.get("/api/backtest/stored", params={"underlying": "nifty"}).json()
    assert body["count"] == 5 and body["first"] == "2025-01-01" and "Stored NIFTY option days: 5" in body["text"]
    monkeypatch.setattr(ob, "StoredOptionData", NoData)
    assert client.get("/api/backtest/stored").json()["text"] == "No NIFTY option minutes stored yet."
    assert client.get("/api/backtest/stored", params={"underlying": "XYZ"}).status_code == 400


def test_template_keeps_underlying_and_dates(client):
    body = client.post("/api/backtest/template", json={"template": "iron_condor", "underlying": "BANKNIFTY",
                                                        "start": "2025-01-02", "end": "2025-01-03"}).json()
    form = body["form"]
    assert form["underlying"] == "BANKNIFTY" and form["start"] == "2025-01-02" and form["m2m_sl"] == 5000
    assert form["quick_kind"] == "custom" and [leg["value"] for leg in form["legs"]] == [4, 8, -4, -8]
    other = lambda name: client.post("/api/backtest/template", json={  # noqa: E731
        "template": name, "start": "2025-01-02", "end": "2025-01-03"}).json()["form"]
    assert other("breakout_buying")["entry_mode"] == "breakout" and len(other("delta_strangle")["legs"]) == 2
    premium = other("premium_strangle")                                     # opens as "Premium based", Rs 50 each
    assert (premium["quick_kind"], premium["ce_premium"], premium["pe_premium"]) == ("premium", 50, 50)
    bad = client.post("/api/backtest/template", json={"template": "nope", "start": "2025-01-02", "end": "2025-01-03"})
    assert bad.status_code == 400 and "Could not load that template" in bad.json()["error"]


# Straddle / strangle / premium keep one SELL CE and one SELL PE; their SL settings stay.
def test_quick_kind_legs(client):
    legs = [{"side": "BUY", "option_type": "CE", "sl": 10}, {"side": "SELL", "option_type": "PE", "sl": 40, "lots": 2}]
    out = client.post("/api/backtest/quick", json={"kind": "strangle", "legs": legs}).json()["legs"]
    assert [(leg["side"], leg["option_type"]) for leg in out] == [("SELL", "CE"), ("SELL", "PE")]
    assert out[0]["sl"] == 40 and out[1]["lots"] == 2                       # the CE copied the other SELL leg
    assert client.post("/api/backtest/quick", json={"kind": "custom", "legs": legs}).json()["legs"] == legs
    assert client.post("/api/backtest/quick", json={"kind": "butterfly"}).status_code == 400


def test_describe_in_words_and_problems(client):
    form = start_form(client)
    body = client.post("/api/backtest/describe", json={"form": form}).json()
    assert body["ok"] is True and body["legs"] == ["SELL 1x CE ATM SL 25%", "SELL 1x PE ATM SL 25%"]
    assert body["lines"][1].startswith("Enters at 09:20, exits by 15:15 IST, on Mon, Tue, Wed, Thu, Fri")
    strangle = client.post("/api/backtest/describe", json={"form": {**form, "quick_kind": "strangle", "ce_offset": 3,
                                                                   "pe_offset": 1}}).json()
    assert strangle["legs"][0].startswith("SELL 1x CE ATM+3") and strangle["legs"][1].startswith("SELL 1x PE ATM-1")
    bad = client.post("/api/backtest/describe", json={"form": {**form, "entry_time": "16:00"}}).json()
    assert bad["ok"] is False and bad["problem"].startswith("Fix this before running: Entry must be after 09:15")
    no_day = client.post("/api/backtest/describe", json={"form": {**form, "weekdays": []}}).json()
    assert no_day["ok"] is False and "weekday" in no_day["problem"]
    trail = {**form["legs"][0], "sl": 0, "trail_x": 5, "trail_y": 5}
    assert "needs a stop loss" in client.post("/api/backtest/describe", json={"form": {
        **form, "quick_kind": "custom", "legs": [trail]}}).json()["problem"]


# Run: a job with "Day n of 5", the shared results plus skipped days, daily M2M, exit reasons and the Excel report.
def test_run_job_and_report(client):
    form = {**start_form(client), "skip_expiry_day": False}
    body = client.post("/api/backtest/run", json={"form": form, "strategy_id": 3}).json()
    assert body == {"job_id": "options_backtest-1", "days": 5}
    done = client.finished["options_backtest"]
    r = done["result"]
    assert done["params"]["strategy_id"] == 3 and (97.0, "Day 5 of 5") in done["steps"]
    assert r["run_id"] == 7 and r["is_demo"] is True and r["days_traded"] + r["skipped_count"] == 5
    assert len(r["mtm"]) == r["days_traded"] and {"max_profit", "max_loss", "expiry"} <= set(r["mtm"][0])
    assert r["weekday_returns"] and sum(d["days"] for d in r["weekday_returns"]) <= r["days_traded"]
    assert r["sim_days"][0]["label"].endswith("-Jan-2025") and sum(e["count"] for e in r["exit_reasons"]) == len(r["trades"])
    assert r["form"]["quick_kind"] == "straddle" and r["metrics"] and r["note"].startswith("Historical analysis")
    report = client.get(f"/api/backtest/reports/{r['report_file']}")
    assert report.status_code == 200 and report.content[:2] == b"PK"            # an Excel file is a zip
    assert client.get("/api/backtest/reports/x.csv").status_code == 400
    assert client.get("/api/backtest/reports/gone.xlsx").status_code == 404


# The legs a run uses follow the strategy type; the SL typed on a leg stays.
@pytest.mark.parametrize("changes, legs", [
    ({"quick_kind": "straddle"}, [("SELL", "CE", "ATM", 0), ("SELL", "PE", "ATM", 0)]),
    ({"quick_kind": "strangle", "ce_offset": 3, "pe_offset": 2}, [("SELL", "CE", "ATM", 3), ("SELL", "PE", "ATM", -2)]),
    ({"quick_kind": "premium", "ce_premium": 100, "pe_premium": 120},
     [("SELL", "CE", "PREMIUM", 100), ("SELL", "PE", "PREMIUM", 120)])])
def test_run_strategy_types(client, changes, legs):
    form = {**start_form(client), **changes, "skip_expiry_day": False}
    form["legs"][0]["sl"] = 35
    assert client.post("/api/backtest/run", json={"form": form}).status_code == 200
    used = client.finished["options_backtest"]
    settings = routes.form_to_settings(used["result"]["form"])
    assert [(leg.side, leg.option_type, leg.strike_rule, leg.value) for leg in settings.legs] == legs
    assert settings.legs[0].sl == 35 and used["result"]["days_traded"] == 5


def test_run_refused(client, monkeypatch):
    form = start_form(client)
    bad = client.post("/api/backtest/run", json={"form": {**form, "legs": []}})
    assert bad.status_code == 400 and "Add at least one leg" in bad.json()["error"]
    monkeypatch.setattr(ob, "StoredOptionData", NoData)
    missing = client.post("/api/backtest/run", json={"form": form})
    assert missing.status_code == 409 and "Download them first" in missing.json()["error"]

    def down(*a, **k):
        raise ConnectionError("no database")
    monkeypatch.setattr(ob, "StoredOptionData", down)
    assert client.post("/api/backtest/run", json={"form": form}).status_code == 503


def test_save_links_the_run(client, monkeypatch):
    saved, linked = [], []
    monkeypatch.setattr(ob, "save_backtest_strategy", lambda name, s, url=None: saved.append((name, s)) or 12)
    monkeypatch.setattr("marketlens.library.link_run", lambda run_id, sid, url=None: linked.append((run_id, sid)))
    body = client.post("/api/backtest/strategies", json={"name": " My straddle ", "form": start_form(client),
                                                         "run_id": 7}).json()
    assert body.get("id") == 12, body
    assert body["text"].startswith("Saved 'My straddle' (id 12)") and linked == [(7, 12)]
    assert saved[0][1].legs[0].sl == 25
    assert client.post("/api/backtest/strategies", json={"name": "", "form": {}}).status_code == 400


def test_open_saved_strategies(client, monkeypatch):
    settings = ob.template_settings("delta_strangle", "NIFTY", dt.date(2025, 1, 1), dt.date(2025, 1, 7))
    rows = {1: {"id": 1, "name": "Delta strangle", "params": {**settings.to_params(), "source": "options_backtester"},
                "legs": []},
            2: {"id": 2, "name": "From builder", "params": {"underlying": "NIFTY", "spot_at_save": 24_010},
                "legs": [{"action": "SELL", "instrument_kind": "CE", "lots": 1, "params": {"strike": 24_100}},
                         {"action": "SELL", "instrument_kind": "PE", "lots": 1, "params": {"strike": 23_900}},
                         {"action": "BUY", "instrument_kind": "FUT", "lots": 1, "params": {}}]},
            3: {"id": 3, "name": "Momentum", "params": {"source": "momentum_engine"}, "legs": []}}

    def get_strategy(sid, url=None):
        if sid not in rows:
            raise ValueError(f"No strategy with id {sid}")
        return rows[sid]
    monkeypatch.setattr("marketlens.library.get_strategy", get_strategy)
    opened = client.get("/api/backtest/strategies/1").json()
    assert opened["kind"] == "backtester" and opened["form"]["legs"][0]["strike_rule"] == "DELTA"
    assert opened["form"]["name"] == "Delta strangle" and "Press Run" in opened["text"]
    builder = client.get("/api/backtest/strategies/2").json()
    assert builder["kind"] == "builder" and builder["quick_kind"] == "strangle" and builder["leg_count"] == 3
    assert [leg["value"] for leg in builder["legs"]] == [2, -2] and "built at spot 24,010" in builder["text"]
    assert client.get("/api/backtest/strategies/3").status_code == 400
    assert client.get("/api/backtest/strategies/9").status_code == 404


# Without keys the form still loads, with the note that the stored data is DEMO data.
def test_without_keys(client, monkeypatch):
    for name, value in {"DHAN_CLIENT_ID": "", "DHAN_ACCESS_TOKEN": "", "DEMO_MODE": True}.items():
        monkeypatch.setattr(config, name, value)
    body = client.get("/api/backtest/options").json()
    assert body["demo"] is True and "Dhan key not set" in body["key_note"]
