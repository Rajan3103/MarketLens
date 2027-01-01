"""Type-ahead search over every symbol the app knows: Nifty 50 / Nifty 200 stocks, ETFs and indices.

    search_symbols("relia") -> [{"symbol": "RELIANCE", "yahoo": "RELIANCE.NS", "name": "Reliance Industries Ltd.",
                                 "kind": "stock", "lists": ["nifty50", "nifty200"]}, ...]

Stocks and ETFs come from data/universe/*.csv; the indices are the ones the app's pages use (index cards,
sector heatmap). Best matches first: exact symbol, then symbol or name starts with the text, then a word of the
name starts with it, then the text appears anywhere (indices before stocks before ETFs when equal). At most 20 answers.
"""
import csv
import functools
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
UNIVERSE_DIR = ROOT / "data" / "universe"
# file name -> kind of instrument
LISTS = {"nifty50": "stock", "nifty200": "stock", "etfs": "etf"}
MAX_MATCHES = 20
KIND_ORDER = {"index": 0, "stock": 1, "etf": 2}      # equally good matches: indices first, then stocks, then ETFs


# Broad-market indices for the chart and search, beyond the index cards: (Yahoo ticker, name). Each one was checked
# to have daily history on Yahoo Finance. Not here: Nifty Smallcap 100 (^CNXSC), Nifty Midcap 100
# (NIFTY_MIDCAP_100.NS), Nifty Services (^CNXSERVICE) and Nifty Private Bank (NIFTY_PVT_BANK.NS): Yahoo gives only
# today's price for them, no history, so a chart of them would be empty.
MORE_INDICES = [("^NSMIDCP", "Nifty Next 50"), ("^CNX100", "Nifty 100"), ("^CNX200", "Nifty 200"),
                ("^CRSLDX", "Nifty 500"), ("^NSEMDCP50", "Nifty Midcap 50"), ("NIFTYMIDCAP150.NS", "Nifty Midcap 150")]


# The indices used by the app: (Yahoo ticker, name). Read from the pages' own lists so they never differ:
# the index cards, then the broad-market indices above, then the heatmap's sector indices.
def index_symbols() -> list[tuple[str, str]]:
    from marketlens.overview import INDEX_CARDS, SECTOR_INDICES
    found = {ticker: name for name, _, ticker in INDEX_CARDS}
    for ticker, name in MORE_INDICES:
        found.setdefault(ticker, name)
    for sector, ticker in SECTOR_INDICES:
        found.setdefault(ticker, f"Nifty {sector}")
    return list(found.items())


# Every known symbol once (a stock in both Nifty 50 and Nifty 200 lists both lists). Read once, then remembered.
@functools.lru_cache(maxsize=1)
def all_symbols(folder: Path = UNIVERSE_DIR) -> tuple[dict, ...]:
    rows: dict[str, dict] = {}
    for list_name, kind in LISTS.items():
        path = Path(folder) / f"{list_name}.csv"
        if not path.exists():
            continue
        with open(path, newline="", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                symbol = (row.get("symbol") or "").strip().upper()
                if not symbol:
                    continue
                item = rows.setdefault(symbol, {"symbol": symbol, "yahoo": f"{symbol}.NS",
                                                "name": (row.get("name") or symbol).strip(), "kind": kind, "lists": []})
                item["lists"].append(list_name)
    for ticker, name in index_symbols():
        rows.setdefault(ticker, {"symbol": ticker, "yahoo": ticker, "name": name, "kind": "index", "lists": []})
    return tuple(rows.values())


# How well one row matches the typed text: 0 = best ... 3 = weakest, None = no match.
def _rank(row: dict, text: str) -> int | None:
    symbol, name = row["symbol"].upper(), row["name"].upper()
    plain = symbol.lstrip("^")
    if text in (symbol, plain, row["yahoo"].upper()):
        return 0
    if symbol.startswith(text) or plain.startswith(text) or name.startswith(text):
        return 1
    if any(word.startswith(text) for word in re.split(r"[^A-Z0-9&]+", name) if word):
        return 2
    if text in symbol or text in name:
        return 3
    return None


# The best matches for what was typed (at most `limit`, never more than MAX_MATCHES).
def search_symbols(text: str, limit: int = MAX_MATCHES, rows=None) -> list[dict]:
    text = (text or "").strip().upper()
    if not text:
        return []
    rows = all_symbols() if rows is None else rows
    # indices keep the app's own order (Nifty 50 before the sector indices); the rest go A to Z
    ranked = [(rank, KIND_ORDER.get(row["kind"], 9), place if row["kind"] == "index" else 0, row["symbol"])
              for place, row in enumerate(rows) if (rank := _rank(row, text)) is not None]
    by_symbol = {row["symbol"]: row for row in rows}
    limit = max(1, min(limit, MAX_MATCHES))
    return [dict(by_symbol[s], lists=list(by_symbol[s]["lists"])) for *_, s in sorted(ranked)[:limit]]


# Every known symbol in groups, for the "pick from a list" dropdown: indices (the app's order), Nifty 50 stocks, the
# other Nifty 200 stocks (Nifty Next 150) and ETFs, each group A to Z except the indices. Every symbol appears once.
#   symbol_groups() -> [{"key": "indices", "label": "Indices", "rows": [{symbol, yahoo, name, kind, lists}, ...]}, ...]
def symbol_groups(rows=None) -> list[dict]:
    rows = all_symbols() if rows is None else rows
    copy = lambda row: dict(row, lists=list(row["lists"]))                    # noqa: E731  (never hand out the cache)
    by_name = lambda group: sorted(group, key=lambda r: r["symbol"])          # noqa: E731
    indices = [copy(r) for r in rows if r["kind"] == "index"]
    nifty50 = by_name(copy(r) for r in rows if r["kind"] == "stock" and "nifty50" in r["lists"])
    next150 = by_name(copy(r) for r in rows if r["kind"] == "stock" and "nifty50" not in r["lists"])
    etfs = by_name(copy(r) for r in rows if r["kind"] == "etf")
    groups = [("indices", "Indices", indices), ("nifty50", "Nifty 50 stocks", nifty50),
              ("next150", "Nifty Next 150 stocks (rest of Nifty 200)", next150), ("etfs", "ETFs", etfs)]
    return [{"key": key, "label": label, "rows": group} for key, label, group in groups if group]
