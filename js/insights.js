// Insights (P1) and Data & methods. Every number below is computed from the data when the page loads.
import { inScope, median, mean, groupBy, usd, int, pct, escapeHtml as h, joinList } from "./data.js";

const $ = (id) => document.getElementById(id);
const rankOf = (map) => { const v = [...map.values()].sort((a, b) => b - a); return (k) => v.indexOf(map.get(k)) + 1; };
const move = (n) => (n === 0 ? "No change" : n > 0 ? `Up ${n}` : `Down ${-n}`);

export function initInsights(rows, q3) {
  const valid = rows.filter(inScope);
  const low = rows.filter((r) => r.price < 10000), high = rows.filter((r) => r.price > 5000000);
  const top = rows.reduce((a, b) => (b.price > a.price ? b : a));
  const meanAll = new Map([...groupBy(rows, (r) => r.cityState)].map(([k, v]) => [k, mean(v.map((r) => r.price))]));
  const meanOk = new Map([...groupBy(valid, (r) => r.cityState)].map(([k, v]) => [k, mean(v.map((r) => r.price))]));
  const medAll = new Map([...groupBy(rows, (r) => r.cityState)].map(([k, v]) => [k, median(v.map((r) => r.price))]));
  const medOk = new Map([...groupBy(valid, (r) => r.cityState)].map(([k, v]) => [k, median(v.map((r) => r.price))]));
  const ra = rankOf(meanAll), ro = rankOf(meanOk), rma = rankOf(medAll), rmo = rankOf(medOk);
  const list = q3.list.map((c) => ({
    ...c, mean_drop: ((meanAll.get(c.name) - meanOk.get(c.name)) / meanAll.get(c.name)) * 100,
    medAll: medAll.get(c.name), medOk: medOk.get(c.name), medMove: rma(c.name) - rmo(c.name),
  }));
  const medianMovers = list.filter((c) => c.medMove !== 0).length;
  const biggestDrop = list.reduce((a, b) => (b.mean_drop > a.mean_drop ? b : a));
  const topCity = rows.filter((r) => r.price === top.price).map((r) => r.cityState)[0];
  const meanMovers = list.filter((c) => c.move !== 0);
  const unchanged = list.length - meanMovers.length;

  $("p1-text").innerHTML =
    `<p><strong>The problem:</strong> some prices in the data look wrong. ${int(low.length)} sales are under $10,000 and ${int(high.length)} are over $5,000,000. The range from $10,000 to $5,000,000 is a scope rule, not a claim that every price outside it is wrong. It removes clear errors, such as a $0 sale, and a few very high sales, some of which may be real luxury homes. The highest, ${usd(top.price)} in ${h(topCity)}, is an extreme outlier. ` +
    `<strong>My rule:</strong> keep only sales from $10,000 to $5,000,000, both included, and use that rule for every number except Q2, the all-rows ranking in Q3, and Q9, which the questions ask for with all rows. ` +
    `That removes ${int(low.length + high.length)} of ${int(rows.length)} rows (${pct(((low.length + high.length) / rows.length) * 100, { digits: 2 })}).</p>` +
    `<p><strong>The effect:</strong> medians barely care, but means do. With all rows, ${h(biggestDrop.name)}'s mean is ${usd(meanAll.get(biggestDrop.name))}; with the rule it is ${usd(meanOk.get(biggestDrop.name))}, ${pct(biggestDrop.mean_drop)} lower. ` +
    `The city ranking by mean changes for ${int(meanMovers.length)} of ${list.length} cities (${unchanged} stay put)` +
    (medianMovers === 0 ? `, while the ranking by median does not change for any city.` : `, against ${int(medianMovers)} cities for the ranking by median.`) +
    ` Without a stated rule, an average here would be driven by a handful of extreme sales.</p>`;

  const rowsHtml = [...list].sort((a, b) => a.rankValid - b.rankValid).map((c) =>
    `<tr><th scope="row" class="wrap">${h(c.name)}</th>` +
    `<td class="num">${int(c.outN)}</td>` +
    `<td class="num">${usd(c.meanAll)}</td><td class="num">${usd(c.meanValid)}</td>` +
    `<td class="num">${c.rankAll}</td><td class="num">${c.rankValid}${c.move === 0 ? "" : ` (${move(c.move).toLowerCase()})`}</td>` +
    `<td class="num hide-sm">${usd(c.medAll)}</td><td class="num hide-sm">${usd(c.medOk)}</td></tr>`).join("");
  $("p1-table").innerHTML =
    `<thead><tr><th scope="col">City</th><th scope="col" class="num">Sales removed</th><th scope="col" class="num">Mean, all rows</th><th scope="col" class="num">Mean, rule applied</th>` +
    `<th scope="col" class="num">Rank, all rows</th><th scope="col" class="num">Rank, rule applied</th>` +
    `<th scope="col" class="num hide-sm">Median, all rows</th><th scope="col" class="num hide-sm">Median, rule applied</th></tr></thead><tbody>${rowsHtml}</tbody>`;

  // ---------- Data & methods: counts ----------
  const count = (fn) => rows.filter(fn).length;
  const noDom = count((r) => r.dom === null), noBase = count((r) => r.basement === null), noGar = count((r) => r.garage === null), noFire = count((r) => r.fireplace === null);
  const noTax = count((r) => r.tax === null);
  const taxOk = valid.filter((r) => r.tax !== null && r.tax > 0 && r.tax < 0.1 * r.price).length;
  const noMiles = count((r) => r.miles === null), noDate = count((r) => r.year === null), noBeds = count((r) => r.beds === null);
  const dups = [...groupBy(rows, (r) => r.id)].filter(([, v]) => v.length > 1).length;
  $("m-rows").textContent = int(rows.length);
  $("m-valid").textContent = int(valid.length);
  $("m-removed").textContent = int(rows.length - valid.length);
  $("m-dom").textContent = int(noDom);
  $("m-dom-pct").textContent = pct((noDom / rows.length) * 100);
  $("m-feat").textContent = `${int(noBase)} for basement, ${int(noGar)} for garage and ${int(noFire)} for fireplace`;
  $("m-tax").textContent = `${int(noTax)} rows have no tax amount; ${int(taxOk)} of the ${int(valid.length)} valid-price rows pass the Q6 tax rule`;
  $("m-other").textContent = `${int(noMiles)} rows have no distance to campus, ${int(noDate)} have no sale date and ${int(noBeds)} have no bedroom count`;
  $("m-ids").textContent = dups === 0 ? `All ${int(rows.length)} listing IDs are different.` : `${int(dups)} listing IDs repeat.`;
}
