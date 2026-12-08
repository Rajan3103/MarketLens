"""Option Chain & Strategy Builder (page 2), for the web app (the same as dashboards/option_chain.py).

    GET  /api/options/underlyings                         NIFTY, BANKNIFTY, FINNIFTY, SENSEX with lot sizes
    GET  /api/options/expiries?underlying=NIFTY           upcoming expiries with their weekday
    GET  /api/options/chain?underlying=&expiry=&width=10  cards (spot, ATM, PCR, max pain, straddle, expected move),
                                                          the strikes around ATM with ITM / ATM flags, OI bars data
    GET  /api/options/templates                           the strategy templates (strategies.TEMPLATES, no new ones)
    POST /api/options/templates/fill                      a template's legs from the live chain
    POST /api/options/legs/from-chain                     one leg from a chain row (the LTP popover)
    POST /api/options/legs/by-rule                        one leg by ATM +/- N, closest premium or closest delta
    POST /api/options/analyse                             payoff today / at expiry, max profit / loss, breakevens,
                                                          probability of profit, net premium, Greeks and margin
    POST /api/options/strategies                          save to the Strategy Library (returns its id)

Every number is worked out in marketlens/options/ (chain.py, strategies.py, strike_select.py), shared with
Streamlit. Without Dhan keys the chain is DEMO data (Black-Scholes) and "demo" is true; with DEMO_MODE=false and
no keys the chain routes answer 503 with "Dhan key not set". The chain is kept 30 seconds (Dhan allows one
request every 3 seconds), expiries 5 minutes and lot sizes 1 hour, like the Streamlit page.
"""
import datetime as dt

import numpy as np
import pandas as pd
from fastapi import APIRouter, Query, Request
from pydantic import BaseModel, Field

from marketlens.api.errors import ApiError
from marketlens.broker.candles import IST
from marketlens.logger import get_logger
from marketlens.options.chain import chain_summary, chain_view, lot_size_for, make_leg
from marketlens.options.strategies import (DEFAULT_IV, TEMPLATES, Leg, analyse, build_template, margin_for, payoff,
                                           save_strategy)
from marketlens.options.strike_select import (atm_offset_strike, chain_to_long, strike_for_delta,
                                              strike_for_premium)
from marketlens.utils import TtlCache

log = get_logger(__name__)
router = APIRouter(prefix="/api/options", tags=["options"])
CHAIN_SECONDS = 30
EXPIRY_SECONDS = 300
LOT_SECONDS = 3600
MIN_WIDTH, MAX_WIDTH = 5, 20
DEMO_TEXT = ("DEMO DATA: the Dhan keys are not set, so this chain is made up for practice (Black-Scholes from the "
             "real spot and India VIX). Not real prices.")
NOTE = "Historical analysis for learning, not a live trading recommendation."
# What each template needs besides lots: gap (strikes from ATM), wing (spread width), a far expiry.
TEMPLATE_NEEDS = {
    "long_strangle": ("gap",), "short_strangle": ("gap",), "iron_condor": ("gap", "wing"),
    "iron_butterfly": ("wing",), "bull_call_spread": ("wing",), "bear_put_spread": ("wing",),
    "bull_put_spread": ("wing",), "bear_call_spread": ("wing",), "ratio_spread": ("wing",),
    "calendar_spread": ("far_expiry",),
}
RULES = {"atm": "ATM ± N", "premium": "Premium ≈ Rs", "delta": "Delta ≈"}
CACHE = TtlCache()


# ---------------------------------------------------------------- the data client and the chain

# The data client (Dhan with keys, DEMO without), or a 503 that says the key is not set.
def _client():
    from marketlens.broker.dhan_client import DhanError
    from marketlens.broker.market_data import get_data_client
    try:
        return get_data_client()
    except DhanError as err:
        raise ApiError(str(err), 503) from None


# The underlying in capitals, or a 400 naming the ones there are.
def _underlying(name: str) -> str:
    from marketlens.broker.dhan_instruments import INDICES
    name = name.strip().upper()
    if name not in INDICES:
        raise ApiError(f"underlying must be one of {', '.join(INDICES)} (not '{name}')")
    return name


# Upcoming expiries for an underlying (kept 5 minutes).
def _expiries(client, underlying: str) -> list[dt.date]:
    return CACHE.get(("expiries", underlying, client.is_demo), EXPIRY_SECONDS,
                     lambda: list(client.get_expiry_list(underlying)))


# The chain for an underlying and expiry (kept 30 seconds), with when it was fetched.
def _chain(client, underlying: str, expiry: dt.date, fresh: bool = False):
    key = ("chain", underlying, expiry, client.is_demo)
    if fresh:
        CACHE.put(key, None)
    found = CACHE.peek(key, CHAIN_SECONDS)
    if found is None or found[1] is None:
        CACHE.put(key, {"chain": client.get_option_chain(underlying, expiry), "as_of": dt.datetime.now(IST)})
        found = CACHE.peek(key)
    return found[1]


# Lot size of an underlying (kept 1 hour).
def _lot(underlying: str) -> int:
    return CACHE.get(("lot", underlying), LOT_SECONDS, lambda: lot_size_for(underlying))


# A date from text, or a 400.
def _date(text: str, what: str = "expiry") -> dt.date:
    try:
        return dt.date.fromisoformat(str(text)[:10])
    except ValueError:
        raise ApiError(f"{what} must be a date like 2026-12-29 (not '{text}')") from None


# A float that may be NaN / None, as a plain number or None.
def _num(value, digits: int = 2):
    if value is None or pd.isna(value):
        return None
    return round(float(value), digits)


# One leg as JSON (expiry as text).
def leg_json(leg: Leg) -> dict:
    return {**leg.to_dict(), "expiry": leg.expiry.isoformat()}


# "Tue 29-Dec-2026" for an expiry.
def expiry_label(day: dt.date) -> str:
    return f"{day:%a %d-%b-%Y}"


# ---------------------------------------------------------------- chain routes

# The four index underlyings with their lot sizes.
@router.get("/underlyings")
def underlyings() -> dict:
    """{underlyings: [{name, lot_size}], demo}: demo is true when the chain will be DEMO data."""
    from marketlens.broker.dhan_instruments import INDICES
    client = _client()
    return {"underlyings": [{"name": name, "lot_size": _lot(name)} for name in INDICES], "demo": client.is_demo,
            "demo_text": DEMO_TEXT if client.is_demo else None}


# Upcoming expiries, nearest first, each with its weekday.
@router.get("/expiries")
def expiries(underlying: str = Query("NIFTY", description="NIFTY, BANKNIFTY, FINNIFTY or SENSEX")) -> dict:
    """{underlying, expiries: [{date, weekday, label: "Tue 29-Dec-2026"}]}."""
    underlying = _underlying(underlying)
    days = _expiries(_client(), underlying)
    return {"underlying": underlying,
            "expiries": [{"date": d.isoformat(), "weekday": f"{d:%A}", "label": expiry_label(d)} for d in days]}


# The chain around ATM with the cards, ITM / ATM flags, and the OI and change-in-OI bars.
@router.get("/chain")
def chain(underlying: str = Query("NIFTY"), expiry: str | None = Query(None, description="YYYY-MM-DD; empty = nearest"),
          width: int = Query(10, ge=MIN_WIDTH, le=MAX_WIDTH, description="strikes each side of ATM"),
          refresh: bool = Query(False, description="true = fetch again now (the Refresh button)")) -> dict:
    """Rows: strike, ce_/pe_ oi, oi_change, iv, delta, ltp, plus ce_itm (strike below spot), pe_itm (strike above
    spot) and is_atm. max_oi is the largest OI shown (for the bars inside the OI cells)."""
    underlying = _underlying(underlying)
    client = _client()
    days = _expiries(client, underlying)
    if not days:
        raise ApiError(f"No expiries found for {underlying}", 404)
    day = _date(expiry) if expiry else days[0]
    if day not in days:
        raise ApiError(f"{day:%d-%b-%Y} is not an expiry of {underlying}. Expiries: "
                       f"{', '.join(f'{d:%d-%b-%Y}' for d in days)}")
    found = _chain(client, underlying, day, fresh=refresh)
    table, spot = found["chain"].table, float(found["chain"].spot)
    summary = chain_summary(table, spot, day)
    view = chain_view(table, spot, width)
    rows = []
    for r in view.to_dict("records"):
        row = {"strike": float(r["strike"]), "is_atm": bool(r["is_atm"]), "ce_itm": bool(r["ce_itm"]),
               "pe_itm": bool(r["pe_itm"])}
        for side in ("ce", "pe"):
            row.update({f"{side}_oi": _num(r[f"{side}_oi"], 0), f"{side}_oi_change": _num(r[f"{side}_oi_change"], 0),
                        f"{side}_iv": _num(r[f"{side}_iv"]), f"{side}_delta": _num(r[f"{side}_delta"], 3),
                        f"{side}_ltp": _num(r[f"{side}_ltp"])})
        rows.append(row)
    max_oi = max([r[k] or 0 for r in rows for k in ("ce_oi", "pe_oi")] or [0])
    days_left = summary["days"]
    return {
        "underlying": underlying, "expiry": day.isoformat(), "expiry_label": expiry_label(day),
        "width": width, "spot": round(spot, 2), "lot_size": _lot(underlying),
        "demo": client.is_demo, "demo_text": DEMO_TEXT if client.is_demo else None,
        "source": found["chain"].source, "as_of": found["as_of"].isoformat(timespec="seconds"),
        "summary": {"spot": round(spot, 2), "atm": _num(summary["atm"]), "pcr": _num(summary["pcr"]),
                    "max_pain": _num(summary["max_pain"]), "straddle": _num(summary["straddle"]),
                    "atm_iv": _num(summary["atm_iv"]), "days": _num(days_left),
                    "expected_move": _num(summary["expected_move"]),
                    "expected_move_pct": _num(summary["expected_move_pct"]),
                    "expected_move_help": (f"Spot x ATM IV x sqrt(days/365): about 68% chance of staying inside by "
                                           f"expiry ({days_left:.1f} days left, ATM IV "
                                           f"{summary['atm_iv'] or 0:.1f}%)")},
        "rows": rows, "max_oi": max_oi,
        "caption": f"Highlighted row = ATM. Shaded = in the money (calls below spot, puts above spot). "
                   f"Lot size {_lot(underlying)}.",
    }


# ---------------------------------------------------------------- legs

# The chain's long table (strike, option_type, price, iv, delta) for one underlying and expiry.
def _long(client, underlying: str, day: dt.date):
    found = _chain(client, underlying, day)
    return found["chain"].table, float(found["chain"].spot), chain_to_long(found["chain"].table)


class TemplateFill(BaseModel):
    template: str
    underlying: str = "NIFTY"
    expiry: str
    lots: int = Field(1, ge=1, le=100)
    gap: int = Field(2, ge=1, le=15, description="strangles and iron condors: sold strikes from ATM")
    wing: int = Field(2, ge=1, le=15, description="width of spreads and of the protective legs")
    far_expiry: str | None = Field(None, description="calendar spread: the bought leg's expiry")


class ChainLeg(BaseModel):
    underlying: str = "NIFTY"
    expiry: str
    strike: float
    option_type: str
    side: str = "BUY"
    lots: int = Field(1, ge=1, le=100)


class RuleLeg(BaseModel):
    underlying: str = "NIFTY"
    expiry: str
    rule: str = Field("atm", description="atm (ATM ± N), premium (closest Rs), delta (closest delta)")
    value: float = 0
    option_type: str = "CE"
    side: str = "BUY"
    lots: int = Field(1, ge=1, le=100)


# The templates: id, name and what each needs (gap, wing, far expiry).
@router.get("/templates")
def templates() -> dict:
    """{templates: [{id, name, needs: [gap | wing | far_expiry]}]}: the existing ones only."""
    return {"templates": [{"id": key, "name": name, "needs": list(TEMPLATE_NEEDS.get(key, ()))}
                          for key, name in TEMPLATES.items()],
            "gap_help": "Strangles and iron condors: how far the sold strikes are from ATM",
            "wing_help": "Width of spreads and of the protective legs"}


# "Fill legs from live chain".
@router.post("/templates/fill")
def fill_template(body: TemplateFill) -> dict:
    if body.template not in TEMPLATES:
        raise ApiError(f"Unknown template '{body.template}'. Templates: {', '.join(TEMPLATES)}")
    underlying = _underlying(body.underlying)
    client = _client()
    day = _date(body.expiry)
    _, spot, options = _long(client, underlying, day)
    far_day = far_options = None
    if body.template == "calendar_spread":
        if not body.far_expiry:
            raise ApiError("A calendar spread needs a far expiry (the bought leg)")
        far_day = _date(body.far_expiry, "far_expiry")
        if far_day <= day:
            raise ApiError("The far expiry must be after the near expiry")
        far_options = _long(client, underlying, far_day)[2]
    try:
        legs = build_template(body.template, options, spot, day, _lot(underlying), body.lots, body.gap, body.wing,
                              far_options, far_day)
    except ValueError as err:
        raise ApiError(str(err)) from None
    return {"template": body.template, "name": TEMPLATES[body.template], "legs": [leg_json(l) for l in legs]}


# One leg from a chain row (the LTP popover): premium = last traded price, with its IV.
@router.post("/legs/from-chain")
def leg_from_chain(body: ChainLeg) -> dict:
    underlying = _underlying(body.underlying)
    table = _long(_client(), underlying, _date(body.expiry))[0]
    try:
        leg = make_leg(table, underlying, _date(body.expiry), body.strike, body.option_type, body.side, body.lots,
                       _lot(underlying))
    except ValueError as err:
        raise ApiError(str(err)) from None
    return {"leg": leg_json(leg), "text": f"Added {leg.side} {leg.lots} lot {leg.strike:,.0f} {leg.option_type}"}


# One leg by a rule: ATM ± N strikes, the premium closest to Rs X, or the delta closest to X.
@router.post("/legs/by-rule")
def leg_by_rule(body: RuleLeg) -> dict:
    if body.rule not in RULES:
        raise ApiError(f"rule must be one of {', '.join(RULES)}")
    underlying = _underlying(body.underlying)
    day = _date(body.expiry)
    table, spot, options = _long(_client(), underlying, day)
    try:
        if body.rule == "atm":
            strike = atm_offset_strike(options["strike"].unique(), spot, int(body.value))
        elif body.rule == "premium":
            strike = strike_for_premium(options, body.option_type, body.value)
        else:
            strike = strike_for_delta(options, body.option_type, body.value)
        leg = make_leg(table, underlying, day, strike, body.option_type, body.side, body.lots, _lot(underlying))
    except ValueError as err:
        raise ApiError(str(err)) from None
    return {"leg": leg_json(leg), "text": f"Added {leg.side} {leg.option_type} {leg.strike:,.0f}"}


# ---------------------------------------------------------------- analysis and saving

class Analyse(BaseModel):
    underlying: str = "NIFTY"
    spot: float = Field(..., gt=0, description="index points: the centre of the chart")
    iv: float | None = Field(None, gt=0, description="ATM IV % for probability of profit (default: the legs' IV)")
    legs: list[dict] = Field(default_factory=list, description="rows of the legs table (incomplete rows are "
                                                               "reported in problems, not used)")


class SaveStrategy(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    underlying: str = "NIFTY"
    spot: float = Field(..., gt=0)
    template: str = "custom"
    legs: list[dict]


# The table's rows as Leg objects; rows that are not complete are reported (like the Streamlit page).
def rows_to_legs(rows: list[dict]) -> tuple[list[Leg], list[str]]:
    legs, problems = [], []
    for i, row in enumerate(rows, start=1):
        try:
            kind = str(row.get("option_type") or "").upper()
            strike = row.get("strike")
            iv = row.get("iv")
            legs.append(Leg(str(row.get("side") or ""), kind, None if kind == "FUT" or strike in (None, "") else
                            float(strike), _date(row.get("expiry") or "", "expiry"), int(row.get("lots") or 0),
                            float(row.get("entry_price") or 0), int(row.get("lot_size") or 0),
                            None if iv in (None, "") else float(iv)))
        except (ValueError, TypeError, ApiError) as err:
            if any(v not in (None, "") for v in row.values()):
                problems.append(f"Row {i} is not used: {getattr(err, 'message', err)}")
    return legs, problems


# Everything below the legs: tiles, Greeks, payoff lines, breakevens and margin.
@router.post("/analyse")
def analyse_legs(body: Analyse) -> dict:
    """payoff: prices (index points), expiry and today P&L in Rs, profit / loss areas (expiry P&L split at 0).
    max_profit / max_loss null = unlimited. risk_reward = max profit / max loss when both are limited."""
    underlying = _underlying(body.underlying)
    legs, problems = rows_to_legs(body.legs)
    if not legs:
        return {"legs": 0, "problems": problems, "result": None, "note": NOTE}
    now = dt.datetime.now(IST)
    iv = body.iv or DEFAULT_IV
    a = analyse(legs, body.spot, iv, now=now)
    try:
        client = _client()
    except ApiError:
        client = None
    margin = margin_for(legs, underlying, body.spot, client if client is not None and not client.is_demo else None)
    pnl = np.asarray(a["expiry_pnl"], dtype=float)
    net = a["net_premium"]
    g = a["greeks"]
    return {
        "legs": len(legs), "problems": problems, "note": NOTE,
        "result": {
            "max_profit": _num(a["max_profit"], 0), "max_loss": _num(a["max_loss"], 0),
            "risk_reward": _num(a["risk_reward"]), "pop_pct": _num(a["pop"] * 100, 1), "iv_used": round(iv, 1),
            "net_premium": round(abs(net), 0), "net_premium_kind": "received" if net >= 0 else "paid",
            "breakevens": [round(b, 0) for b in a["breakevens"]],
            "greeks": {"delta": round(g["delta"], 1), "gamma": round(g["gamma"], 3), "theta": round(g["theta"], 0),
                       "vega": round(g["vega"], 0)},
            "payoff": {"prices": [round(p, 2) for p in a["prices"]],
                       "expiry": [round(v, 2) for v in pnl], "today": [round(float(v), 2) for v in a["today_pnl"]],
                       "profit": [round(v, 2) if v >= 0 else 0 for v in pnl],
                       "loss": [round(v, 2) if v < 0 else 0 for v in pnl],
                       "spot": body.spot, "today_at_spot": round(float(payoff(legs, [body.spot], at=now)[0]), 2),
                       "x_title": f"{underlying} price (index points)"},
            "unlimited_loss_warning": ("Loss is unlimited if the underlying moves far past the sold calls. Always use "
                                       "a stop loss.") if a["max_loss"] is None else None,
            "margin": {"amount": round(margin["amount"], 0), "source": margin["source"], "note": margin["note"]},
        },
    }


# "Save to Strategy Library": returns its id (Backtest this / Paper trade open /...?strategy=<id>).
@router.post("/strategies")
def save(body: SaveStrategy, request: Request) -> dict:
    underlying = _underlying(body.underlying)
    if body.template not in TEMPLATES:
        raise ApiError(f"Unknown template '{body.template}'")
    legs, problems = rows_to_legs(body.legs)
    if problems:
        raise ApiError("; ".join(problems))
    if not legs:
        raise ApiError("Add at least one leg before saving")
    strikes = [leg.strike for leg in legs if leg.strike]
    try:                                   # the chain's strikes, so each leg is also saved as a rule like ATM+2
        client = _client()
        day = min(leg.expiry for leg in legs)
        if day in _expiries(client, underlying):
            strikes = list(_long(client, underlying, day)[2]["strike"].unique()) or strikes
    except Exception as err:
        log.info("Saving with the legs' own strikes (%s)", err)
    try:
        sid = save_strategy(body.name, legs, underlying, body.spot, strikes or [body.spot], body.template,
                            url=getattr(request.app.state, "url", None))
    except ValueError as err:
        raise ApiError(str(err)) from None
    except Exception as err:
        log.warning("Could not save the strategy: %s", err)
        raise ApiError("Could not save: the Strategy Library needs the database. Start PostgreSQL (and run "
                       "python scripts/init_db.py once) and try again.", 503) from None
    return {"id": sid, "name": body.name.strip(), "text": f"Saved '{body.name.strip()}' (id {sid}). It will appear "
                                                          "in module 10, Strategy Library."}

