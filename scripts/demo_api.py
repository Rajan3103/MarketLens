"""Start the backend API in DEMO mode, only for the browser tests (npm run test:e2e in frontend/ starts it by itself).

    python scripts/demo_api.py --port 8100
    python scripts/demo_api.py --empty          # start with empty tables (npm run screenshots does this)

It is safe to run on your own computer: whatever .env says, this API
  - has no keys (Dhan, Telegram, webhook) and no password, and always stays in paper mode
  - uses TEST_DATABASE_URL, never your real database (it stops when the two are the same)
  - never downloads prices: Yahoo Finance is replaced by made-up numbers
Do not run it at the same time as pytest: both use the test database.
"""
import argparse
import logging
import os
import sys
import zlib
from pathlib import Path

# Make "import marketlens" work when this file is run from the scripts folder
ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
os.chdir(ROOT)                                    # .env and data/ are found from the MarketLens folder

# Empty values set here win over .env, because .env never replaces a value that is already set.
SAFE = {name: "" for name in ("DHAN_CLIENT_ID", "DHAN_ACCESS_TOKEN", "DHAN_API_KEY", "DHAN_API_SECRET",
                              "TELEGRAM_BOT_TOKEN", "TELEGRAM_CHAT_ID", "WEBHOOK_SECRET", "DASHBOARD_PASSWORD")}
SAFE.update(DEMO_MODE="true", TRADING_MODE="paper", AUTO_TRADE="false")


# Stands in for yfinance.download: made-up daily prices, the same ones every time for a ticker.
def made_up_prices(tickers, start=None, end=None, period="1y", group_by="column", auto_adjust=True, **_):
    import numpy as np
    import pandas as pd
    names = tickers.split() if isinstance(tickers, str) else list(tickers)
    last = pd.Timestamp(end) - pd.Timedelta(days=1) if end else pd.Timestamp.today().normalize()
    years = {"5d": 0.03, "1mo": 0.1, "3mo": 0.25, "6mo": 0.5, "1y": 1, "2y": 2, "5y": 5, "10y": 10}
    first = pd.Timestamp(start) if start else last - pd.Timedelta(days=int(years.get(period, 1) * 365) + 2)
    days = pd.bdate_range(first, last)
    tables = {}
    for name in names:
        rng = np.random.default_rng(zlib.crc32(name.encode()))
        close = 500 * np.cumprod(1 + rng.normal(0.0004, 0.012, len(days)))
        tables[name] = pd.DataFrame({"Open": close * 0.998, "High": close * 1.01, "Low": close * 0.99, "Close": close,
                                     "Adj Close": close, "Volume": rng.integers(100_000, 900_000, len(days))}, index=days)
        if auto_adjust:                           # like yfinance: no separate adjusted column
            tables[name] = tables[name].drop(columns="Adj Close")
    out = pd.concat(tables, axis=1)                                             # columns: (ticker, field)
    return out if group_by == "ticker" else out.swaplevel(axis=1).sort_index(axis=1)


# Prepare the test database (empty: remove every row first, as the tests do) and the settings; returns a problem to show, or None when everything is ready.
def prepare(empty: bool = False) -> str | None:
    os.environ.update(SAFE)
    from marketlens import config
    from marketlens.db import alembic_config, connection_status, ensure_database_exists, to_psycopg_url
    url = config.TEST_DATABASE_URL
    if not url:
        return "TEST_DATABASE_URL is not set in .env (the browser tests never use the real database)."
    if to_psycopg_url(url) == to_psycopg_url(config.DATABASE_URL):
        return "TEST_DATABASE_URL must be a different database from DATABASE_URL."
    config.DATABASE_URL = url
    try:
        ensure_database_exists(url)
    except Exception:
        pass                                      # connection_status gives the readable reason
    ok, message = connection_status(url)
    if not ok:
        return f"Test database not reachable: {message}"
    from alembic import command
    command.upgrade(alembic_config(url), "head")
    from sqlalchemy import text

    from marketlens.db import get_engine
    if empty:
        from marketlens.models import Base
        with get_engine(url).begin() as conn:
            names = ", ".join(f'"{table.name}"' for table in Base.metadata.sorted_tables)
            conn.execute(text(f"TRUNCATE {names} RESTART IDENTITY CASCADE"))
    try:                                          # pytest leaves many emptied files; removing them now keeps pages fast
        with get_engine(url).connect().execution_options(isolation_level="AUTOCOMMIT") as conn:
            conn.execute(text("CHECKPOINT"))
    except Exception:
        pass                                      # this database user may not do it: only slower
    import yfinance
    yfinance.download = made_up_prices
    logging.disable(logging.WARNING)              # only errors in the terminal, so the test results stay readable
    return None


# Read the port, prepare, and serve until Ctrl+C.
def main() -> int:
    parser = argparse.ArgumentParser(description="The API in DEMO mode for the browser tests.")
    parser.add_argument("--port", type=int, default=8100)
    parser.add_argument("--empty", action="store_true", help="remove every row of the TEST database first")
    args = parser.parse_args()
    problem = prepare(args.empty)
    if problem:
        print(f"DEMO API not started: {problem}")
        return 1
    import uvicorn
    from marketlens.api.main import app
    uvicorn.run(app, host="127.0.0.1", port=args.port, log_level="warning")
    return 0


if __name__ == "__main__":
    sys.exit(main())
