"""TestClient tests for marketlens/api/routes/downloader.py (the Historical Data Downloader page).

No internet and no database: the DEMO option client has a fixed spot, background jobs run at once with a stand-in,
and the ingest functions that read or write the database are replaced by small made-up tables. The ingest
functions themselves are tested in test_ingest_*.py on TEST_DATABASE_URL.
"""
import datetime as dt

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from marketlens import config
from marketlens.api import jobs as api_jobs
from marketlens.api import main as api_main
from marketlens.api.routes import downloader as routes
from marketlens.api.routes import options as oc
from marketlens.broker import dhan_instruments
from marketlens.broker.candles import IST
from marketlens.broker.dhan_instruments import Security
from marketlens.ingest import historical, options as ingest_options, prices as ingest_prices, stored as ingest_stored
from tests.test_options_api import NO_DB, demo_client


class FakeJob:
    """Stands in for JobContext: remembers progress."""
    def __init__(self):
        self.steps = []

    def progress(self, percent, message=None):
        self.steps.append((percent, message))


@pytest.fixture
def client(monkeypatch, tmp_path):
    """The API with the DEMO chain, jobs that run at once and exports written to a temporary folder."""
    oc.CACHE.clear()
    made = demo_client()
    monkeypatch.setattr(oc, "_client", lambda: made)
    monkeypatch.setattr(api_main, "record_error", lambda *a, **k: None)
    monkeypatch.setattr(routes, "EXPORT_DIR", tmp_path / "exports")
    finished = {}

    def start_job(kind, work, params=None, url=None):
        job = FakeJob()
        try:
            result = api_jobs._jsonable(work(job, **(params or {})))   # as the real job stores it (JSON only)
        except ValueError as err:                      # what the job page would show
            result = {"error": str(err)}
        finished[kind] = {"result": result, "steps": job.steps, "params": params}
        return f"{kind}-1"
    monkeypatch.setattr(routes, "start_job", start_job)
    c = TestClient(api_main.create_app(url=NO_DB))
    c.finished, c.tmp = finished, tmp_path
    yield c
    oc.CACHE.clear()


# A made-up stored day: strikes 24900..25100, CE and PE, 30 one-minute bars from 09:15, spot 25010.
def fake_day(day=dt.date(2026, 1, 2), demo=True):
    rows = []
    start = dt.datetime.combine(day, dt.time(9, 15), tzinfo=IST)
    for minute in range(30):
        ts = pd.Timestamp(start + dt.timedelta(minutes=minute))
        for strike in (24900.0, 25000.0, 25100.0):
            for opt in ("CE", "PE"):
                price = 100 + minute + (strike - 25000) / 10 * (1 if opt == "PE" else -1)
                rows.append({"ts": ts, "strike": strike, "option_type": opt, "open": price, "high": price + 1,
                             "low": price - 1, "close": price, "volume": 10, "oi": 1000, "iv": 14.0,
                             "spot": 25010.0 + minute, "is_demo": demo})
    df = pd.DataFrame(rows)
    df.attrs["expiry"] = dt.date(2026, 1, 6)
    return df


def test_status_lists_every_choice(client):
    body = client.get("/api/downloader/status").json()
    assert body["demo"] is True and body["dhan"] is True and "Dhan key not set" in body["key_note"]
    assert [u["name"] for u in body["underlyings"]] == ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX"]
    assert body["underlyings"][0]["label"] == "NIFTY - Nifty 50"
    assert body["intervals"] == [1, 5, 15, 25, 60] and body["default_timeframe"] == "5 min"
    assert {u["name"]: u["count"] > 0 for u in body["universes"]} == {"nifty50": True, "nifty200": True, "etfs": True}
    assert "20-Nov-2024" in body["weekly_help"] and "90-day pieces" in body["intraday_note"]


# Cards and the 11 Streamlit columns; PCR is over the whole chain, not only the rows shown.
def test_chain_preview(client):
    body = client.get("/api/downloader/chain", params={"width": 5}).json()
    day = dt.date.fromisoformat(body["expiry"])
    table = demo_client().get_option_chain("NIFTY", day).table
    assert body["pcr"] == pytest.approx(table["pe_oi"].sum() / table["ce_oi"].sum(), abs=0.01)
    assert len(body["rows"]) == 11 and sum(r["is_atm"] for r in body["rows"]) == 1
    assert [c["label"] for c in body["columns"]][5] == "Strike" and body["days_left"] == (day - dt.date.today()).days
    assert body["file_name"].startswith("DEMO_NIFTY_chain_") and body["expiries"][0]["date"] == body["expiry"]
    assert client.get("/api/downloader/chain", params={"expiry": "2020-01-02"}).status_code == 400
    assert client.get("/api/downloader/chain", params={"width": 30}).status_code == 400


def test_chain_download_has_every_row(client):
    expiry = client.get("/api/downloader/chain").json()["expiry"]
    answer = client.get("/api/downloader/chain/download", params={"expiry": expiry, "format": "csv"})
    assert answer.status_code == 200 and f"DEMO_NIFTY_chain_{expiry}.csv" in answer.headers["content-disposition"]
    header = answer.text.splitlines()[0]
    assert all(col in header for col in ("underlying", "expiry", "spot", "source"))
    assert client.get("/api/downloader/chain/download", params={"expiry": expiry, "format": "pdf"}).status_code == 400


def test_snapshot_saved_and_database_down(client, monkeypatch):
    ts = dt.datetime(2026, 1, 2, 11, 5, tzinfo=IST)
    monkeypatch.setattr(ingest_options, "snapshot_option_chain", lambda u, e, client=None, url=None: {
        "source": "DEMO", "underlying": u, "expiry": dt.date(2026, 1, 6), "ts": ts, "spot": 25010, "rows": 80})
    body = client.post("/api/downloader/chain/snapshot", json={"underlying": "NIFTY"}).json()
    assert body["text"] == "Saved 80 quotes at 11:05 (DEMO)." and body["expiry"] == "2026-01-06"

    def down(*a, **k):
        raise ConnectionError("no database")
    monkeypatch.setattr(ingest_options, "snapshot_option_chain", down)
    answer = client.post("/api/downloader/chain/snapshot", json={})
    assert answer.status_code == 503 and "PostgreSQL" in answer.json()["error"]


def test_expired_info_estimate_and_stored_days(client, monkeypatch):
    monkeypatch.setattr(ingest_options, "stored_days", lambda u, s, e, url=None: [dt.date(2026, 1, 2)])
    body = client.get("/api/downloader/expired/info", params={
        "start": "2026-01-01", "end": "2026-01-07", "width": 2, "option_types": "CE"}).json()
    assert body["series"] == 5 and body["weekdays"] == 5 and body["bars"] == 5 * 5 * 375
    assert "ATM-2 .. ATM+2" in body["text"] and body["days"][0]["date"] == "2026-01-02" and body["db"] is True
    wrong = client.get("/api/downloader/expired/info", params={"start": "2026-01-01", "end": "2026-01-02",
                                                                "option_types": "XX"})
    assert wrong.status_code == 400 and "CE, PE" in wrong.json()["error"]


# Download and store: a job; progress shows "done of total · the piece"; the summary is the Streamlit line.
def test_expired_download_job(client, monkeypatch):
    asked = {}

    def download(u, start, end, flag, strikes, types, client=None, progress=None, url=None):
        asked.update(u=u, start=start, flag=flag, strikes=strikes, types=types)
        progress(1, 4, "2026-01-02 ATM CE")
        return {"source": "DEMO", "pieces": 4, "rows": 1500, "skipped_days": 2, "series": 2}
    monkeypatch.setattr(ingest_options, "download_expired_options", download)
    body = client.post("/api/downloader/expired", json={"start": "2026-01-01", "end": "2026-01-02", "width": 0,
                                                         "expiry_flag": "monthly", "option_types": ["ce"]}).json()
    assert body["job_id"] == "downloader_expired-1"
    done = client.finished["downloader_expired"]
    assert asked == {"u": "NIFTY", "start": dt.date(2026, 1, 1), "flag": "monthly", "strikes": ["ATM"], "types": ("CE",)}
    assert done["result"]["text"] == "DEMO: 1,500 minute bars saved in 4 pieces; 2 series-days were already stored."
    assert (25.0, "1 of 4 · 2026-01-02 ATM CE") in done["steps"]
    for bad in ({"expiry_flag": "daily"}, {"option_types": []}, {"start": "2026-02-01"}):
        assert client.post("/api/downloader/expired", json={"start": "2026-01-01", "end": "2026-01-02",
                                                            **bad}).status_code == 400


# One stored day: cards, the opening-ATM chart (25000 at spot 25010), the first rows; 5-minute bars on request.
def test_expired_day_preview(client, monkeypatch):
    monkeypatch.setattr(ingest_options, "load_option_day", lambda u, d, expiry=None, url=None: fake_day(d))
    body = client.get("/api/downloader/expired/day", params={"day": "2026-01-02"}).json()
    assert body["expiry"] == "2026-01-06" and body["strikes"] == 3 and body["bars"] == 180 and body["demo"] is True
    assert body["chart"]["atm"] == 25000 and body["chart"]["title"] == "Opening ATM strike 25,000 · DEMO"
    assert [line["name"] for line in body["chart"]["lines"]] == ["25,000 CE", "25,000 PE"]
    assert len(body["chart"]["spot"]["y"]) == 30 and body["shown"] == 180
    five = client.get("/api/downloader/expired/day", params={"day": "2026-01-02", "interval": 5}).json()
    assert five["bars"] == 36 and five["file_name"] == "DEMO_NIFTY_options_5min_2026-01-02"
    assert client.get("/api/downloader/expired/day", params={"day": "2026-01-02", "interval": 7}).status_code == 400
    file = client.get("/api/downloader/expired/day/download", params={"day": "2026-01-02", "interval": 15})
    assert file.status_code == 200 and "DEMO_NIFTY_options_15min_2026-01-02.csv" in file.headers["content-disposition"]


def test_expired_day_nothing_stored(client, monkeypatch):
    monkeypatch.setattr(ingest_options, "load_option_day",
                        lambda u, d, expiry=None, url=None: fake_day(d).iloc[0:0])
    body = client.get("/api/downloader/expired/day", params={"day": "2026-01-02"}).json()
    assert body["bars"] == 0 and body["chart"] is None and body["rows"] == []


# The whole-range export is a job that writes a file; the file comes back from /exports/<name> only.
def test_whole_range_export(client, monkeypatch):
    monkeypatch.setattr(ingest_options, "load_option_range", lambda u, s, e, url=None: pd.concat(
        [fake_day(dt.date(2026, 1, 2)), fake_day(dt.date(2026, 1, 5))]).assign(expiry=dt.date(2026, 1, 6)))
    client.post("/api/downloader/expired/export", json={"start": "2026-01-01", "end": "2026-01-05", "interval": 15})
    result = client.finished["downloader_export"]["result"]
    assert result["file"] == "DEMO_NIFTY_options_15min_2026-01-01_to_2026-01-05.csv" and result["rows"] == 24
    answer = client.get(f"/api/downloader/exports/{result['file']}")
    assert answer.status_code == 200 and answer.text.startswith("ts,strike,option_type")
    assert client.get("/api/downloader/exports/..%2F..%2Fsecret.env").status_code in (400, 404)
    assert client.get("/api/downloader/exports/gone.csv").status_code == 404

    monkeypatch.setattr(ingest_options, "load_option_range", lambda u, s, e, url=None: pd.DataFrame())
    client.post("/api/downloader/expired/export", json={"start": "2026-01-01", "end": "2026-01-05"})
    assert client.finished["downloader_export"]["result"]["error"] == "Nothing stored for these dates yet."


# Download and store: indices, ETFs and shares go to sync_prices as their own kinds.
def test_prices_job_groups_symbols(client, monkeypatch):
    calls = []

    def sync(symbols, start, end, instrument_type=None, progress=None, url=None):
        calls.append((instrument_type, symbols))
        progress(1, 1, "done")
        return f"{len(symbols)} symbols"
    monkeypatch.setattr(ingest_prices, "sync_prices", sync)
    body = client.post("/api/downloader/prices", json={"mode": "list", "symbols": ["tcs", "NIFTYBEES", "^NSEI",
                                                       "TCS.NS"], "start": "2025-01-01", "end": "2025-02-01"}).json()
    assert body["count"] == 3
    assert calls == [("INDEX", ["^NSEI"]), ("ETF", ["NIFTYBEES"]), ("EQUITY", ["TCS"])]
    assert client.finished["downloader_prices"]["result"]["lines"] == ["Index: 1 symbols", "Etf: 1 symbols",
                                                                         "Equity: 1 symbols"]
    whole = client.post("/api/downloader/prices", json={"mode": "universe", "universe": "nifty50",
                                                        "start": "2025-01-01", "end": "2025-02-01"}).json()
    assert whole["count"] == len(ingest_prices.load_universe("nifty50"))
    assert client.post("/api/downloader/prices", json={"mode": "list", "symbols": [" "], "start": "2025-01-01",
                                                       "end": "2025-02-01"}).status_code == 400


# The closes chart starts every symbol at 100; the table is the last 200 days.
def test_prices_chart_and_table(client, monkeypatch):
    days = pd.bdate_range("2024-01-01", periods=250)
    wide = pd.DataFrame({"TCS": range(100, 350), "INFY": [50.0] * 250}, index=days)
    monkeypatch.setattr(ingest_prices, "load_prices", lambda s, start, end, url=None: wide)
    body = client.get("/api/downloader/prices", params={"symbols": "TCS,INFY", "start": "2024-01-01",
                                                         "end": "2024-12-31"}).json()
    assert body["lines"][0]["y"][0] == 100 and body["lines"][0]["y"][-1] == 349 and body["lines"][1]["y"][-1] == 100
    assert len(body["rows"]) == 200 and body["rows"][0]["date"].startswith("2024-03-")
    assert body["text"] == "250 trading days × 2 symbols (close prices)."
    file = client.get("/api/downloader/prices/download", params={"symbols": "TCS,INFY", "start": "2024-01-01",
                                                                  "end": "2024-12-31", "format": "csv"})
    assert file.text.splitlines()[0] == "date,TCS,INFY"

    monkeypatch.setattr(ingest_prices, "load_prices", lambda s, start, end, url=None: pd.DataFrame())
    empty = client.get("/api/downloader/prices", params={"symbols": "TCS", "start": "2024-01-01",
                                                          "end": "2024-12-31"}).json()
    assert empty["empty"] is True and "Download and store" in empty["text"]


FUTURE = Security("NIFTY-Jan2026-FUT", "35001", "NSE_FNO", "FUTIDX", "NSE", "future", "NIFTY JAN FUT",
                  dt.date(2026, 1, 27), 65, "Current month", underlying="NIFTY")
STOCK = Security("RELIANCE", "2885", "NSE_EQ", "EQUITY", "NSE", "stock", "Reliance Industries")


@pytest.fixture
def instruments(monkeypatch):
    """Dhan's instrument list replaced by one future and one stock."""
    monkeypatch.setattr(dhan_instruments, "index_futures", lambda index: [FUTURE] if index == "NIFTY" else [])
    monkeypatch.setattr(dhan_instruments, "find_stock", lambda s: STOCK if s.upper() == "RELIANCE" else None)
    monkeypatch.setattr(dhan_instruments, "search_stocks", lambda q: ["RELIANCE"] if "REL" in q.upper() else [])


def test_instrument_lookups(client, instruments, monkeypatch):
    futures = client.get("/api/downloader/dhan/futures", params={"index": "NIFTY"}).json()["contracts"]
    assert futures[0]["title"] == "Current month: NIFTY-Jan2026-FUT" and "27-Jan-2026" in futures[0]["note"]
    assert client.get("/api/downloader/dhan/stocks", params={"q": "rel"}).json()["matches"] == ["RELIANCE"]
    assert client.get("/api/downloader/dhan/stocks", params={"q": "zzz"}).json()["text"] == "No NSE stock matches 'zzz'."
    sec = client.get("/api/downloader/dhan/security", params={"kind": "stock", "name": "RELIANCE"}).json()
    assert sec["security_id"] == "2885" and sec["segment"] == "NSE_EQ"
    assert client.get("/api/downloader/dhan/security", params={"kind": "index", "name": "SENSEX"}).json()["security_id"] == "51"
    assert client.get("/api/downloader/dhan/security", params={"kind": "stock", "name": "NOPE"}).status_code == 404

    def offline(index):
        raise RuntimeError("no internet")
    monkeypatch.setattr(dhan_instruments, "index_futures", offline)
    answer = client.get("/api/downloader/dhan/futures")
    assert answer.status_code == 503 and "instrument list" in answer.json()["error"]


# Download: candles, a CSV in the chosen folder, an export file; DEMO candles never go to the database.
def test_candles_job(client, instruments, monkeypatch):
    times = pd.date_range("2026-01-02 09:15", periods=12, freq="5min", tz=IST)
    candles = pd.DataFrame({"timestamp": times, "open": 100.0, "high": 101.0, "low": 99.0, "close": 100.5,
                            "volume": 10, "oi": 0, "source": "DEMO"})
    monkeypatch.setattr(historical, "download_candles", lambda sec, s, e, tf, client=None, progress=None: candles)
    saved = []
    monkeypatch.setattr(historical, "save_to_db", lambda *a, **k: saved.append(a) or 12)
    folder = client.tmp / "downloads"
    client.post("/api/downloader/dhan/candles", json={"kind": "future", "name": "NIFTY-Jan2026-FUT", "index": "NIFTY",
                                                      "start": "2026-01-01", "end": "2026-01-02", "folder": str(folder)})
    r = client.finished["downloader_candles"]["result"]
    assert r["rows"] == 12 and r["demo"] is True and r["saved_db"] is None and not saved
    assert r["title"] == "NIFTY-Jan2026-FUT · 5 min · DEMO" and len(r["candles"]) == 12
    assert (folder / "DEMO_NIFTY-Jan2026-FUT_future_5min_2026-01-01_to_2026-01-02.csv").is_file()
    assert client.get(f"/api/downloader/exports/{r['file']}").status_code == 200

    real = candles.assign(source="DHAN")
    monkeypatch.setattr(historical, "download_candles", lambda sec, s, e, tf, client=None, progress=None: real)
    client.post("/api/downloader/dhan/candles", json={"kind": "index", "name": "NIFTY", "start": "2026-01-01",
                                                      "end": "2026-01-02", "folder": str(folder)})
    assert client.finished["downloader_candles"]["result"]["db_text"] == "Saved 12 candles to the database (price_bars)."
    for bad in ({"timeframe": "2 min"}, {"start": "2026-01-05"}, {"kind": "bond"}):
        assert client.post("/api/downloader/dhan/candles", json={"start": "2026-01-01", "end": "2026-01-02",
                                                                 **bad}).status_code == 400


def test_what_is_stored(client, monkeypatch):
    table = pd.DataFrame([["Option minute bars", "NIFTY options", "1 min", dt.date(2026, 1, 2), dt.date(2026, 1, 5),
                           1500, True], ["Daily prices (yfinance)", "TCS (equity)", "1 day", dt.date(2020, 1, 1),
                                         dt.date(2026, 1, 5), 1500, False]], columns=ingest_stored.COLUMNS)
    monkeypatch.setattr(ingest_stored, "what_is_stored", lambda url=None: table)
    body = client.get("/api/downloader/stored").json()
    assert [r["data"] for r in body["rows"]] == ["Daily prices (yfinance)", "Option minute bars"]
    assert "date" not in body["rows"][0] and [r["demo"] for r in body["rows"]] == ["real", "DEMO"]
    assert body["records"] == 3000 and body["db"] is True

    def down(url=None):
        raise ConnectionError("no database")
    monkeypatch.setattr(ingest_stored, "what_is_stored", down)
    body = client.get("/api/downloader/stored").json()
    assert body["db"] is False and "PostgreSQL" in body["text"]


# With DEMO_MODE=false and no keys the option parts say "Dhan key not set"; daily prices still work.
def test_key_not_set(monkeypatch):
    oc.CACHE.clear()
    for name, value in {"DHAN_CLIENT_ID": "", "DHAN_ACCESS_TOKEN": "", "DEMO_MODE": False}.items():
        monkeypatch.setattr(config, name, value)
    client = TestClient(api_main.create_app(url=NO_DB))
    status = client.get("/api/downloader/status").json()
    assert status["dhan"] is False and "Dhan key not set" in status["key_note"]
    chain = client.get("/api/downloader/chain")
    assert chain.status_code == 503 and "Dhan key not set" in chain.json()["error"]
    expired = client.post("/api/downloader/expired", json={"start": "2026-01-01", "end": "2026-01-02"})
    assert expired.status_code == 503
