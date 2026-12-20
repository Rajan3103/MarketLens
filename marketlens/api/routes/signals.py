"""Signals & Indicator Strategy Builder (module 7), for the web app.

    GET  /api/signals/options                  indicators (with their settings and units), compares, timeframes,
                                               universes, the starting form, notes
    GET  /api/signals/strategies               signal strategies saved earlier ("Load a saved strategy")
    GET  /api/signals/strategies/{id}          one saved strategy as a form (also ?strategy=<id> from the Library)
    POST /api/signals/describe                 the rules in plain English, or what to fix first
    POST /api/signals/run                      backtest (background job): results, chart candles, indicator lines,
                                               buy / sell markers, the Excel report's file name
    GET  /api/signals/reports/{file}           the Excel report a run made
    POST /api/signals/strategies               save to the Strategy Library (with the run as its last backtest)
    POST /api/signals/scan                     where the entry rule is true on the latest daily candle (job)
    POST /api/signals/pine                     the rules as TradingView Pine Script v6, with its checks
    POST /api/signals/pine/template            the moving-average crossover template
    GET  /api/signals/webhook?name=&side=      webhook addresses, secret set / not set, example messages, events

A "form" is the rules as plain values: symbol, timeframe ("1 day"), start / end ("2026-01-05"), side (long / short),
entry and exit lists of {left: {kind, length, ...}, op, right: {...}}, entry_join / exit_join (AND / OR), sl_pct and
target_pct (0 = off), qty, capital and costs (CostFields). The maths is in marketlens/signals/.
Historical analysis for learning, not a live trading recommendation.
"""
import datetime as dt
import json
import re
from functools import partial

import pandas as pd
from fastapi import APIRouter, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from marketlens import config
from marketlens.api.errors import ApiError
from marketlens.api.jobs import start_job
from marketlens.api.routes import downloader as files
from marketlens.api.schemas import df_to_records
from marketlens.fmt import indian
from marketlens.logger import get_logger
from marketlens.signals import pine
from marketlens.signals import rules as sr

log = get_logger(__name__)
router = APIRouter(prefix="/api/signals", tags=["signals"])
NOTE = "Historical analysis for learning, not a live trading recommendation."
UNIVERSES = [{"id": "nifty50", "label": "Nifty 50"}, {"id": "nifty200", "label": "Nifty 200"},
             {"id": "etfs", "label": "ETFs"}, {"id": "mylist", "label": "My list"}]
# Each indicator setting: label, unit, whole number or not, smallest value, step.
FIELDS = {"length": ("Length", "candles", True, 1, 1), "fast": ("Fast", "candles", True, 1, 1),
          "slow": ("Slow", "candles", True, 2, 1), "signal": ("Signal", "candles", True, 1, 1),
          "mult": ("Mult", "×", False, 0.1, 0.5), "value": ("Value", "", False, None, 0.5)}
DEFAULT_ENTRY = [{"left": {"kind": "ema", "length": 9}, "op": "crosses_above", "right": {"kind": "ema", "length": 21}}]
DEFAULT_EXIT = [{"left": {"kind": "ema", "length": 9}, "op": "crosses_below", "right": {"kind": "ema", "length": 21}}]
EXIT_WORDS = {"SIGNAL": "rule", "SL": "SL", "TARGET": "target", "DAY_END": "day end", "END": "data end"}
NEW_CONDITION = {"left": {"kind": "close"}, "op": ">", "right": {"kind": "sma", "length": 50}}
KEY_NOTE = ("Dhan key not set (DHAN_CLIENT_ID, DHAN_ACCESS_TOKEN): daily candles still come from stored prices or "
            "yfinance; intraday timeframes use clearly labelled DEMO candles until you add the keys.")


# The database address the app was started with (tests pass the test database).
def _url(request: Request) -> str | None:
    return getattr(request.app.state, "url", None)


# ---------------------------------------------------------------- form <-> strategy

# One operand as the page edits it: its kind plus every setting it uses (the rest at their defaults).
def operand_form(op: sr.Operand) -> dict:
    return {"kind": op.kind, **op.used()}


# A strategy -> the form the page shows (0 = off for SL / target).
def strategy_to_form(s: sr.SignalStrategy) -> dict:
    from marketlens.api.routes.backtest import costs_form
    return {"symbol": s.symbol, "timeframe": s.timeframe, "start": s.start.isoformat(), "end": s.end.isoformat(),
            "side": s.side, "entry_join": s.entry_join, "exit_join": s.exit_join,
            "entry": [{"left": operand_form(c.left), "op": c.op, "right": operand_form(c.right)} for c in s.entry],
            "exit": [{"left": operand_form(c.left), "op": c.op, "right": operand_form(c.right)} for c in s.exit],
            "sl_pct": s.sl_pct or 0, "target_pct": s.target_pct or 0, "qty": s.qty, "capital": s.capital,
            "costs": costs_form(s.costs)}


# One condition row from the page (only the settings each operand knows; the page's own keys are dropped).
def _condition(row: dict) -> dict:
    out = {"op": row.get("op")}
    for side in ("left", "right"):
        values = dict(row.get(side) or {})
        kind = str(values.get("kind", "close")).lower()
        if kind not in sr.OPERANDS:
            raise ValueError(f"Unknown indicator {kind!r}")
        out[side] = {"kind": kind, **{k: values[k] for k in sr.OPERANDS[kind][1] if values.get(k) is not None}}
    return out


# The form -> a checked SignalStrategy (raises ValueError / TypeError with what is wrong).
def form_to_strategy(form: dict) -> sr.SignalStrategy:
    from marketlens.costs import cost_settings_from_dict
    f = dict(form or {})
    try:
        start, end = (dt.date.fromisoformat(str(f[k])[:10]) for k in ("start", "end"))
    except (KeyError, ValueError):
        raise ValueError("Dates must look like 2026-01-05") from None
    try:
        sl, tg = float(f.get("sl_pct") or 0), float(f.get("target_pct") or 0)
        qty, capital = int(f.get("qty") or 1), float(f.get("capital") or 500_000)
    except (TypeError, ValueError):
        raise ValueError("SL, target, quantity and capital must be numbers") from None
    if capital < 10_000:
        raise ValueError("Capital must be at least Rs 10,000")
    return sr.SignalStrategy(
        str(f.get("symbol") or ""), str(f.get("timeframe", "1 day")), start, end, str(f.get("side", "long")),
        [_condition(r) for r in f.get("entry") or []], str(f.get("entry_join", "AND")),
        [_condition(r) for r in f.get("exit") or []], str(f.get("exit_join", "OR")),
        sl or None, tg or None, qty, capital, cost_settings_from_dict(f.get("costs") or {}))


# The form checked, or a 400 "Fix this first: ...".
def _strategy(form: dict) -> sr.SignalStrategy:
    try:
        return form_to_strategy(form)
    except (ValueError, TypeError) as err:
        raise ApiError(f"Fix this first: {err}") from None


# ---------------------------------------------------------------- choices, saved strategies, describe

@router.get("/options")
def options() -> dict:
    """Everything the form needs, and the starting form (EMA 9 / 21 cross on RELIANCE, daily, 3 years)."""
    today = dt.date.today()
    start = sr.SignalStrategy("RELIANCE", "1 day", today - dt.timedelta(days=3 * 365), today, "long",
                              DEFAULT_ENTRY, "AND", DEFAULT_EXIT, "OR", None, None, 10, 500_000)
    keys = bool(config.DHAN_CLIENT_ID and config.DHAN_ACCESS_TOKEN)
    return {
        "form": strategy_to_form(start), "new_condition": NEW_CONDITION,
        "operands": [{"id": k, "label": label, "fields": [
            {"name": f, "label": FIELDS[f][0], "unit": FIELDS[f][1], "integer": FIELDS[f][2], "min": FIELDS[f][3],
             "step": FIELDS[f][4], "default": getattr(sr.Operand(), f)} for f in names]}
            for k, (label, names) in sr.OPERANDS.items()],
        "operators": [{"id": k, "label": v} for k, v in sr.OPERATORS.items()],
        "joins": [{"id": "AND", "label": "AND (all must be true)"}, {"id": "OR", "label": "OR (any one is enough)"}],
        "timeframes": list(sr.TIMEFRAMES), "universes": UNIVERSES, "my_list": "RELIANCE, TCS, INFY, HDFCBANK",
        "key_note": None if keys else KEY_NOTE, "demo": bool(config.DEMO_MODE and not keys),
        "cost_note": ("Daily timeframes hold positions overnight (delivery costs); intraday timeframes close at the end "
                      "of each day (intraday costs). A rule true at a candle's close fills at the next candle's open."),
        "scan_note": ("Lists where the ENTRY rule is true on the latest daily candle. Historical signal, not a "
                      "recommendation. Uses stored daily prices (scripts/sync_prices.py), else yfinance."),
        "auto_help": ("Use the same name in the alert's \"strategy\" field. Paper (virtual money) unless "
                      "TRADING_MODE=live and AUTO_TRADE=true."),
        "note": NOTE,
    }


@router.get("/strategies")
def strategies(request: Request) -> dict:
    """{db, rows: [{id, name}]}: signal strategies saved by this page (db false when the database is down)."""
    try:
        table = sr.list_signal_strategies(_url(request))
    except Exception as err:
        log.info("Saved signal strategies not readable: %s", err)
        return {"db": False, "rows": []}
    return {"db": True, "rows": [{"id": int(i), "name": n} for i, n in zip(table["id"], table["name"])]}


@router.get("/strategies/{strategy_id}")
def open_strategy(strategy_id: int, request: Request) -> dict:
    """A saved signal strategy as a form (for "Load" and for ?strategy=<id> from the Strategy Library)."""
    from marketlens.library import get_strategy, source_of
    try:
        s = get_strategy(strategy_id, _url(request))
    except ValueError as err:
        raise ApiError(str(err), 404) from None
    except Exception as err:
        log.warning("Strategy %s not readable: %s", strategy_id, err)
        raise ApiError("Saved strategies are in the database, and it is not reachable. Start PostgreSQL.", 503) from None
    if source_of(s["params"]) != "signals_builder":
        raise ApiError(f"'{s['name']}' was not made by the Signals builder, so it cannot be opened here.")
    try:
        form = strategy_to_form(sr.SignalStrategy.from_params(s["params"]))
    except (ValueError, TypeError, KeyError) as err:
        raise ApiError(f"Could not open '{s['name']}': {err}") from None
    return {"id": strategy_id, "name": s["name"], "form": form, "auto": bool(s["params"].get("auto")),
            "text": f"Opened {s['name']} from the Strategy Library."}


class FormBody(BaseModel):
    form: dict


# "EMA(9) crosses above EMA(21) and RSI(14) > 50" (the join in words).
def _rules_text(conditions: list[sr.Condition], join: str) -> str:
    return f" {'and' if join == 'AND' else 'or'} ".join(c.label() for c in conditions)


@router.post("/describe")
def describe(body: FormBody) -> dict:
    """{ok, problem} and, when ok, the rule in one plain-English sentence plus the settings in short lines."""
    try:
        s = form_to_strategy(body.form)
    except (ValueError, TypeError) as err:
        return {"ok": False, "problem": f"Fix this first: {err}"}
    enter, leave = ("Buy", "sell") if s.side == "long" else ("Sell short", "buy back")
    candle = "daily candle" if not s.intraday else f"{s.timeframe} candle"
    how = "all of these are true" if s.entry_join == "AND" or len(s.entry) == 1 else "any one of these is true"
    sentence = (f"{enter} {indian(s.qty)} {s.symbol} at the next candle's open when {how} at a {candle}'s close: "
                f"{_rules_text(s.entry, s.entry_join)}.")
    exits = []
    if s.exit:
        exits.append(f"when {_rules_text(s.exit, s.exit_join)}")
    if s.sl_pct:
        exits.append(f"at a {s.sl_pct:g}% stop loss")
    if s.target_pct:
        exits.append(f"at a {s.target_pct:g}% target")
    if s.intraday:
        exits.append("at the end of each day")
    sentence += f" Then {leave} " + (", or ".join(exits) if exits else "when the data ends (no exit rule)") + "."
    lines = [f"{s.start:%d-%b-%Y} to {s.end:%d-%b-%Y} · {s.timeframe} candles · indicator lengths are in candles.",
             ("Held overnight (delivery costs)." if not s.intraday else "Closed every day (intraday costs).")
             + f" Capital Rs {indian(s.capital)}; P&L in Rs after costs."]
    return {"ok": True, "problem": None, "name": s.name, "sentence": sentence, "lines": lines}


# ---------------------------------------------------------------- run (background job)

# A candle time for the chart: "2026-01-05" for daily candles, the full IST time for intraday ones.
def _chart_time(t, intraday: bool):
    t = pd.Timestamp(t)
    return t.isoformat() if intraday else t.date().isoformat()


# The chart data: candles, the indicator lines on the price, the ones in their own panel, and the markers.
def chart_data(s: sr.SignalStrategy, candles: pd.DataFrame, markers: pd.DataFrame) -> dict:
    day = s.start
    candles = candles[(candles.index.date >= day) & (candles.index.date <= s.end)]
    times = [_chart_time(t, s.intraday) for t in candles.index]

    # One indicator as a line (empty values left out).
    def line(op: sr.Operand) -> dict:
        values = op.series(candles)
        return {"name": op.label(), "data": [{"time": t, "value": round(float(v), 4)}
                                             for t, v in zip(times, values) if pd.notna(v)]}
    bars = [{"time": t, "open": float(r.open), "high": float(r.high), "low": float(r.low), "close": float(r.close),
             "volume": float(r.volume) if pd.notna(r.volume) else 0} for t, r in zip(times, candles.itertuples())]
    buy_first = s.side == "long"
    marks = [{"time": _chart_time(m.time, s.intraday),
              "side": ("BUY" if buy_first else "SELL") if m.kind == "entry" else ("SELL" if buy_first else "BUY"),
              "text": "In" if m.kind == "entry" else f"Out ({EXIT_WORDS.get(m.reason, m.reason)})"}
             for m in markers.itertuples()] if len(markers) else []
    ops = s.operands()
    return {"candles": bars, "on_price": [line(op) for op in ops if op.kind in sr.ON_PRICE],
            "below": [line(op) for op in ops if op.kind not in sr.ON_PRICE], "markers": marks}


# Write the Excel report into data/exports; returns its file name (None when it could not be written).
def write_report(result) -> str | None:
    from marketlens.backtest.report import export_excel, file_stem
    name = f"{re.sub(r'[^A-Za-z0-9_.-]+', '_', file_stem(result))[-120:].lstrip('_.-')}.xlsx"
    try:
        files.EXPORT_DIR.mkdir(parents=True, exist_ok=True)
        (files.EXPORT_DIR / name).write_bytes(export_excel(result))
    except Exception as err:
        log.warning("Signals Excel report not written: %s", err)
        return None
    return name


# The background work: load the candles, test the rules, save the run (when the database is there).
def run_work(job, form: dict, url: str | None = None) -> dict:
    from marketlens.backtest import store
    from marketlens.backtest.present import result_to_json
    from marketlens.signals import backtest as sb
    s = form_to_strategy(form)
    job.progress(5, f"Loading {s.symbol} {s.timeframe} candles")
    candles = sb.load_candles(s.symbol, s.timeframe, s.start, s.end, url=url)
    job.progress(60, f"Testing the rules on {indian(len(candles))} candles")
    result, markers = sb.run_signal_backtest(s, candles)
    job.progress(85, "Saving the run")
    try:
        run_id = store.save_run(None, {}, result, url=url)
    except Exception as err:
        log.info("Signal backtest run not saved: %s", err)
        run_id = None
    job.progress(90, "Writing the Excel report")
    report = write_report(result)
    job.progress(95, "Drawing the chart")
    out = result_to_json(result)
    out.update({"run_id": run_id, "source": result.extras.get("source", ""), "candle_count": result.extras.get("candles", 0),
                "rules": s.name, "chart": chart_data(s, candles, markers), "form": strategy_to_form(s),
                "intraday": s.intraday, "report_file": report})
    return out


@router.post("/run")
def run(body: FormBody, request: Request) -> dict:
    """Starts the backtest (400 with what to fix when the rules are not complete)."""
    s = _strategy(body.form)
    url = _url(request)
    try:
        # the database address goes in with partial(), never into the saved job settings (it holds a password)
        job_id = start_job("signals_backtest", partial(run_work, url=url), {"form": strategy_to_form(s)}, url=url)
    except Exception as err:
        log.warning("Signal backtest job could not start: %s", err)
        raise ApiError("The backtest could not start: the database is not reachable. Start PostgreSQL.", 503) from None
    return {"job_id": job_id}


@router.get("/reports/{file}")
def report(file: str):
    """The Excel report of a run (only file names from data/exports)."""
    if not files.SAFE_FILE.match(file) or not file.endswith(".xlsx"):
        raise ApiError("Not a report this page made", 400)
    path = files.EXPORT_DIR / file
    if not path.is_file():
        raise ApiError("That report is not there any more: run the backtest again.", 404)
    return FileResponse(path, media_type=files.FORMATS["xlsx"], filename=file)


class SaveBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    form: dict
    auto: bool = False
    run_id: int | None = None


@router.post("/strategies")
def save(body: SaveBody, request: Request) -> dict:
    """Saves the rules (the same name is replaced); run_id: the backtest of exactly these rules (its last run)."""
    from marketlens.library import link_run
    s = _strategy(body.form)
    name = body.name.strip()
    try:
        sid = sr.save_signal_strategy(name, s, url=_url(request), auto=body.auto)
        if body.run_id:
            link_run(body.run_id, sid, url=_url(request))
    except ValueError as err:
        raise ApiError(str(err)) from None
    except Exception as err:
        log.warning("Signal strategy not saved: %s", err)
        raise ApiError("Could not save: the Strategy Library is in the database, and it is not reachable.", 503) from None
    return {"id": sid, "name": name,
            "text": f"Saved '{name}' (id {sid}){' with auto paper orders' if body.auto else ''}. It appears in the "
                    "Scanner tab and 10. Strategy Library."}


# ---------------------------------------------------------------- scanner (background job)

class ScanBody(BaseModel):
    form: dict | None = None             # the rules on the Build tab
    strategy_id: int | None = None       # or a saved strategy
    universe: str = "nifty50"
    symbols: str = ""                    # My list: comma or new line separated


# The background work: the entry rule on the latest daily candle of every symbol.
def scan_work(job, form: dict, symbols: list[str], url: str | None = None) -> dict:
    from marketlens.signals import backtest as sb
    s = form_to_strategy(form)
    job.progress(5, f"Scanning {len(symbols)} symbols")
    table = sb.scan(s, symbols, url=url)
    hits = int((table["signal"] == True).sum()) if len(table) else 0  # noqa: E712  (the column can hold None)
    job.progress(95, "Building the table")
    return {"rows": df_to_records(table), "columns": [str(c) for c in table.columns], "hits": hits,
            "total": len(table), "rules": s.name,
            "text": f"Entry rule true today for {hits} of {len(table)} symbols (historical signal, not a recommendation)."}


@router.post("/scan")
def scan(body: ScanBody, request: Request) -> dict:
    """Starts the scan of a watchlist (Nifty 50, Nifty 200, ETFs or My list) with the Build tab's or saved rules."""
    url = _url(request)
    if body.strategy_id:
        form = open_strategy(body.strategy_id, request)["form"]
    elif body.form is not None:
        form = body.form
    else:
        raise ApiError("Send the rules (form) or a saved strategy_id")
    s = _strategy(form)
    if body.universe == "mylist":
        symbols = [x.strip().upper() for x in body.symbols.replace("\n", ",").split(",") if x.strip()]
    elif body.universe in {u["id"] for u in UNIVERSES}:
        from marketlens.ingest.prices import load_universe
        symbols = list(load_universe(body.universe)["symbol"])
    else:
        raise ApiError(f"universe must be one of {', '.join(u['id'] for u in UNIVERSES)}")
    if not symbols:
        raise ApiError("My list is empty: type some NSE symbols, e.g. RELIANCE, TCS")
    if len(symbols) > 500:
        raise ApiError("At most 500 symbols in one scan")
    try:
        job_id = start_job("signals_scan", partial(scan_work, url=url),
                           {"form": strategy_to_form(s), "symbols": symbols}, url=url)
    except Exception as err:
        log.warning("Scan job could not start: %s", err)
        raise ApiError("The scan could not start: the database is not reachable. Start PostgreSQL.", 503) from None
    return {"job_id": job_id, "symbols": len(symbols)}


# ---------------------------------------------------------------- Pine Script

@router.post("/pine")
def pine_script(body: FormBody) -> dict:
    """{ok, code, problems, checked, file_name}; ok false (with problem) when the rules are not complete."""
    try:
        s = form_to_strategy(body.form)
    except (ValueError, TypeError) as err:
        return {"ok": False, "problem": f"Fix the rules on the Build tab first: {err}"}
    code = pine.rules_to_pine(s)
    problems = pine.validate_pine(code)
    return {"ok": True, "code": code, "problems": problems,
            "checked": None if problems else ("Checked: //@version=6, strategy() with Indian costs, inputs for every "
                                              "setting, balanced brackets, no Python syntax."),
            "file_name": "".join(ch if ch.isalnum() else "_" for ch in s.symbol.lower()) + "_marketlens.pine"}


class TemplateBody(BaseModel):
    fast: int = Field(20, ge=2, le=400)
    slow: int = Field(50, ge=3, le=800)


@router.post("/pine/template")
def pine_template(body: TemplateBody) -> dict:
    """The moving-average crossover template (fast and slow in days)."""
    if body.slow <= body.fast:
        raise ApiError("The slow moving average must be longer than the fast one")
    return {"code": pine.ma_crossover_script(body.fast, body.slow), "file_name": f"ma_crossover_{body.fast}_{body.slow}.pine"}


# ---------------------------------------------------------------- webhook alerts

@router.get("/webhook")
def webhook(request: Request, name: str = Query("My strategy", max_length=80), side: str = Query("long")) -> dict:
    """Addresses, the secret as set / short / not set (never the secret), example messages and the last 50 events."""
    from marketlens.webhook import payload as wh
    urls = wh.webhook_urls()
    if wh.secret_ready():
        secret = {"state": "set", "text": "WEBHOOK_SECRET is set (it is never shown here)."}
    elif config.is_set(config.WEBHOOK_SECRET):
        secret = {"state": "short", "text": f"WEBHOOK_SECRET is set but short: use at least "
                                            f"{config.WEBHOOK_SECRET_MIN_LENGTH} characters."}
    else:
        secret = {"state": "not set", "text": "WEBHOOK_SECRET is not set: alerts will be rejected. Add a long random "
                                              "text to .env."}
    message = wh.tradingview_message(name[:40] or "My strategy", action="SELL" if side == "short" else "BUY")
    try:
        events = wh.recent_events(50, _url(request))
        table = events.assign(message=events["message"].map(lambda m: json.dumps(m, default=str)))
        events_answer = {"db": True, "rows": df_to_records(table), "text": None if len(table) else (
            "None received yet. Start the receiver in a terminal: python -m marketlens.webhook.server")}
    except Exception as err:
        log.info("Webhook events not readable: %s", err)
        events_answer = {"db": False, "rows": [], "text": "Could not read webhook events: the database is not reachable."}
    return {
        "tradingview_url": urls["tradingview"], "chartink_url": urls["chartink"],
        "tradingview_note": "TradingView. " + ("This is your server address." if config.is_set(config.SERVER_STATIC_IP)
                                               else "This computer for now; it becomes your server address once "
                                                    "SERVER_STATIC_IP is set. TradingView can only reach a public address."),
        "chartink_note": "Chartink: replace the placeholder after secret= with your WEBHOOK_SECRET.",
        "secret": secret, "tradingview_message": json.dumps(message, indent=2),
        "chartink_example": json.dumps(wh.CHARTINK_EXAMPLE, indent=2), "events": events_answer,
    }

