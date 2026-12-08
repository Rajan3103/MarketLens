"""Option Simulator (module 5), for the web app (the same as dashboards/option_simulator.py).

    GET  /api/simulator/options                    choices (underlyings, speeds, times), key note, DEMO flag
    GET  /api/simulator/days?underlying=           the stored days (the calendar greys out every other day)
    GET  /api/simulator/expiries?underlying=&day=  the stored expiries of one day (nearest first)
    GET  /api/simulator/handoff?strategy=&day=     a strategy sent here: its name, underlying and (with a day) the
                                                   trades its last backtest made on that day
    POST /api/simulator/live                       load a day and start a session -> its token and the state
    GET  /api/simulator/live/{token}               the state of a session (to come back after a refresh)
    POST /api/simulator/live/{token}/clock         move the clock (to a minute / time, or n steps) -> the state
    POST /api/simulator/live/{token}/order         place an order at this minute's price -> the state
    POST /api/simulator/live/{token}/exit          exit one position (or all of them) -> the state
    POST /api/simulator/live/{token}/save          save the session (simulator_sessions + simulator_trades)
    GET  /api/simulator/past                       past saved sessions, newest first
    GET  /api/simulator/past/{id}/orders           the orders of one saved session

The browser runs the clock: while playing it asks for the next minute (POST .../clock {"minute": m}) and draws the
state it gets back. The session itself (positions, stop losses, targets, P&L) lives in this API's memory, so the
maths stays in Python (marketlens/simulator/replay.py). Sessions are lost when the API restarts; save to keep one.
Historical analysis for learning, not a live trading recommendation.
"""
import datetime as dt
import threading
import time
import uuid
from collections import OrderedDict

import numpy as np
from fastapi import APIRouter, Query, Request
from pydantic import BaseModel, Field

from marketlens import config
from marketlens.api.errors import ApiError
from marketlens.api.schemas import df_to_records, to_json_value
from marketlens.logger import get_logger
from marketlens.simulator import replay as rp

log = get_logger(__name__)
router = APIRouter(prefix="/api/simulator", tags=["simulator"])
NOTE = "Historical analysis for learning, not a live trading recommendation."
UNDERLYINGS = ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX"]
NEAR_ATM = 21                 # rows of the chain shown around ATM (the same as the Streamlit page)
MAX_LIVE = 20                 # sessions kept in memory; the oldest unused one is dropped after that
KEY_NOTE = ("Dhan key not set (DHAN_CLIENT_ID, DHAN_ACCESS_TOKEN): the simulator replays option minutes stored in "
            "the database; the Historical Data Downloader stores clearly labelled DEMO days until you add the keys.")
DB_DOWN = "Could not read the database: the simulator replays option minutes stored in PostgreSQL. Start it."
GONE = "That session is no longer in memory (the API was restarted). Load the day again to start a new one."

_live: "OrderedDict[str, dict]" = OrderedDict()      # token -> {"sim": SimSession, "lock": Lock}
_live_lock = threading.Lock()


# The database address the app was started with (tests pass the test database).
def _url(request: Request) -> str | None:
    return getattr(request.app.state, "url", None)


# "NIFTY" in capitals, or a 400.
def _underlying(text: str) -> str:
    u = (text or "").strip().upper()
    if u not in UNDERLYINGS:
        raise ApiError(f"underlying must be one of {', '.join(UNDERLYINGS)}")
    return u


# "2026-01-05" -> a date, or a 400.
def _date(text: str, what: str = "day") -> dt.date:
    try:
        return dt.date.fromisoformat(str(text)[:10])
    except ValueError:
        raise ApiError(f"The {what} must look like 2026-01-05") from None


# "09:20" -> a time, or a 400.
def _time(text: str) -> dt.time:
    try:
        return dt.time.fromisoformat(str(text)[:5])
    except ValueError:
        raise ApiError("Times must look like 09:20") from None


# A minute of the replay (1 = 09:16 ... 375 = 15:30) as "HH:MM".
def _hhmm(sim: rp.SimSession, minute: int | None) -> str | None:
    return None if minute is None else f"{sim.now(minute):%H:%M}"


# ---------------------------------------------------------------- the sessions in memory

# Keep a new session and return its token (drops the oldest when there are too many).
def _keep(sim: rp.SimSession) -> str:
    token = uuid.uuid4().hex
    with _live_lock:
        _live[token] = {"sim": sim, "lock": threading.Lock(), "used": time.monotonic()}
        while len(_live) > MAX_LIVE:
            _live.popitem(last=False)
    return token


# The session of a token, or a 404 saying it is gone.
def _entry(token: str) -> dict:
    with _live_lock:
        entry = _live.get(token)
        if entry is None:
            raise ApiError(GONE, 404)
        _live.move_to_end(token)
        entry["used"] = time.monotonic()
    return entry


# Run one change on a session (one at a time); a ValueError from the engine becomes a 400 with its message.
def _change(token: str, action) -> dict:
    entry = _entry(token)
    with entry["lock"]:
        sim = entry["sim"]
        try:
            action(sim)
        except ValueError as err:
            raise ApiError(str(err)) from None
        return state(sim, token)


# ---------------------------------------------------------------- the state the page draws

# The chain near ATM at this minute (same columns as the Streamlit page) and the ATM strike.
def _chain(sim: rp.SimSession, spot: float) -> tuple[list[dict], float | None, list[dict]]:
    chain = sim.chain()
    if chain.empty:
        return [], None, []
    near = chain.iloc[(chain["strike"] - spot).abs().argsort()[:NEAR_ATM]].sort_values("strike")
    atm = float(chain.loc[(chain["strike"] - spot).abs().idxmin(), "strike"])
    rows = df_to_records(near.reset_index(drop=True))
    for row in rows:
        row["atm"] = row["strike"] == atm
    quotes = []                                  # the order ticket's prices: the last traded price of every strike
    for strike in chain["strike"]:
        q = {"strike": float(strike)}
        for kind in ("CE", "PE"):
            try:
                q[kind] = sim.quote(strike, kind)
            except ValueError:
                q[kind] = None
        quotes.append(q)
    return rows, atm, quotes


# The payoff of the open positions (at expiry and now, spot ± 4 %), like the Strategy builder's chart.
def _payoff(sim: rp.SimSession, spot: float) -> dict | None:
    from marketlens.options.strategies import breakevens, payoff
    legs = sim.open_legs()
    if not legs:
        return None
    prices = np.linspace(spot * 0.96, spot * 1.04, 161)
    at_expiry = payoff(legs, prices, at="expiry")
    now = payoff(legs, prices, at=sim.now())
    return {"prices": [round(float(p), 2) for p in prices],
            "expiry": [round(float(v), 2) for v in at_expiry], "today": [round(float(v), 2) for v in now],
            "profit": [round(float(v), 2) if v >= 0 else 0 for v in at_expiry],
            "loss": [round(float(v), 2) if v < 0 else 0 for v in at_expiry],
            "spot": round(spot, 2), "today_at_spot": round(float(payoff(legs, [spot], at=sim.now())[0]), 2),
            "breakevens": [round(float(b), 0) for b in breakevens(prices, at_expiry)],
            "x_title": f"{sim.underlying} (index points)"}


# Everything the page shows at the current minute.
def state(sim: rp.SimSession, token: str) -> dict:
    spot = sim.spot()
    chain, atm, quotes = _chain(sim, spot)
    table = sim.positions_frame()
    for col in ("entry_time", "exit_time"):
        if col in table:
            table[col] = table[col].map(lambda t: f"{t:%H:%M}" if isinstance(t, dt.time) else None)
    candles = sim.spot_candles(every=5)
    curve = sim.curve_frame()
    finished = sim.clock.finished
    closed = sum(not p.is_open for p in sim.positions)
    summary = None
    if finished:
        s = sim.summary()
        summary = {k: to_json_value(v) for k, v in s.items()}
    return {
        "token": token, "underlying": sim.underlying, "day": sim.day.day.isoformat(),
        "expiry": sim.day.expiry.isoformat(), "lot_size": sim.lot_size, "capital": sim.capital,
        "demo": bool(sim.day.is_demo), "saved_id": sim.saved_id,
        "title": f"{sim.underlying} · {sim.day.day:%a %d-%b-%Y} · expiry {sim.day.expiry:%d-%b-%Y} · lot {sim.lot_size}",
        "minute": sim.clock.minute, "time": f"{sim.clock.time():%H:%M}", "finished": finished,
        "first_minute": rp.FIRST_MINUTE, "last_minute": rp.LAST_MINUTE,
        "spot": round(spot, 2), "pnl": sim.pnl(), "open_count": sum(p.is_open for p in sim.positions),
        "orders": len(sim.positions) + closed,
        "chain": chain, "atm": atm, "quotes": quotes,
        "candles": [{"time": to_json_value(r.ts), "open": float(r.open), "high": float(r.high), "low": float(r.low),
                     "close": float(r.close)} for r in candles.itertuples()],
        "curve": [{"time": to_json_value(t), "pnl": float(v)} for t, v in zip(curve["time"], curve["pnl"])],
        "positions": df_to_records(table),
        "open_positions": [{"id": p.id, "label": f"#{p.id} {p.symbol} ({p.side})"} for p in sim.positions if p.is_open],
        "payoff": _payoff(sim, spot),
        "summary": summary,
        "day_over": "The day is over. Open positions were closed at 15:30." if finished else None,
    }


# ---------------------------------------------------------------- choices and days

@router.get("/options")
def options() -> dict:
    """The choices of the page; key_note when the Dhan keys are not set (the page still works on stored days)."""
    keys = bool(config.DHAN_CLIENT_ID and config.DHAN_ACCESS_TOKEN)
    return {"underlyings": UNDERLYINGS, "speeds": rp.SPEEDS, "first": "09:16", "last": "15:30", "start": "09:20",
            "capital": 500_000, "near_atm": NEAR_ATM,
            "key_note": None if keys else KEY_NOTE, "demo": bool(config.DEMO_MODE and not keys), "note": NOTE,
            "order_help": ("The order fills at this minute's last price (plus slippage). SL and target are distances "
                           "in points (= Rs per unit) from the fill; 0 = none. They are checked on every minute's "
                           "high and low; if both are touched in one minute the SL is assumed (the worse case).")}


@router.get("/days")
def days(request: Request, underlying: str = Query("NIFTY")) -> dict:
    """{db, days: ["2026-01-05", ...] (oldest first), text}; db false when the database cannot be read."""
    u = _underlying(underlying)
    try:
        found = rp.available_days(u, _url(request))
    except Exception as err:
        log.info("Stored option days not readable: %s", err)
        return {"db": False, "days": [], "text": DB_DOWN}
    text = (f"{len(found)} {u} days stored ({found[0]:%d-%b-%Y} to {found[-1]:%d-%b-%Y})" if found else
            f"No {u} option minutes are stored yet. Download some days first (3. Historical Data Downloader, "
            "Expired options).")
    return {"db": True, "days": [d.isoformat() for d in found], "text": text}


@router.get("/expiries")
def expiries(request: Request, underlying: str = Query("NIFTY"), day: str = Query(...)) -> dict:
    """{expiries: [{value, label}]} for one stored day, nearest first."""
    u, d = _underlying(underlying), _date(day)
    try:
        found = rp.available_expiries(u, d, _url(request))
    except Exception as err:
        log.info("Stored expiries not readable: %s", err)
        raise ApiError(DB_DOWN, 503) from None
    return {"expiries": [{"value": e.isoformat(), "label": f"{e:%a %d-%b-%Y}"} for e in found]}


# The trades the strategy's last saved backtest made on one day (an empty table when there is none).
def backtest_trades(strategy_id: int, day: dt.date, url: str | None) -> tuple[list[dict], int | None]:
    from sqlalchemy import select

    from marketlens.backtest.store import load_run
    from marketlens.broker.candles import IST
    from marketlens.db import get_session
    from marketlens.models import BacktestRun
    with get_session(url) as session:
        run_id = session.scalar(select(BacktestRun.id).where(BacktestRun.strategy_id == strategy_id)
                                .order_by(BacktestRun.id.desc()).limit(1))
    if run_id is None:
        return [], None
    trades = load_run(run_id, url).trades_frame()
    if trades.empty:
        return [], run_id
    on_day = trades[trades["entry_time"].map(lambda t: t.astimezone(IST).date() == day)].copy()
    for col in ("entry_time", "exit_time"):
        on_day[col] = on_day[col].map(lambda t: f"{t.astimezone(IST):%H:%M}")
    return df_to_records(on_day.reset_index(drop=True)), run_id


@router.get("/handoff")
def handoff(request: Request, strategy: int = Query(...), day: str | None = Query(None)) -> dict:
    """A strategy sent here (Options Backtester or Strategy Library). With a day: that day's backtest trades."""
    from marketlens.library import get_strategy
    url = _url(request)
    try:
        s = get_strategy(strategy, url)
    except ValueError as err:
        raise ApiError(str(err), 404) from None
    except Exception as err:
        log.warning("Strategy %s not readable: %s", strategy, err)
        raise ApiError("Saved strategies are in the database, and it is not reachable. Start PostgreSQL.", 503) from None
    underlying = str(s["params"].get("underlying", "NIFTY")).upper()
    out = {"strategy_id": strategy, "name": s["name"], "underlying": underlying if underlying in UNDERLYINGS else "NIFTY",
           "day": None, "trades": [], "run_id": None}
    if not day:
        out["text"] = (f"From the Strategy Library: {s['name']} ({out['underlying']}). Pick a day below and "
                       "practise its legs by hand.")
        return out
    d = _date(day)
    try:
        out["trades"], out["run_id"] = backtest_trades(strategy, d, url)
    except Exception as err:
        log.warning("Backtest trades not readable: %s", err)
    out.update({"day": d.isoformat(),
                "text": f"From the Options Backtester: {d:%a %d-%b-%Y} · {s['name']}"})
    return out


# ---------------------------------------------------------------- a live session

class StartBody(BaseModel):
    underlying: str = "NIFTY"
    day: str
    expiry: str | None = None
    start: str = "09:20"
    capital: float = Field(500_000, ge=10_000, le=1e9)
    lot_size: int = Field(0, ge=0, le=10_000)
    costs: dict = Field(default_factory=dict)


@router.post("/live")
def start(body: StartBody, request: Request) -> dict:
    """Load the day and start a session at the start time; 409 when the day has no stored option minutes."""
    from marketlens.costs import cost_settings_from_dict
    u, d = _underlying(body.underlying), _date(body.day)
    expiry = _date(body.expiry, "expiry") if body.expiry else None
    when = _time(body.start)
    try:
        costs = cost_settings_from_dict(body.costs)
    except ValueError as err:
        raise ApiError(f"Trading costs: {err}") from None
    try:
        day = rp.load_day(u, d, expiry, _url(request))
    except ValueError as err:
        raise ApiError(f"{err}. Download that day first (3. Historical Data Downloader, Expired options).", 409) from None
    except Exception as err:
        log.warning("Option day not readable: %s", err)
        raise ApiError(DB_DOWN, 503) from None
    sim = rp.SimSession(day, u, body.lot_size or None, costs, body.capital)
    sim.jump(when)
    return state(sim, _keep(sim))


@router.get("/live/{token}")
def live_state(token: str) -> dict:
    """The state of a session (404 when the API was restarted since)."""
    entry = _entry(token)
    with entry["lock"]:
        return state(entry["sim"], token)


class ClockBody(BaseModel):
    minute: int | None = None          # go to this minute (1 = 09:16 ... 375 = 15:30)
    time: str | None = None            # or to this time, "10:05"
    step: int | None = None            # or this many minutes (negative = back)


@router.post("/live/{token}/clock")
def clock(token: str, body: ClockBody) -> dict:
    """Forward: every minute in between is replayed (SL and target still work). Back: only with no trades."""
    def move(sim: rp.SimSession):
        if body.minute is not None:
            target = body.minute
        elif body.time:
            target = rp.minute_index(_time(body.time))
        elif body.step is not None:
            target = sim.clock.minute + body.step
        else:
            raise ValueError("Send minute, time or step")
        target = min(max(int(target), rp.FIRST_MINUTE), rp.LAST_MINUTE)
        sim.jump(sim.now(target).time())
    return _change(token, move)


class OrderBody(BaseModel):
    side: str
    strike: float
    option_type: str
    lots: int = Field(1, ge=1, le=500)
    sl: float = Field(0, ge=0, le=10_000)            # points from the fill, 0 = none
    target: float = Field(0, ge=0, le=10_000)


@router.post("/live/{token}/order")
def order(token: str, body: OrderBody) -> dict:
    """Buy or sell at this minute's price (plus slippage); refused after 15:30 or when the strike has not traded."""
    return _change(token, lambda sim: sim.place(body.side, body.strike, body.option_type, body.lots,
                                                body.sl or None, body.target or None))


class ExitBody(BaseModel):
    position_id: int | None = None      # None = exit all


@router.post("/live/{token}/exit")
def exit_position(token: str, body: ExitBody) -> dict:
    """Close one open position (or all of them) at this minute's price."""
    return _change(token, lambda sim: sim.exit_all() if body.position_id is None else sim.exit(body.position_id))


class SaveBody(BaseModel):
    notes: str = Field("", max_length=500)


@router.post("/live/{token}/save")
def save(token: str, body: SaveBody, request: Request) -> dict:
    """Save (or save again) the session and its orders; it then appears under Past sessions."""
    entry = _entry(token)
    with entry["lock"]:
        sim = entry["sim"]
        try:
            sid = rp.save_session(sim, body.notes.strip(), _url(request))
        except Exception as err:
            log.warning("Simulator session not saved: %s", err)
            raise ApiError("Could not save: past sessions are kept in the database, and it is not reachable.", 503) from None
        return {"id": sid, "text": f"Saved as session {sid}. It is listed under Past sessions.",
                "state": state(sim, token)}


# ---------------------------------------------------------------- past sessions

@router.get("/past")
def past(request: Request) -> dict:
    """{db, rows}: saved sessions, newest first (db false when the database cannot be read)."""
    try:
        rows = df_to_records(rp.list_sessions(url=_url(request)))
    except Exception as err:
        log.info("Past sessions not readable: %s", err)
        return {"db": False, "rows": [], "text": f"Could not read past sessions: {DB_DOWN}"}
    return {"db": True, "rows": rows, "text": None}


@router.get("/past/{session_id}/orders")
def past_orders(session_id: int, request: Request) -> dict:
    """The orders (opening and closing) of one saved session, in time order."""
    try:
        table = rp.session_orders(session_id, _url(request))
    except Exception as err:
        log.info("Session orders not readable: %s", err)
        raise ApiError(DB_DOWN, 503) from None
    if "time" in table:
        table["time"] = table["time"].map(lambda t: to_json_value(t))
    return {"rows": df_to_records(table)}
