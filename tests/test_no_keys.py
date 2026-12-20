"""Everything must work with NO keys (rule 1): every Streamlit page and every API route, with DEMO_MODE=true,
no Dhan / Telegram / webhook keys and no dashboard password. Pages may show DEMO data or a 'key not set'
message, but never crash; API routes may answer 4xx with a readable message, but never 500.

Runs on TEST_DATABASE_URL (skipped without it); yfinance is replaced by made-up prices, so there is no internet.
"""
from pathlib import Path
from types import SimpleNamespace

import pytest
import yfinance
from fastapi.testclient import TestClient
from streamlit.testing.v1 import AppTest

from marketlens import config
from marketlens.api import jobs as api_jobs
from marketlens.api import main as api_main
from tests.test_api import fake_prices

ROOT = Path(__file__).resolve().parent.parent
PAGES = sorted(p.name for p in (ROOT / "dashboards").glob("*.py"))
NO_KEYS = {"DHAN_CLIENT_ID": "", "DHAN_ACCESS_TOKEN": "", "DHAN_API_KEY": "", "DHAN_API_SECRET": "",
           "TELEGRAM_BOT_TOKEN": "", "TELEGRAM_CHAT_ID": "", "WEBHOOK_SECRET": "", "DASHBOARD_PASSWORD": "",
           "DEMO_MODE": True, "TRADING_MODE": "paper"}


@pytest.fixture
def no_keys(db_url, db_session, monkeypatch):
    """No keys at all, DEMO data on, the test database as 'the' database, made-up Yahoo prices."""
    for name, value in NO_KEYS.items():
        monkeypatch.setattr(config, name, value)
    monkeypatch.setattr(config, "DATABASE_URL", db_url)
    monkeypatch.setattr(yfinance, "download", lambda tickers, **kw: fake_prices())
    # background jobs run at once in this thread, so none is still writing after the test has ended
    monkeypatch.setattr(api_jobs, "threading", SimpleNamespace(Thread=RunNow))
    return db_url


class RunNow:
    """Stands in for threading.Thread: start() runs the work right away (tests only)."""

    def __init__(self, target, args=(), **kwargs):
        self.target, self.args = target, args

    # Run the work now, in this thread.
    def start(self):
        self.target(*self.args)


# Every Streamlit page opens without an error.
@pytest.mark.parametrize("page", PAGES)
def test_streamlit_page_without_keys(no_keys, page):
    at = AppTest.from_file(str(ROOT / "dashboards" / page), default_timeout=120).run()
    assert not at.exception, f"{page}: {[e.value for e in at.exception]}"


# Every GET route answers without a server error (4xx with a message is fine, e.g. 'not found').
GET_ROUTES = [
    "/api/health", "/health", "/api/settings/status", "/api/settings/other", "/api/settings/backups",
    "/api/scheduler/jobs", "/api/home", "/api/settings/cost-fields", "/api/auth/me",
    "/api/market/status", "/api/market/symbols?q=nifty",
    "/api/market/history?symbol=RELIANCE.NS", "/api/market/history/download?symbol=RELIANCE.NS",
    "/api/market/snapshot", "/api/market/sectors",
    "/api/options/underlyings", "/api/options/expiries", "/api/options/chain", "/api/options/templates",
    "/api/jobs/no-such-job",
    "/api/backtest/options", "/api/backtest/stored", "/api/backtest/strategies/9999",
    "/api/backtest/reports/no-such-report.xlsx",
    "/api/simulator/options", "/api/simulator/days", "/api/simulator/expiries?day=2026-01-05",
    "/api/simulator/handoff?strategy=9999", "/api/simulator/live/no-such-session", "/api/simulator/past",
    "/api/simulator/past/9999/orders",
    "/api/signals/options", "/api/signals/strategies", "/api/signals/strategies/9999", "/api/signals/webhook",
    "/api/forward/options", "/api/forward/strategies", "/api/forward/opened/9999", "/api/forward/status/9999",
    "/api/downloader/status", "/api/downloader/chain", "/api/downloader/chain/download?expiry=2020-01-01",
    "/api/downloader/expired/info?start=2026-01-01&end=2026-01-05",
    "/api/downloader/expired/day?day=2026-01-02", "/api/downloader/expired/day/download?day=2026-01-02",
    "/api/downloader/prices?symbols=TCS&start=2025-01-01&end=2025-02-01",
    "/api/downloader/prices/download?symbols=TCS&start=2025-01-01&end=2025-02-01",
    "/api/downloader/dhan/stocks?q=", "/api/downloader/dhan/security?kind=index&name=NIFTY",
    "/api/downloader/exports/no-such-file.csv", "/api/downloader/stored",
    "/api/momentum/options", "/api/momentum/ranks?universe=nifty50", "/api/momentum/runs",
    "/api/momentum/runs/9999/rebalances", "/api/momentum/strategies/9999",
    "/api/etf/options", "/api/etf/strategies/9999", "/api/etf/reports/no-such-report.xlsx",
    "/api/library/options", "/api/library/strategies", "/api/library/strategies/9999", "/api/library/export?ids=9999",
    "/api/library/journal", "/api/library/journal/screenshot?key=none", "/api/library/performance",
    "/api/live/status", "/api/live/strategies", "/api/live/strategies/9999/check", "/api/live/deployments",
    "/api/live/monitor", "/api/live/limits", "/api/live/errors", "/api/live/settings",
    "/api/telegram/status", "/api/telegram/notifications", "/api/telegram/alerts/options", "/api/telegram/alerts",
    "/api/telegram/history",
    "/webhook/health",
]


@pytest.mark.parametrize("path", GET_ROUTES)
def test_get_route_without_keys(no_keys, path):
    client = TestClient(api_main.create_app(url=no_keys))
    answer = client.get(path)
    assert answer.status_code < 500, f"{path}: {answer.status_code} {answer.text[:300]}"
    if answer.status_code >= 400:
        assert "error" in answer.json()                                   # always a readable message


# POST routes that are safe to call: they refuse politely or work in paper / DEMO mode.
POST_ROUTES = [
    ("/api/settings/db-check", None),
    ("/api/scheduler/jobs/login_check/run", None),                           # no Dhan keys: says so
    ("/api/momentum/data-check", {"settings": {"universe": "nifty50"}}),
    ("/api/live/login/check", None),
    ("/api/live/kill", {}),                                                  # refused: no confirm word
    ("/api/live/square-off", {}),                                            # refused: no confirm word
    ("/api/live/signals/9999/reject", None),
    ("/api/live/signals/9999/confirm", None),                                # no such signal: 404
    ("/api/live/deploy", {"strategy_id": 9999}),                             # no such strategy: refused
    ("/api/live/deployments/9999/status", {"status": "paused"}),            # not deployed: 404
    ("/api/live/unkill", None),                                              # paper: only the test database
    ("/api/jobs/no-such-job/cancel", None),
    ("/api/auth/login", {"password": "x"}),                                  # no password set: nothing to do
    ("/api/auth/logout", None),
    ("/api/momentum/backtest", {"settings": {"universe": "nifty50"}, "save": False}),   # starts a job
    ("/api/momentum/sync-prices", {"settings": {"universe": "nifty50"}}),   # made-up Yahoo prices
    ("/api/momentum/strategies", {"name": "No keys test", "settings": {"universe": "nifty50"}}),
    ("/api/options/templates/fill", {"template": "long_straddle", "expiry": "2020-01-01"}),   # past: 4xx
    ("/api/options/legs/from-chain", {"expiry": "2020-01-01", "strike": 25000, "option_type": "CE"}),
    ("/api/options/legs/by-rule", {"expiry": "2020-01-01"}),
    ("/api/options/analyse", {"spot": 25000, "legs": []}),
    ("/api/options/strategies", {"name": "No keys test", "spot": 25000, "legs": []}),
    ("/api/backtest/template", {"template": "920_straddle", "start": "2025-01-01", "end": "2025-01-31"}),
    ("/api/backtest/quick", {"kind": "straddle", "legs": []}),
    ("/api/backtest/describe", {"form": {}}),                                # nothing filled in: what to fix
    ("/api/backtest/run", {"form": {"start": "2025-01-01", "end": "2025-01-31",
                                    "legs": [{"side": "SELL", "option_type": "CE"}]}}),   # nothing stored: 409
    ("/api/backtest/strategies", {"name": "No keys test", "form": {"start": "2025-01-01", "end": "2025-01-31",
                                                                   "legs": [{"side": "SELL", "option_type": "CE"}]}}),
    ("/api/simulator/live", {"day": "2020-01-03"}),                        # nothing stored that day: 409
    ("/api/simulator/live/no-such-session/clock", {"step": 1}),            # not in memory: 404
    ("/api/simulator/live/no-such-session/order", {"side": "BUY", "strike": 25000, "option_type": "CE"}),
    ("/api/simulator/live/no-such-session/exit", {}),
    ("/api/simulator/live/no-such-session/save", {}),
    ("/api/signals/describe", {"form": {}}),                                 # nothing filled in: what to fix
    ("/api/signals/run", {"form": {}}),                                      # incomplete rules: 400, no download
    ("/api/signals/strategies", {"name": "No keys test", "form": {}}),       # incomplete rules: 400
    ("/api/signals/scan", {"form": {}, "universe": "mylist", "symbols": ""}),   # empty list: 400
    ("/api/signals/pine", {"form": {}}),
    ("/api/signals/pine/template", {"fast": 20, "slow": 50}),
    ("/api/forward/demo", None),                                             # the DEMO practice strategy
    ("/api/forward/start/9999", {"capital": 500000}),                        # no such strategy: 404, no process
    ("/api/forward/stop/9999", None),                                        # not running: 409
    ("/api/forward/history/9999", None),                                     # no such strategy: 404
    ("/api/forward/indicator", {"name": "No keys test", "symbol": "NIFTYBEES"}),
    ("/api/downloader/chain/snapshot", {"underlying": "NIFTY"}),           # DEMO snapshot, test database
    ("/api/downloader/expired", {"start": "2026-01-05", "end": "2026-01-01"}),   # dates the wrong way: 400
    ("/api/downloader/expired/export", {"start": "2026-01-01", "end": "2026-01-05"}),   # nothing stored: job fails
    ("/api/downloader/prices", {"symbols": ["TCS"], "start": "2025-01-01", "end": "2025-02-01"}),   # made-up prices
    ("/api/downloader/dhan/candles", {"start": "2026-01-01", "end": "2026-01-05", "timeframe": "2 min"}),   # 400
    ("/api/etf/validate", {"settings": {}}),                                  # stored or DEMO prices
    ("/api/etf/signal", {"settings": {}}),
    ("/api/etf/backtest", {"settings": {"top_k": 0}}),                        # bad settings: 400, no job
    ("/api/etf/claim", {"settings": {}, "start": "2022-01-01", "end": "2021-01-01"}),   # dates the wrong way: 400
    ("/api/etf/sweep", {"settings": {"top_k": 0}}),                           # bad settings: 400, no job
    ("/api/etf/strategies", {"name": "No keys test", "settings": {"top_k": 0}}),   # bad settings: 400
    ("/api/library/strategies/9999/duplicate", {"name": "x"}),                # nothing with this id: 404
    ("/api/library/strategies/9999/rename", {"name": "x"}),
    ("/api/library/strategies/9999/delete", {"name": "x"}),
    ("/api/library/import/preview", {"text": "{}"}),                          # not an export file: 400
    ("/api/library/import", {"text": "{}"}),
    ("/api/library/holdings", None),                                          # paper positions
    ("/api/library/journal", {"key": "none"}),                                # no such trade: 404
    ("/api/library/journal/screenshot?key=none&name=a.png", None),            # no picture: 400
    ("/api/telegram/test", None),                                             # no Telegram key: saved as skipped
    ("/api/telegram/notifications", {"on": {"errors": True}}),
    ("/api/telegram/alerts", {"symbol": "NIFTY", "condition": "ABOVE", "target": 99999}),
    ("/api/telegram/alerts/check", None),                                     # a job; no alerts to check
    ("/api/telegram/alerts/9999/active", {"active": True}),                   # no such alert: 404
    ("/api/telegram/alerts/9999/delete", None),
    ("/webhook/tradingview", {"secret": "x", "action": "BUY", "symbol": "RELIANCE"}),
    ("/webhook/chartink", {"secret": "x", "stocks": "RELIANCE"}),
]

# Routes the no-keys tests above do not call, each with the reason (they have their own tests elsewhere).
NOT_CALLED = {
    ("POST", "/api/live/runner/start"): "starts a real background process (tested in test_live_api.py)",
    ("GET", "/api/downloader/dhan/futures"): "downloads Dhan's instrument list from the internet (tested with a "
                                             "made-up list in test_downloader_api.py)",
}


@pytest.mark.parametrize("path, body", POST_ROUTES)
def test_post_route_without_keys(no_keys, path, body):
    client = TestClient(api_main.create_app(url=no_keys))
    answer = client.post(path, json=body) if body is not None else client.post(path)
    assert answer.status_code < 500, f"{path}: {answer.status_code} {answer.text[:300]}"


# Every route the API has is in GET_ROUTES, POST_ROUTES or NOT_CALLED, so a new route cannot be forgotten here.
def test_every_route_is_checked_without_keys():
    import re
    listed = {("GET", p.split("?")[0]) for p in GET_ROUTES} | {("POST", p.split("?")[0]) for p, _ in POST_ROUTES}
    missing = []
    for path, operations in api_main.create_app(url="postgresql+psycopg://u@127.0.0.1:9/x").openapi()["paths"].items():
        pattern = re.compile("^" + re.sub(r"\\\{[^}]+\\\}", "[^/]+", re.escape(path)) + "$")
        for method in (m.upper() for m in operations):
            if (method, path) not in NOT_CALLED and not any(m == method and pattern.match(p) for m, p in listed):
                missing.append(f"{method} {path}")
    assert not missing, f"add these routes to GET_ROUTES / POST_ROUTES (or NOT_CALLED with a reason): {missing}"


# The live settings route (the one route that had no test): the page's help values, never a key.
def test_live_settings_route(no_keys):
    body = TestClient(api_main.create_app(url=no_keys)).get("/api/live/settings").json()
    assert body["TRADING_MODE"] == "paper" and body["AUTO_TRADE"] is False and body["MAX_DAILY_LOSS_RS"] > 0
    assert not any("TOKEN" in k or "SECRET" in k or "PASSWORD" in k for k in body)
