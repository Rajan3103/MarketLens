"""The numbers drawn by the 3D story at /explore, worked out by the existing MarketLens code.

    build(url=None, demo=False) -> dict      (scripts/build_explore_data.py writes it to frontend/explore/data.json)

The web page does no option or backtest maths of its own: it reads these numbers (and adds leg curves together for
its "Custom" payoff). Four parts:
    strikes   the Module 02 strike inspector: 11 sample NIFTY calls ATM-5 .. ATM+5 with premium, delta and theta
              (options/pricing.greeks) and sample open interest
    payoff    sample NIFTY option legs and three templates, payoff at expiry on one spot grid (options/strategies.py)
    momentum  the stock momentum backtest for Top N = 10, 20, 30 next to Nifty 50, one point a month (portfolio_bt.py)
    claim     the ETF page's "Check a claim" for 670% from Nov-2016: the same rules without costs and with costs
              and tax (etf_bt.check_claim, with the page's own default settings), and the ring of 5 ETFs ranked by
              the strategy's momentum score on the last stored day
Prices are only read, never written. When they are not stored, the clearly labelled DEMO prices the app already uses
are taken and the part says "demo": true.
"""
import datetime as dt

import numpy as np

from marketlens.logger import get_logger
from marketlens.options import strategies as st
from marketlens.options.chain import DEFAULT_LOT_SIZES
from marketlens.options.pricing import RISK_FREE_RATE, bs_price, greeks

log = get_logger(__name__)

# ---------------------------------------------------------------- payoff (Module 04 widget)

SPOT = 24_480.0                       # sample NIFTY spot (ATM = 24,500)
STEP = 50                             # NIFTY strike gap
STRIKES_EACH_SIDE = 5                 # the Custom tab picks ATM-5 .. ATM+5
IV = 0.142                            # sample implied volatility (14.2 %) for the premiums
DAYS_LEFT = 7                         # sample days to expiry for the premiums
EXPIRY = dt.date(2026, 12, 29)        # a fixed sample expiry (payoff is at expiry, so only the strikes matter)
GRID_POINTS = 121                     # spot from -8 % to +8 %
GRID_PCT = 8.0
GAP, WING = 2, 2                      # strangle / condor: sold legs 2 strikes from ATM, wings 2 strikes further
TEMPLATES = ("short_straddle", "short_strangle", "iron_condor")
PAYOFF_NOTE = "sample, payoff at expiry, before costs"


# The key of one leg in data.json, e.g. "SELL-CE+2" (sell the call 2 strikes above ATM).
def leg_key(side: str, option_type: str, offset: int) -> str:
    return f"{side}-{option_type}{offset:+d}"


# Sample premium of one option: Black-Scholes at the sample IV and days left, to the nearest 0.05.
def sample_premium(strike: float, option_type: str, spot: float = SPOT) -> float:
    price = bs_price(spot, strike, DAYS_LEFT / 365, RISK_FREE_RATE, IV, option_type)
    return round(round(price / 0.05) * 0.05, 2)


# Rupees rounded to paise (every value on the grid is a whole number of paise, so sums stay exact).
def _paise(values) -> list[float]:
    return [round(float(v), 2) for v in values]


# Payoff at expiry of every pickable leg and of the three templates, with their max profit, max loss and breakevens.
def payoff_data(spot: float = SPOT) -> dict:
    lot = DEFAULT_LOT_SIZES["NIFTY"]
    atm = round(spot / STEP) * STEP
    grid = np.round(np.linspace(spot * (1 - GRID_PCT / 100), spot * (1 + GRID_PCT / 100), GRID_POINTS), 2)
    # The payoff only bends at strikes, so the curves are also given at the 11 strikes: with them the page can read
    # max profit, max loss and breakevens of any sum of legs exactly (straight lines between the points).
    strikes = np.array([atm + k * STEP for k in range(-STRIKES_EACH_SIDE, STRIKES_EACH_SIDE + 1)], dtype=float)
    legs, chain_rows = {}, []
    for offset in range(-STRIKES_EACH_SIDE, STRIKES_EACH_SIDE + 1):
        strike = atm + offset * STEP
        for option_type in ("CE", "PE"):
            premium = sample_premium(strike, option_type, spot)
            chain_rows.append({"strike": float(strike), "option_type": option_type, "price": premium, "iv": IV * 100})
            for side in ("BUY", "SELL"):
                leg = st.Leg(side, option_type, strike, EXPIRY, 1, premium, lot, IV * 100)
                legs[leg_key(side, option_type, offset)] = {
                    "side": side, "type": option_type, "offset": offset, "strike": strike, "premium": premium,
                    "curve": _paise(st.payoff([leg], grid)), "at_strikes": _paise(st.payoff([leg], strikes))}
    import pandas as pd
    chain = pd.DataFrame(chain_rows)
    templates = {}
    for name in TEMPLATES:
        built = st.build_template(name, chain, spot, EXPIRY, lot_size=lot, gap=GAP, wing=WING)
        fine = st.price_range(spot, GRID_PCT, 1601, built)
        templates[name] = {
            "label": st.TEMPLATES[name],
            "legs": [leg_key(leg.side, leg.option_type, int(round((leg.strike - atm) / STEP))) for leg in built],
            "curve": _paise(st.payoff(built, grid)),
            "at_strikes": _paise(st.payoff(built, strikes)),
            "max_profit": _maybe(st.max_profit(built, fine)),
            "max_loss": _maybe(st.max_loss(built, fine)),
            "breakevens": st.breakevens(fine, st.payoff(built, fine)),
            "net_premium": round(st.net_premium(built), 2),
        }
    return {"underlying": "NIFTY", "spot": spot, "atm": atm, "step": STEP, "lot_size": lot, "iv_pct": IV * 100,
            "days_left": DAYS_LEFT, "grid": [float(p) for p in grid], "strikes": [float(k) for k in strikes],
            "legs": legs, "templates": templates, "note": PAYOFF_NOTE}


# A money value rounded to paise, or None (unlimited).
def _maybe(value):
    return None if value is None else round(float(value), 2)


# ---------------------------------------------------------------- momentum (Module 08 widget)

MOMENTUM_START = dt.date(2016, 1, 1)
TOP_NS = (10, 20, 30)


# The settings of one Top N line: Nifty 200, monthly, the page's defaults, keep while in the top 1.5 x N.
def momentum_settings(top_n: int):
    from marketlens.momentum.portfolio_bt import StockMomentumSettings
    return StockMomentumSettings(universe="nifty200", start=MOMENTUM_START, top_n=top_n,
                                 hold_rank=max(top_n, round(top_n * 1.5)))


# The stored Nifty 200 prices, or the labelled DEMO prices when they cannot be read (no prices, no database).
def momentum_prices(url: str | None, demo: bool):
    from marketlens.momentum import portfolio_bt as pb
    if not demo:
        try:
            return pb.load_stock_data(momentum_settings(20), url), ""
        except Exception as err:                    # nothing stored or no connection: the story still has its lines
            log.info("Momentum prices not loaded, using DEMO prices: %s", err)
            problem = str(err)
    else:
        problem = "DEMO prices asked for"
    return pb.demo_stock_data(n=60, start=dt.date(2015, 1, 1)), problem


# One value a month (the last day of each month), as 100 = the starting capital.
def _monthly(series, capital: float) -> tuple[list[str], list[float]]:
    import pandas as pd
    series = series.copy()
    series.index = pd.to_datetime(series.index)
    months = series.resample("ME").last().dropna()
    return [d.strftime("%Y-%m") for d in months.index], [round(float(v) / capital * 100, 2) for v in months]


# The Top N lines and the Nifty 50 line, one point a month, with CAGR.
def momentum_data(url: str | None = None, demo: bool = False) -> dict:
    from marketlens.momentum import portfolio_bt as pb
    data, problem = momentum_prices(url, demo)
    lines, months, nifty = {}, None, None
    for top_n in TOP_NS:
        result = pb.run_momentum_backtest(momentum_settings(top_n), data=data)
        months, values = _monthly(result.equity, result.capital)
        lines[str(top_n)] = {"label": f"Momentum Top {top_n}", "values": values,
                             "cagr_pct": round(float(result.metrics["cagr_pct"]), 2)}
        if nifty is None:
            bench = result.extras.get("benchmarks", {})
            name = pb.NIFTY_ETF_NAME if pb.NIFTY_ETF_NAME in bench else pb.NIFTY_NAME
            if name in bench:
                nifty_months, nifty_values = _monthly(bench[name], result.capital)
                nifty = {"label": "Nifty 50 (NIFTYBEES)" if name == pb.NIFTY_ETF_NAME else "Nifty 50 index",
                         "months": nifty_months, "values": nifty_values}
    return {"months": months, "lines": lines, "nifty": nifty, "demo": bool(data.is_demo), "problem": problem,
            "note": "illustrative: past backtest after costs and tax" + (", DEMO data" if data.is_demo else "")}


# ---------------------------------------------------------------- claim check (Module 09 widget)

CLAIMED_PCT = 670.0
CLAIM_START = dt.date(2016, 11, 1)
RING = ("NIFTYBEES", "GOLDBEES", "BANKBEES", "JUNIORBEES", "ITBEES")     # the 5 chips around the claim widget


# The 5 ring ETFs ranked by the ETF strategy's own momentum score on the last stored day; the best 2 glow.
def etf_ring(data, settings) -> dict:
    from marketlens.momentum import etf_bt as eb
    table, _ = eb.current_signal(data, settings)
    scores = {row.symbol: float(row.score) for row in table.itertuples() if row.symbol in RING and row.score == row.score}
    ranked = sorted(scores, key=scores.get, reverse=True)
    return {"symbols": list(RING), "scores_pct": {s: round(scores[s] * 100, 2) for s in ranked}, "top": ranked[:2],
            "as_of": data.last_day.isoformat(),
            "note": "the best 2 of these 5 by momentum score on the last stored day"}


# The ETF page's "Check a claim" for 670 % from Nov-2016 to the last stored day, with the page's default settings.
def claim_data(url: str | None = None, demo: bool = False) -> dict:
    from marketlens.api.routes.etf import _inside, default_settings
    from marketlens.momentum import etf_bt as eb
    problem = "DEMO prices asked for" if demo else ""
    if demo:
        data = eb.demo_etf_data()
    else:
        try:
            data = eb.load_etf_data(url=url)
        except Exception as err:                    # nothing stored or no connection
            log.info("ETF prices not loaded, using DEMO prices: %s", err)
            data, problem = eb.demo_etf_data(), str(err)
    settings = default_settings(data)
    out = eb.check_claim(data, settings, CLAIMED_PCT, _inside(CLAIM_START, data), data.last_day)
    results, (start, end) = out["results"], out["steps"]["period"]
    pct = {label: round(float(r.metrics["total_return_pct"]), 2) for label, r in results.items()}
    return {"claimed_pct": CLAIMED_PCT, "no_costs_pct": pct["Before costs and tax"],
            "after_costs_pct": pct["After costs"], "with_costs_pct": pct["After costs and tax"],
            "period": [start.isoformat(), end.isoformat()], "demo": bool(data.is_demo), "problem": problem,
            "ring": etf_ring(data, settings),
            "note": "someone's claim, checked by MarketLens; not a promise" + (", DEMO data" if data.is_demo else "")}


# ---------------------------------------------------------------- strikes (Module 02 widget)

STRIKE_NOTE = "sample: Black-Scholes at IV 14.2 %, 7 days to expiry; open interest is made up"
OI_PEAK = 1_234_500                  # sample: the most open interest, one strike above ATM (about 12,34,500)


# Sample open interest of the call `offset` strikes from ATM: highest near ATM and a little above (where calls are
# usually written), falling away on both sides; rounded to whole NIFTY lots. Made up, and labelled sample.
def sample_oi(offset: int) -> tuple[int, int]:
    lot = DEFAULT_LOT_SIZES["NIFTY"]
    oi = OI_PEAK * np.exp(-((offset - 1) ** 2) / 14)
    change = oi * (0.09 - 0.025 * offset)
    return int(round(oi / lot) * lot), int(round(change / lot) * lot)


# The 11 sample calls ATM-5 .. ATM+5 (rung 0 .. 10 of the creature's strike ladder), worked out like the option chain.
def strike_data() -> dict:
    atm = round(SPOT / STEP) * STEP
    years = DAYS_LEFT / 365
    rows = []
    for offset in range(-STRIKES_EACH_SIDE, STRIKES_EACH_SIDE + 1):
        strike = atm + offset * STEP
        g = greeks(SPOT, strike, years, RISK_FREE_RATE, IV, "CE")
        oi, oi_change = sample_oi(offset)
        rows.append({"strike": strike, "offset": offset, "rung": offset + STRIKES_EACH_SIDE,
                     "premium": sample_premium(strike, "CE"), "delta": round(g["delta"], 2),
                     "theta": round(g["theta"], 2), "oi": oi, "oi_change": oi_change})
    return {"spot": SPOT, "atm": atm, "step": STEP, "iv_pct": round(IV * 100, 1), "days_left": DAYS_LEFT,
            "type": "CE", "strikes": rows, "note": STRIKE_NOTE}


# ---------------------------------------------------------------- everything

# All the story's numbers. url: the database to read prices from (None = DATABASE_URL); demo: skip the database.
def build(url: str | None = None, demo: bool = False) -> dict:
    return {"strikes": strike_data(), "payoff": payoff_data(), "momentum": momentum_data(url, demo),
            "claim": claim_data(url, demo)}
