"""The numbers of the /explore story (marketlens/explore_data.py, scripts/build_explore_data.py): the JSON's shape,
template curves that are the sum of their legs, max profit / loss and breakevens, the DEMO label, and no writes."""
import importlib.util
import json
from pathlib import Path

import pytest
from sqlalchemy import event
from sqlalchemy.engine import Engine

from marketlens import explore_data as ed

ROOT = Path(__file__).resolve().parent.parent


# One build on the test database (no prices there, so DEMO), counting every SQL statement it sends.
@pytest.fixture
def build_on_test_db(db_url):
    statements = []

    def count(conn, cursor, statement, *args):
        statements.append(statement.strip().split()[0].upper())
    event.listen(Engine, "before_cursor_execute", count)
    try:
        data = ed.build(url=db_url)
    finally:
        event.remove(Engine, "before_cursor_execute", count)
    return data, statements


# The payoff part alone (no database): fast, used by most checks.
@pytest.fixture(scope="module")
def payoff():
    return ed.payoff_data()


def test_payoff_shape(payoff):
    assert len(payoff["grid"]) == ed.GRID_POINTS
    assert payoff["atm"] == 24_500 and payoff["lot_size"] == 65 and payoff["note"] == ed.PAYOFF_NOTE
    assert len(payoff["legs"]) == 2 * 2 * (2 * ed.STRIKES_EACH_SIDE + 1)
    assert set(payoff["templates"]) == set(ed.TEMPLATES)
    assert payoff["strikes"] == [24_500.0 + 50 * k for k in range(-5, 6)]
    for leg in payoff["legs"].values():
        assert len(leg["curve"]) == ed.GRID_POINTS and leg["premium"] > 0
        assert len(leg["at_strikes"]) == len(payoff["strikes"])
        assert round(leg["premium"] / 0.05, 6).is_integer()


# The page builds Custom curves by adding leg curves: that must give exactly the template curves.
def test_each_template_is_the_sum_of_its_legs(payoff):
    for name, template in payoff["templates"].items():
        summed = [sum(payoff["legs"][key]["curve"][i] for key in template["legs"]) for i in range(ed.GRID_POINTS)]
        assert summed == pytest.approx(template["curve"], abs=1e-6), name
        at_strikes = [sum(payoff["legs"][key]["at_strikes"][i] for key in template["legs"]) for i in range(11)]
        assert at_strikes == pytest.approx(template["at_strikes"], abs=1e-6), name


def test_max_profit_loss_and_breakevens(payoff):
    lot, atm, step = payoff["lot_size"], payoff["atm"], payoff["step"]
    legs = payoff["legs"]
    straddle = payoff["templates"]["short_straddle"]
    premium = legs["SELL-CE+0"]["premium"] + legs["SELL-PE+0"]["premium"]
    assert straddle["max_profit"] == pytest.approx(premium * lot)
    assert straddle["max_loss"] is None                                   # sold call: unlimited
    assert straddle["breakevens"] == pytest.approx([atm - premium, atm + premium], abs=0.05)

    condor = payoff["templates"]["iron_condor"]
    credit = (legs["SELL-CE+2"]["premium"] - legs["BUY-CE+4"]["premium"]
              + legs["SELL-PE-2"]["premium"] - legs["BUY-PE-4"]["premium"])
    assert condor["max_profit"] == pytest.approx(credit * lot)
    assert condor["max_loss"] == pytest.approx(-(2 * step - credit) * lot)
    assert condor["breakevens"] == pytest.approx([atm - 2 * step - credit, atm + 2 * step + credit], abs=0.05)


# The strike inspector: 11 calls ATM-5 .. ATM+5 on ladder rungs 0 .. 10, priced and with Greeks like the option chain.
def test_strike_inspector_numbers():
    from marketlens.options.pricing import RISK_FREE_RATE, greeks

    data = ed.strike_data()
    assert data["atm"] == 24_500 and data["spot"] == ed.SPOT and data["iv_pct"] == 14.2 and data["type"] == "CE"
    assert "sample" in data["note"]
    rows = data["strikes"]
    assert [r["offset"] for r in rows] == list(range(-5, 6))
    assert [r["rung"] for r in rows] == list(range(11))
    assert [r["strike"] for r in rows] == [24_500 + 50 * k for k in range(-5, 6)]
    for r in rows:
        g = greeks(ed.SPOT, r["strike"], ed.DAYS_LEFT / 365, RISK_FREE_RATE, ed.IV, "CE")
        assert r["delta"] == pytest.approx(g["delta"], abs=0.005)
        assert r["theta"] == pytest.approx(g["theta"], abs=0.005) and r["theta"] < 0
        assert r["premium"] == ed.sample_premium(r["strike"], "CE")
        assert r["oi"] > 0 and r["oi"] % 65 == 0 and r["oi_change"] % 65 == 0
    deltas = [r["delta"] for r in rows]
    assert deltas == sorted(deltas, reverse=True)                        # higher strike, smaller call delta
    assert max(rows, key=lambda r: r["oi"])["offset"] == 1               # most open interest just above ATM


# On the test database (no prices) both backtest parts fall back to the labelled DEMO prices, and nothing is written.
def test_build_reads_only_and_labels_demo(build_on_test_db):
    data, statements = build_on_test_db
    assert statements, "the builder should have tried to read prices"
    assert not {"INSERT", "UPDATE", "DELETE", "CREATE", "DROP", "ALTER", "TRUNCATE"} & set(statements)

    momentum = data["momentum"]
    assert momentum["demo"] is True and "DEMO" in momentum["note"]
    assert set(momentum["lines"]) == {"10", "20", "30"}
    assert 100 <= len(momentum["months"]) <= 140
    for line in momentum["lines"].values():
        assert len(line["values"]) == len(momentum["months"])
    assert momentum["nifty"] and len(momentum["nifty"]["values"]) > 100

    assert len(data["strikes"]["strikes"]) == 11
    claim = data["claim"]
    assert claim["demo"] is True and claim["claimed_pct"] == 670.0 and "claim" in claim["note"]
    assert claim["with_costs_pct"] <= claim["after_costs_pct"] <= claim["no_costs_pct"]
    assert claim["period"][0] >= "2016-11-01"
    ring = claim["ring"]
    assert ring["symbols"] == list(ed.RING) and len(ring["top"]) == 2 and set(ring["top"]) <= set(ring["symbols"])
    scores = ring["scores_pct"]
    assert ring["top"] == sorted(scores, key=scores.get, reverse=True)[:2]
    assert ring["as_of"] == claim["period"][1]
    json.dumps(data)                                                      # plain JSON, nothing else


# The script writes the file the page reads.
def test_script_writes_the_json(tmp_path, monkeypatch, capsys):
    spec = importlib.util.spec_from_file_location("build_explore_data", ROOT / "scripts" / "build_explore_data.py")
    script = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(script)
    monkeypatch.setattr(script, "ROOT", tmp_path)
    monkeypatch.setattr(script, "OUT", tmp_path / "data.json")
    monkeypatch.setattr(script, "build", lambda demo=False: {
        "payoff": {}, "momentum": {"demo": True, "problem": "x"},
        "claim": {"demo": True, "problem": "x", "claimed_pct": 670.0, "no_costs_pct": 1.0, "with_costs_pct": 0.5,
                  "period": ["2016-11-01", "2026-10-30"]}})
    monkeypatch.setattr("sys.argv", ["build_explore_data.py", "--demo"])
    assert script.main() == 0
    assert json.loads((tmp_path / "data.json").read_text(encoding="utf-8"))["claim"]["claimed_pct"] == 670.0
    assert "DEMO prices" in capsys.readouterr().out
