"""Telegram Bot Control Panel (module 12).

    GET  /api/telegram/status                  token set? chat set? bot and alert-watcher heartbeats, last message sent
    POST /api/telegram/test                    send a test message now: {ok, status, message}
    GET  /api/telegram/notifications           the switches (one per kind of message) with a line about each
    POST /api/telegram/notifications           save switches: {"on": {"errors": false}}
    GET  /api/telegram/alerts/options          alert types, conditions with their unit, indicators, operators
    GET  /api/telegram/alerts                  every price alert, newest first
    POST /api/telegram/alerts                  add an alert
    POST /api/telegram/alerts/{id}/active      switch one on or off: {"active": true}
    POST /api/telegram/alerts/{id}/delete      delete one
    POST /api/telegram/alerts/check            check every active alert now: a job to follow (it downloads prices)
    GET  /api/telegram/history?status=failed   the last 500 messages with filters (status, source, event, text)

The work is done by marketlens/alerts/telegram.py and price_alerts.py (the same code as the Streamlit page 12).
The bot token and the chat ID are never sent to the browser, only whether they are set.
Historical analysis for learning, not a live trading recommendation.
"""
import datetime as dt
from functools import partial

from fastapi import APIRouter, Query, Request
from pydantic import BaseModel, Field

from marketlens import config
from marketlens.alerts import price_alerts as pa
from marketlens.alerts import telegram
from marketlens.api.errors import ApiError
from marketlens.api.jobs import start_job
from marketlens.api.schemas import to_json_value
from marketlens.broker.candles import IST
from marketlens.logger import get_logger
from marketlens.signals.rules import OPERANDS, OPERATORS
from marketlens.trading import live_runner as lr
from marketlens.trading import monitor as mon

log = get_logger(__name__)
router = APIRouter(prefix="/api/telegram", tags=["telegram"])
DB_DOWN = "The database is not connected, so alerts and the message history are not available."
HISTORY_LIMIT = 500
STATUSES = ("sent", "failed", "skipped", "pending")
# What each always-sent event is, in words (the events themselves: telegram.ALWAYS_ON)
ALWAYS_SENT = ["live orders waiting for your Confirm", "the kill switch", "price alerts", "the morning login reminder"]
# The form's alert types and the conditions in each
ALERT_TYPES = [("price", "Price", pa.PRICE), ("change", "% change today", pa.CHANGE),
               ("indicator", "Indicator rule", ("INDICATOR",)), ("chain", "OI / PCR", pa.CHAIN)]
CONDITION_LABELS = {"ABOVE": "Above", "BELOW": "Below", "CHANGE_ABOVE": "Above", "CHANGE_BELOW": "Below",
                    "INDICATOR": "Rule is true", "OI_ABOVE": "Open interest above", "OI_BELOW": "Open interest below",
                    "PCR_ABOVE": "Put-call ratio above", "PCR_BELOW": "Put-call ratio below"}
# The unit of an indicator's value ("Rs" for everything on the price scale)
INDICATOR_UNITS = {"rsi": "0-100", "volume": "shares"}


# The database for this app (tests pass their own).
def _url(request: Request) -> str | None:
    return getattr(request.app.state, "url", None)


# Run database work: a ValueError (a mistake in the form) is a 400, anything else 'database not connected' 503.
def _db(work, *args, **kwargs):
    try:
        return work(*args, **kwargs)
    except ApiError:
        raise
    except ValueError as err:
        raise ApiError(str(err)) from None
    except Exception as err:
        log.warning("Telegram panel: %s failed: %s", getattr(work, "__name__", work), err)
        raise ApiError(DB_DOWN, 503) from None


# One value for JSON; a moment is written in India time.
def _value(value):
    if isinstance(value, dt.datetime) and to_json_value(value) is not None and value.tzinfo:
        return value.astimezone(IST).isoformat()
    return to_json_value(value)


# A row with every value ready for JSON.
def _row(row: dict) -> dict:
    return {key: _value(value) for key, value in row.items()}


# The unit of a condition's level.
def unit_of(condition: str) -> str:
    return "Rs" if condition in pa.PRICE else "%" if condition in pa.CHANGE else \
        "contracts" if condition.startswith("OI") else "ratio" if condition.startswith("PCR") else ""


# ---------------------------------------------------------------- 1. bot status

# A background process from its heartbeat: {state: alive / stale / never, text, at}.
def _beat(beat: dict | None) -> dict:
    state, text = mon.heartbeat_state(beat)
    return {"state": state, "text": "Not started" if state == "never" else text, "at": _value(beat["beat_at"]) if beat else None}


@router.get("/status")
def status(request: Request) -> dict:
    """Everything on the Bot status tab. Never the token or the chat ID."""
    from marketlens.alerts.bot import COMMANDS, HEARTBEAT
    from marketlens.db import connection_status
    url = _url(request)
    db_ok, db_text = connection_status(url)
    beats = _db(lr.heartbeats, url) if db_ok else {}
    last = _db(telegram.last_sent, url) if db_ok else None
    return {"token_set": config.is_set(config.TELEGRAM_BOT_TOKEN), "chat_set": config.is_set(config.TELEGRAM_CHAT_ID),
            "configured": telegram.is_configured(), "mode": config.TRADING_MODE.upper(),
            "now": dt.datetime.now(IST).isoformat(), "db": {"ok": db_ok, "text": "Connected" if db_ok else db_text},
            "bot": _beat(beats.get(HEARTBEAT)), "watcher": _beat(beats.get(pa.HEARTBEAT)),
            "last_sent": _row(last) if last else None,
            "commands": [{"command": f"/{name}", "text": text} for name, text in COMMANDS.items()],
            "start_bot": "python -m marketlens.alerts.bot",
            "start_watcher": "python -m marketlens.alerts.price_alerts watch"}


@router.post("/test")
def test_message(request: Request) -> dict:
    """Send a test message to your chat; when it did not go out, the reason."""
    status_, error = telegram.deliver("✅ Test message from MarketLens: your bot and chat ID work.")
    telegram.save_notification("✅ Test message from MarketLens: your bot and chat ID work.", status_, error,
                               source="panel", event="test", url=_url(request))
    ok = status_ == telegram.SENT
    return {"ok": ok, "status": status_, "message": "Sent. Check Telegram." if ok else f"Not sent ({status_}): {error}"}


# ---------------------------------------------------------------- 2. notification switches

class SwitchesBody(BaseModel):
    on: dict[str, bool] = Field(description='kind of message -> on / off, e.g. {"errors": false}')


# The switches as the page shows them.
def _switches(settings: dict) -> dict:
    return {"switches": [{"key": key, "label": label, "help": telegram.CATEGORY_HELP[key], "events": list(events),
                          "on": settings[key]} for key, (label, events) in telegram.CATEGORIES.items()],
            "always_sent": ALWAYS_SENT}


@router.get("/notifications")
def notifications(request: Request) -> dict:
    """One switch per kind of message, and what is always sent."""
    return _switches(telegram.notification_settings(_url(request)))


@router.post("/notifications")
def save_notifications(body: SwitchesBody, request: Request) -> dict:
    """Save the switches; kinds that are not named keep their setting."""
    return _switches(_db(telegram.set_notification_settings, body.on, _url(request))) | {"message": "Saved."}


# ---------------------------------------------------------------- 3. price alerts

class IndicatorRule(BaseModel):
    kind: str = "rsi"
    length: int = Field(14, ge=1, le=400, description="days")
    op: str = "<"
    value: float = Field(30, allow_inf_nan=False, description="in the indicator's own unit")


class AlertBody(BaseModel):
    symbol: str = Field(max_length=40)
    condition: str = Field(description=" / ".join(pa.CONDITIONS))
    target: float | None = Field(None, allow_inf_nan=False, description="the level: Rs, %, contracts or ratio")
    side: str = Field("total", description="open interest of: total, ce (calls) or pe (puts)")
    indicator: IndicatorRule | None = None
    note: str = Field("", max_length=300)


class ActiveBody(BaseModel):
    active: bool


@router.get("/alerts/options")
def alert_options() -> dict:
    """Everything the Add form needs: types, conditions with units, indicators, operators."""
    return {
        "types": [{"value": value, "label": label,
                   "conditions": [{"value": c, "label": CONDITION_LABELS[c], "unit": unit_of(c)} for c in conditions]}
                  for value, label, conditions in ALERT_TYPES],
        "indicators": [{"value": k, "label": label, "has_length": "length" in fields,
                        "unit": INDICATOR_UNITS.get(k, "Rs")}
                       for k, (label, fields) in OPERANDS.items() if k != "number"],
        "operators": [{"value": k, "label": label} for k, label in OPERATORS.items()],
        "sides": [{"value": k, "label": label} for k, label in pa.OI_SIDES.items()],
        "indices": list(pa.OPTION_INDICES),
        "names": {ticker: name for name, ticker in pa.INDEX_TICKERS.items()},      # the search's ticker -> our name
        "indicator_note": "Checked on the last finished daily candle (yfinance).",
        "chain_note": f"OI and PCR: {', '.join(pa.OPTION_INDICES)} only, nearest expiry; needs the Dhan keys "
                      "(never triggered on DEMO data).",
    }


@router.get("/alerts")
def alerts(request: Request) -> dict:
    """Every price alert, newest first, with what the last check saw."""
    table = _db(pa.list_alerts, url=_url(request))
    return {"alerts": [_row(r) for r in table.drop(columns=["params"]).to_dict("records")]}


# The rule of an indicator alert in the form price_alerts expects.
def _rule(i: IndicatorRule) -> dict:
    return {"conditions": [{"left": {"kind": i.kind, "length": i.length}, "op": i.op,
                            "right": {"kind": "number", "value": i.value}}], "join": "AND"}


@router.post("/alerts")
def add_alert(body: AlertBody, request: Request) -> dict:
    """Save a new alert. The symbol may be ours (NIFTY, RELIANCE) or the search's ticker (^NSEI, RELIANCE.NS)."""
    rule = _rule(body.indicator) if body.indicator and body.condition.upper() == "INDICATOR" else None
    new_id = _db(pa.add_alert, pa.own_symbol(body.symbol), body.condition, body.target, rule=rule, side=body.side,
                 note=body.note, url=_url(request))
    return {"id": new_id, "message": f"Alert #{new_id} added."}


# Check the alerts as a background job: {"results", "active", "triggered", "message"}.
def check_work(job, url: str | None = None) -> dict:
    told = []                                        # True / False per triggered alert: did Telegram accept it?

    # The real notify, remembering its answer.
    def notify(text, **kwargs):
        told.append(telegram.notify(text, **kwargs))
        return told[-1]

    results = pa.check_alerts(url=url, step=job.progress, notify=notify)
    hit = sum(bool(r["triggered"]) for r in results)
    sent = "" if not hit else " and sent to Telegram" if all(told) else \
        ", but not sent to Telegram: the reason is in the Message history tab"
    return {"results": [_row(r) | {"triggered": bool(r["triggered"])} for r in results], "active": len(results),
            "triggered": hit, "message": f"{hit} alert(s) triggered{sent}." if results else "No active alerts to check."}


@router.post("/alerts/check")
def check_alerts(request: Request) -> dict:
    """Start checking every active alert; a triggered one sends Telegram and is switched off. Follow the job."""
    url = _url(request)
    return {"job_id": _db(start_job, "price_alert_check", partial(check_work, url=url), {}, url=url)}


@router.post("/alerts/{alert_id}/active")
def switch_alert(alert_id: int, body: ActiveBody, request: Request) -> dict:
    """Switch one alert on (it is watched again, also after it has triggered) or off."""
    if not _db(pa.set_alert_active, alert_id, body.active, _url(request)):
        raise ApiError(f"No alert with id {alert_id}.", 404)
    return {"id": alert_id, "active": body.active, "message": f"Alert #{alert_id} is {'on' if body.active else 'off'}."}


@router.post("/alerts/{alert_id}/delete")
def delete_alert(alert_id: int, request: Request) -> dict:
    """Delete one alert."""
    if not _db(pa.delete_alert, alert_id, _url(request)):
        raise ApiError(f"No alert with id {alert_id}.", 404)
    return {"id": alert_id, "message": f"Alert #{alert_id} deleted."}


# ---------------------------------------------------------------- 4. message history

@router.get("/history")
def history(request: Request, status: list[str] = Query(["sent", "failed", "skipped"]),
            source: list[str] = Query([], description="none = every source"), event: str = "",
            text: str = Query("", max_length=200)) -> dict:
    """The last 500 messages, newest first, filtered; with the counts and the choices for the filters."""
    unknown = set(status) - set(STATUSES)
    if unknown:
        raise ApiError(f"status must be one of {', '.join(STATUSES)} (not '{sorted(unknown)[0]}')")
    rows = _db(telegram.recent_notifications, HISTORY_LIMIT, _url(request))
    needle = text.strip().lower()
    shown = [r for r in rows if r["status"] in status and (not source or r["source"] in source)
             and (not event or r["event"] == event) and needle in r["message"].lower()]
    return {"rows": [_row(r) for r in shown], "total": len(rows),
            "counts": {s: sum(r["status"] == s for r in rows) for s in STATUSES}, "statuses": list(STATUSES),
            "sources": sorted({r["source"] for r in rows if r["source"]}),
            "events": sorted({r["event"] for r in rows if r["event"]}),
            "configured": telegram.is_configured(), "mode": config.TRADING_MODE}
