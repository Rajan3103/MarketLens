"""Personal Analytics & Strategy Library (module 10): saved strategies, holdings, trade journal, performance.

    GET  /api/library/options                    trading-mode banner, sources, tag lists, the Dhan key note
    GET  /api/library/strategies                 every saved strategy with its last backtest and forward test
    GET  /api/library/strategies/{id}            settings, legs, and the 'Open in ...' links (or why not)
    POST /api/library/strategies/{id}/duplicate  copy it under a new name
    POST /api/library/strategies/{id}/rename     give it a new name
    POST /api/library/strategies/{id}/delete     delete it; the body must carry its exact name
    GET  /api/library/export?ids=1,2             the picked strategies as a MarketLens JSON file
    POST /api/library/import/preview             what is inside an exported file (nothing is saved)
    POST /api/library/import                     add the strategies of an exported file
    GET  /api/library/ready-made                 ready-made option strategies (straddles, strangles, spreads, ...)
    POST /api/library/ready-made                 add some (or all) of them to the library
    POST /api/library/holdings                   holdings and P&L; with Dhan keys a background job ({job_id})
    GET  /api/library/journal                    trades with notes, filters, totals and the three stats tables
    POST /api/library/journal                    save the notes, tags and rating of one trade
    POST /api/library/journal/screenshot?key=    save its screenshot (the image file itself is the request body)
    GET  /api/library/journal/screenshot?key=    that screenshot
    GET  /api/library/performance                combined realised P&L against Nifty 50
    GET  /api/library/reality                    backtest vs reality: forward-test and live days next to the backtest
    POST /api/library/risk                       risk of the holdings; with Dhan keys a background job ({job_id})
    GET  /api/library/calendar?sources=&day=     trade calendar: P&L per day and month; day= adds that day's trades

The work is done in marketlens/library.py (risk, backtest vs reality and the trade calendar:
marketlens/analytics.py). Everything is paper, forward-test, simulator and live trades you already
made. Historical analysis for learning, not a live trading recommendation.
"""
import datetime as dt
import json
from functools import partial
from pathlib import Path

import pandas as pd
import plotly.graph_objects as go
from fastapi import APIRouter, Query, Request
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from marketlens import analytics, config
from marketlens import library as lib
from marketlens.api.errors import ApiError
from marketlens.api.jobs import start_job
from marketlens.api.schemas import df_to_records, fig_to_json, to_json_value
from marketlens.backtest import charts
from marketlens.backtest.present import benchmark_list, drawdown_points, equity_points
from marketlens.broker.candles import IST
from marketlens.broker.dhan_client import has_keys
from marketlens.logger import get_logger
from marketlens.settings_info import trading_mode_message

log = get_logger(__name__)
router = APIRouter(prefix="/api/library", tags=["library"])

NOTE = "Historical analysis for learning, not a live trading recommendation."
SOURCE_NAMES = {"paper": "Paper", "forward": "Forward test", "simulator": "Simulator", "live": "Live"}
RESULTS = {"all": "All", "win": "Winners", "loss": "Losers", "open": "Still open"}
# The library's source filter: group id -> (label, which params["source"] values belong to it).
GROUPS = {"options": ("Options", ("options_backtester", "strategy_builder")),
          "signals": ("Signals", ("signals_builder", "forward_indicator")),
          "momentum": ("Momentum", ("momentum_engine",)), "etf": ("ETF", ("etf_momentum",))}
MAX_IMPORT_MB = 5
DB_DOWN = "This page reads the database, and it is not reachable. Start PostgreSQL and try again."


# The database for this app (tests pass their own).
def _url(request: Request) -> str | None:
    return getattr(request.app.state, "url", None)


# Run a library function: "No strategy ..." is a 404, another ValueError a 400, anything else 'database' 503.
def _db(work, *args, **kwargs):
    try:
        return work(*args, **kwargs)
    except ApiError:
        raise
    except ValueError as err:
        raise ApiError(str(err), 404 if str(err).startswith("No strategy with id") else 400) from None
    except Exception as err:
        log.warning("Library: %s failed: %s", getattr(work, "__name__", work), err)
        raise ApiError(DB_DOWN, 503) from None


# Comma-separated text -> the list of its non-empty parts.
def _parts(text: str | None, sep: str = ",") -> list[str]:
    return [p.strip() for p in (text or "").split(sep) if p.strip()]


# Trade sources from the address, checked.
def _sources(text: str | None) -> list[str]:
    picked = _parts(text)
    unknown = [p for p in picked if p not in SOURCE_NAMES]
    if unknown:
        raise ApiError(f"Unknown source {unknown[0]!r}: use {', '.join(SOURCE_NAMES)}")
    return picked


@router.get("/options")
def options() -> dict:
    """What the page needs before any data: the mode banner, the filter choices and the Dhan key note."""
    level, text = trading_mode_message()
    missing = [n for n in ("DHAN_CLIENT_ID", "DHAN_ACCESS_TOKEN") if not config.is_set(getattr(config, n))]
    return {"mode": {"level": level, "text": text, "live": config.TRADING_MODE == "live"},
            "key_note": f"{' and '.join(missing)}: no value in .env. Showing your PAPER positions until then. Add the key "
                        "to .env and restart the API." if missing else None,
            "groups": [{"id": g, "label": label} for g, (label, _) in GROUPS.items()],
            "sources": [{"id": s, "label": label} for s, label in SOURCE_NAMES.items()],
            "results": [{"id": r, "label": label} for r, label in RESULTS.items()],
            "tag_groups": lib.TAG_GROUPS, "screenshot_types": list(lib.SCREENSHOT_TYPES),
            "screenshot_mb": lib.MAX_SCREENSHOT_MB, "capital": float(config.PAPER_CAPITAL), "note": NOTE}


# ---------------------------------------------------------------- 1. strategy library

# The library filter a strategy belongs to ("other" when no page is known).
def group_of(source: str | None) -> str:
    return next((g for g, (_, sources) in GROUPS.items() if source in sources), "other")


@router.get("/strategies")
def strategies(request: Request) -> dict:
    table = _db(lib.list_library, _url(request))
    table["group"] = table["source"].map(group_of) if len(table) else None
    return {"rows": df_to_records(table)}


# The four 'Open in ...' links of a strategy: {id, label, href or None, why (when it cannot be opened there)}.
def links_for(strategy_id: int, source: str | None) -> list[dict]:
    can = lib.actions_for(source)
    pages = [("backtest", "Open in backtester", can["backtest"]),
             ("simulator", "Open in simulator", "option-simulator" if can["simulator"] else None),
             ("forward", "Start forward test", "forward-test" if can["forward"] else None),
             ("live", "Deploy live", "live-trading")]
    return [{"id": action, "label": label, "href": f"/{page}?strategy={strategy_id}" if page else None,
             "why": None if page else can["why"].get(action)} for action, label, page in pages]


# One setting as short text (a list or a group of settings becomes JSON).
def _setting_text(value) -> str:
    if value is None or value == "":
        return "–"
    if isinstance(value, bool):
        return "Yes" if value else "No"
    return json.dumps(value, ensure_ascii=False, default=str) if isinstance(value, (dict, list)) else str(value)


# The settings as {name, value} lines: a group (e.g. costs) becomes one line per value; legs have their own table.
def setting_rows(params: dict, has_legs: bool) -> list[dict]:
    rows = []
    for key, value in params.items():
        if key == "legs" and has_legs:
            continue
        inside = {f"{key}: {k}": v for k, v in value.items()} if isinstance(value, dict) and value else {key: value}
        rows += [{"name": name.replace("_", " "), "value": _setting_text(v)} for name, v in inside.items()]
    return rows


@router.get("/strategies/{strategy_id}")
def strategy(strategy_id: int, request: Request) -> dict:
    s = _db(lib.get_strategy, strategy_id, _url(request))
    source = lib.source_of(s["params"])
    legs = [{k: v for k, v in leg.items() if k != "params"} for leg in s["legs"]]
    return {"id": s["id"], "name": s["name"], "type": lib.KINDS.get(s["kind"], s["kind"]),
            "made_in": lib.SOURCES.get(source, source or "–"), "description": s["description"],
            "created": to_json_value(s["created_at"]), "updated": to_json_value(s["updated_at"]),
            "settings": setting_rows(s["params"], bool(legs)),
            "params_json": json.dumps(lib._plain(s["params"]), indent=2, ensure_ascii=False, default=str),
            "legs": legs, "links": links_for(strategy_id, source),
            "live_note": "Goes to module 11. Real orders only when TRADING_MODE=live.",
            "delete_note": "Its legs and forward-test days are deleted; backtests, orders and journal notes stay "
                           "(without the link)."}


class NameBody(BaseModel):
    name: str = Field(max_length=300)


@router.post("/strategies/{strategy_id}/duplicate")
def duplicate(strategy_id: int, body: NameBody, request: Request) -> dict:
    url = _url(request)
    new_id = _db(lib.duplicate_strategy, strategy_id, body.name, url)
    name = _db(lib.get_strategy, new_id, url)["name"]
    return {"id": new_id, "name": name, "text": f"Copied to '{name}' (id {new_id})."}


@router.post("/strategies/{strategy_id}/rename")
def rename(strategy_id: int, body: NameBody, request: Request) -> dict:
    name = _db(lib.rename_strategy, strategy_id, body.name, _url(request))
    return {"id": strategy_id, "name": name, "text": f"Renamed to '{name}'."}


@router.post("/strategies/{strategy_id}/delete")
def delete(strategy_id: int, body: NameBody, request: Request) -> dict:
    """Deletes only when the typed name is this strategy's name (the page asks for it in a dialog)."""
    url = _url(request)
    current = _db(lib.get_strategy, strategy_id, url)["name"]
    if body.name.strip() != current.strip():
        raise ApiError(f"Not deleted: type the exact name '{current}' to confirm.")
    return {"text": f"Deleted '{_db(lib.delete_strategy, strategy_id, url)}'."}


@router.get("/export")
def export(request: Request, ids: str = Query("", description="strategy ids, comma separated")) -> Response:
    try:
        picked = [int(i) for i in _parts(ids)]
    except ValueError:
        raise ApiError("ids must be numbers, e.g. 1,2") from None
    if not picked:
        raise ApiError("Pick at least one strategy to export.")
    text = _db(lib.export_strategies, picked, _url(request))
    name = f"marketlens_strategies_{dt.datetime.now(IST):%Y%m%d}.json"
    return Response(text, media_type="application/json",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


class ImportBody(BaseModel):
    text: str = Field(max_length=MAX_IMPORT_MB * 1024 * 1024)      # what is inside the .json file


@router.post("/import/preview")
def import_preview(body: ImportBody, request: Request) -> dict:
    """The strategies in the file; taken = the name is in use, so the import adds a number to it."""
    items = _db(lib.read_export, body.text)
    table = _db(lib.list_library, _url(request))
    taken = set(table["name"])
    return {"rows": [{"name": str(i["name"]).strip(), "type": lib.KINDS[i["kind"]],
                      "made_in": lib.SOURCES.get(lib.source_of(i.get("params")), "–"),
                      "legs": len(i.get("legs") or []), "taken": str(i["name"]).strip() in taken} for i in items]}


@router.post("/import")
def import_file(body: ImportBody, request: Request) -> dict:
    _db(lib.read_export, body.text)
    added = _db(lib.import_strategies, body.text, _url(request))
    return {"added": [{"id": i, "name": n} for i, n in added],
            "text": "Imported: " + ", ".join(f"'{n}'" for _, n in added)}


class ReadyMadeBody(BaseModel):
    keys: list[str] = Field(default_factory=list, max_length=50)    # empty = every one not in the library yet


@router.get("/ready-made")
def ready_made(request: Request) -> dict:
    """The ready-made option strategies; strategy_id is set when one is already in the library."""
    rows = _db(lib.ready_made_list, _url(request))
    return {"rows": rows, "underlying": lib.READY_UNDERLYING,
            "text": "Ready-made option strategies, saved as Options Backtester settings on "
                    f"{lib.READY_UNDERLYING} for the last year. Open one in the backtester to change it and run it."}


@router.post("/ready-made")
def add_ready_made(body: ReadyMadeBody, request: Request) -> dict:
    added = _db(lib.add_ready_made, body.keys, _url(request))
    names = ", ".join(f"'{n}'" for _, n in added)
    return {"added": [{"id": i, "name": n} for i, n in added],
            "text": f"Added {len(added)}: {names}" if added else "They are already in your library."}


# ---------------------------------------------------------------- 2. holdings & P&L

# Donut of the current value by sector.
def allocation_chart(shares: pd.DataFrame) -> go.Figure:
    fig = go.Figure(go.Pie(labels=shares["Sector"], values=shares["Value (Rs)"], hole=0.5, sort=False,
                           textinfo="percent", hovertemplate="%{label}: Rs %{value:,.0f} (%{percent})<extra></extra>"))
    fig.update_layout(height=340, margin=dict(l=10, r=10, t=10, b=10), legend=dict(orientation="h", y=-0.1))
    return fig


# Value and invested money per saved day.
def history_chart(history: pd.DataFrame) -> go.Figure:
    fig = go.Figure()
    fig.add_scatter(x=history["date"], y=history["value"], name="Current value", line=dict(color=charts.STRATEGY_COLOR))
    fig.add_scatter(x=history["date"], y=history["invested"], name="Invested",
                    line=dict(color=charts.BENCHMARK_COLOR, dash="dot"))
    fig.update_layout(height=320, margin=dict(l=60, r=10, t=30, b=40), yaxis_tickprefix="Rs ", xaxis_title="Date",
                      yaxis_title="Value (Rs)", legend=dict(orientation="h", y=1.12))
    return fig


# The holdings view of the account: Dhan holdings and positions with live quotes (live=True), else paper positions.
def read_view(live: bool, today: dt.date, url: str | None = None, progress=lambda percent, text: None) -> pd.DataFrame:
    if live:
        from marketlens.broker.dhan_data import DhanDataClient
        client = DhanDataClient()
        progress(10, "Reading your Dhan holdings and positions")
        rows = lib.dhan_rows(client.get_holdings(), client.get_positions())
        done = [0]

        # One quote per symbol, counted on the progress bar.
        def quote(symbols):
            done[0] += 1
            progress(min(90, 20 + 70 * done[0] / max(len(rows), 1)), f"Price {done[0]} of {len(rows)}")
            return client.get_quote(symbols)
        rows = lib.add_quotes(rows, quote)
    else:
        rows = lib.paper_rows(url)
    return lib.holdings_view(lib.stored_prev_close(rows, today, url))


# Read the account (Dhan when live=True, else paper positions), save today's snapshot, and answer the whole tab.
def holdings_answer(live: bool, url: str | None = None, progress=lambda percent, text: None) -> dict:
    mode, today, warnings = "live" if live else "paper", dt.datetime.now(IST).date(), []
    view = read_view(live, today, url, progress)
    totals = lib.holdings_totals(view)
    invested = totals["invested"]
    totals["total_pnl_pct"] = round(totals["total_pnl"] / invested * 100, 2) if invested else None
    if len(view):
        try:
            lib.save_snapshot(view, mode, today, url)
        except Exception as err:
            log.warning("Holdings snapshot not saved: %s", err)
            warnings.append("Could not save today's value for the history chart.")
    try:
        history = lib.snapshot_history(mode, url)
    except Exception as err:
        log.warning("Holdings history not read: %s", err)
        history = pd.DataFrame()
    shares = lib.allocation(view)
    return {"mode": mode, "as_of": dt.datetime.now(IST).isoformat(timespec="seconds"), "totals": totals,
            "source": "Your Dhan account (holdings + today's positions)." if live else
                      "Paper positions (virtual money). Latest price = the last price the paper broker saw.",
            "rows": df_to_records(view), "allocation": [
                {"sector": r["Sector"], "value": r["Value (Rs)"], "share_pct": r["Share %"]} for r in df_to_records(shares)],
            "allocation_chart": fig_to_json(allocation_chart(shares)) if len(shares) else None,
            "history_chart": fig_to_json(history_chart(history)) if len(history) > 1 else None,
            "history_days": len(history), "warnings": warnings}


# The Dhan version as a background job (one quote request per symbol takes a while).
def holdings_work(job, url: str | None = None) -> dict:
    return holdings_answer(True, url, job.progress)


@router.post("/holdings")
def holdings(request: Request) -> dict:
    """{job_id: null, result} for paper positions; {job_id} to follow when the Dhan keys are set."""
    url = _url(request)
    if has_keys():
        return {"job_id": start_job("library_holdings", partial(holdings_work, url=url), {}, url=url), "result": None}
    return {"job_id": None, "result": _db(holdings_answer, False, url)}


# ---------------------------------------------------------------- 3. trade journal

# Every trade with its journal note.
def _journal(url: str | None) -> pd.DataFrame:
    return lib.journal_table(lib.all_trades(url), lib.load_journal(url))


# One trade with its note as a dict, or a 404.
def _trade(key: str, url: str | None) -> dict:
    table = _db(_journal, url)
    match = table[table["key"] == key]
    if match.empty:
        raise ApiError("That trade is not there any more. Refresh the page.", 404)
    return match.iloc[0].to_dict()


# Net P&L per group as bars (blue = profit, red = loss).
def stats_chart(stats: pd.DataFrame) -> go.Figure:
    fig = go.Figure(go.Bar(x=stats.iloc[:, 0], y=stats["Net P&L"], hovertemplate="%{x}: Rs %{y:,.0f}<extra></extra>",
                           marker_color=[charts.PROFIT_COLOR if v > 0 else charts.LOSS_COLOR for v in stats["Net P&L"]]))
    fig.update_layout(height=300, margin=dict(l=60, r=10, t=10, b=40), yaxis_tickprefix="Rs ",
                      xaxis=dict(title=stats.columns[0], type="category", automargin=True), yaxis_title="Net P&L (Rs)")
    return fig


# A trade as the page gets it: names for the source, tags split into groups, and never the file path on disk.
def _trade_rows(table: pd.DataFrame) -> list[dict]:
    rows = df_to_records(table.drop(columns=["screenshot", "tags"]))
    for row, tags, shot in zip(rows, table["tags"], table["screenshot"]):
        row["source_label"] = SOURCE_NAMES.get(row["source"], row["source"])
        row["tags"], row["tag_groups"] = list(tags), lib.split_tags(tags)
        row["tags_text"] = ", ".join(tags)
        path = _shot_path(shot)
        row["screenshot"] = path.name if path else None
    return rows


@router.get("/journal")
def journal(request: Request, sources: str = "", strategies: str = Query("", description="names, one per line"),
            start: dt.date | None = None, end: dt.date | None = None, symbol: str = "",
            tags: str = Query("", description="tags, one per line"), result: str = "all") -> dict:
    """The filtered trades, four totals, and stats by tag, weekday and strategy for the same filter."""
    if result not in RESULTS:
        raise ApiError(f"result must be one of {', '.join(RESULTS)}")
    picked = _sources(sources)
    table = _db(_journal, _url(request))
    if table.empty:
        return {"total": 0, "rows": [], "strategies": [], "tags": [], "first_day": None, "last_day": None,
                "totals": None, "stats": {}, "note": NOTE}
    shown = lib.filter_trades(table, picked, _parts(strategies, "\n"), start, end, symbol, _parts(tags, "\n"), result)
    closed = shown[shown["status"] == "closed"]
    stats = {}
    for by in ("tag", "weekday", "strategy"):
        s = lib.stats_by(shown, by)
        stats[by] = {"columns": list(s.columns), "rows": df_to_records(s),
                     "chart": fig_to_json(stats_chart(s)) if len(s) else None}
    return {"total": len(table), "rows": _trade_rows(shown),
            "strategies": sorted(table["strategy"].dropna().unique()),
            "tags": sorted({t for row in table["tags"] for t in row}),
            "first_day": min(table["date"]).isoformat(), "last_day": max(table["date"]).isoformat(),
            "totals": {"trades": len(shown), "closed": len(closed),
                       "net_pnl": round(float(closed["net_pnl"].astype(float).sum()), 2),
                       "win_rate_pct": round(float((closed["net_pnl"].astype(float) > 0).mean() * 100), 1)
                       if len(closed) else None,
                       "costs": round(float(shown["costs"].astype(float).sum()), 2)},
            "stats": stats, "note": NOTE}


class NoteBody(BaseModel):
    key: str
    notes: str = Field("", max_length=20_000)
    setup: list[str] = Field(default_factory=list)
    mistake: list[str] = Field(default_factory=list)
    emotion: list[str] = Field(default_factory=list)
    rating: int = Field(0, ge=0, le=5)                  # 0 = no rating


@router.post("/journal")
def save_note(body: NoteBody, request: Request) -> dict:
    """Saves the note; tags outside the three groups and the screenshot are kept."""
    url = _url(request)
    trade = _trade(body.key, url)
    tags = lib.make_tags(body.setup, body.mistake, body.emotion) + lib.split_tags(trade["tags"])["other"]
    _db(lib.save_journal, trade, body.notes, tags, body.rating or None, None, url)
    return {"text": "Saved."}


# The first bytes of the image files we accept (so a renamed file of another kind is refused).
def _looks_like_image(content: bytes) -> bool:
    return (content.startswith((b"\x89PNG\r\n\x1a\n", b"\xff\xd8\xff", b"GIF87a", b"GIF89a"))
            or (content[:4] == b"RIFF" and content[8:12] == b"WEBP"))


# A saved screenshot's path, only when it is an existing file inside data/journal (else None).
def _shot_path(saved) -> Path | None:
    if not isinstance(saved, str) or not saved:
        return None
    path = Path(saved).resolve()
    inside = path.is_relative_to(Path(lib.JOURNAL_DIR).resolve())
    return path if inside and path.suffix.lower() in lib.SCREENSHOT_TYPES and path.is_file() else None


@router.post("/journal/screenshot")
async def save_shot(request: Request, key: str, name: str) -> dict:
    """The body is the image file itself (PNG, JPG, WEBP or GIF, at most 10 MB)."""
    from starlette.concurrency import run_in_threadpool
    limit, content = lib.MAX_SCREENSHOT_MB * 1024 * 1024, bytearray()
    async for part in request.stream():
        content += part
        if len(content) > limit:
            raise ApiError(f"The screenshot is bigger than {lib.MAX_SCREENSHOT_MB} MB", 413)
    if not _looks_like_image(bytes(content)):
        raise ApiError(f"The screenshot must be an image ({', '.join(lib.SCREENSHOT_TYPES)})")
    return await run_in_threadpool(_store_shot, key, name, bytes(content), _url(request))


# Write the file, then point the trade's note at it (notes, tags and rating stay as they are).
def _store_shot(key: str, name: str, content: bytes, url: str | None) -> dict:
    trade = _trade(key, url)
    try:
        path = lib.save_screenshot(key, name, content, lib.JOURNAL_DIR)
    except ValueError as err:
        raise ApiError(str(err)) from None
    notes = trade["notes"] if isinstance(trade["notes"], str) else ""
    rating = None if pd.isna(trade["rating"]) else int(trade["rating"])
    _db(lib.save_journal, trade, notes, trade["tags"], rating, path, url)
    return {"text": "Screenshot saved.", "screenshot": Path(path).name}


@router.get("/journal/screenshot")
def get_shot(request: Request, key: str) -> FileResponse:
    path = _shot_path(_trade(key, _url(request))["screenshot"])
    if path is None:
        raise ApiError("No screenshot is saved for this trade.", 404)
    return FileResponse(path, headers={"X-Content-Type-Options": "nosniff"})


# ---------------------------------------------------------------- 4. performance

@router.get("/performance")
def performance(request: Request, sources: str = "paper,forward,live",
                capital: float = Query(0, ge=0, le=1e10, description="Rs; 0 = PAPER_CAPITAL")) -> dict:
    """Closed trades of the picked sources, counted on the day they closed, next to Nifty 50 (NIFTYBEES)."""
    capital = capital or float(config.PAPER_CAPITAL)
    if capital < 10_000:
        raise ApiError("Capital must be at least Rs 10,000.")
    picked, url = _sources(sources), _url(request)
    trades = _db(lib.all_trades, url)
    chosen = trades[trades["source"].isin(picked)]
    closed = chosen[chosen["status"] == "closed"]
    bench = lib.nifty_closes(min(closed["date"]), max(closed["date"]), url) if len(closed) else None
    result = lib.performance(chosen, capital, bench)
    if result is None:
        return {"empty": True, "text": "No closed trades from these sources yet.", "capital": capital, "note": NOTE}
    m = result.metrics
    keys = ("total_pnl", "return_pct", "win_rate_pct", "trades", "best_day", "worst_day", "max_drawdown_rs",
            "max_drawdown_pct", "profit_factor", "avg_win", "avg_loss", "trading_days")
    return {"empty": False, "capital": capital, "start": result.start.isoformat(), "end": result.end.isoformat(),
            "metrics": {**{k: to_json_value(m.get(k)) for k in keys}, "costs": round(result.extras["costs"], 2)},
            "equity": equity_points(result), "drawdown": drawdown_points(result), "benchmarks": benchmark_list(result),
            "benchmark_note": None if result.benchmark is not None else
            "Nifty 50 line: no stored NIFTYBEES prices (sync the ETF universe to add it).",
            "month_heatmap": fig_to_json(charts.monthly_heatmap(result)),
            "day_heatmap": fig_to_json(charts.daily_heatmap(result)),
            "by_source": [{"source": SOURCE_NAMES.get(r["source"], r["source"]), "trades": r["Trades"],
                           "net_pnl": round(float(r["Net P&L"]), 2)} for r in df_to_records(result.extras["by_source"])],
            "text": "Realised = closed trades only, after brokerage, taxes and slippage, counted on the day they closed.",
            "note": NOTE}


# ---------------------------------------------------------------- 5. backtest vs reality

@router.get("/reality")
def reality(request: Request) -> dict:
    """Each strategy's forward-test and live days next to its last backtest, with a verdict per row."""
    answer = _db(analytics.backtest_vs_reality, _url(request))
    return {**answer, "note": NOTE,
            "text": "Days are compared, not single trades: P&L per day after costs. Winning days, profit factor and "
                    "average win / average loss do not depend on the lot size, so they decide the verdict."}


# ---------------------------------------------------------------- 6. risk

class RiskBody(BaseModel):
    max_stock_pct: float = Field(analytics.DEFAULT_LIMITS["max_stock_pct"], gt=0, le=100)
    max_sector_pct: float = Field(analytics.DEFAULT_LIMITS["max_sector_pct"], gt=0, le=100)


# The Risk tab for the account (Dhan when live=True, else paper positions).
def risk_answer(live: bool, limits: dict, url: str | None = None, progress=lambda percent, text: None) -> dict:
    view = read_view(live, dt.datetime.now(IST).date(), url, progress)
    progress(92, "Measuring risk from the stored daily prices")
    report = analytics.risk_report(view, limits, url=url)
    return {**report, "mode": "live" if live else "paper",
            "source": "Your Dhan account (holdings + today's positions)." if live else
                      "Paper positions (virtual money).",
            "as_of": dt.datetime.now(IST).isoformat(timespec="seconds"), "note": NOTE,
            "text": "Beta, volatility and value at risk use about one year of the daily closes stored in the database "
                    "(today's weights over past days). Value at risk 95 %: on 19 days out of 20 the portfolio lost "
                    "less than this in the past year."}


# The Dhan version as a background job (one quote request per symbol takes a while).
def risk_work(job, limits: dict, url: str | None = None) -> dict:
    return risk_answer(True, limits, url, job.progress)


@router.post("/risk")
def risk(body: RiskBody, request: Request) -> dict:
    """{job_id: null, result} for paper positions; {job_id} to follow when the Dhan keys are set."""
    url, limits = _url(request), body.model_dump()
    if has_keys():
        return {"job_id": start_job("library_risk", partial(risk_work, limits=limits, url=url), {}, url=url),
                "result": None}
    return {"job_id": None, "result": _db(risk_answer, False, limits, url)}


# ---------------------------------------------------------------- 7. trade calendar

@router.get("/calendar")
def calendar(request: Request, sources: str = "paper,forward,live",
             day: dt.date | None = Query(None, description="also list this day's trades")) -> dict:
    """Closed trades of the picked sources as a calendar (counted on the day they closed); with day=, that day's
    trades as the journal shows them."""
    picked = _sources(sources)
    table = _db(_journal, _url(request))
    chosen = table[table["source"].isin(picked)] if len(table) else table
    answer = analytics.trade_calendar(chosen)
    day_trades = None
    if day is not None:
        on_day = chosen[(chosen["status"] == "closed") & (chosen["date"] == day)] if len(chosen) else chosen
        day_trades = _trade_rows(on_day) if len(on_day) else []
    return {**answer, "day": day.isoformat() if day else None, "day_trades": day_trades, "note": NOTE,
            "text": "Each day = the net P&L (after costs) of the trades that closed that day. Stronger colour = a bigger "
                    "profit or loss compared with your biggest day."}
