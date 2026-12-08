"""Forward Test / Paper Trading (module 6), for the web app (the same as dashboards/forward_test.py).

    GET  /api/forward/options                   choices (rules, candle sizes, defaults), PAPER banner, key note
    GET  /api/forward/strategies                the strategies the forward tester can run (+ is the DEMO one there?)
    GET  /api/forward/opened/{id}               a strategy sent here with ?strategy=<id>: can it run here, and why not
    POST /api/forward/demo                      add the built-in DEMO practice strategy (9:20 NIFTY short straddle)
    GET  /api/forward/status/{id}               running or stopped, started at, today's P&L, trades, open legs
    POST /api/forward/start/{id}                start the background process (it keeps going when the browser closes)
    POST /api/forward/stop/{id}                 ask it to stop (it closes the open positions at the next minute)
    POST /api/forward/history/{id}              day-by-day forward-test P&L next to the backtest of the same days
                                                (a background job: the backtest of those days can take a while)
    POST /api/forward/indicator                 save a quick indicator strategy (EMA cross or RSI) in the library

Every forward test uses the paper broker: virtual money only, whatever TRADING_MODE says. The engine is
marketlens/trading/forward.py. Historical analysis for learning, not a live trading recommendation.
"""
import datetime as dt
from functools import partial

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from marketlens import config
from marketlens.api.errors import ApiError
from marketlens.api.jobs import start_job
from marketlens.api.schemas import df_to_records, to_json_value
from marketlens.backtest import options_bt as ob
from marketlens.logger import get_logger
from marketlens.trading import forward as fw

log = get_logger(__name__)
router = APIRouter(prefix="/api/forward", tags=["forward"])
NOTE = "Historical analysis for learning, not a live trading recommendation."
TIMEFRAMES = [1, 5, 15, 25, 60]
DB_DOWN = "Could not read the Strategy Library: it is in PostgreSQL, and the database is not reachable. Start it."
KEY_NOTE = ("Dhan key not set (DHAN_CLIENT_ID, DHAN_ACCESS_TOKEN): forward tests run on DEMO prices until you add "
            "the keys to .env.")
PAPER = ("Forward tests always use virtual money (the paper broker), whatever TRADING_MODE says. No real "
         "order is ever sent from this page.")
BUILDER_TEXT = ("Strategy-builder legs have exact strikes. Open them in the Options Backtester first (\"Backtest "
                "this\"), then use \"Start forward test\" there, so the legs become rules.")


# The database address the app was started with (tests pass the test database).
def _url(request: Request) -> str | None:
    return getattr(request.app.state, "url", None)


# Run a database read; a database that is down becomes a 503 with a clear message.
def _db(read, what: str = DB_DOWN):
    try:
        return read()
    except ApiError:
        raise
    except ValueError as err:                         # "No strategy with id 9" = 404; "cannot run here" = 400
        raise ApiError(str(err), 404 if str(err).startswith("No ") else 400) from None
    except Exception as err:
        log.warning("Forward test database read failed: %s", err)
        raise ApiError(what, 503) from None


# "Strategy name (kind, underlying)", as the Streamlit select shows it.
def _label(row: dict) -> str:
    return f"{row['name']} ({row['kind']}, {row['underlying'] or '-'})"


# ---------------------------------------------------------------- choices and strategies

@router.get("/options")
def options() -> dict:
    """Everything the page needs before it reads the database."""
    keys = bool(config.DHAN_CLIENT_ID and config.DHAN_ACCESS_TOKEN)
    return {
        "paper": PAPER, "mode": config.TRADING_MODE,
        "key_note": None if keys else KEY_NOTE, "demo": bool(config.DEMO_MODE and not keys),
        "capital": float(config.PAPER_CAPITAL), "demo_name": fw.DEMO_STRATEGY_NAME,
        "rules": [{"id": k, "label": v} for k, v in fw.INDICATOR_RULES.items()], "timeframes": TIMEFRAMES,
        "quick": {"name": "EMA 9/21 NIFTYBEES", "symbol": "NIFTYBEES", "rule": "ema_cross", "qty": 10, "timeframe": 5,
                  "fast": 9, "slow": 21, "rsi_buy": 30.0, "rsi_sell": 70.0, "allow_short": False},
        "quick_help": "A simple rule on one stock or index. Signals use finished candles only; the position is "
                      "closed at the exit time.",
        "demo_help": ("Practice first: the built-in DEMO strategy (9:20 NIFTY short straddle, SL 25%) always runs on "
                      "DEMO prices. From a terminal: python -m marketlens.trading.forward --strategy demo --once"),
        "empty_help": ("No strategies to run yet. Add the DEMO practice strategy, save one from the Options Backtester "
                       "(\"Save to Strategy Library\"), or make a quick indicator strategy in the third tab."),
        "history_help": ("Why the two differ: the paper broker fills at the live price when the rule fires (plus your "
                         "slippage setting), while the backtest fills exactly at the SL / target level. Backtest P&L "
                         "appears once that day's expired option data is downloaded (3. Historical Data Downloader)."),
        "note": NOTE,
    }


@router.get("/strategies")
def strategies(request: Request) -> dict:
    """{db, rows: [{id, name, kind, underlying, label}], has_demo}; db false when the database is down."""
    try:
        table = fw.list_strategies(_url(request))
    except Exception as err:
        log.info("Strategy Library not readable: %s", err)
        return {"db": False, "rows": [], "has_demo": False, "text": DB_DOWN}
    rows = df_to_records(table)
    for row in rows:
        row["label"] = _label(row)
    return {"db": True, "rows": rows, "has_demo": fw.DEMO_STRATEGY_NAME in {r["name"] for r in rows}, "text": None}


@router.get("/opened/{strategy_id}")
def opened(strategy_id: int, request: Request) -> dict:
    """A strategy sent with ?strategy=<id>: {runnable, name, text}. Builder legs must go through the backtester."""
    from marketlens.library import get_strategy, source_of
    s = _db(lambda: get_strategy(strategy_id, _url(request)))
    source = source_of(s["params"])
    runnable = source in ("options_backtester", "forward_indicator")
    if runnable:
        text = f"Received: {s['name']}. It is selected below; press Start to run it with virtual money."
    elif source == "strategy_builder":
        text = f"Received from the Strategy builder: {s['name']}. {BUILDER_TEXT}"
    else:
        text = (f"'{s['name']}' cannot be forward tested here: only strategies saved by the Options Backtester or as "
                "a quick indicator strategy can run.")
    return {"id": strategy_id, "name": s["name"], "runnable": runnable, "source": source, "text": text}


@router.post("/demo")
def add_demo(request: Request) -> dict:
    """Add (once) the built-in practice strategy and return its id."""
    sid = _db(lambda: fw.ensure_demo_strategy(_url(request)), "Could not add it: the database is not reachable.")
    return {"id": sid, "name": fw.DEMO_STRATEGY_NAME, "text": f"Added '{fw.DEMO_STRATEGY_NAME}' (id {sid})."}


# ---------------------------------------------------------------- run: status, start, stop

# A time as "10:05" in IST (or None).
def _ist(value) -> str | None:
    if not isinstance(value, dt.datetime):
        return None
    from marketlens.broker.candles import IST
    return f"{value.astimezone(IST):%d-%b-%Y %H:%M}"


@router.get("/status/{strategy_id}")
def run_status(strategy_id: int, request: Request) -> dict:
    """found false = never started. Otherwise the tiles, the message, the open legs and today's trades."""
    s = _db(lambda: fw.status(strategy_id, _url(request)))
    cli = f"python -m marketlens.trading.forward --strategy {strategy_id}"
    if s is None:
        return {"found": False, "running": False, "text": "Not started yet.", "cli": cli}
    p = s["params"]
    trades = []
    for t in p.get("trades", []):
        row = dict(t)
        if "exit_reason" in row:
            row["exit_reason"] = ob.EXIT_REASONS.get(row["exit_reason"], row["exit_reason"])
        trades.append({k: to_json_value(v) for k, v in row.items()})
    age = s["heartbeat_age"]
    stale = (not s["alive"] and s["status"] == "running" and age is not None)
    return {
        "found": True, "running": bool(s["alive"]), "run_id": s["run_id"], "status": s["status"],
        "state": s["state"], "state_text": s["state_text"], "message": s["message"],
        "message_level": "error" if s["state"] == "error" else "info",
        "pnl": s["pnl"], "day": to_json_value(s["day"]), "started_at": _ist(s.get("started_at")),
        "stopped_at": _ist(s.get("stopped_at")), "market_time": p.get("market_time"),
        "heartbeat_age": round(age) if age is not None else None, "trades_count": len(trades),
        "legs": [{k: to_json_value(v) for k, v in leg.items()} for leg in p.get("legs", [])], "trades": trades,
        "stale": "No check-in for a while: the background process is not running. Press Start." if stale else None,
        "cli": cli,
    }


class StartBody(BaseModel):
    capital: float = Field(500_000, ge=10_000, le=1e9)


@router.post("/start/{strategy_id}")
def start(strategy_id: int, body: StartBody, request: Request) -> dict:
    """Start the background process with virtual capital; refused when it is already running."""
    url = _url(request)
    _db(lambda: fw.load_strategy(strategy_id, url))                    # 404 / 400-ish message when it cannot run
    now = _db(lambda: fw.status(strategy_id, url))
    if now and now["alive"]:
        raise ApiError("It is already running. Stop it first.", 409)
    try:
        pid = fw.start_process(strategy_id, body.capital)
    except Exception as err:
        log.warning("Forward test process not started: %s", err)
        raise ApiError(f"Could not start the background process: {err}", 500) from None
    return {"pid": pid, "text": (f"Started in the background (process {pid}). The first status appears within a "
                                 f"minute. Log: logs/forward_{strategy_id}.log")}


@router.post("/stop/{strategy_id}")
def stop(strategy_id: int, request: Request) -> dict:
    """Ask the background process to stop; it closes the open positions at the next minute."""
    stopped = _db(lambda: fw.request_stop(strategy_id, _url(request)))
    if not stopped:
        raise ApiError("It is not running, so there is nothing to stop.", 409)
    return {"stopped": True, "text": "Stop requested: open positions are closed at the next minute."}


# ---------------------------------------------------------------- history vs backtest

# The background work: the forward-test days and the backtest of the same days.
def history_work(job, strategy_id: int, url: str | None = None) -> dict:
    job.progress(2, "Reading the forward-test days")
    table = fw.history(strategy_id, url, progress=lambda done, total: job.progress(
        5 + 90 * done / max(total, 1), f"Backtesting day {done} of {total}"))
    job.progress(98, "Building the table")
    return {"strategy_id": strategy_id, "rows": df_to_records(table)}


@router.post("/history/{strategy_id}")
def history(strategy_id: int, request: Request) -> dict:
    """Starts the job; its result is {rows: [{date, forward_pnl, state, trades, slippage, backtest_pnl, difference}]}."""
    url = _url(request)
    _db(lambda: fw.load_strategy(strategy_id, url))
    try:
        # the database address goes in with partial(), never into the saved job settings (it holds a password)
        job_id = start_job("forward_history", partial(history_work, url=url), {"strategy_id": strategy_id}, url=url)
    except Exception as err:
        log.warning("History job could not start: %s", err)
        raise ApiError(DB_DOWN, 503) from None
    return {"job_id": job_id}


# ---------------------------------------------------------------- quick indicator strategy

class IndicatorBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    symbol: str = Field(min_length=1, max_length=40)
    rule: str = "ema_cross"
    qty: int = Field(10, ge=1, le=100_000)
    timeframe: int = 5
    fast: int = Field(9, ge=2, le=200)
    slow: int = Field(21, ge=3, le=400)
    rsi_buy: float = Field(30.0, ge=5, le=50)
    rsi_sell: float = Field(70.0, ge=50, le=95)
    allow_short: bool = False


@router.post("/indicator")
def save_indicator(body: IndicatorBody, request: Request) -> dict:
    """Save the quick indicator strategy (the same name is replaced); returns its id for the Run tab."""
    extra = {"fast": body.fast, "slow": body.slow} if body.rule == "ema_cross" else {
        "rsi_buy": body.rsi_buy, "rsi_sell": body.rsi_sell}
    try:
        strategy = fw.IndicatorStrategy(body.symbol, body.qty, body.rule, timeframe=body.timeframe,
                                        allow_short=body.allow_short, **extra)
    except ValueError as err:
        raise ApiError(str(err)) from None
    name = body.name.strip()
    try:
        sid = fw.save_indicator_strategy(name, strategy, _url(request))
    except ValueError as err:
        raise ApiError(str(err)) from None
    except Exception as err:
        log.warning("Indicator strategy not saved: %s", err)
        raise ApiError("Could not save: the Strategy Library is in the database, and it is not reachable.", 503) from None
    return {"id": sid, "name": name, "text": f"Saved '{name}' (id {sid}). Pick it in the Run tab."}
