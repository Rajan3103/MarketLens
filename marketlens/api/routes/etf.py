"""ETF Momentum Portfolio (module 9): hold the top K NSE ETFs by momentum, rebalanced monthly or weekly.

    GET  /api/etf/options              the ETF list (tax group, first price day), repaired prices, defaults, DEMO
    POST /api/etf/validate             what is wrong with the settings (shown above the tabs), or ok
    POST /api/etf/backtest             run a backtest (background job): tiles vs Nifty 50, comparison, yearly
                                       returns, holdings, rebalances, tax, sold lots, Excel report, saved run id
    GET  /api/etf/reports/{file}       the Excel report of a backtest
    POST /api/etf/claim                check a claimed return (job): before costs, after costs, after tax, Nifty 50
    POST /api/etf/sweep                top K 1-5 x six lookback sets = 30 backtests (job, "n of 30")
    POST /api/etf/signal               what the rules hold at the last stored close (historical model output)
    POST /api/etf/strategies           save the settings to the Strategy Library (and link the backtest run)
    GET  /api/etf/strategies/{id}      a saved ETF strategy's settings (?strategy=<id> on the page)

The engine is marketlens/momentum/etf_bt.py (not changed here). Without stored prices every route uses made-up
DEMO prices, clearly labelled. Historical analysis for learning, not a live trading recommendation.
"""
import copy
import datetime as dt
import re
import threading
import time
from functools import partial

import pandas as pd
from fastapi import APIRouter, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field

from marketlens.api.errors import ApiError
from marketlens.api.jobs import start_job
from marketlens.api.routes import downloader as files
from marketlens.api.schemas import df_to_records, fig_to_json, to_json_value
from marketlens.backtest.charts import BENCHMARK_COLOR, STRATEGY_COLOR
from marketlens.fmt import indian
from marketlens.logger import get_logger
from marketlens.momentum import etf_bt as eb
from marketlens.momentum.ranking import METHODS

log = get_logger(__name__)
router = APIRouter(prefix="/api/etf", tags=["etf"])

NOTE = "Historical analysis for learning, not a live trading recommendation."
FUTURE_NOTE = "Past results depend on the period and the settings chosen. They are not a promise of future returns."
SIGNAL_NOTE = "Historical model output, not advice: this is what the rules say from past prices, not advice to buy."
METHOD_LABELS = {"return": "Plain return", "vol_adjusted": "Return / volatility", "sharpe": "Sharpe-style"}
TAX_GROUPS = {"equity": "Equity", "other": "Gold / silver / international", "debt": "Liquid (slab rate)"}
CLAIM_GREY = "#9a9a9a"
CACHE_SECONDS = 600
TEXTS = {
    "later_listing": "ETFs that listed later (e.g. SILVERBEES in 2022) are ranked only once they have enough history "
                     "for every lookback. LIQUIDBEES is never ranked: it is where empty slots wait.",
    "repairs": "Yahoo stored a few days of some ETFs at 1/10 or 1/100 of the real price around unit splits. Each such "
               "day is scaled back using only the price the day before.",
    "liquid": "LIQUIDBEES pays its interest as daily extra units, which Yahoo's prices only partly show (they stay "
              "flat at Rs 1,000 since Dec-2025). 5% is close to its long-run return after fees.",
    "tax_rules": "Today's rules are used for the whole period: long-term = held more than 12 months; losses are set "
                 "off (short-term against any gain, long-term only against long-term) and carried forward; tax due "
                 "for the financial year so far is paid at every rebalance (a later loss in the same year gives some "
                 "back). Surcharge and the 8-year limit on carried losses are not modelled.",
    "claim_intro": "Someone says a strategy like this made a big return. Type the claim and its period: the page runs "
                   "the settings above over that period without costs, with costs and with tax, next to Nifty 50.",
    "claim_caption": "A claim is often before costs and tax, over a hand-picked period, with settings chosen after "
                     "seeing the results. A big gap between the claim and 'before costs' usually means a different "
                     "period, ETF list or rule. " + FUTURE_NOTE,
    "sweep_intro": "The same settings with top K = 1 to 5 and six lookback sets. If small changes give very different "
                   "results, the backtest is fragile: do not trust the single best cell.",
    "signal_update": "Update prices first (Data Downloader page or python scripts/sync_prices.py --universe etfs).",
    "benchmark": "Nifty 50 = NIFTYBEES with dividends, bought once, no costs.",
}

_cache: dict = {}                    # database url -> (time loaded, EtfData, problem text)
_cache_lock = threading.Lock()


# The database for this app (tests pass their own).
def _url(request: Request) -> str | None:
    return getattr(request.app.state, "url", None)


# Stored ETF prices (repaired), or made-up DEMO prices when nothing is stored; kept for 10 minutes.
def get_data(url: str | None) -> tuple[eb.EtfData, str]:
    with _cache_lock:
        hit = _cache.get(url)
        if hit and time.monotonic() - hit[0] < CACHE_SECONDS:
            return hit[1], hit[2]
    try:
        data, problem = eb.load_etf_data(url=url), ""
    except Exception as err:                       # empty database or no connection: the page still works
        log.info("ETF prices not loaded, using DEMO prices: %s", err)
        data, problem = eb.demo_etf_data(), str(err)
    with _cache_lock:
        _cache[url] = (time.monotonic(), data, problem)
    return data, problem


# A day moved inside the stored prices.
def _inside(day: dt.date, data: eb.EtfData) -> dt.date:
    return min(max(day, data.closes.index[0].date()), data.last_day)


# The starting settings: every stored ETF, from 2018 (or the first stored day) to the last stored day.
def default_settings(data: eb.EtfData) -> eb.EtfBacktestSettings:
    return eb.EtfBacktestSettings(symbols=list(data.closes.columns), start=_inside(dt.date(2018, 1, 1), data),
                                  end=data.last_day)


# Settings from the page (missing values keep the defaults; dates moved inside the stored prices), checked.
# A problem is a ValueError with a sentence for the page.
def settings_from(values: dict, data: eb.EtfData) -> eb.EtfBacktestSettings:
    params = default_settings(data).to_params()
    for key, value in (values or {}).items():
        if key in ("costs", "tax") and isinstance(value, dict):
            params[key] = {**params[key], **value}
        elif key in params:
            params[key] = value
    try:
        s = eb.EtfBacktestSettings.from_params(params)
    except (TypeError, ValueError) as err:
        raise ValueError(f"A setting is not valid: {err}") from None
    s.start = _inside(s.start, data)
    s.end = _inside(s.end, data) if s.end else data.last_day
    s.lookbacks = [int(n) for n in s.lookbacks]
    if len(s.weights) != len(s.lookbacks):
        raise ValueError("Give one weight for each lookback")
    s.check()
    return s


# Settings for a route: a problem is a friendly 400.
def _settings(values: dict, data: eb.EtfData) -> eb.EtfBacktestSettings:
    try:
        return settings_from(values, data)
    except ValueError as err:
        raise ApiError(str(err)) from None


# The warning when no ETF could be bought for a while after the start, or None.
def late_start_note(start: dt.date, first_etf_day: dt.date | None) -> str | None:
    if first_etf_day is None:
        return "No ETF passed the rules in this period, so the money stayed in LIQUIDBEES / cash."
    if (first_etf_day - start).days > 31:
        return (f"The first ETF was bought only on {first_etf_day:%d-%b-%Y}: before that no ETF had enough price "
                "history for the longest lookback (or none passed the filters), so the money waited in LIQUIDBEES / "
                "cash.")
    return None


# Rupees with commas, as the explanation text needs them.
def _rs(value) -> str:
    return "-" if value is None or pd.isna(value) else f"Rs {indian(value)}"


# ---------------------------------------------------------------- the form

@router.get("/options")
def options(request: Request) -> dict:
    """The ETF table, repaired prices, the defaults and every choice the form needs."""
    data, problem = get_data(_url(request))
    universe = eb.etf_universe()
    first_days = data.first_days()
    etfs = universe[universe["symbol"].isin(data.closes.columns)].copy()
    etfs["tax_group"] = etfs["category"].map(eb.tax_class).map(TAX_GROUPS)
    etfs["prices_from"] = etfs["symbol"].map(first_days)
    demo = None
    if data.is_demo:
        demo = ("DEMO DATA: no stored ETF prices were found, so made-up prices are used. Download real ones with "
                "python scripts/sync_prices.py --universe etfs (or the Data Downloader page)."
                + (f" ({problem})" if problem else ""))
    return {"defaults": default_settings(data).to_params(), "etfs": df_to_records(etfs),
            "liquid": eb.LIQUID, "benchmark": eb.BENCHMARK, "is_demo": data.is_demo, "demo_text": demo,
            "first_day": data.closes.index[0].date().isoformat(), "last_day": data.last_day.isoformat(),
            "fixes": df_to_records(pd.DataFrame(data.fixes)), "texts": TEXTS,
            "lookbacks": [{"days": d, "label": text} for d, text in eb.LOOKBACK_CHOICES.items()],
            "methods": [{"value": m, "label": METHOD_LABELS.get(m, m)} for m in METHODS],
            "rebalance": list(eb.REBALANCE), "claim_defaults": {
                "claimed_pct": 670.0, "start": _inside(dt.date(2016, 11, 1), data).isoformat(),
                "end": data.last_day.isoformat()},
            "future_note": FUTURE_NOTE, "note": NOTE}


class SettingsBody(BaseModel):
    """EtfBacktestSettings as plain values (GET /options "defaults"); missing ones keep the defaults."""
    settings: dict = Field(default_factory=dict)


@router.post("/validate")
def validate(body: SettingsBody, request: Request) -> dict:
    """{ok: true} or {ok: false, problems: [sentence]} (the page shows them above the tabs)."""
    data, _ = get_data(_url(request))
    try:
        settings_from(body.settings, data)
    except ValueError as err:
        return {"ok": False, "problems": [str(err)]}
    return {"ok": True, "problems": []}


# ---------------------------------------------------------------- backtest (job)

# The tiles: final value, CAGR (with the difference to Nifty 50), max drawdown (with Nifty 50's), Sharpe, value if
# all sold at the end, then costs, slippage, tax paid and tax still due.
def summary(result, comparison: pd.DataFrame) -> dict:
    m, x = result.metrics, result.extras
    table = comparison.set_index("Measure")
    bench = table.columns[1] if len(table.columns) > 1 else None
    cagr_vs = round(m["cagr_pct"] - table.loc["CAGR %", bench], 2) if bench and m.get("cagr_pct") is not None else None
    return {"final_value": to_json_value(x["final_value"]), "total_return_pct": to_json_value(m["total_return_pct"]),
            "cagr_pct": to_json_value(m["cagr_pct"]), "cagr_vs_benchmark": to_json_value(cagr_vs),
            "max_drawdown_pct": to_json_value(m["max_drawdown_pct"]),
            "benchmark_max_drawdown_pct": to_json_value(table.loc["Max drawdown %", bench]) if bench else None,
            "sharpe": to_json_value(m["sharpe"]), "liquidation_value": to_json_value(x["liquidation"]["value"]),
            "charges": to_json_value(x["charges"]), "slippage": to_json_value(x["slippage"]),
            "tax_paid": to_json_value(x["tax_paid"]), "exit_tax": to_json_value(x["liquidation"].get("exit_tax")),
            "orders": to_json_value(x["orders"])}


# Calendar-year returns as grouped bars: the strategy next to Nifty 50.
def yearly_chart(years: pd.DataFrame):
    import plotly.graph_objects as go
    fig = go.Figure()
    fig.add_bar(x=years["Year"].astype(str), y=years["Strategy %"], name="Strategy", marker_color=STRATEGY_COLOR)
    if len(years.columns) > 2:
        fig.add_bar(x=years["Year"].astype(str), y=years.iloc[:, 2], name="Nifty 50", marker_color=BENCHMARK_COLOR)
    fig.update_layout(barmode="group", height=330, margin=dict(l=50, r=20, t=40, b=40), title="Yearly returns",
                      yaxis_ticksuffix="%", xaxis_title="Year", yaxis_title="Return (%)", xaxis=dict(type="category"),
                      legend=dict(orientation="h", y=-0.25))
    return fig


# Write the Excel report into data/exports; returns its file name (None when it could not be written).
def _write_report(result) -> str | None:
    from marketlens.backtest.report import export_excel, file_stem
    name = f"{re.sub(r'[^A-Za-z0-9_.-]+', '_', file_stem(result))[-120:].lstrip('_.-')}.xlsx"
    try:
        files.EXPORT_DIR.mkdir(parents=True, exist_ok=True)
        (files.EXPORT_DIR / name).write_bytes(export_excel(result))
    except Exception as err:
        log.warning("ETF Excel report not written: %s", err)
        return None
    return name


# The backtest job: run, save the run (for the Strategy Library), write the Excel report, answer everything.
def backtest_work(job, settings: dict, url: str | None = None) -> dict:
    from marketlens.backtest import store
    from marketlens.backtest.present import result_to_json
    data, _ = get_data(url)
    s = settings_from(settings, data)
    job.progress(5, "Ranking the ETFs at every rebalance")
    result = eb.run_etf_backtest(data, s)
    job.progress(85, "Saving the run")
    try:
        run_id = store.save_run(None, {}, result, url=url)
    except Exception as err:
        log.info("ETF backtest run not saved: %s", err)
        run_id = None
    job.progress(92, "Writing the Excel report")
    report = _write_report(result)
    x = result.extras
    comparison = eb.comparison_table(result)
    years = eb.yearly_table(result)
    lots = result.trades_frame().drop(columns=["leg_no"], errors="ignore") if result.trades else pd.DataFrame()
    out = result_to_json(result)
    out.update({
        "summary": summary(result, comparison), "comparison": df_to_records(comparison),
        "yearly": df_to_records(years), "yearly_chart": fig_to_json(yearly_chart(years)),
        "holdings": df_to_records(x["holdings"]),
        "rebalances": df_to_records(x["rebalances"]) if len(x["rebalances"]) else [],
        "tax_by_year": df_to_records(x["tax_by_year"]) if len(x["tax_by_year"]) else [],
        "lots": df_to_records(lots.head(5000)), "lots_total": len(lots),
        # column order of every table (the job store keeps JSON objects, which do not keep the key order)
        "columns": {"comparison": list(comparison.columns), "yearly": list(years.columns),
                    "holdings": list(x["holdings"].columns), "rebalances": list(x["rebalances"].columns),
                    "tax_by_year": list(x["tax_by_year"].columns), "lots": list(lots.columns)},
        "late_note": late_start_note(result.start, x["first_etf_day"]),
        "period_text": f"{result.start:%d-%b-%Y} to {result.end:%d-%b-%Y} · {x['orders']} orders · everything is after "
                       "brokerage, taxes, slippage and capital gains tax already paid",
        "benchmark_text": TEXTS["benchmark"], "future_note": FUTURE_NOTE, "report_file": report, "run_id": run_id,
        "settings": s.to_params(),
    })
    return out


@router.post("/backtest")
def backtest(body: SettingsBody, request: Request) -> dict:
    """Starts the backtest; follow it at GET /api/jobs/{job_id}."""
    url = _url(request)
    s = _settings(body.settings, get_data(url)[0])
    return {"job_id": start_job("etf_backtest", partial(backtest_work, url=url), {"settings": s.to_params()}, url=url)}


@router.get("/reports/{file}")
def report(file: str):
    """The Excel report of a backtest (only file names from data/exports)."""
    if not files.SAFE_FILE.match(file) or not file.endswith(".xlsx"):
        raise ApiError("Not a report this page made", 400)
    path = files.EXPORT_DIR / file
    if not path.is_file():
        raise ApiError("That report is not there any more: run the backtest again.", 404)
    return FileResponse(path, media_type=files.FORMATS["xlsx"], filename=file)


# ---------------------------------------------------------------- check a claim (job)

class ClaimBody(SettingsBody):
    claimed_pct: float = Field(670.0, ge=-100, le=100_000)
    start: dt.date
    end: dt.date


# Short names for the chart's bars (the table keeps the long ones), so it fits a phone.
CLAIM_SHORT = {"My backtest: before costs and tax": "Before costs", "My backtest: after costs": "After costs",
               "My backtest: after costs and tax": "After costs + tax",
               "My backtest: after costs and tax, if everything is sold at the end": "+ all sold at end",
               eb.BENCHMARK_NAME: "Nifty 50"}


# Horizontal bars of total return: the claim in grey, Nifty 50 in orange, my backtests in blue.
def claim_chart(table: pd.DataFrame):
    import plotly.graph_objects as go
    table = table.assign(Line=table["Line"].map(lambda line: CLAIM_SHORT.get(line, line)))
    colors = [BENCHMARK_COLOR if "Nifty" in line else CLAIM_GREY if line == "Claim" else STRATEGY_COLOR
              for line in table["Line"]]
    fig = go.Figure(go.Bar(x=table["Total return %"], y=table["Line"], orientation="h", marker_color=colors,
                           text=table["Total return %"].map(lambda v: f"{v:,.1f}%"), textposition="auto"))
    fig.update_layout(height=340, margin=dict(l=10, r=10, t=30, b=10), xaxis_ticksuffix="%",
                      xaxis_title="Total return (%)", yaxis=dict(autorange="reversed", automargin=True),
                      title="Total return over the period")
    return fig


# What costs, tax and selling at the end took, as sentences.
def claim_lines(steps: dict) -> list[str]:
    lines = [f"Costs (brokerage, taxes, DP, slippage) took {steps['costs_points']:.1f} percentage points of total "
             f"return ({_rs(steps['charges_rs'])} charges + {_rs(steps['slippage_rs'])} slippage).",
             f"Capital gains tax paid at rebalances took {steps['tax_points']:.1f} points ({_rs(steps['tax_rs'])})."]
    if steps["exit_points"] >= 0:
        lines.append(f"Selling everything at the end (exit costs and the tax still due) takes "
                     f"{steps['exit_points']:.1f} points more.")
    else:
        lines.append(f"Selling everything at the end adds {-steps['exit_points']:.1f} points: the open positions are "
                     "at a loss, which gives back part of the tax paid earlier this financial year.")
    return lines


def claim_work(job, settings: dict, claimed_pct: float, start: str, end: str, url: str | None = None) -> dict:
    data, _ = get_data(url)
    s = settings_from(settings, data)
    job.progress(5, "Running three backtests (before costs, after costs, after tax)")
    first, last = _inside(dt.date.fromisoformat(start), data), _inside(dt.date.fromisoformat(end), data)
    if last <= first:
        raise ValueError("The claim's end date must be after its start date (inside the stored prices).")
    out = eb.check_claim(data, s, claimed_pct, first, last)
    table, steps = out["table"], out["steps"]
    real_start, real_end = steps["period"]
    return {"table": df_to_records(table), "chart": fig_to_json(claim_chart(table)), "lines": claim_lines(steps),
            "period_text": f"My backtest ran {real_start:%d-%b-%Y} to {real_end:%d-%b-%Y} (the first day money could "
                           "be invested to the last stored day).",
            "late_note": late_start_note(real_start, steps["first_etf_day"]), "caption": TEXTS["claim_caption"],
            "claimed_pct": claimed_pct, "is_demo": data.is_demo, "note": NOTE}


@router.post("/claim")
def claim(body: ClaimBody, request: Request) -> dict:
    """Starts the three claim backtests; follow it at GET /api/jobs/{job_id}."""
    url = _url(request)
    s = _settings(body.settings, get_data(url)[0])
    if body.end <= body.start:
        raise ApiError("The claim's end date must be after its start date.")
    return {"job_id": start_job("etf_claim", partial(claim_work, url=url),
                                {"settings": s.to_params(), "claimed_pct": body.claimed_pct,
                                 "start": body.start.isoformat(), "end": body.end.isoformat()}, url=url)}


# ---------------------------------------------------------------- parameter sweep (job)

# CAGR % for every lookback set (rows) and top K (columns).
def sweep_chart(sweep: pd.DataFrame):
    import plotly.graph_objects as go
    grid = sweep.pivot(index="Lookbacks", columns="Top K", values="CAGR %")
    fig = go.Figure(go.Heatmap(z=grid.values, x=[f"K={k}" for k in grid.columns], y=list(grid.index),
                               text=grid.map(lambda v: f"{v:.1f}%").values, texttemplate="%{text}",
                               colorbar=dict(title="CAGR %"),
                               hovertemplate="%{y}, %{x}: CAGR %{z:.2f}%<extra></extra>"))
    fig.update_layout(height=380, margin=dict(l=10, r=10, t=40, b=10), title="CAGR % after costs and tax",
                      xaxis_title="Top K (ETFs held)", yaxis=dict(title="Lookbacks", automargin=True))
    return fig


def sweep_work(job, settings: dict, url: str | None = None) -> dict:
    data, _ = get_data(url)
    s = settings_from(settings, data)
    job.progress(1, "0 of 30")
    sweep = eb.parameter_sweep(data, s, progress=lambda done, total: job.progress(
        min(99.0, done / total * 100), f"{done} of {total}"))
    cagr = sweep["CAGR %"]
    best = int(cagr.idxmax()) if cagr.notna().any() else None
    return {"rows": df_to_records(sweep), "chart": fig_to_json(sweep_chart(sweep)), "best": best,
            "best_text": None if best is None else (
                f"Best cell: {sweep.loc[best, 'Lookbacks']}, top K = {int(sweep.loc[best, 'Top K'])} "
                f"(CAGR {sweep.loc[best, 'CAGR %']:.1f}%), highlighted in the table."),
            "summary": f"CAGR ranges from {cagr.min():.1f}% to {cagr.max():.1f}% (a spread of "
                       f"{cagr.max() - cagr.min():.1f} points); the middle (median) result is {cagr.median():.1f}%.",
            "runs": len(sweep), "is_demo": data.is_demo, "note": NOTE}


@router.post("/sweep")
def sweep(body: SettingsBody, request: Request) -> dict:
    """Starts the 30 backtests; the job message counts them ("12 of 30")."""
    url = _url(request)
    s = _settings(body.settings, get_data(url)[0])
    return {"job_id": start_job("etf_sweep", partial(sweep_work, url=url), {"settings": s.to_params()}, url=url)}


# ---------------------------------------------------------------- current signal

# The last trading day of the month before the last stored day (when a monthly strategy last ranked).
def last_month_end(data: eb.EtfData) -> dt.date | None:
    days = data.closes.index
    last = days[-1]
    before = days[days < pd.Timestamp(last.year, last.month, 1)]
    return before[-1].date() if len(before) else None


@router.post("/signal")
def signal(body: SettingsBody, request: Request) -> dict:
    """What the rules hold now (ranked at the last stored close): hold list with weight %, and every ETF's score."""
    data, _ = get_data(_url(request))
    s = _settings(body.settings, data)
    table, target = eb.current_signal(data, s)
    table = copy.copy(table)
    table.attrs = {}
    hold = [{"symbol": sym, "weight_pct": round(w * 100, 1)} for sym, w in target.items()] or \
        [{"symbol": "Cash", "weight_pct": 100.0}]
    month_end = last_month_end(data)
    return {"as_of": data.last_day.isoformat(), "last_month_end": month_end.isoformat() if month_end else None,
            "rebalance": s.rebalance, "hold": hold, "rows": df_to_records(table), "is_demo": data.is_demo,
            "text": f"Ranked at the close of {data.last_day:%d-%b-%Y} (the last stored day). At the next "
                    f"{s.rebalance} rebalance the strategy would hold:",
            "update_text": TEXTS["signal_update"], "note": SIGNAL_NOTE}


# ---------------------------------------------------------------- Strategy Library

class SaveBody(SettingsBody):
    name: str = Field(min_length=1, max_length=100)
    notes: str = ""
    run_id: int | None = None            # the backtest of exactly these settings (shown as its last run)


@router.post("/strategies")
def save_strategy(body: SaveBody, request: Request) -> dict:
    from marketlens.library import link_run
    url = _url(request)
    s = _settings(body.settings, get_data(url)[0])
    name = body.name.strip()
    try:
        sid = eb.save_etf_strategy(name, s, body.notes, url=url)
        if body.run_id:
            link_run(body.run_id, sid, url=url)
    except ValueError as err:
        raise ApiError(str(err)) from None
    except Exception as err:
        log.warning("ETF strategy not saved: %s", err)
        raise ApiError("Could not save: the Strategy Library is in the database, and it is not reachable.", 503) from None
    return {"id": sid, "name": name, "text": f"Saved '{name}' (strategy id {sid}). It appears in 10. Strategy Library."}


@router.get("/strategies/{strategy_id}")
def get_strategy(strategy_id: int, request: Request) -> dict:
    """A saved ETF strategy's settings, dates moved inside the stored prices."""
    from marketlens.db import get_session
    from marketlens.models import Strategy
    url = _url(request)
    data, _ = get_data(url)
    try:
        s = eb.load_etf_strategy(strategy_id, url)
        with get_session(url) as session:
            row = session.get(Strategy, strategy_id)
            name, notes = row.name, row.description
    except ValueError as err:
        raise ApiError(str(err), status=404) from None
    except Exception as err:
        log.warning("ETF strategy not read: %s", err)
        raise ApiError("Could not open it: the Strategy Library is in the database, and it is not reachable.", 503) from None
    s.start = _inside(s.start, data)
    s.end = _inside(s.end, data) if s.end else data.last_day
    return {"id": strategy_id, "name": name, "notes": notes, "settings": s.to_params(),
            "text": f"Opened '{name}' from the Strategy Library. Press Run to backtest it."}
