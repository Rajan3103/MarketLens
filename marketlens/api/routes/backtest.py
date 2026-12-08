"""Options Backtester (module 4), for the web app (the same as dashboards/options_backtester.py).

    GET  /api/backtest/options                     choices for the form, the starting form (9:20 straddle), key note
    GET  /api/backtest/stored?underlying=          how many option days are stored (first and last day)
    POST /api/backtest/template                    a ready template as a form (keeps underlying and dates)
    POST /api/backtest/quick                       the legs after choosing a strategy type (straddle, strangle, ...)
    POST /api/backtest/describe                    the form in words, or what to fix before running
    GET  /api/backtest/strategies/{id}             open a saved strategy: a backtester form, or Strategy-builder legs
    POST /api/backtest/run                         run it (background job); 409 when no option minutes are stored
    POST /api/backtest/strategies                  save the form in the Strategy Library (linked to the run)
    GET  /api/backtest/reports/{file}              the Excel report a run made

A "form" is the settings as plain values: times "09:20", dates "2026-01-05", weekdays [0..4], 0 = off for every
stop loss / target / trailing / lock / M2M box, lot_size 0 = today's lot, costs as CostFields sends them, and
quick_kind (straddle, strangle, premium or custom) with ce_offset, pe_offset, ce_premium, pe_premium.
The engine is marketlens/backtest/options_bt.py. Historical analysis for learning, not a live trading recommendation.
"""
import datetime as dt
import re
from dataclasses import asdict
from functools import partial

import pandas as pd
from fastapi import APIRouter, Query, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from marketlens import config
from marketlens.api.errors import ApiError
from marketlens.api.jobs import start_job
from marketlens.api.routes import downloader as files
from marketlens.api.schemas import df_to_records, to_json_value
from marketlens.backtest import options_bt as ob
from marketlens.logger import get_logger

log = get_logger(__name__)
router = APIRouter(prefix="/api/backtest", tags=["backtest"])
NOTE = "Historical analysis for learning, not a live trading recommendation."
UNDERLYINGS = ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX"]
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"]
TIME_FIELDS = ("entry_time", "exit_time", "range_start", "range_end")
M2M_FIELDS = ("m2m_sl", "m2m_target", "m2m_lock_at", "m2m_lock_to", "m2m_trail_x", "m2m_trail_y")
LEG_NUMBERS = ("sl", "target", "trail_x", "trail_y", "lock_at", "lock_to")
VALUE_LABEL = {"ATM": "N strikes from ATM", "PREMIUM": "Premium", "DELTA": "Delta"}
VALUE_UNIT = {"ATM": "strikes", "PREMIUM": "Rs", "DELTA": ""}
VALUE_DEFAULT = {"ATM": 0, "PREMIUM": 50, "DELTA": 0.2}
VALUE_STEP = {"ATM": 1, "PREMIUM": 5, "DELTA": 0.05}
QUICK_TEXT = {
    "straddle": "Short straddle: sells the ATM call and the ATM put at the entry time each day.",
    "strangle": ("Short strangle: sells the call N strikes above ATM and the put N strikes below ATM (both out of "
                 "the money), using ATM at the entry time each day. One strike = the strike gap (NIFTY 50 points, "
                 "BANKNIFTY 100)."),
    "premium": ("Premium based: at the entry time each day, sells the call and the put whose prices are nearest the "
                "premiums you type (prices known at that minute; only strikes traded in the last 5 minutes). If two "
                "strikes are equally near, the one further from ATM is used."),
    "custom": "Custom legs: any number of legs, buy or sell, with ATM ± N, premium or delta strikes.",
}
KEY_NOTE = ("Dhan key not set (DHAN_CLIENT_ID, DHAN_ACCESS_TOKEN): the backtester runs on option minutes stored in "
            "the database; the Historical Data Downloader stores clearly labelled DEMO data until you add the keys.")


# The database address the app was started with (tests pass the test database).
def _url(request: Request) -> str | None:
    return getattr(request.app.state, "url", None)


# ---------------------------------------------------------------- form <-> settings

# A plain leg for the form: 0 instead of "off".
def leg_form(leg: ob.LegSpec) -> dict:
    values = asdict(leg)
    return {**values, **{k: values[k] or 0 for k in LEG_NUMBERS}}


# CostSettings -> the values of the cost boxes (CostFields; the names in costs.COST_FIELDS).
def costs_form(costs) -> dict:
    return {"brokerage_per_order": costs.brokerage_per_order, "brokerage_cap": costs.brokerage_cap_pct is not None,
            "delivery_brokerage": costs.delivery_brokerage, "slippage_type": costs.slippage_type,
            "slippage_value": costs.slippage_value, "include_taxes": costs.include_taxes}


# Settings -> the form the page shows (quick type found from the legs, CE before PE for the quick types).
def settings_to_form(settings: ob.OptionsBacktestSettings) -> dict:
    params = settings.to_params()
    kind, quick = ob.quick_kind_of(settings.legs)
    usual_lot = ob.DEFAULT_LOT_SIZES.get(settings.underlying, 1)          # 0 in the form = "today's lot"
    legs = settings.legs if kind == "custom" else sorted(settings.legs, key=lambda x: x.option_type)
    form = {k: v for k, v in params.items() if k not in ("legs", "costs", "lot_size")}
    form.update({k: params[k] or 0 for k in M2M_FIELDS})
    form.update({"legs": [leg_form(leg) for leg in legs], "costs": costs_form(settings.costs),
                 "lot_size": 0 if settings.lot_size == usual_lot else settings.lot_size,
                 "quick_kind": kind, **quick, "name": settings.name})
    return form


# The form -> checked settings (raises ValueError with a friendly message).
def form_to_settings(form: dict) -> ob.OptionsBacktestSettings:
    from marketlens.costs import cost_settings_from_dict
    f = dict(form)
    kind = f.get("quick_kind", "custom")
    if kind not in ob.QUICK_KINDS:
        raise ValueError(f"Strategy type must be one of {', '.join(ob.QUICK_KINDS)}")
    legs = []
    for leg in f.get("legs") or []:
        values = dict(leg)
        if kind != "custom":                              # the strategy type sets side and strike
            values["side"] = "SELL"
            values["strike_rule"], values["value"] = ob.quick_strike(
                kind, values.get("option_type", "CE"), f.get("ce_offset", 2), f.get("pe_offset", 2),
                f.get("ce_premium", 100.0), f.get("pe_premium", 100.0))
        try:
            legs.append(ob.leg_from_values(values))
        except TypeError as err:
            raise ValueError(f"A leg has a setting this page does not know: {err}") from None
    try:
        times = {k: dt.time.fromisoformat(str(f[k])[:5]) for k in TIME_FIELDS if f.get(k)}
        days = {k: dt.date.fromisoformat(str(f[k])[:10]) for k in ("start", "end")}
    except (KeyError, ValueError):
        raise ValueError("Dates must look like 2026-01-05 and times like 09:20") from None
    m2m = {k: float(f[k]) if f.get(k) else None for k in M2M_FIELDS}
    try:
        capital, lot_size = float(f.get("capital", 500_000)), int(f.get("lot_size") or 0)
    except (TypeError, ValueError):
        raise ValueError("Capital and lot size must be numbers") from None
    if capital < 10_000:
        raise ValueError("Capital must be at least Rs 10,000")
    return ob.OptionsBacktestSettings(
        str(f.get("underlying", "NIFTY")), days["start"], days["end"], legs,
        expiry_type=str(f.get("expiry_type", "weekly")), expiry_which=str(f.get("expiry_which", "current")),
        weekdays=tuple(int(d) for d in f.get("weekdays", (0, 1, 2, 3, 4))),
        skip_expiry_day=bool(f.get("skip_expiry_day")), lot_size=lot_size or None, capital=capital,
        costs=cost_settings_from_dict(f.get("costs") or {}), entry_mode=str(f.get("entry_mode", "time")),
        range_source=str(f.get("range_source", "underlying")), breakout_side=str(f.get("breakout_side", "either")),
        move_sl_to_cost=bool(f.get("move_sl_to_cost")), name=str(f.get("name") or "")[:200], **times, **m2m)


# The form checked, or a 400 with what to fix.
def _settings(form: dict) -> ob.OptionsBacktestSettings:
    try:
        return form_to_settings(form)
    except ValueError as err:
        raise ApiError(f"Fix this before running: {err}") from None


# The stored option days of an underlying: (first, last, count) or None; raises when the database is down.
def stored_range(underlying: str, url: str | None) -> tuple | None:
    days = ob.StoredOptionData(underlying, url).trading_days(dt.date(2015, 1, 1), dt.date.today())
    return (days[0], days[-1], len(days)) if days else None


# ---------------------------------------------------------------- choices and helpers

@router.get("/options")
def options(request: Request) -> dict:
    """Everything the form needs, and the starting form: the 9:20 straddle over the stored days."""
    try:
        found, db = stored_range("NIFTY", _url(request)), True
    except Exception as err:
        log.info("Stored option days not readable: %s", err)
        found, db = None, False
    end = found[1] if found else dt.date.today() - dt.timedelta(days=1)
    start = found[0] if found else end - dt.timedelta(days=90)
    keys = bool(config.DHAN_CLIENT_ID and config.DHAN_ACCESS_TOKEN)
    return {
        "form": settings_to_form(ob.template_settings("920_straddle", "NIFTY", start, end)), "db": db,
        "underlyings": UNDERLYINGS, "days": DAYS,
        "templates": [{"id": k, "label": v["label"]} for k, v in ob.TEMPLATES.items()],
        "quick_kinds": [{"id": k, "label": v, "text": QUICK_TEXT[k]} for k, v in ob.QUICK_KINDS.items()],
        "strangle_offsets": ob.STRANGLE_OFFSETS,
        "strike_rules": [{"id": k, "label": v, "value_label": VALUE_LABEL[k], "unit": VALUE_UNIT[k],
                          "default": VALUE_DEFAULT[k], "step": VALUE_STEP[k]} for k, v in ob.STRIKE_RULES.items()],
        "units": [{"id": k, "label": v} for k, v in ob.UNITS.items()],
        "reentry": [{"id": k, "label": v} for k, v in ob.REENTRY.items()],
        "new_leg": leg_form(ob.LegSpec("SELL", "CE")),
        "key_note": None if keys else KEY_NOTE, "demo": bool(config.DEMO_MODE and not keys),
        "leg_help": ("SL, target, trailing and lock use the leg's unit (% of entry price, price points, or Rs on the "
                     "whole leg). 0 means off. Trailing: for every X in your favour, move the SL by Y."),
        "breakout_help": ("The range is recorded from the first to the second time; the strategy then enters when a "
                          "candle breaks it (the exit time still applies)."),
        "builder_help": "Exact strikes become ATM ± N rules, so each day picks the same distance from that day's ATM.",
        "note": NOTE,
    }


@router.get("/stored")
def stored(request: Request, underlying: str = Query("NIFTY")) -> dict:
    """{count, first, last, text}; db false when the database cannot be read."""
    underlying = underlying.strip().upper()
    if underlying not in UNDERLYINGS:
        raise ApiError(f"underlying must be one of {', '.join(UNDERLYINGS)}")
    try:
        found = stored_range(underlying, _url(request))
    except Exception as err:
        log.info("Stored option days not readable: %s", err)
        return {"db": False, "count": 0, "first": None, "last": None,
                "text": "Could not read the database: start PostgreSQL to backtest."}
    if not found:
        return {"db": True, "count": 0, "first": None, "last": None,
                "text": f"No {underlying} option minutes stored yet."}
    first, last, count = found
    return {"db": True, "count": count, "first": first.isoformat(), "last": last.isoformat(),
            "text": f"Stored {underlying} option days: {count} ({first:%d-%b-%Y} to {last:%d-%b-%Y})"}


class TemplateBody(BaseModel):
    template: str
    underlying: str = "NIFTY"
    start: str
    end: str


@router.post("/template")
def template(body: TemplateBody) -> dict:
    """A ready template as a form, keeping the chosen underlying and dates."""
    try:
        settings = ob.template_settings(body.template, body.underlying, dt.date.fromisoformat(body.start[:10]),
                                        dt.date.fromisoformat(body.end[:10]))
    except ValueError as err:
        raise ApiError(f"Could not load that template: {err}") from None
    return {"form": settings_to_form(settings), "text": f"Loaded '{ob.TEMPLATES[body.template]['label']}'"}


class QuickBody(BaseModel):
    kind: str
    legs: list[dict] = Field(default_factory=list)


@router.post("/quick")
def quick(body: QuickBody) -> dict:
    """The legs for a strategy type: straddle / strangle / premium keep exactly one SELL CE and one SELL PE leg
    (the leg's own SL settings stay; a missing one copies the other leg's); custom keeps the legs as they are."""
    if body.kind not in ob.QUICK_KINDS:
        raise ApiError(f"kind must be one of {', '.join(ob.QUICK_KINDS)}")
    if body.kind == "custom":
        return {"legs": body.legs}
    new = leg_form(ob.LegSpec("SELL", "CE"))
    sells = [leg for leg in body.legs if str(leg.get("side", "")).upper() == "SELL"]
    kept = []
    for option_type in ("CE", "PE"):
        found = next((leg for leg in sells if str(leg.get("option_type", "")).upper() == option_type), None)
        base = found or (sells[0] if sells else new)
        kept.append({**new, **base, "side": "SELL", "option_type": option_type})
    return {"legs": kept}


class FormBody(BaseModel):
    form: dict


@router.post("/describe")
def describe(body: FormBody) -> dict:
    """{ok, problem} and, when ok, the strategy in words: name, one line per leg, timing and the rules."""
    try:
        s = form_to_settings(body.form)
    except ValueError as err:
        return {"ok": False, "problem": f"Fix this before running: {err}"}
    off = "0 = off"
    days = ", ".join(DAYS[d] for d in s.weekdays)
    when = (f"Enters at {s.entry_time:%H:%M}" if s.entry_mode == "time" else
            f"Enters when {'the index' if s.range_source == 'underlying' else 'each leg'} breaks its "
            f"{s.range_start:%H:%M}-{s.range_end:%H:%M} {s.breakout_side if s.breakout_side != 'either' else 'high or low'}")
    m2m = [f"{label} Rs {v:,.0f}" for label, v in (("M2M stop loss", s.m2m_sl), ("M2M target", s.m2m_target),
                                                   ("lock at", s.m2m_lock_at), ("keep", s.m2m_lock_to),
                                                   ("trail every", s.m2m_trail_x), ("raise by", s.m2m_trail_y)) if v]
    lines = [f"{s.underlying}, {s.start:%d-%b-%Y} to {s.end:%d-%b-%Y}, {s.expiry_which} {s.expiry_type} expiry.",
             f"{when}, exits by {s.exit_time:%H:%M} IST, on {days}{' (not on expiry day)' if s.skip_expiry_day else ''}.",
             "Overall: " + (", ".join(m2m) if m2m else f"no M2M rules ({off})") + "."
             + (" After any leg's SL, the other legs' SL moves to cost." if s.move_sl_to_cost else ""),
             f"Lot size {s.lot_size} units · capital Rs {s.capital:,.0f} · P&L after costs."]
    legs = []
    for leg in s.legs:
        extra = []
        if leg.trail_x:
            extra.append(f"trail {leg.trail_x:g}/{leg.trail_y:g}")
        if leg.lock_at:
            extra.append(f"lock {leg.lock_at:g}->{leg.lock_to:g}")
        if leg.reentry != "none":
            extra.append(f"{ob.REENTRY[leg.reentry].split(' (')[0].lower()} up to {leg.max_reentries}x")
        legs.append(" · ".join([leg.describe(), *extra]))
    return {"ok": True, "problem": None, "name": s.name, "legs": legs, "lines": lines}


# ---------------------------------------------------------------- open a saved strategy

@router.get("/strategies/{strategy_id}")
def open_strategy(strategy_id: int, request: Request, start: str | None = Query(None),
                  end: str | None = Query(None)) -> dict:
    """kind "backtester": {form} to load at once. kind "builder" (Strategy builder): the legs as ATM ± N rules,
    for the 'Use these legs' card (the page keeps its own dates and times)."""
    from marketlens.library import get_strategy, source_of
    try:
        strategy = get_strategy(strategy_id, _url(request))
    except ValueError as err:
        raise ApiError(str(err), 404) from None
    except Exception as err:
        log.warning("Strategy %s not readable: %s", strategy_id, err)
        raise ApiError("Saved strategies are in the database, and it is not reachable. Start PostgreSQL.", 503) from None
    source = source_of(strategy["params"])
    if source == "options_backtester":
        try:
            settings = ob.settings_from_params(strategy["params"])
        except (ValueError, TypeError, KeyError) as err:
            raise ApiError(f"Could not open '{strategy['name']}': {err}") from None
        form = settings_to_form(settings)
        form["name"] = strategy["name"]
        return {"kind": "backtester", "strategy_id": strategy_id, "name": strategy["name"], "form": form,
                "text": f"Opened {strategy['name']} from the Strategy Library. Press Run to backtest it."}
    if source == "strategy_builder":
        params = strategy["params"]
        handoff = {"underlying": params.get("underlying", "NIFTY"), "spot": params.get("spot_at_save"),
                   "legs": [{"side": leg["action"], "option_type": leg["instrument_kind"], "lots": leg["lots"],
                             "strike": (leg["params"] or {}).get("strike")} for leg in strategy["legs"]]}
        try:
            legs = ob.legs_from_builder(handoff)
        except (ValueError, TypeError, KeyError) as err:
            raise ApiError(f"Could not use '{strategy['name']}': {err}") from None
        kind, quick_values = ob.quick_kind_of(legs)
        if kind != "custom":
            legs = sorted(legs, key=lambda x: x.option_type)
        return {"kind": "builder", "strategy_id": strategy_id, "name": strategy["name"],
                "underlying": handoff["underlying"], "spot": to_json_value(handoff["spot"]),
                "leg_count": len(strategy["legs"]), "legs": [leg_form(leg) for leg in legs], "quick_kind": kind,
                **quick_values,
                "text": (f"Received from the Strategy builder: {strategy['name']} ({handoff['underlying']}, "
                         f"{len(strategy['legs'])} legs, built at spot {float(handoff['spot'] or 0):,.0f}).")}
    raise ApiError(f"'{strategy['name']}' was not made by the Options Backtester or the Strategy builder, so it "
                   "cannot be opened here.")


# ---------------------------------------------------------------- run

class RunBody(BaseModel):
    form: dict
    strategy_id: int | None = None


# The background work: run every day, save the run, write the Excel report, and answer the results.
def run_work(job, params: dict, strategy_id: int | None, url: str | None = None):
    from marketlens.backtest.present import result_to_json
    from marketlens.backtest.report import export_excel, file_stem
    settings = ob.settings_from_params(params)
    job.progress(1, "Planning the days")
    result = ob.run_options_backtest(settings, save=True, strategy_id=strategy_id, url=url,
                                     progress=lambda done, total: job.progress(2 + 95 * done / max(total, 1),
                                                                                f"Day {done} of {total}"))
    job.progress(98, "Writing the Excel report")
    x = result.extras
    report = f"{re.sub(r'[^A-Za-z0-9_.-]+', '_', file_stem(result))[-120:].lstrip('_.-')}.xlsx"
    try:
        files.EXPORT_DIR.mkdir(parents=True, exist_ok=True)
        (files.EXPORT_DIR / report).write_bytes(export_excel(result))
    except Exception as err:
        log.warning("Excel report not written: %s", err)
        report = None
    reasons = pd.Series([t.exit_reason for t in result.trades]).value_counts() if result.trades else pd.Series()
    mtm = x["mtm"].copy()
    for col in ("entered_at", "max_profit_at", "max_loss_at"):            # times as "09:20" (JSON has no time)
        if col in mtm:
            mtm[col] = mtm[col].map(lambda t: f"{t:%H:%M}" if isinstance(t, dt.time) else t)
    out = result_to_json(result)
    out.update({
        "days_traded": x["days_traded"], "skipped_count": len(x["skipped"]),
        "exit_reasons": [{"reason": ob.EXIT_REASONS.get(r, r), "code": r, "count": int(n)} for r, n in reasons.items()],
        "mtm": df_to_records(mtm) if len(mtm) else [],
        "sim_days": [{"date": d.isoformat(), "label": f"{d:%a %d-%b-%Y}"} for d in mtm["date"]] if len(mtm) else [],
        "report_file": report, "settings": settings.to_params(), "form": settings_to_form(settings),
    })
    return out


@router.post("/run")
def run(body: RunBody, request: Request) -> dict:
    """Starts the backtest; 409 (with the reason) when no option minutes are stored for these dates."""
    settings = _settings(body.form)
    url = _url(request)
    try:
        count = ob.stored_day_count(settings.underlying, settings.start, settings.end, url)
    except Exception as err:
        log.warning("Stored days not readable: %s", err)
        raise ApiError("Could not read the database: the backtester runs on option minutes stored in PostgreSQL. "
                       "Start it and try again.", 503) from None
    if count == 0:
        raise ApiError(f"No {settings.underlying} option minutes are stored for {settings.start:%d-%b-%Y} to "
                       f"{settings.end:%d-%b-%Y}. Download them first (3. Historical Data Downloader, Expired "
                       "options), then run again.", 409)
    try:
        # the database address goes in with partial(), never into the saved job settings (it holds a password)
        job_id = start_job("options_backtest", partial(run_work, url=url),
                           {"params": settings.to_params(), "strategy_id": body.strategy_id}, url=url)
    except Exception as err:
        log.warning("Backtest job could not start: %s", err)
        raise ApiError("The backtest could not start: the database is not reachable. Start PostgreSQL.", 503) from None
    return {"job_id": job_id, "days": count}


# ---------------------------------------------------------------- save and files

class SaveBody(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    form: dict
    run_id: int | None = None


@router.post("/strategies")
def save(body: SaveBody, request: Request) -> dict:
    """Saves the settings in the Strategy Library (the same name is replaced) and links the run to it."""
    from marketlens.library import link_run
    settings = _settings(body.form)
    name = body.name.strip()
    try:
        sid = ob.save_backtest_strategy(name, settings, url=_url(request))
        if body.run_id:
            link_run(body.run_id, sid, url=_url(request))
    except ValueError as err:
        raise ApiError(str(err)) from None
    except Exception as err:
        log.warning("Strategy not saved: %s", err)
        raise ApiError("Could not save: the Strategy Library is in the database, and it is not reachable.", 503) from None
    return {"id": sid, "name": name, "text": f"Saved '{name}' (id {sid}). It will appear in 10. Strategy Library."}


@router.get("/reports/{file}")
def report(file: str):
    """The Excel report of a run (only file names from data/exports)."""
    if not files.SAFE_FILE.match(file) or not file.endswith(".xlsx"):
        raise ApiError("Not a report this page made", 400)
    path = files.EXPORT_DIR / file
    if not path.is_file():
        raise ApiError("That report is not there any more: run the backtest again.", 404)
    return FileResponse(path, media_type=files.FORMATS["xlsx"], filename=file)
