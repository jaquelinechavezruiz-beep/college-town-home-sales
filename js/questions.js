// Q1-Q6: always the full dataset, never the site's filters.
import { inScope, median, mean, sum, groupBy } from "./data.js";

const byValueDesc = (key) => (a, b) => b[key] - a[key] || a.name.localeCompare(b.name);
const topTies = (list, key, dir) => {      // every item equal to the max (dir = 1) or the min (dir = -1)
  const best = list.map((x) => x[key]).reduce((m, v) => (dir * v > dir * m ? v : m));
  return list.filter((x) => x[key] === best);
};

// Q1. Median sale price of every city (valid prices).
export function q1(rows) {
  const valid = rows.filter(inScope);
  const list = [...groupBy(valid, (r) => r.cityState)].map(([name, rs]) => ({
    name, n: rs.length, median: median(rs.map((r) => r.price)),
  })).sort(byValueDesc("median"));
  return { list, winners: topTies(list, "median", 1), nRows: valid.length };
}

// Q2. All rows: (mean - median) / median for every city.
export function q2(rows) {
  const list = [...groupBy(rows, (r) => r.cityState)].map(([name, rs]) => {
    const prices = rs.map((r) => r.price);
    const m = mean(prices), md = median(prices);
    return { name, n: rs.length, mean: m, median: md, gap: ((m - md) / md) * 100 };
  }).sort(byValueDesc("gap"));
  const winners = topTies(list, "gap", 1);
  // The cause: the single highest sale in the top city, and the mean without it
  const top = winners[0];
  const cityRows = rows.filter((r) => r.cityState === top.name);
  const biggest = cityRows.reduce((a, b) => (b.price > a.price ? b : a));
  const others = cityRows.filter((r) => r !== biggest).map((r) => r.price);
  const meanWithout = mean(others);
  const gapWithout = ((meanWithout - median(others)) / median(others)) * 100;
  const biggestIsDatasetMax = rows.every((r) => r.price <= biggest.price);
  return { list, winners, top, biggest, biggestIsDatasetMax, meanWithout, gapWithout, nRows: rows.length };
}

// Q3. Rank cities by mean price: all rows vs valid prices only. Rank 1 = highest mean.
export function q3(rows) {
  const valid = rows.filter(inScope);
  const meanOf = (rs) => new Map([...groupBy(rs, (r) => r.cityState)].map(([k, v]) => [k, mean(v.map((r) => r.price))]));
  const all = meanOf(rows), ok = meanOf(valid);
  const rankOf = (m) => {
    const sorted = [...m.values()].sort((a, b) => b - a);
    return (name) => sorted.indexOf(m.get(name)) + 1;   // ties share the best rank
  };
  const rAll = rankOf(all), rOk = rankOf(ok);
  const list = [...all.keys()].map((name) => ({
    name, meanAll: all.get(name), meanValid: ok.get(name),
    rankAll: rAll(name), rankValid: rOk(name),
  }));
  list.forEach((c) => {
    c.move = c.rankAll - c.rankValid;                            // + = moves up with the price rule
    const out = rows.filter((r) => r.cityState === c.name && !inScope(r));   // sales the price rule removes
    c.outN = out.length;
    c.outMax = out.length ? Math.max(...out.map((r) => r.price)) : null;
  });
  list.sort((a, b) => a.rankValid - b.rankValid);
  return { list, movers: list.filter((c) => c.move !== 0).sort((a, b) => b.rankAll - a.rankAll) };
}

// Q4. Percent change in median price per campus area, 2024 -> 2025 (valid prices).
export function q4(rows) {
  const valid = rows.filter((r) => inScope(r) && (r.year === 2024 || r.year === 2025));
  const list = [];
  for (const [name, rs] of groupBy(valid, (r) => r.campus)) {
    const p24 = median(rs.filter((r) => r.year === 2024).map((r) => r.price));
    const p25 = median(rs.filter((r) => r.year === 2025).map((r) => r.price));
    if (p24 === null || p25 === null) continue;
    list.push({ name, p24, p25, change: ((p25 - p24) / p24) * 100 });
  }
  list.sort(byValueDesc("change"));
  return { list, largest: topTies(list, "change", 1), decreases: list.filter((c) => c.change < 0) };
}

// Q5. Median days on market per campus area (valid prices, rows with both dates).
export function q5(rows) {
  const valid = rows.filter((r) => inScope(r) && r.dom !== null);
  const list = [...groupBy(valid, (r) => r.campus)].map(([name, rs]) => ({
    name, n: rs.length, median: median(rs.map((r) => r.dom)),
  })).sort(byValueDesc("median"));
  return { list, slowest: topTies(list, "median", 1), fastest: topTies(list, "median", -1) };
}

// Q6. Total annual tax / total sale price per campus area (valid price, 0 < tax < 10% of price).
export function q6(rows) {
  const ok = rows.filter((r) => inScope(r) && r.tax !== null && r.tax > 0 && r.tax < 0.1 * r.price);
  const list = [...groupBy(ok, (r) => r.campus)].map(([name, rs]) => {
    const tax = sum(rs.map((r) => r.tax)), price = sum(rs.map((r) => r.price));
    return { name, n: rs.length, tax, price, rate: (tax / price) * 100 };
  }).sort(byValueDesc("rate"));
  return { list, highest: topTies(list, "rate", 1), lowest: topTies(list, "rate", -1) };
}

// ---- Q7 to Q10: they depend on settings a visitor chooses ----

// Q7. Exactly `beds` bedrooms (valid prices): median sale price of every city that has such sales.
export function q7(rows, beds) {
  const valid = rows.filter((r) => inScope(r) && r.beds === beds);
  const list = [...groupBy(valid, (r) => r.cityState)].map(([name, rs]) => ({
    name, n: rs.length, median: median(rs.map((r) => r.price)),
  })).sort((a, b) => a.median - b.median || a.name.localeCompare(b.name));
  const all = [...new Set(rows.map((r) => r.cityState))].sort();
  return { beds, list, lowest: list.length ? topTies(list, "median", -1) : [], highest: list.length ? topTies(list, "median", 1) : [],
           without: all.filter((c) => !list.some((x) => x.name === c)), nRows: valid.length };
}

// Q8. Price from pmin to pmax, both ends included (null = no limit). The $10,000 to $5,000,000 scope always applies.
// Days on market = contract date minus list date; rows missing either date are not used.
export function q8(rows, pmin, pmax) {
  const valid = rows.filter((r) => inScope(r) && r.dom !== null && (pmin === null || r.price >= pmin) && (pmax === null || r.price <= pmax));
  const list = [...groupBy(valid, (r) => r.cityState)].map(([name, rs]) => ({
    name, n: rs.length, median: median(rs.map((r) => r.dom)),
  })).sort((a, b) => a.median - b.median || a.name.localeCompare(b.name));
  return { list, fastest: list.length ? topTies(list, "median", -1) : [], slowest: list.length ? topTies(list, "median", 1) : [], nRows: valid.length };
}

// Q9. Sales per month for one city and year. Uses every row with a sale date (no price rule).
export function q9(rows, city, year) {
  const counts = Array(12).fill(0);
  for (const r of rows) if (r.cityState === city && r.year === year) counts[r.month - 1]++;
  const total = sum(counts), top = Math.max(...counts);
  return { counts, total, top, peaks: total ? counts.map((c, i) => (c === top ? i + 1 : 0)).filter(Boolean) : [], emptyMonths: counts.filter((c) => c === 0).length };
}

// Q10. Median distance to campus for one campus area, a maximum budget and a minimum number of bedrooms.
export function q10(rows, campus, budget, minBeds) {
  const valid = rows.filter((r) => inScope(r) && r.campus === campus && r.miles !== null && r.price <= budget && r.beds !== null && r.beds >= minBeds);
  const miles = valid.map((r) => r.miles);
  return { n: valid.length, median: valid.length ? median(miles) : null, miles, min: valid.length ? Math.min(...miles) : null, max: valid.length ? Math.max(...miles) : null };
}
