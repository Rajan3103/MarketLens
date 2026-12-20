"""Historical Data Downloader (page 3), for the web app.

    GET  /api/downloader/status                       DEMO or real, keys set, choices (underlyings, intervals, ...)
  Latest option chain
    GET  /api/downloader/chain?underlying=&expiry=&width=&refresh=   expiries, 4 cards, the preview rows
    GET  /api/downloader/chain/download?underlying=&expiry=&format=csv|xlsx   the whole chain as a file
    POST /api/downloader/chain/snapshot               save a snapshot to the database
  Expired options (1-minute bars for ATM-10..ATM+10)
    GET  /api/downloader/expired/info?...             how many bars the choice means, and the stored days
    POST /api/downloader/expired                      download and store (background job; resumes when run again)
    GET  /api/downloader/expired/day?underlying=&day=&interval=      one stored day: cards, chart, first 500 rows
    GET  /api/downloader/expired/day/download?...&format=            that day as a file
    POST /api/downloader/expired/export               the whole range as a file (background job -> exports/<file>)
  Stocks, ETFs and indices (free daily prices, yfinance)
    POST /api/downloader/prices                       download and store (background job)
    GET  /api/downloader/prices?symbols=&universe=&start=&end=       closes chart (first 10) and the last 200 rows
    GET  /api/downloader/prices/download?...&format=  the closes as a file
  Intraday candles (Dhan)
    GET  /api/downloader/dhan/futures?index=          the index futures contracts
    GET  /api/downloader/dhan/stocks?q=               NSE stocks matching a symbol or name
    GET  /api/downloader/dhan/security?kind=&name=    the Security ID details of one instrument
    POST /api/downloader/dhan/candles                 download candles, save a CSV (and the database) (job)
  Files and what is stored
    GET  /api/downloader/exports/{file}               a file a job prepared (only from data/exports)
    GET  /api/downloader/stored                       every data set and instrument: first, last, rows; total size

The work is done by marketlens/ingest/. Slow work runs as a background job: follow it at
GET /api/jobs/{job_id}. Without Dhan keys the option and intraday data is DEMO data and says so; with
DEMO_MODE=false and no keys those routes answer 503 "Dhan key not set". Daily prices never need a key.
"""
import datetime as dt
import re
from functools import partial
from pathlib import Path

import pandas as pd
from fastapi import APIRouter, Query, Request
from fastapi.responses import FileResponse, Response
from pydantic import BaseModel, Field

from marketlens import config
from marketlens.api.errors import ApiError
from marketlens.api.jobs import start_job
from marketlens.api.routes import options as oc
from marketlens.api.schemas import df_to_records
from marketlens.export import to_csv_bytes, to_excel_bytes
from marketlens.fmt import indian
from marketlens.logger import get_logger

log = get_logger(__name__)
router = APIRouter(prefix="/api/downloader", tags=["downloader"])
ROOT = Path(__file__).resolve().parents[3]
EXPORT_DIR = ROOT / "data" / "exports"
SAFE_FILE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.\-^]*\.(csv|xlsx)$")
INTERVALS = [1, 5, 15, 25, 60]
PREVIEW_ROWS = 500
PRICE_ROWS = 200
CHART_SYMBOLS = 10
CHART_CANDLES = 20_000          # the most candles drawn on the page (the file always has all of them)
FORMATS = {"csv": "text/csv", "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
CHAIN_COLUMNS = [("ce_oi", "CE OI"), ("ce_oi_change", "CE OI chg"), ("ce_iv", "CE IV"), ("ce_delta", "CE delta"),
                 ("ce_ltp", "CE LTP"), ("strike", "Strike"), ("pe_ltp", "PE LTP"), ("pe_delta", "PE delta"),
                 ("pe_iv", "PE IV"), ("pe_oi_change", "PE OI chg"), ("pe_oi", "PE OI")]
EXPIRED_INFO = ("This data feeds 4. Options Backtester and 5. Option Simulator: they replay these stored minute "
                "bars instead of calling Dhan again. The database always keeps 1-minute bars; the interval is only "
                "for the preview and the export.")
KEY_NOTE = ("Dhan key not set (DHAN_CLIENT_ID, DHAN_ACCESS_TOKEN): the option chain, expired options and intraday "
            "candles are clearly labelled DEMO data until you add them to .env. Daily prices (yfinance) need no key.")


# ---------------------------------------------------------------- small helpers

# The database address the app was started with (tests pass the test database).
def _url(request: Request) -> str | None:
    return getattr(request.app.state, "url", None)


# A file made from a table: CSV or Excel (Excel refuses tables that are too big, with a message).
def file_answer(df: pd.DataFrame, name: str, kind: str, index: bool = False) -> Response:
    kind = kind.strip().lower()
    if kind not in FORMATS:
        raise ApiError("format must be csv or xlsx")
    plain = df.copy()
    plain.attrs = {}
    try:
        body = to_csv_bytes(plain, index=index) if kind == "csv" else to_excel_bytes(plain, index=index)
    except ValueError as err:                            # too many rows for Excel
        raise ApiError(f"{err} Use CSV instead.") from None
    return Response(body, media_type=FORMATS[kind],
                    headers={"Content-Disposition": f'attachment; filename="{name}.{kind}"'})


# A table as a file in data/exports (for a job's result); returns the file name.
def save_export(df: pd.DataFrame, name: str, kind: str = "csv") -> str:
    EXPORT_DIR.mkdir(parents=True, exist_ok=True)
    file = f"{re.sub(r'[^A-Za-z0-9_.-]+', '_', name)}.{kind}"
    path = EXPORT_DIR / file
    plain = df.copy()
    plain.attrs = {}
    path.write_bytes(to_csv_bytes(plain) if kind == "csv" else to_excel_bytes(plain))
    return file


# A date from text, or a 400.
def _date(text: str, what: str) -> dt.date:
    return oc._date(text, what)


# The DEMO / real client, or None with DEMO_MODE=false and no keys.
def _client_or_none():
    try:
        return oc._client()
    except ApiError:
        return None


# ---------------------------------------------------------------- status

@router.get("/status")
def status() -> dict:
    """{demo, dhan (false = key not set and DEMO_MODE off), key_note, choices for every tab}."""
    from marketlens.broker.dhan_instruments import INDICES
    from marketlens.ingest.historical import TIMEFRAMES
    from marketlens.ingest.prices import UNIVERSES, load_universe
    client = _client_or_none()
    universes = []
    for name in UNIVERSES:
        try:
            universes.append({"name": name, "count": len(load_universe(name))})
        except Exception as err:                         # a missing universe file: say so, do not fail
            universes.append({"name": name, "count": 0, "error": str(err)})
    return {
        "dhan": client is not None, "demo": bool(client is None or client.is_demo),
        "key_note": KEY_NOTE if client is None or client.is_demo else None,
        "demo_text": oc.DEMO_TEXT if client is not None and client.is_demo else None,
        "underlyings": [{"name": n, "label": f"{n} - {INDICES[n].name}"} for n in INDICES],
        "intervals": INTERVALS, "timeframes": list(TIMEFRAMES), "default_timeframe": list(TIMEFRAMES)[1],
        "universes": universes, "download_dir": config.DOWNLOAD_DIR, "expired_info": EXPIRED_INFO,
        "weekly_help": "Since 20-Nov-2024 only NIFTY and SENSEX have weekly options.",
        "intraday_note": "Intraday: last 5 years only, fetched in 90-day pieces. Daily: from listing.",
        "folder_help": ("A folder on this computer, e.g. C:/Users/you/Documents/MarketLens. Relative folders are "
                        "inside the MarketLens folder."),
    }


# ---------------------------------------------------------------- tab 1: latest option chain

# The chain the page previews, with the expiries to choose from.
@router.get("/chain")
def chain(underlying: str = Query("NIFTY"), expiry: str | None = Query(None),
          width: int = Query(10, ge=5, le=20), refresh: bool = Query(False)) -> dict:
    """Cards: spot, ATM strike, PCR (put OI / call OI), days to expiry. Rows: the 11 columns, ATM flagged."""
    underlying = oc._underlying(underlying)
    client = oc._client()
    days = oc._expiries(client, underlying)
    if not days:
        raise ApiError(f"No expiries found for {underlying}", 404)
    day = _date(expiry, "expiry") if expiry else days[0]
    if day not in days:
        raise ApiError(f"{day:%d-%b-%Y} is not an expiry of {underlying}")
    found = oc._chain(client, underlying, day, fresh=refresh)
    ch = found["chain"]
    table = ch.table
    pcr = float(table["pe_oi"].sum() / max(table["ce_oi"].sum(), 1))
    atm_pos = int((table["strike"] - ch.spot).abs().argmin())
    near = table.iloc[max(0, atm_pos - width): atm_pos + width + 1]
    rows = [{key: oc._num(r[key], 3 if key.endswith("delta") else 2) for key, _ in CHAIN_COLUMNS}
            | {"is_atm": float(r["strike"]) == float(ch.atm_strike)} for r in near.to_dict("records")]
    return {"underlying": underlying, "expiry": day.isoformat(), "expiry_label": oc.expiry_label(day),
            "expiries": [{"date": d.isoformat(), "label": oc.expiry_label(d)} for d in days],
            "spot": round(float(ch.spot), 2), "atm": float(ch.atm_strike), "pcr": round(pcr, 2),
            "days_left": (day - dt.date.today()).days, "demo": client.is_demo, "source": ch.source,
            "as_of": found["as_of"].isoformat(timespec="seconds"),
            "columns": [{"key": k, "label": label} for k, label in CHAIN_COLUMNS], "rows": rows,
            "file_name": f"{'DEMO_' if client.is_demo else ''}{underlying}_chain_{day}"}


# The whole chain as CSV or Excel (with underlying, expiry, spot and source on every row).
@router.get("/chain/download")
def chain_download(underlying: str = Query("NIFTY"), expiry: str = Query(...), format: str = Query("csv")) -> Response:
    underlying = oc._underlying(underlying)
    client = oc._client()
    day = _date(expiry, "expiry")
    ch = oc._chain(client, underlying, day)["chain"]
    full = ch.table.assign(underlying=underlying, expiry=day, spot=ch.spot, source=ch.source)
    return file_answer(full, f"{'DEMO_' if client.is_demo else ''}{underlying}_chain_{day}", format)


class Snapshot(BaseModel):
    underlying: str = "NIFTY"
    expiry: str | None = None


# "Save snapshot to database".
@router.post("/chain/snapshot")
def chain_snapshot(body: Snapshot, request: Request) -> dict:
    from marketlens.ingest.options import snapshot_option_chain
    underlying = oc._underlying(body.underlying)
    client = oc._client()
    try:
        result = snapshot_option_chain(underlying, _date(body.expiry, "expiry") if body.expiry else None,
                                       client=client, url=_url(request))
    except ApiError:
        raise
    except Exception as err:
        log.warning("Snapshot not saved: %s", err)
        raise ApiError("Could not save the snapshot: the database is not reachable. Start PostgreSQL and try "
                       "again.", 503) from None
    return {**result, "expiry": result["expiry"].isoformat(), "ts": result["ts"].isoformat(),
            "text": f"Saved {result['rows']} quotes at {result['ts']:%H:%M} ({result['source']})."}


# ---------------------------------------------------------------- tab 2: expired options

class Expired(BaseModel):
    underlying: str = "NIFTY"
    start: str
    end: str
    expiry_flag: str = Field("weekly", description="weekly or monthly")
    width: int = Field(10, ge=0, le=10, description="strikes around ATM: ATM-width .. ATM+width")
    option_types: list[str] = Field(default_factory=lambda: ["CE", "PE"])


# The checked choices of the Expired options tab: (underlying, start, end, flag, width, types).
def _expired_choice(underlying, start, end, flag, width, types):
    underlying = oc._underlying(underlying)
    start, end = _date(start, "From date"), _date(end, "To date")
    if flag not in ("weekly", "monthly"):
        raise ApiError("expiry_flag must be weekly or monthly")
    types = [t.strip().upper() for t in types if t.strip()]
    if not types or any(t not in ("CE", "PE") for t in types):
        raise ApiError("Pick CE, PE or both")
    if end < start:
        raise ApiError("'To date' is before 'From date'.")
    return underlying, start, end, flag, width, types


# How much the choice means, and which days are stored already (the preview's Day picker).
@router.get("/expired/info")
def expired_info(request: Request, underlying: str = Query("NIFTY"), start: str = Query(...), end: str = Query(...),
                 expiry_flag: str = Query("weekly"), width: int = Query(10, ge=0, le=10),
                 option_types: str = Query("CE,PE")) -> dict:
    """{series, weekdays, bars, text, days: [stored days], db: false when the database is not reachable}."""
    from marketlens.ingest.options import stored_days
    underlying, start, end, flag, width, types = _expired_choice(underlying, start, end, expiry_flag, width,
                                                                 option_types.split(","))
    series = (2 * width + 1) * len(types)
    weekdays = len(pd.bdate_range(start, end))
    text = (f"{series} series (ATM-{width} .. ATM+{width} × {', '.join(types)}) × {weekdays} weekdays ≈ "
            f"{indian(series * weekdays * 375)} minute bars. Days already stored are skipped; you can stop and start "
            "again safely.")
    try:
        days, db = stored_days(underlying, start, end, url=_url(request)), True
    except Exception as err:
        log.info("Stored days not available: %s", err)
        days, db = [], False
    return {"series": series, "weekdays": weekdays, "bars": series * weekdays * 375, "text": text, "db": db,
            "days": [{"date": d.isoformat(), "label": oc.expiry_label(d)} for d in days]}


# The background work behind "Download and store".
def expired_work(job, underlying, start, end, expiry_flag, width, option_types, url=None, client=None):
    from marketlens.broker.dhan_client import DhanError
    from marketlens.ingest.options import download_expired_options, strike_labels

    def progress(done, total, text=""):
        job.progress(100 * done / max(total, 1), f"{done} of {total} · {text}")
    job.progress(1, "Planning: days already stored are skipped")
    try:
        s = download_expired_options(underlying, dt.date.fromisoformat(start), dt.date.fromisoformat(end),
                                     expiry_flag, strike_labels(width), tuple(option_types),
                                     client=client or oc._client(), progress=progress, url=url)
    except DhanError as err:
        raise ValueError(str(err)) from None
    return {**s, "text": f"{s['source']}: {indian(s['rows'])} minute bars saved in {s['pieces']} pieces; "
                         f"{s['skipped_days']} series-days were already stored."}


@router.post("/expired")
def expired_start(body: Expired, request: Request) -> dict:
    """Starts the download; run it again with the same choice to resume (stored days are skipped)."""
    underlying, start, end, flag, width, types = _expired_choice(body.underlying, body.start, body.end,
                                                                 body.expiry_flag, body.width, body.option_types)
    oc._client()                                          # "Dhan key not set" before starting anything
    return {"job_id": _start("downloader_expired", expired_work, {
        "underlying": underlying, "start": start.isoformat(), "end": end.isoformat(), "expiry_flag": flag,
        "width": width, "option_types": types}, _url(request))}


# Start a job (the database address goes in with partial(), never into the saved settings: it holds a password).
def _start(kind: str, work, params: dict, url: str | None) -> str:
    try:
        return start_job(kind, partial(work, url=url), params, url=url)
    except Exception as err:
        log.warning("Job %s could not start: %s", kind, err)
        raise ApiError("Downloads are saved in the database, and it is not reachable. Start PostgreSQL (and run "
                       "python scripts/init_db.py once) and try again.", 503) from None


# One stored day at an interval (the raw table, resampled).
def _day_table(underlying: str, day: dt.date, interval: int, url: str | None) -> tuple[pd.DataFrame, dt.date | None]:
    from marketlens.ingest.options import load_option_day, resample_option_bars
    if interval not in INTERVALS:
        raise ApiError(f"interval must be one of {', '.join(map(str, INTERVALS))} minutes")
    raw = load_option_day(underlying, day, url=url)
    expiry = raw.attrs.get("expiry")
    df = resample_option_bars(raw, interval)
    df.attrs = {}
    return df, expiry


# The preview of one stored day: cards, the opening-ATM chart and the first 500 rows.
@router.get("/expired/day")
def expired_day(request: Request, underlying: str = Query("NIFTY"), day: str = Query(...),
                interval: int = Query(1)) -> dict:
    underlying = oc._underlying(underlying)
    the_day = _date(day, "day")
    df, expiry = _day_table(underlying, the_day, interval, _url(request))
    demo = bool(df["is_demo"].any()) if not df.empty else False
    chart = None
    if not df.empty and df["spot"].notna().any():
        first_spot = df["spot"].dropna().iloc[0]
        atm = float(df["strike"].iloc[(df["strike"] - first_spot).abs().argmin()])
        lines = []
        for opt in sorted(set(df["option_type"])):
            leg = df[(df["strike"] == atm) & (df["option_type"] == opt)]
            lines.append({"name": f"{indian(atm)} {opt}", "x": [t.isoformat() for t in leg["ts"]],
                          "y": [round(float(v), 2) for v in leg["close"]]})
        spot = df.drop_duplicates("ts")
        chart = {"atm": atm, "title": f"Opening ATM strike {indian(atm)}" + (" · DEMO" if demo else ""), "lines": lines,
                 "spot": {"x": [t.isoformat() for t in spot["ts"]], "y": [oc._num(v) for v in spot["spot"]]}}
    prefix = f"{'DEMO_' if demo else ''}{underlying}_options_{interval}min"
    return {"underlying": underlying, "day": the_day.isoformat(), "interval": interval,
            "expiry": expiry.isoformat() if expiry else None, "strikes": int(df["strike"].nunique()) if len(df) else 0,
            "bars": len(df), "demo": demo, "chart": chart, "rows": df_to_records(df.head(PREVIEW_ROWS).reset_index(drop=True)),
            "shown": min(len(df), PREVIEW_ROWS), "file_name": f"{prefix}_{the_day}"}


@router.get("/expired/day/download")
def expired_day_download(request: Request, underlying: str = Query("NIFTY"), day: str = Query(...),
                         interval: int = Query(1), format: str = Query("csv")) -> Response:
    underlying = oc._underlying(underlying)
    the_day = _date(day, "day")
    df, _ = _day_table(underlying, the_day, interval, _url(request))
    demo = bool(df["is_demo"].any()) if not df.empty else False
    return file_answer(df, f"{'DEMO_' if demo else ''}{underlying}_options_{interval}min_{the_day}", format)


class ExpiredExport(BaseModel):
    underlying: str = "NIFTY"
    start: str
    end: str
    interval: int = 1
    format: str = "csv"


# The background work behind "Prepare whole-range export".
def export_work(job, underlying, start, end, interval, format, url=None):
    from marketlens.ingest.options import load_option_range, resample_option_bars
    job.progress(5, "Reading every stored day")
    df = resample_option_bars(load_option_range(underlying, dt.date.fromisoformat(start),
                                                dt.date.fromisoformat(end), url=url), interval)
    if df.empty:
        raise ValueError("Nothing stored for these dates yet.")
    job.progress(70, f"Writing {indian(len(df))} rows")
    demo = bool(df["is_demo"].any())
    name = f"{'DEMO_' if demo else ''}{underlying}_options_{interval}min_{start}_to_{end}"
    try:
        file = save_export(df, name, format)
    except ValueError as err:                            # too many rows for Excel
        raise ValueError(f"{err} Use CSV instead.") from None
    return {"file": file, "rows": len(df), "text": f"{indian(len(df))} rows ready: {file}"}


@router.post("/expired/export")
def expired_export(body: ExpiredExport, request: Request) -> dict:
    underlying = oc._underlying(body.underlying)
    start, end = _date(body.start, "From date"), _date(body.end, "To date")
    if body.interval not in INTERVALS or body.format not in FORMATS:
        raise ApiError(f"interval must be one of {INTERVALS} and format csv or xlsx")
    return {"job_id": _start("downloader_export", export_work, {
        "underlying": underlying, "start": start.isoformat(), "end": end.isoformat(), "interval": body.interval,
        "format": body.format}, _url(request))}


# ---------------------------------------------------------------- tab 3: stocks, ETFs and indices

class Prices(BaseModel):
    mode: str = Field("single", description="single, list or universe")
    symbols: list[str] = Field(default_factory=list)
    universe: str | None = None
    start: str
    end: str


# The symbols of a choice: the typed ones, or a whole universe.
def _symbols(mode: str, symbols: list[str], universe: str | None) -> list[str]:
    from marketlens.ingest.prices import UNIVERSES, load_universe
    if mode == "universe":
        if universe not in UNIVERSES:
            raise ApiError(f"universe must be one of {', '.join(UNIVERSES)}")
        return list(load_universe(universe)["symbol"])
    if mode not in ("single", "list"):
        raise ApiError("mode must be single, list or universe")
    out = [s.strip().upper().removesuffix(".NS") for s in symbols if s and s.strip()]
    if not out:
        raise ApiError("Type at least one symbol (^NSEI = Nifty 50)")
    return list(dict.fromkeys(out))


# The background work behind "Download and store": indices, ETFs and shares are stored as their own kinds.
def prices_work(job, symbols, start, end, url=None):
    from marketlens.ingest.prices import load_universe, sync_prices
    etfs = set(load_universe("etfs")["symbol"])
    groups = {"INDEX": [s for s in symbols if s.startswith("^")], "ETF": [s for s in symbols if s in etfs],
              "EQUITY": [s for s in symbols if not s.startswith("^") and s not in etfs]}
    groups = {k: v for k, v in groups.items() if v}
    lines = []
    for n, (kind, group) in enumerate(groups.items()):
        def progress(done, total, text="", n=n):
            job.progress(100 * (n + done / max(total, 1)) / len(groups), f"{kind.title()}: {text}")
        summary = sync_prices(group, dt.date.fromisoformat(start), dt.date.fromisoformat(end), instrument_type=kind,
                              progress=progress, url=url)
        lines.append(f"{kind.title()}: {summary}")
    return {"lines": lines, "symbols": len(symbols)}


@router.post("/prices")
def prices_start(body: Prices, request: Request) -> dict:
    symbols = _symbols(body.mode, body.symbols, body.universe)
    start, end = _date(body.start, "From"), _date(body.end, "To")
    if end < start:
        raise ApiError("'To' is before 'From'.")
    return {"job_id": _start("downloader_prices", prices_work, {
        "symbols": symbols, "start": start.isoformat(), "end": end.isoformat()}, _url(request)), "count": len(symbols)}


# The stored closes of a choice (dates down, symbols across).
def _closes(request, symbols: str, universe: str | None, start: str, end: str) -> tuple[pd.DataFrame, list, dt.date,
                                                                                            dt.date]:
    from marketlens.ingest.prices import load_prices
    mode = "universe" if universe else "list"
    chosen = _symbols(mode, symbols.split(","), universe)
    first, last = _date(start, "From"), _date(end, "To")
    try:
        closes = load_prices(chosen, first, last, url=_url(request))
    except Exception as err:
        log.warning("Stored prices not readable: %s", err)
        raise ApiError("The stored prices are in the database, and it is not reachable. Start PostgreSQL.",
                       503) from None
    return closes, chosen, first, last


# The closes chart (growth of Rs 100, first 10 symbols) and the last 200 rows.
@router.get("/prices")
def prices(request: Request, symbols: str = Query(""), universe: str | None = Query(None), start: str = Query(...),
           end: str = Query(...)) -> dict:
    closes, chosen, first, last = _closes(request, symbols, universe, start, end)
    if closes.empty:
        return {"empty": True, "symbols": len(chosen), "text": "Nothing stored for these symbols yet. Click "
                "Download and store."}
    shown = list(closes.columns[:CHART_SYMBOLS])
    growth = closes[shown] / closes[shown].bfill().iloc[0] * 100
    lines = [{"name": c, "x": [d.isoformat()[:10] for d in growth.index],
              "y": [None if pd.isna(v) else round(float(v), 2) for v in growth[c]]} for c in shown]
    tail = closes.tail(PRICE_ROWS).round(2)
    tail.index.name = "date"
    return {"empty": False, "symbols": len(chosen), "stored": list(closes.columns),
            "title": "Close prices, starting at 100" + (" (first 10 shown)" if len(closes.columns) > CHART_SYMBOLS
                                                         else ""),
            "lines": lines, "rows": df_to_records(tail.reset_index()), "columns": ["date", *closes.columns],
            "text": f"{indian(len(closes))} trading days × {len(closes.columns)} symbols (close prices).",
            "file_name": f"close_prices_{first}_to_{last}"}


@router.get("/prices/download")
def prices_download(request: Request, symbols: str = Query(""), universe: str | None = Query(None),
                    start: str = Query(...), end: str = Query(...), format: str = Query("csv")) -> Response:
    closes, _, first, last = _closes(request, symbols, universe, start, end)
    if closes.empty:
        raise ApiError("Nothing stored for these symbols yet.", 404)
    closes.index.name = "date"
    return file_answer(closes.round(4), f"close_prices_{first}_to_{last}", format, index=True)


# ---------------------------------------------------------------- tab 4: intraday candles (Dhan)

# A Security as JSON.
def security_json(sec) -> dict:
    return {"symbol": sec.symbol, "security_id": str(sec.security_id), "segment": sec.segment,
            "instrument": sec.instrument, "kind": sec.kind, "name": sec.name, "label": sec.label,
            "expiry": sec.expiry.isoformat() if sec.expiry else None, "lot_size": sec.lot_size,
            "note": (f"Expiry {sec.expiry:%d-%b-%Y} · lot size {sec.lot_size} · futures history starts when this "
                     "contract was listed (about 3 months before expiry).") if sec.expiry else None}


# Dhan's instrument list (downloaded once, then kept on disk), or a friendly 503.
def _instruments(call, *args):
    try:
        return call(*args)
    except ValueError as err:
        raise ApiError(str(err)) from None
    except Exception as err:
        log.warning("Dhan's instrument list not available: %s", err)
        raise ApiError(f"Could not load Dhan's instrument list: {err}", 503) from None


@router.get("/dhan/futures")
def dhan_futures(index: str = Query("NIFTY")) -> dict:
    from marketlens.broker.dhan_instruments import index_futures
    contracts = _instruments(index_futures, oc._underlying(index))
    return {"index": index.upper(), "contracts": [security_json(c) | {"title": f"{c.label}: {c.symbol}"}
                                                  for c in contracts]}


@router.get("/dhan/stocks")
def dhan_stocks(q: str = Query("", max_length=40)) -> dict:
    from marketlens.broker.dhan_instruments import search_stocks
    matches = _instruments(search_stocks, q) if q.strip() else []
    return {"q": q, "matches": matches,
            "text": None if matches or not q.strip() else f"No NSE stock matches '{q}'."}


# The Security of a choice: kind index (NIFTY ...), future (its symbol) or stock (RELIANCE).
def _security(kind: str, name: str, index: str | None = None):
    from marketlens.broker.dhan_instruments import INDICES, find_stock, index_futures
    if kind == "index":
        return INDICES[oc._underlying(name)]
    if kind == "future":
        found = next((c for c in _instruments(index_futures, oc._underlying(index or name.split("-")[0]))
                      if c.symbol == name), None)
    elif kind == "stock":
        found = _instruments(find_stock, name)
    else:
        raise ApiError("kind must be index, future or stock")
    if found is None:
        raise ApiError(f"'{name}' was not found in Dhan's instrument list", 404)
    return found


@router.get("/dhan/security")
def dhan_security(kind: str = Query("index"), name: str = Query("NIFTY"), index: str | None = Query(None)) -> dict:
    return security_json(_security(kind, name, index))


class Candles(BaseModel):
    kind: str = "index"
    name: str = "NIFTY"
    index: str | None = None
    start: str
    end: str
    timeframe: str = "5 min"
    folder: str = ""
    to_db: bool = True


# The background work behind "Download": candles, a CSV in the chosen folder, the database (real data only).
def candles_work(job, kind, name, index, start, end, timeframe, folder, to_db, url=None):
    from marketlens.broker.dhan_client import DhanError
    from marketlens.ingest.historical import csv_name, download_candles, is_demo, save_csv, save_to_db
    sec = _security(kind, name, index)
    first, last = dt.date.fromisoformat(start), dt.date.fromisoformat(end)
    job.progress(2, f"Downloading {sec.symbol}")
    try:
        df = download_candles(sec, first, last, timeframe, client=oc._client(),
                              progress=lambda d, t: job.progress(100 * d / max(t, 1) * 0.9, f"{d} of {t} pieces"))
    except DhanError as err:
        raise ValueError(str(err)) from None
    if df.empty:
        return {"rows": 0, "text": "No candles in this range (holidays or before the contract was listed)."}
    demo = bool(is_demo(df))
    file_name = csv_name(sec, timeframe, first, last, demo)
    path = save_csv(df, folder or config.DOWNLOAD_DIR, file_name)
    saved = save_to_db(df, sec, timeframe, url=url) if to_db and not demo else None
    export = save_export(df, Path(file_name).stem)
    shown = df.tail(CHART_CANDLES)
    daily = timeframe == "1 day"
    columns = shown[["timestamp", "open", "high", "low", "close", "volume"]]
    candles = [{"time": t.date().isoformat() if daily else t.isoformat(), "open": round(float(o), 2),
                "high": round(float(h), 2), "low": round(float(lo), 2), "close": round(float(c), 2),
                "volume": None if pd.isna(v) else int(v)}
               for t, o, h, lo, c, v in columns.itertuples(index=False)]
    return {"rows": len(df), "demo": demo, "path": str(path), "file": export, "saved_db": saved,
            "symbol": sec.symbol, "timeframe": timeframe, "daily": daily,
            "title": f"{sec.symbol} · {timeframe}" + (" · DEMO" if demo else ""),
            "candles": candles, "shown": len(candles),
            "text": f"Saved {indian(len(df))} candles to {path}",
            "db_text": f"Saved {indian(saved)} candles to the database (price_bars)." if saved is not None else None}


@router.post("/dhan/candles")
def dhan_candles(body: Candles, request: Request) -> dict:
    from marketlens.ingest.historical import TIMEFRAMES, check_range
    if body.timeframe not in TIMEFRAMES:
        raise ApiError(f"timeframe must be one of {', '.join(TIMEFRAMES)}")
    start, end = _date(body.start, "From date"), _date(body.end, "To date")
    try:
        check_range(start, end, body.timeframe)
    except ValueError as err:
        raise ApiError(str(err)) from None
    oc._client()                                          # "Dhan key not set" before starting anything
    sec = _security(body.kind, body.name, body.index)
    return {"job_id": _start("downloader_candles", candles_work, {
        "kind": body.kind, "name": sec.symbol if body.kind != "index" else body.name.upper(), "index": body.index,
        "start": start.isoformat(), "end": end.isoformat(), "timeframe": body.timeframe, "folder": body.folder,
        "to_db": body.to_db}, _url(request))}


# ---------------------------------------------------------------- files and what is stored

# A file a job prepared (only names from data/exports, nothing else on the computer).
@router.get("/exports/{file}")
def export_file(file: str):
    if not SAFE_FILE.match(file):
        raise ApiError("Not a file name this page made", 400)
    path = EXPORT_DIR / file
    if not path.is_file():
        raise ApiError("That file is not there any more: prepare it again.", 404)
    return FileResponse(path, media_type=FORMATS[path.suffix[1:]], filename=file)


@router.get("/stored")
def stored(request: Request) -> dict:
    """{db, rows: [{data, instrument, timeframe, first, last, rows, demo}], records, size}."""
    from sqlalchemy import text

    from marketlens.db import get_session
    from marketlens.ingest.stored import what_is_stored
    url = _url(request)
    try:
        table = what_is_stored(url=url)
    except Exception as err:
        log.info("What is stored not readable: %s", err)
        return {"db": False, "rows": [], "records": 0, "size": None, "datasets": [],
                "text": "The database is not reachable, so nothing can be listed. Start PostgreSQL."}
    size = None
    try:
        with get_session(url) as session:
            size = session.execute(text("SELECT pg_size_pretty(pg_database_size(current_database()))")).scalar()
    except Exception as err:
        log.info("Database size not available: %s", err)
    table = table.sort_values(["data", "instrument"]).reset_index(drop=True) if len(table) else table
    rows = df_to_records(table.assign(demo=table["demo"].map({True: "DEMO", False: "real"}))) if len(table) else []
    return {"db": True, "rows": rows, "records": int(table["rows"].sum()) if len(table) else 0, "size": size,
            "datasets": sorted(table["data"].unique()) if len(table) else [],
            "text": None if len(table) else "The database is empty so far."}
