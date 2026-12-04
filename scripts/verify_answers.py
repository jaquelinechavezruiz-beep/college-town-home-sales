"""Check the Q1-Q6 answers two independent ways and print them.

Way A: pandas on data/college_town_home_sales.csv.
Way B: plain Python on data/site_data.json (what the site will read).
Prints the tables and says whether the two ways agree. Writes nothing.

    python3 scripts/verify_answers.py
"""
import json, statistics, sys
from datetime import date
from pathlib import Path
import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
LO, HI = 10_000, 5_000_000

# ---------- Way A: pandas on the CSV ----------
df = pd.read_csv(ROOT/"data/college_town_home_sales.csv",
                 dtype={"zipcode": str, "county_fips": str, "parcel_number": str})
df["cs"] = df["city"] + ", " + df["state"]
df["year"] = pd.to_datetime(df["sale_date"]).dt.year
df["dom"] = (pd.to_datetime(df["contract_date"]) - pd.to_datetime(df["list_date"])).dt.days
v = df[(df.sale_price >= LO) & (df.sale_price <= HI)]

A = {}
A["q1"] = v.groupby("cs").sale_price.median()
g = df.groupby("cs").sale_price
A["q2"] = pd.DataFrame({"mean": g.mean(), "median": g.median()})
A["q2"]["gap_pct"] = (A["q2"]["mean"] - A["q2"]["median"]) / A["q2"]["median"] * 100
m_all, m_val = df.groupby("cs").sale_price.mean(), v.groupby("cs").sale_price.mean()
A["q3"] = pd.DataFrame({"mean_all": m_all, "mean_valid": m_val})
A["q3"]["rank_all"] = A["q3"].mean_all.rank(ascending=False, method="min").astype(int)
A["q3"]["rank_valid"] = A["q3"].mean_valid.rank(ascending=False, method="min").astype(int)
med = v[v.year.isin([2024, 2025])].groupby(["university", "year"]).sale_price.median().unstack()
A["q4"] = med.assign(pct=(med[2025] - med[2024]) / med[2024] * 100)
A["q5"] = v.dropna(subset=["dom"]).groupby("university").dom.agg(["median", "count"])
t = v[(v.tax_annual_amount > 0) & (v.tax_annual_amount < 0.1 * v.sale_price)]
s = t.groupby("university")[["tax_annual_amount", "sale_price"]].sum()
A["q6"] = s.assign(pct=s.tax_annual_amount / s.sale_price * 100)
A["q6"]["n"] = t.groupby("university").size()

# ---------- Way B: plain Python on the site JSON ----------
J = json.load(open(ROOT/"data/site_data.json"))
ix = {c: i for i, c in enumerate(J["columns"])}
rows = [{c: r[i] for c, i in ix.items()} for r in J["rows"]]
for r in rows:
    r["cs"] = f'{r["city"]}, {r["state"]}'
    r["year"] = int(r["sale_date"][:4]) if r["sale_date"] else None
    r["dom"] = ((date.fromisoformat(r["contract_date"]) - date.fromisoformat(r["list_date"])).days
                if r["list_date"] and r["contract_date"] else None)
val = [r for r in rows if LO <= r["sale_price"] <= HI]
def by(rs, k):
    d = {}
    for r in rs: d.setdefault(r[k], []).append(r)
    return d
med_ = statistics.median
B = {}
B["q1"] = {k: med_(x["sale_price"] for x in rs) for k, rs in by(val, "cs").items()}
B["q2"] = {k: (statistics.mean(x["sale_price"] for x in rs), med_(x["sale_price"] for x in rs))
           for k, rs in by(rows, "cs").items()}
B["q4"] = {}
for u, rs in by(val, "university").items():
    m = {y: med_(x["sale_price"] for x in rs if x["year"] == y) for y in (2024, 2025)}
    B["q4"][u] = (m[2025] - m[2024]) / m[2024] * 100
B["q5"] = {u: med_(x["dom"] for x in rs if x["dom"] is not None) for u, rs in by(val, "university").items()}
B["q6"] = {}
for u, rs in by(val, "university").items():
    ok = [x for x in rs if x["tax_annual_amount"] is not None and 0 < x["tax_annual_amount"] < 0.1*x["sale_price"]]
    B["q6"][u] = sum(x["tax_annual_amount"] for x in ok) / sum(x["sale_price"] for x in ok) * 100

def close(a, b): return abs(a - b) < 1e-6
ok = (all(close(A["q1"][k], B["q1"][k]) for k in B["q1"]) and
      all(close(A["q2"].loc[k, "mean"], B["q2"][k][0]) and close(A["q2"].loc[k, "median"], B["q2"][k][1]) for k in B["q2"]) and
      all(close(A["q4"].loc[k, "pct"], B["q4"][k]) for k in B["q4"]) and
      all(close(A["q5"].loc[k, "median"], B["q5"][k]) for k in B["q5"]) and
      all(close(A["q6"].loc[k, "pct"], B["q6"][k]) for k in B["q6"]))

# Percentages are computed from unrounded values and rounded ONCE, to one decimal,
# only when printed. 'full' shows more decimals so near-ties at the rounding edge are visible.
def pct1(x): return f"{x:.1f}%"
def pct_full(x): return f"{x:.4f}%"
print("\n== Final percentages (unrounded value -> one decimal, rounded once) ==")
for name, series in (("Q2 gap", A["q2"]["gap_pct"]), ("Q4 change", A["q4"]["pct"]), ("Q6 tax rate", A["q6"]["pct"])):
    print(f"-- {name}")
    for k, x in series.sort_values(ascending=False).items():
        print(f"  {k:50s} {pct_full(x):>12s}  ->  {pct1(x)}")

pd.set_option("display.width", 200); pd.set_option("display.float_format", lambda x: f"{x:,.2f}")
print("rows:", len(df), "valid:", len(v))
for k in ["q1", "q2", "q3", "q4", "q5", "q6"]:
    print(f"\n== {k} =="); print(A[k].sort_values(A[k].columns[-1] if k not in ("q1",) else A[k].name, ascending=False) if k != "q1" else A[k].sort_values(ascending=False))
print("\nPandas and plain-Python results agree:", ok)
sys.exit(0 if ok else 1)
