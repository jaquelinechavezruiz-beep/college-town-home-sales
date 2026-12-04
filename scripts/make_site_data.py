"""Make data/site_data.json, the data file the Part 2 site reads.

Reads data/college_town_home_sales.csv (never changes it) and keeps the columns
the site needs for Q1-Q10, the filters, the map and the table. ALL rows are
kept: Q2, Q3 and Q9 need rows outside the $10,000-$5,000,000 price scope, so the
price rule is applied by the site, not here.

Blank values are written as null (never 0). Text columns are read as text.
Uses only the Python standard library. Run from the repository root:

    python3 scripts/make_site_data.py
"""

import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "data" / "college_town_home_sales.csv"
OUTPUT = ROOT / "data" / "site_data.json"

COLUMNS = ["listing_id", "city", "state", "university", "latitude", "longitude",
           "miles_to_campus", "list_date", "contract_date", "sale_date",
           "sale_price", "beds", "baths", "year_built", "has_basement",
           "has_garage", "has_fireplace", "tax_annual_amount"]
NUMERIC = {"latitude", "longitude", "miles_to_campus", "sale_price", "beds",
           "baths", "year_built", "has_basement", "has_garage", "has_fireplace",
           "tax_annual_amount"}


def convert(column, text):
    if text == "":
        return None
    if column in NUMERIC:
        value = float(text)
        return int(value) if value.is_integer() else value
    return text


def main():
    rows = []
    with SOURCE.open(newline="", encoding="utf-8") as f:
        for r in csv.DictReader(f):
            rows.append([convert(c, r[c]) for c in COLUMNS])
    data = {"source": "data/college_town_home_sales.csv",
            "made_by": "scripts/make_site_data.py",
            "columns": COLUMNS, "rows": rows}
    with OUTPUT.open("w", encoding="utf-8") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"Wrote {len(rows)} rows to {OUTPUT.name} ({OUTPUT.stat().st_size/1e6:.1f} MB)")


if __name__ == "__main__":
    main()
