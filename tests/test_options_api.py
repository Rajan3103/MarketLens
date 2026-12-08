"""The Option Chain & Strategy Builder routes (marketlens/api/routes/options.py) with a made-up DEMO chain: no
internet (the DEMO client gets a fixed spot and VIX) and no database (saving is checked to fail politely; the
real save is tested in test_strategies.py)."""
import datetime as dt

import pytest
from fastapi.testclient import TestClient

from marketlens import config
from marketlens.api import main as api_main
from marketlens.api.routes import options as routes
from marketlens.broker.candles import IST
from marketlens.broker.demo_data import DemoDataClient
from marketlens.options.chain import chain_summary
from marketlens.options.strategies import TEMPLATES, Leg, analyse

NO_DB = "postgresql+psycopg://u@127.0.0.1:9/x"
SPOT = 25010


# A DEMO client with a fixed spot and VIX at 11:00 today (so no expiry has passed).
def demo_client():
    now = dt.datetime.now(IST).replace(hour=11, minute=0, second=0, microsecond=0)
    return DemoDataClient(spots={"NIFTY": SPOT, "BANKNIFTY": 56000}, vix=14, now=now)


@pytest.fixture
def client(monkeypatch):
    routes.CACHE.clear()
    made = demo_client()
    monkeypatch.setattr(routes, "_client", lambda: made)
    monkeypatch.setattr(routes, "_lot", lambda underlying: {"NIFTY": 65, "BANKNIFTY": 30}.get(underlying, 20))
    yield TestClient(api_main.create_app(url=NO_DB))
    routes.CACHE.clear()


# The nearest expiry the DEMO client offers.
def first_expiry(client) -> str:
    return client.get("/api/options/expiries").json()["expiries"][0]["date"]


def test_underlyings_and_expiries(client):
    body = client.get("/api/options/underlyings").json()
    assert [u["name"] for u in body["underlyings"]] == ["NIFTY", "BANKNIFTY", "FINNIFTY", "SENSEX"]
    assert body["underlyings"][0]["lot_size"] == 65 and body["demo"] is True and "DEMO DATA" in body["demo_text"]
    days = client.get("/api/options/expiries", params={"underlying": "nifty"}).json()["expiries"]
    first = dt.date.fromisoformat(days[0]["date"])
    assert days[0]["weekday"] == f"{first:%A}" and days[0]["label"] == f"{first:%a %d-%b-%Y}"
    assert [d["date"] for d in days] == sorted(d["date"] for d in days)
    wrong = client.get("/api/options/expiries", params={"underlying": "XYZ"})
    assert wrong.status_code == 400 and "NIFTY" in wrong.json()["error"]


# The cards are chain_summary's numbers; the rows are ATM ± width with the ITM / ATM flags.
def test_chain_cards_rows_and_flags(client):
    expiry = first_expiry(client)
    body = client.get("/api/options/chain", params={"underlying": "NIFTY", "expiry": expiry, "width": 5}).json()
    chain = demo_client().get_option_chain("NIFTY", dt.date.fromisoformat(expiry))
    expected = chain_summary(chain.table, chain.spot, dt.date.fromisoformat(expiry))
    s = body["summary"]
    assert s["atm"] == expected["atm"] and s["max_pain"] == expected["max_pain"]
    assert s["pcr"] == pytest.approx(expected["pcr"], abs=0.01)
    assert s["straddle"] == pytest.approx(expected["straddle"], abs=0.01)
    assert "68% chance" in s["expected_move_help"]
    rows = body["rows"]
    assert len(rows) == 11 and sum(r["is_atm"] for r in rows) == 1 and rows[5]["strike"] == s["atm"]
    for r in rows:
        assert r["ce_itm"] == (r["strike"] < body["spot"]) and r["pe_itm"] == (r["strike"] > body["spot"])
    assert body["max_oi"] == max(max(r["ce_oi"], r["pe_oi"]) for r in rows)
    assert body["lot_size"] == 65 and body["demo"] is True and "Lot size 65" in body["caption"]
    assert body["expiry_label"].startswith(f"{dt.date.fromisoformat(expiry):%a}")


def test_chain_checks_its_inputs(client):
    assert client.get("/api/options/chain", params={"width": 4}).status_code == 400          # slider is 5 to 20
    assert client.get("/api/options/chain", params={"width": 21}).status_code == 400
    bad = client.get("/api/options/chain", params={"expiry": "2020-01-02"})
    assert bad.status_code == 400 and "is not an expiry of NIFTY" in bad.json()["error"]
    assert client.get("/api/options/chain", params={"expiry": "soon"}).status_code == 400


# Refresh fetches again; otherwise the chain is kept 30 seconds.
def test_chain_is_kept_until_refresh(client, monkeypatch):
    calls = []
    made = demo_client()
    original = made.get_option_chain
    monkeypatch.setattr(made, "get_option_chain", lambda u, e: calls.append(u) or original(u, e))
    monkeypatch.setattr(routes, "_client", lambda: made)
    for _ in range(3):
        client.get("/api/options/chain")
    assert len(calls) == 1
    client.get("/api/options/chain", params={"refresh": "true"})
    assert len(calls) == 2


# Only the existing templates, with what each needs.
def test_templates_list(client):
    body = client.get("/api/options/templates").json()
    assert [t["id"] for t in body["templates"]] == list(TEMPLATES)
    needs = {t["id"]: t["needs"] for t in body["templates"]}
    assert needs["calendar_spread"] == ["far_expiry"] and needs["iron_condor"] == ["gap", "wing"]
    assert needs["long_straddle"] == [] and "ATM" in body["gap_help"]


def test_fill_templates(client):
    expiry = first_expiry(client)
    body = client.post("/api/options/templates/fill", json={"template": "short_strangle", "expiry": expiry,
                                                             "lots": 2, "gap": 3}).json()
    legs = body["legs"]
    assert [(l["side"], l["option_type"]) for l in legs] == [("SELL", "CE"), ("SELL", "PE")]
    assert legs[0]["strike"] - legs[1]["strike"] == 6 * 50 and all(l["lots"] == 2 and l["lot_size"] == 65 for l in legs)
    assert client.post("/api/options/templates/fill", json={"template": "custom", "expiry": expiry}).json()["legs"] == []
    unknown = client.post("/api/options/templates/fill", json={"template": "jade_lizard", "expiry": expiry})
    assert unknown.status_code == 400 and "Unknown template" in unknown.json()["error"]


def test_calendar_spread_needs_a_later_expiry(client):
    days = [d["date"] for d in client.get("/api/options/expiries").json()["expiries"]]
    no_far = client.post("/api/options/templates/fill", json={"template": "calendar_spread", "expiry": days[0]})
    assert no_far.status_code == 400 and "far expiry" in no_far.json()["error"]
    legs = client.post("/api/options/templates/fill", json={"template": "calendar_spread", "expiry": days[0],
                                                             "far_expiry": days[1]}).json()["legs"]
    assert [l["expiry"] for l in legs] == days[:2] and legs[0]["strike"] == legs[1]["strike"]
    backwards = client.post("/api/options/templates/fill", json={"template": "calendar_spread", "expiry": days[1],
                                                                  "far_expiry": days[0]})
    assert backwards.status_code == 400


# The LTP popover: the leg takes the chain's price and IV.
def test_leg_from_chain(client):
    expiry = first_expiry(client)
    chain = client.get("/api/options/chain", params={"expiry": expiry}).json()
    atm_row = next(r for r in chain["rows"] if r["is_atm"])
    body = client.post("/api/options/legs/from-chain", json={"expiry": expiry, "strike": atm_row["strike"],
                                                              "option_type": "PE", "side": "SELL", "lots": 2}).json()
    leg = body["leg"]
    assert leg["entry_price"] == atm_row["pe_ltp"] and leg["iv"] == atm_row["pe_iv"] and leg["lots"] == 2
    assert body["text"].startswith("Added SELL 2 lot")
    missing = client.post("/api/options/legs/from-chain", json={"expiry": expiry, "strike": 1, "option_type": "CE"})
    assert missing.status_code == 400 and "not in this chain" in missing.json()["error"]


def test_leg_by_rule(client):
    expiry = first_expiry(client)
    atm = client.get("/api/options/chain", params={"expiry": expiry}).json()["summary"]["atm"]
    up2 = client.post("/api/options/legs/by-rule", json={"expiry": expiry, "rule": "atm", "value": 2}).json()
    assert up2["leg"]["strike"] == atm + 100
    cheap = client.post("/api/options/legs/by-rule", json={"expiry": expiry, "rule": "premium", "value": 50,
                                                            "option_type": "PE"}).json()["leg"]
    table = demo_client().get_option_chain("NIFTY", dt.date.fromisoformat(expiry)).table
    gaps = (table["pe_ltp"] - 50).abs()
    assert cheap["option_type"] == "PE" and cheap["strike"] == table.loc[gaps.idxmin(), "strike"]
    delta = client.post("/api/options/legs/by-rule", json={"expiry": expiry, "rule": "delta", "value": 0.2}).json()
    assert delta["leg"]["strike"] > atm
    far = client.post("/api/options/legs/by-rule", json={"expiry": expiry, "rule": "atm", "value": 99})
    assert far.status_code == 400 and "outside the strikes" in far.json()["error"]
    assert client.post("/api/options/legs/by-rule", json={"expiry": expiry, "rule": "gamma"}).status_code == 400


# The analysis is strategies.analyse's numbers; incomplete rows are reported, not used.
def test_analyse_matches_the_python_maths(client):
    expiry = (dt.date.today() + dt.timedelta(days=10)).isoformat()
    rows = [{"side": "SELL", "option_type": "CE", "strike": 25100, "expiry": expiry, "lots": 1, "lot_size": 65,
             "entry_price": 120, "iv": 14},
            {"side": "SELL", "option_type": "PE", "strike": 24900, "expiry": expiry, "lots": 1, "lot_size": 65,
             "entry_price": 110, "iv": 14},
            {"side": "BUY", "option_type": "CE", "strike": None, "expiry": "", "lots": None}]
    body = client.post("/api/options/analyse", json={"underlying": "NIFTY", "spot": SPOT, "iv": 14, "legs": rows}).json()
    assert body["legs"] == 2 and body["problems"] == ["Row 3 is not used: expiry must be a date like 2026-12-29 (not '')"]
    r = body["result"]
    legs = [Leg("SELL", "CE", 25100, dt.date.fromisoformat(expiry), 1, 120, 65, 14),
            Leg("SELL", "PE", 24900, dt.date.fromisoformat(expiry), 1, 110, 65, 14)]
    a = analyse(legs, SPOT, 14)
    assert r["max_profit"] == round(a["max_profit"]) == 230 * 65 and r["max_loss"] is None     # sold call: unlimited
    assert r["unlimited_loss_warning"] and r["risk_reward"] is None
    assert r["net_premium"] == 230 * 65 and r["net_premium_kind"] == "received"
    assert r["breakevens"] == [round(b) for b in a["breakevens"]] == [24670, 25330]
    assert r["pop_pct"] == pytest.approx(a["pop"] * 100, abs=0.1)
    p = r["payoff"]
    assert len(p["prices"]) == len(p["expiry"]) == len(p["today"]) == len(p["profit"]) == len(p["loss"])
    assert all(v >= 0 for v in p["profit"]) and all(v <= 0 for v in p["loss"]) and p["spot"] == SPOT
    assert r["margin"]["source"] == "approximate" and r["margin"]["amount"] > 0


def test_analyse_with_no_legs(client):
    body = client.post("/api/options/analyse", json={"spot": SPOT, "legs": []}).json()
    assert body["result"] is None and body["legs"] == 0
    assert client.post("/api/options/analyse", json={"spot": 0, "legs": []}).status_code == 400


# Saving needs the database: without one the answer says so (503), never a server error.
def test_save_without_database(client):
    expiry = first_expiry(client)
    legs = client.post("/api/options/templates/fill", json={"template": "long_straddle", "expiry": expiry}).json()["legs"]
    answer = client.post("/api/options/strategies", json={"name": "Straddle", "spot": SPOT, "legs": legs})
    assert answer.status_code == 503 and "needs the database" in answer.json()["error"]
    empty = client.post("/api/options/strategies", json={"name": "Nothing", "spot": SPOT, "legs": []})
    assert empty.status_code == 400 and "at least one leg" in empty.json()["error"]


# With DEMO_MODE=false and no keys the chain routes say "Dhan key not set" (503), not a crash.
def test_key_not_set(monkeypatch):
    routes.CACHE.clear()
    for name, value in {"DHAN_CLIENT_ID": "", "DHAN_ACCESS_TOKEN": "", "DEMO_MODE": False}.items():
        monkeypatch.setattr(config, name, value)
    client = TestClient(api_main.create_app(url=NO_DB))
    for path in ("/api/options/underlyings", "/api/options/expiries", "/api/options/chain"):
        answer = client.get(path)
        assert answer.status_code == 503 and "Dhan key not set" in answer.json()["error"], path
