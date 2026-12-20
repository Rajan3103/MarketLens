"""TestClient tests for marketlens/api/routes/telegram.py (module 12, Telegram Bot Control Panel).

Telegram and market data are fakes (no network); alerts and messages live in TEST_DATABASE_URL.
"""
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

from marketlens import config
from marketlens.alerts import price_alerts as pa
from marketlens.alerts import telegram
from marketlens.api import jobs as api_jobs
from marketlens.api import main as api_main
from marketlens.api.jobs import JobCancelled
from marketlens.api.routes import telegram as routes
from marketlens.trading import live_runner as lr
from tests.test_no_keys import RunNow
from tests.test_price_alerts import candles, chain
from tests.test_telegram import TOKEN, fake_telegram  # noqa: F401  (a fixture)

BASE = "/api/telegram"


@pytest.fixture
def client(db_url, db_session, monkeypatch):
    """The API on the test database, no Telegram keys, jobs finished at once, made-up market data."""
    monkeypatch.setattr(config, "TELEGRAM_BOT_TOKEN", "")
    monkeypatch.setattr(config, "TELEGRAM_CHAT_ID", "")
    monkeypatch.setattr(api_jobs, "threading", SimpleNamespace(Thread=RunNow))
    monkeypatch.setattr(pa, "latest_quotes", lambda symbols: {"NIFTY": (25_520.0, 25_300.0)})
    monkeypatch.setattr(pa, "daily_candles", lambda symbol: candles(falling=True))
    monkeypatch.setattr(pa, "nearest_chain", lambda index: (chain(), "DEMO"))
    c = TestClient(api_main.create_app(url=db_url))
    c.url = db_url
    return c


# Add an alert through the API; returns the answer.
def add(client, **body):
    return client.post(f"{BASE}/alerts", json={"symbol": "NIFTY", "condition": "ABOVE", "target": 25_500} | body)


# ---------------------------------------------------------------- status and test message

# No keys: token and chat not set, nothing started, no last message, all the commands listed.
def test_status_without_keys(client):
    body = client.get(f"{BASE}/status").json()
    assert (body["token_set"], body["chat_set"], body["configured"]) == (False, False, False)
    assert body["bot"]["state"] == body["watcher"]["state"] == "never" and body["last_sent"] is None
    assert {"/status", "/squareoff", "/addalert"} <= {c["command"] for c in body["commands"]}


# The panel says that the keys are set and who is running, but never shows the token or the chat ID.
def test_status_never_shows_the_keys(client, fake_telegram):  # noqa: F811
    lr.beat("telegram_bot", "polling", client.url)
    assert client.post(f"{BASE}/test").json() == {"ok": True, "status": "sent", "message": "Sent. Check Telegram."}
    answer = client.get(f"{BASE}/status")
    body = answer.json()
    assert body["token_set"] and body["chat_set"] and body["bot"]["state"] == "alive"
    assert body["last_sent"]["event"] == "test" and body["last_sent"]["sent_at"].endswith("+05:30")
    assert TOKEN not in answer.text and "987" not in {str(v) for v in body.values()}


# Without keys, or when Telegram refuses, the reason comes back and the message is kept.
def test_test_message_not_sent(client, monkeypatch):
    body = client.post(f"{BASE}/test").json()
    assert body["ok"] is False and body["status"] == "skipped" and "key not set" in body["message"]
    monkeypatch.setattr(telegram, "deliver", lambda text: ("failed", "chat not found"))
    assert client.post(f"{BASE}/test").json()["message"] == "Not sent (failed): chat not found"
    assert [r["status"] for r in telegram.recent_notifications(5, client.url)] == ["failed", "skipped"]
    assert client.get(f"{BASE}/status").json()["last_sent"] is None


# A database that is down: the status still answers, the other tabs say so (503).
def test_without_database():
    c = TestClient(api_main.create_app(url="postgresql+psycopg://u@127.0.0.1:9/x"))
    assert c.get(f"{BASE}/status").json()["db"]["ok"] is False
    for path in ("alerts", "history"):
        answer = c.get(f"{BASE}/{path}")
        assert answer.status_code == 503 and "database" in answer.json()["error"]


# ---------------------------------------------------------------- switches

# Every kind has a switch with a line of help; saving one keeps the others.
def test_notifications(client):
    body = client.get(f"{BASE}/notifications").json()
    assert [s["key"] for s in body["switches"]] == list(telegram.CATEGORIES)
    assert all(s["on"] and s["help"] for s in body["switches"]) and len(body["always_sent"]) == 4
    client.post(f"{BASE}/notifications", json={"on": {"errors": False}})
    on = {s["key"]: s["on"] for s in client.get(f"{BASE}/notifications").json()["switches"]}
    assert on["errors"] is False and on["fills"] is True
    assert client.post(f"{BASE}/notifications", json={"on": {"nonsense": True}}).status_code == 400


# ---------------------------------------------------------------- price alerts

# The form's choices: every condition once, with its unit.
def test_alert_options(client):
    body = client.get(f"{BASE}/alerts/options").json()
    units = {c["value"]: c["unit"] for t in body["types"] for c in t["conditions"]}
    assert set(units) == set(pa.CONDITIONS)
    assert (units["ABOVE"], units["CHANGE_BELOW"], units["OI_ABOVE"], units["PCR_BELOW"]) == ("Rs", "%", "contracts", "ratio")
    kinds = {i["value"]: i for i in body["indicators"]}
    assert kinds["rsi"]["has_length"] and not kinds["close"]["has_length"] and "number" not in kinds


# The search's tickers become our own names, so OI alerts and Dhan quotes find them.
@pytest.mark.parametrize("typed, ours", [("^NSEI", "NIFTY"), ("NIFTY_FIN_SERVICE.NS", "FINNIFTY"), ("^bsesn", "SENSEX"),
                                         ("RELIANCE.NS", "RELIANCE"), ("tcs", "TCS"), ("^CNXIT", "^CNXIT"), ("", "")])
def test_own_symbol(typed, ours):
    assert pa.own_symbol(typed) == ours


# Add each type, list, switch off and on, delete.
def test_alerts_add_switch_delete(client):
    first = add(client, symbol="^NSEI", note="breakout").json()
    assert first["message"] == f"Alert #{first['id']} added."
    add(client, condition="OI_ABOVE", target=5e6, side="pe")
    add(client, symbol="TCS", condition="INDICATOR", target=None,
        indicator={"kind": "rsi", "length": 14, "op": "<", "value": 30})
    rows = client.get(f"{BASE}/alerts").json()["alerts"]
    assert [r["description"] for r in rows] == ["TCS: RSI(14) < 30", "NIFTY put open interest above 5,000,000",
                                                "NIFTY price above 25,500.00"]
    assert rows[2]["note"] == "breakout" and rows[2]["is_active"] is True and rows[2]["last_checked_at"] is None
    one = f"{BASE}/alerts/{first['id']}"
    assert client.post(f"{one}/active", json={"active": False}).json()["message"].endswith("is off.")
    assert client.get(f"{BASE}/alerts").json()["alerts"][2]["is_active"] is False
    assert client.post(f"{one}/delete").status_code == 200
    assert client.post(f"{one}/delete").status_code == 404
    assert client.post(f"{one}/active", json={"active": True}).status_code == 404


# Mistakes in the form come back as readable text.
@pytest.mark.parametrize("body, words", [
    ({"symbol": ""}, "Choose a symbol"), ({"target": None}, "give the level"), ({"target": 0}, "above 0"),
    ({"condition": "MAGIC"}, "condition must be"), ({"symbol": "TCS", "condition": "PCR_ABOVE", "target": 1}, "NIFTY"),
    ({"condition": "INDICATOR"}, "at least one condition"),
    ({"condition": "INDICATOR", "indicator": {"kind": "magic"}}, "Unknown indicator"),
])
def test_bad_alerts(client, body, words):
    answer = add(client, **body)
    assert answer.status_code == 400 and words in answer.json()["error"]


# Check now is a job: the hit alert is switched off, DEMO open interest never triggers; switched on, it can hit again.
def test_check_now(client, fake_telegram):  # noqa: F811
    # what the finished check job answered
    def check():
        job = client.get(f"/api/jobs/{client.post(f'{BASE}/alerts/check').json()['job_id']}").json()
        assert job["status"] == "done", job
        return job["result"]
    assert check()["message"] == "No active alerts to check."
    hit = add(client).json()["id"]
    add(client, condition="PCR_ABOVE", target=1, note="only this one has a note")
    result = check()
    assert (result["active"], result["triggered"]) == (2, 1) and result["message"] == "1 alert(s) triggered and sent to Telegram."
    assert {r["status"] for r in result["results"]} == {"triggered", "demo"}
    assert "Note" not in fake_telegram["messages"][0]["text"]                  # was "Note: nan"
    row = next(r for r in client.get(f"{BASE}/alerts").json()["alerts"] if r["id"] == hit)
    assert row["is_active"] is False and row["last_value"] == 25_520 and row["triggered_at"]
    client.post(f"{BASE}/alerts/{hit}/active", json={"active": True})
    fake_telegram["answer"] = {"ok": False, "description": "chat not found"}
    assert "not sent to Telegram" in check()["message"]


# Cancel during the downloads: nothing is sent and no alert is changed.
def test_check_cancelled(client):
    add(client)

    class Job:
        """A job whose Cancel was pressed."""
        def progress(self, percent, message=None):
            raise JobCancelled()
    with pytest.raises(JobCancelled):
        routes.check_work(Job(), client.url)
    row = client.get(f"{BASE}/alerts").json()["alerts"][0]
    assert row["is_active"] and row["last_checked_at"] is None
    assert telegram.recent_notifications(5, client.url) == []


# ---------------------------------------------------------------- message history

# Filters on status, source, event and text; the counts are always for all the messages.
def test_history(client):
    for text, status, error, source, event in (
            ("Filled: BUY TCS", "sent", None, "order_service", "order_filled"),
            ("Kill switch ON", "failed", "timed out", "order_service", "kill_switch"),
            ("Webhook alert", "skipped", "key not set", "webhook", "webhook_alert"),
            ("Waiting", "pending", None, None, None)):
        telegram.save_notification(text, status, error, source, event, client.url)
    body = client.get(f"{BASE}/history").json()
    assert [r["status"] for r in body["rows"]] == ["skipped", "failed", "sent"]          # newest first, no pending
    assert body["counts"] == {"sent": 1, "failed": 1, "skipped": 1, "pending": 1} and body["total"] == 4
    assert body["sources"] == ["order_service", "webhook"] and "kill_switch" in body["events"]

    # the messages left after these filters
    def left(**params):
        return [r["message"] for r in client.get(f"{BASE}/history", params=params).json()["rows"]]
    assert left(status="failed") == ["Kill switch ON"]
    assert left(status=["sent", "pending"]) == ["Waiting", "Filled: BUY TCS"]
    assert left(source="webhook") == ["Webhook alert"]
    assert left(event="order_filled") == left(text="buy tcs") == ["Filled: BUY TCS"]
    assert client.get(f"{BASE}/history?status=lost").status_code == 400
