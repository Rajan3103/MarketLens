"""Write frontend/explore/data.json: every number the 3D story at /explore draws (marketlens/explore_data.py).

    python scripts/build_explore_data.py            # reads prices from DATABASE_URL (only reads, never writes)
    python scripts/build_explore_data.py --demo     # the labelled DEMO prices, without the database

Run it again after downloading new prices, then commit frontend/explore/data.json.
"""
import argparse
import json
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from marketlens.explore_data import build  # noqa: E402

OUT = ROOT / "frontend" / "explore" / "data.json"


# Build the numbers and write them, then say what was used.
def main() -> int:
    parser = argparse.ArgumentParser(description="Write frontend/explore/data.json for the /explore story.")
    parser.add_argument("--demo", action="store_true", help="use the labelled DEMO prices, not the database")
    args = parser.parse_args()
    started = time.monotonic()
    data = build(demo=args.demo)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB) in {time.monotonic() - started:.0f} s")
    for part in ("momentum", "claim"):
        if data[part]["demo"]:
            print(f"  {part}: DEMO prices ({data[part]['problem'][:160]})")
        else:
            print(f"  {part}: stored prices")
    claim = data["claim"]
    print(f"  claim: claimed {claim['claimed_pct']} %, no costs {claim['no_costs_pct']} %, "
          f"with costs and tax {claim['with_costs_pct']} % ({claim['period'][0]} to {claim['period'][1]})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
