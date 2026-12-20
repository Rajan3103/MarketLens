"""Momentum Engine Backtest vs Nifty (module 8).

    GET  /api/momentum/options                   default settings and the choices for the form
    POST /api/momentum/data-check                which stored prices are missing for these settings
    POST /api/momentum/backtest                  run a backtest (background job; the result has a run_id, the
                                                 headline tiles vs Nifty 50, the yearly bar chart, repaired prices)
    POST /api/momentum/sync-prices               download missing prices with sync_prices() (background job)
    GET  /api/momentum/ranks?universe=nifty200   today's ranks and the change since a month ago (not advice)
    GET  /api/momentum/runs                      saved momentum runs, newest first
    GET  /api/momentum/runs/{run_id}/rebalances  buys, sells and holdings (with weights) on each rebalance
    POST /api/momentum/strategies                save the settings in the Strategy Library
    GET  /api/momentum/strategies/{id}           settings of a saved strategy (the library opens it here)

The engine is marketlens/momentum/portfolio_bt.py. Historical analysis for learning, not a live trading
recommendation.
"""
import datetime as dt
import json
from functools import partial

from fastapi import APIRouter, Query, Request
from pydantic import BaseModel, Field

from marketlens.api.errors import ApiError
from marketlens.api.jobs import start_job
from marketlens.api.results import result_json
from marketlens.api.schemas import df_to_records, fig_to_json, to_json_value
from marketlens.backtest.charts import BENCHMARK_COLOR, STRATEGY_COLOR
from marketlens.logger import get_logger
from marketlens.momentum import portfolio_bt as pb
from marketlens.momentum.ranking import METHODS, NoStoredPrices

log = get_logger(__name__)
router = APIRouter(prefix="/api/momentum", tags=["momentum"])
NOTE = "Historical analysis for learning, not a live trading recommendation."
RANKS_NOTE = ("Historical model output for learning, not advice: these ranks come from past prices only and "
              "say nothing certain about the future.")


class SettingsBody(BaseModel):
    """StockMomentumSettings as plain values (see GET /options for the defaults); missing ones keep defaults."""
    settings: dict = Field(default_factory=dict)


class BacktestBody(SettingsBody):
    allow_missing: bool = False          # run without the symbols whose prices are missing
    save: bool = True                    # save the run and its holdings (needed for Rebalance history)
    strategy_id: int | None = None       # the Strategy Library row this run tested


class StrategyBody(SettingsBody):
    name: str = Field(min_length=1, max_length=100)
    notes: str = ""


# The database for this app (tests pass their own).
def _url(request: Request) -> str | None:
    return getattr(request.app.state, "url", None)


# Settings from the request, checked; a bad one is a friendly 400.
def _settings(values: dict) -> pb.StockMomentumSettings:
    settings = pb.StockMomentumSettings.from_params(values)
    settings.check()
    return settings


# Default settings and every choice the form needs.
@router.get("/options")
def options() -> dict:
    sizes = {u: len(pb.universe_table(u)) for u in pb.UNIVERSES}
    return {"defaults": pb.StockMomentumSettings().to_params(),
            "universes": [{"id": "nifty50", "label": f"Nifty 50 ({sizes['nifty50']} stocks)"},
                          {"id": "nifty200", "label": f"Nifty 200 ({sizes['nifty200']} stocks)"}],
            "rebalance": list(pb.REBALANCE), "weightings": list(pb.WEIGHTINGS), "methods": list(METHODS),
            "safe_assets": ["LIQUIDBEES", "CASH"], "note": NOTE}


# Which prices are missing: [{symbol, problem, ...}] and a sentence for the page.
@router.post("/data-check")
def data_check(body: SettingsBody, request: Request) -> dict:
    settings = _settings(body.settings)
    problems = pb.price_problems(settings, _url(request))
    message = (f"All prices for {settings.universe} are stored." if not problems
               else str(pb.MissingPricesError(problems)))
    return {"ok": not problems, "problems": df_to_records(_frame(problems)), "message": message,
            "warning": pb.history_warning(settings, _url(request)), "needed_from": settings.history_start().isoformat()}


# A list of dicts as a table (empty list -> empty table).
def _frame(rows: list[dict]):
    import pandas as pd
    return pd.DataFrame(rows)


# The backtest job: run, save (run + holdings), and return everything the results component shows.
def backtest_work(job, settings: dict, allow_missing: bool, save: bool, strategy_id: int | None, url: str | None):
    s = pb.StockMomentumSettings.from_params(settings)
    result = pb.run_momentum_backtest(s, progress=job.progress, allow_missing=allow_missing, url=url)
    if save:
        job.progress(99.5, "Saving the run and its holdings")
        result.extras["run_id"] = pb.save_momentum_run(result, strategy_id, url=url)
    out = result_json(result)
    out["headline"] = headline(out["comparison"], result.benchmark_name)
    out["yearly_chart"] = fig_to_json(yearly_chart(out["yearly"]))
    out["data_fixes"] = df_to_records(_frame(result.extras.get("data_fixes") or []))
    return out


# The five tiles at the top of the results: (measure in the comparison table, tile label, unit, higher is better).
HEADLINE = [("CAGR %", "CAGR", "%", True), ("Max drawdown %", "Max drawdown", "%", False),
            ("Sharpe", "Sharpe", "ratio", True), ("Sortino", "Sortino", "ratio", True),
            ("Final value (Rs)", "Final value", "Rs", True)]


# Strategy, Nifty 50 (the main benchmark: NIFTYBEES with dividends when stored) and the difference for each tile.
# better: True when the strategy did better (for drawdown: a smaller fall), None when there is no benchmark.
def headline(comparison: list[dict], benchmark_name: str) -> list[dict]:
    rows = {r["Measure"]: r for r in comparison}
    out = []
    for measure, label, unit, higher in HEADLINE:
        row = rows.get(measure, {})
        mine, theirs = row.get("Strategy"), row.get(benchmark_name) if benchmark_name else None
        both = mine is not None and theirs is not None
        diff = round(mine - theirs, 2) if both else None
        better = None if not both else (mine > theirs if higher else abs(mine) < abs(theirs))
        out.append({"key": measure, "label": label, "unit": unit, "strategy": mine, "benchmark": theirs,
                    "difference": diff, "better": better})
    return out


# Calendar-year returns as grouped bars: the portfolio next to Nifty 50 for every year.
def yearly_chart(yearly: list[dict]):
    import plotly.graph_objects as go
    years = [str(r["Year"]) for r in yearly]
    fig = go.Figure()
    fig.add_trace(go.Bar(x=years, y=[r.get("Strategy %") for r in yearly], name="Portfolio",
                         marker_color=STRATEGY_COLOR, hovertemplate="%{x}: %{y:.2f}%<extra>Portfolio</extra>"))
    if yearly and "Nifty 50 %" in yearly[0]:
        fig.add_trace(go.Bar(x=years, y=[r.get("Nifty 50 %") for r in yearly], name="Nifty 50",
                             marker_color=BENCHMARK_COLOR, hovertemplate="%{x}: %{y:.2f}%<extra>Nifty 50</extra>"))
    fig.update_layout(barmode="group", height=340, margin=dict(l=50, r=20, t=40, b=40), hovermode="closest",
                      title="Return per calendar year (%)", yaxis_title="Return %", xaxis_title="Year",
                      legend=dict(orientation="h", y=-0.2), xaxis=dict(type="category"))
    fig.add_hline(y=0, line_color="gray")
    return fig


# Start a backtest in the background; follow it at GET /api/jobs/{job_id} (its result is the full report).
@router.post("/backtest")
def backtest(body: BacktestBody, request: Request) -> dict:
    settings = _settings(body.settings)
    url = _url(request)
    # the database address goes in with partial(), never into the saved job settings (it holds a password)
    job_id = start_job("momentum_backtest", partial(backtest_work, url=url),
                       {"settings": settings.to_params(), "allow_missing": body.allow_missing, "save": body.save,
                        "strategy_id": body.strategy_id}, url=url)
    return {"job_id": job_id}


# The download job: stocks, Nifty 50 and the Momentum 30 ETFs, from the first day the settings need.
def sync_work(job, settings: dict, url: str | None):
    return pb.sync_universe_prices(pb.StockMomentumSettings.from_params(settings), progress=job.progress, url=url)


# Download missing prices in the background (yfinance -> daily_prices).
@router.post("/sync-prices")
def sync_prices(body: SettingsBody, request: Request) -> dict:
    settings = _settings(body.settings)
    url = _url(request)
    return {"job_id": start_job("momentum_sync_prices", partial(sync_work, url=url),
                                {"settings": settings.to_params()}, url=url)}


# Today's ranking from the last stored close: the form's settings (JSON), a saved strategy's, or the defaults.
@router.get("/ranks")
def ranks(request: Request, universe: str = Query("nifty200"), top_n: int = Query(20, ge=1, le=50),
          strategy_id: int | None = Query(None), date: dt.date | None = Query(None),
          settings: str | None = Query(None, description="the form's settings as JSON text")) -> dict:
    url = _url(request)
    if settings:
        try:
            values = json.loads(settings)
        except ValueError:
            raise ApiError("settings must be JSON text") from None
        settings = _settings(values if isinstance(values, dict) else {})
    elif strategy_id is not None:
        try:
            settings = pb.load_momentum_strategy(strategy_id, url)
        except LookupError as err:
            raise ApiError(str(err), status=404) from None
    else:
        settings = _settings({"universe": universe, "top_n": top_n,
                              "hold_rank": max(top_n, pb.StockMomentumSettings().hold_rank)})
    try:
        table = pb.current_ranks(settings, date, url)
    except NoStoredPrices:                         # a new installation: say what to do, it is not an error
        return {"rows": [], "empty": "No daily prices of these stocks are stored yet. Press \"Download missing prices\" "
                                     "on the Backtest tab, or use the Data Downloader page.", "note": RANKS_NOTE}
    a = table.attrs
    before_as_of = _add_rank_change(table, settings, a.get("as_of"), url)
    return {"universe": settings.universe, "top_n": settings.top_n, "as_of": to_json_value(a.get("as_of")),
            "before_as_of": to_json_value(before_as_of),
            "market_ok": a.get("market_ok"), "index_close": to_json_value(a.get("index_close")),
            "index_average": to_json_value(a.get("index_average")), "hold": a.get("hold"),
            "index_filter": settings.filters.index_filter, "rows": df_to_records(table), "note": RANKS_NOTE}


# Add rank_before (the rank a month before as_of) and rank_change (positive = moved up) to the ranks table.
# Returns the day of that earlier ranking, or None when it could not be worked out (then both columns are empty).
def _add_rank_change(table, settings: pb.StockMomentumSettings, as_of, url: str | None):
    import pandas as pd
    table["rank_before"], table["rank_change"] = None, None
    if as_of is None or table.empty:
        return None
    try:
        before = pb.current_ranks(settings, (pd.Timestamp(as_of) - pd.DateOffset(months=1)).date(), url)
    except Exception as err:                       # not enough older prices: the page shows no change
        log.info("No rank a month earlier: %s", err)
        return None
    earlier = before.set_index("symbol")["rank"]
    table["rank_before"] = table["symbol"].map(earlier)
    now, then = pd.to_numeric(table["rank"], errors="coerce"), pd.to_numeric(table["rank_before"], errors="coerce")
    table["rank_change"] = (then - now).astype("Int64")       # 5 -> 2 is +3 (moved up three places)
    return before.attrs.get("as_of")


# Saved momentum runs, newest first (for the Rebalance history tab).
@router.get("/runs")
def runs(request: Request, limit: int = Query(30, ge=1, le=200)) -> dict:
    from sqlalchemy import select

    from marketlens.db import get_session
    from marketlens.models import BacktestRun
    with get_session(_url(request)) as session:
        rows = session.scalars(select(BacktestRun).where(BacktestRun.params["source"].astext == "momentum_engine")
                               .order_by(BacktestRun.id.desc()).limit(limit)).all()
        out = [{"run_id": r.id, "name": (r.metrics or {}).get("name"), "start": r.period_start.isoformat(),
                "end": r.period_end.isoformat(), "cagr_pct": to_json_value(r.cagr),
                "max_drawdown_pct": to_json_value(r.max_drawdown), "strategy_id": r.strategy_id,
                "saved": to_json_value(r.finished_at)} for r in rows]
    return {"runs": out}


# Buys and sells on each rebalance of a saved run.
@router.get("/runs/{run_id}/rebalances")
def rebalances(run_id: int, request: Request) -> dict:
    try:
        history = pb.rebalance_history(run_id, _url(request))
    except LookupError as err:
        raise ApiError(str(err), status=404) from None
    held = _holdings_by_day(run_id, _url(request))
    return {"run_id": run_id, "note": NOTE,
            "rebalances": [{**h, "date": h["date"].isoformat(), "positions": held.get(h["date"], [])} for h in history]}


# What a saved run held after each rebalance: {day: [{symbol, qty, price, value, weight_pct}]}, biggest first.
def _holdings_by_day(run_id: int, url: str | None) -> dict:
    from sqlalchemy import select

    from marketlens.db import get_session
    from marketlens.models import Instrument, PortfolioHolding
    with get_session(url) as session:
        rows = session.execute(
            select(PortfolioHolding.rebalance_date, Instrument.symbol, PortfolioHolding.qty, PortfolioHolding.price,
                   PortfolioHolding.value, PortfolioHolding.weight)
            .join(Instrument, Instrument.id == PortfolioHolding.instrument_id)
            .where(PortfolioHolding.run_id == run_id)).all()
    out = {}
    for day, symbol, qty, price, value, weight in rows:
        out.setdefault(day, []).append({"symbol": symbol, "qty": to_json_value(qty), "price": to_json_value(price),
                                        "value": to_json_value(value), "weight_pct": to_json_value(weight)})
    for positions in out.values():
        positions.sort(key=lambda p: -(p["weight_pct"] or 0))
    return out


# Save the settings as a "momentum" strategy (same name = update).
@router.post("/strategies")
def save_strategy(body: StrategyBody, request: Request) -> dict:
    settings = _settings(body.settings)
    strategy_id = pb.save_momentum_strategy(body.name, settings, body.notes, _url(request))
    return {"strategy_id": strategy_id, "name": body.name.strip(),
            "message": f"Saved '{body.name.strip()}' in the Strategy Library (id {strategy_id})."}


# A saved strategy's settings, so the page can open it (Strategy Library -> Open in backtester).
@router.get("/strategies/{strategy_id}")
def get_strategy(strategy_id: int, request: Request) -> dict:
    from marketlens.db import get_session
    from marketlens.models import Strategy
    try:
        settings = pb.load_momentum_strategy(strategy_id, _url(request))
    except LookupError as err:
        raise ApiError(str(err), status=404) from None
    with get_session(_url(request)) as session:
        row = session.get(Strategy, strategy_id)
        name, notes = row.name, row.description
    return {"strategy_id": strategy_id, "name": name, "notes": notes, "settings": settings.to_params()}
