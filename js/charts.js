// Draws the Q1-Q6 charts with Chart.js and writes each written answer.
// Charts read their colors from the CSS variables, so they follow light and dark mode.
import { usd, int, pct, days, MINUS, shortCampus, escapeHtml as h, joinList } from "./data.js";

export const charts = {};                     // canvas id -> Chart, so a redraw can destroy the old one
let P = {};                            // current palette

export function readPalette() {
  const s = getComputedStyle(document.documentElement);
  const g = (n) => s.getPropertyValue(n).trim();
  P = { text: g("--text"), muted: g("--muted"), grid: g("--grid"), surface: g("--surface"),
        border: g("--border"), quiet: g("--quiet"), primary: g("--primary"),
        accent: g("--accent"), accent2: g("--accent2"), negative: g("--negative"), aquaLight: g("--aqua-light") };
  Chart.defaults.font.family = '"Inter", system-ui, sans-serif';
  Chart.defaults.font.size = 12;
  Chart.defaults.color = P.muted;
  Chart.defaults.borderColor = P.grid;
}

export const palette = () => P;     // current theme colors
export const isNarrow = () => window.matchMedia("(max-width: 600px)").matches;
const $ = (id) => document.getElementById(id);

export function legend(id, items) {
  $(id).innerHTML = items.map((i) => `<li><span class="swatch" style="background:${i.color}"></span>${h(i.label)}</li>`).join("");
}

export function make(id, height, config, label) {
  if (charts[id]) charts[id].destroy();
  const canvas = $(id);
  const figure = canvas.closest("figure");
  let heading = figure.querySelector(".chart-title");
  if (!heading) {                      // chart title: plain HTML so it wraps on small screens
    heading = document.createElement("h3");
    heading.className = "chart-title";
    figure.prepend(heading);
  }
  heading.textContent = config.options.plugins.title.text;
  config.options.plugins.title.display = false;
  canvas.parentElement.style.height = height + "px";
  canvas.setAttribute("aria-label", label);
  charts[id] = new Chart(canvas, config);
}

// Options shared by every chart: title, axis titles, tooltip style, no built-in legend
export const axisUsd = (v) => {                // $500,000 on wide screens, $500K on phones
  if (!isNarrow()) return usd(v);
  return v >= 1e6 ? "$" + +(v / 1e6).toFixed(2) + "M" : v >= 1e3 ? "$" + +(v / 1e3).toFixed(0) + "K" : "$" + v;
};
export const wrap = (name, max = 15) => {      // split a long label into lines, for phones
  if (!isNarrow() || name.length <= max) return name;
  const lines = [""];
  for (const word of name.split(" ")) {
    const cur = lines[lines.length - 1];
    if (cur && (cur + " " + word).length > max) lines.push(word); else lines[lines.length - 1] = cur ? cur + " " + word : word;
  }
  return lines;
};

export function base({ title, xTitle, xTitleShort, yTitle, horizontal = true, tooltip, layout }) {
  if (isNarrow() && xTitleShort) xTitle = xTitleShort;
  const axisTitle = (text) => ({ display: !!text, text, color: P.muted, font: { weight: 600 } });
  return {
    indexAxis: horizontal ? "y" : "x",
    responsive: true,
    maintainAspectRatio: false,
    layout: layout || { padding: { right: isNarrow() ? 36 : 8 } },
    plugins: {
      legend: { display: false },
      title: { display: true, text: title, color: P.text, font: { size: 14, weight: 700 }, padding: { bottom: 14 } },
      tooltip: Object.assign({
        backgroundColor: P.surface, titleColor: P.text, bodyColor: P.text,
        borderColor: P.border, borderWidth: 1, padding: 10, cornerRadius: 6, displayColors: false,
        titleFont: { weight: 700 },
        // solid and instant, so it never shows through to labels underneath
        animation: { duration: 0 }, animations: { numbers: { duration: 0 }, opacity: { duration: 0 } },
      }, tooltip),
      datalabels: { display: false },
    },
    scales: {
      x: { title: axisTitle(xTitle), grid: { color: P.grid }, ticks: { color: P.muted } },
      y: { title: axisTitle(yTitle), grid: { display: false }, ticks: { color: P.text, autoSkip: false, font: { size: isNarrow() ? 11 : 12 } } },
    },
  };
}

export const endLabel = (formatter, extra) => Object.assign({
  display: true, anchor: "end", align: "end", color: P.text, font: { weight: 600, size: 11 }, formatter,
  clip: false,
}, extra);

// ---------- Q1: bar chart, median price per city ----------
function drawQ1(r) {
  const win = new Set(r.winners.map((w) => w.name));
  $("q1-answer").innerHTML = r.winners.length === 1
    ? `<strong>${h(r.winners[0].name)}</strong> has the highest median sale price, <strong>${usd(r.winners[0].median)}</strong>, based on ${int(r.winners[0].n)} sales. ` +
      `The lowest is ${h(r.list.at(-1).name)} at ${usd(r.list.at(-1).median)}.`
    : `${joinList(r.winners.map((w) => `<strong>${h(w.name)}</strong>`))} tie for the highest median sale price, <strong>${usd(r.winners[0].median)}</strong>.`;
  $("q1-note").textContent = `${int(r.nRows)} sales with a sale price from $10,000 to $5,000,000. Median of every city.`;
  legend("q1-legend", [{ color: P.accent, label: "Highest median" }, { color: P.quiet, label: "Other cities" }]);
  const o = base({ title: "Median sale price by city", xTitle: "Median sale price (US dollars)", xTitleShort: "Median sale price", yTitle: "City",
    tooltip: { callbacks: { label: (c) => `Median: ${usd(c.parsed.x)}`, afterLabel: (c) => `${int(r.list[c.dataIndex].n)} sales` } } });
  o.scales.x.ticks.callback = axisUsd;
  o.scales.x.ticks.maxTicksLimit = isNarrow() ? 5 : 12;
  o.scales.x.grace = isNarrow() ? "34%" : "14%";
  o.plugins.datalabels = endLabel((v) => usd(v));
  make("q1-chart", r.list.length * 27 + 100, { type: "bar", data: {
    labels: r.list.map((c) => c.name),
    datasets: [{ data: r.list.map((c) => c.median), backgroundColor: r.list.map((c) => (win.has(c.name) ? P.accent : P.quiet)), borderRadius: 3 }],
  }, options: o }, `Bar chart of the median sale price of each city. ${r.winners[0].name} is highest at ${usd(r.winners[0].median)}.`);
}

// ---------- Q2: grouped bars, mean vs median per city (all rows) ----------
function drawQ2(r) {
  const t = r.top;
  $("q2-answer").innerHTML =
    `<strong>${h(t.name)}</strong> has the largest gap: its mean sale price, ${usd(t.mean)}, is <strong>${pct(t.gap)}</strong> above its median, ${usd(t.median)}. ` +
    `The cause is one extreme sale: a home in ${h(t.name)} sold for <strong>${usd(r.biggest.price)}</strong>${r.biggestIsDatasetMax ? ", the highest price in the dataset" : ""}. ` +
    `A mean counts every dollar, so a single sale that large pulls it up, while a median barely moves. ` +
    `Without that one sale, the mean for ${h(t.name)} would be ${usd(r.meanWithout)}, a gap of ${pct(r.gapWithout)}.`;
  $("q2-note").textContent = `All ${int(r.nRows)} rows, with no price rule. Gap = (mean − median) ÷ median. ${isNarrow() ? "Tap a bar to see the mean and median in dollars." : "Each bar is labeled with its dollar amount; hover for both numbers."}`;
  legend("q2-legend", [{ color: P.primary, label: "Mean" }, { color: P.quiet, label: "Median" }, { color: P.accent, label: "Largest gap (mean)" }]);
  const win = new Set(r.winners.map((w) => w.name));
  const o = base({ title: "Mean and median sale price by city, all rows", xTitle: "Sale price (US dollars)", xTitleShort: "Sale price", yTitle: "City",
    tooltip: { callbacks: {
      title: (items) => r.list[items[0].dataIndex].name,
      // Hovering or tapping either bar shows both numbers for that city
      label: (c) => [`Mean: ${usd(r.list[c.dataIndex].mean)}`, `Median: ${usd(r.list[c.dataIndex].median)}`],
      afterBody: (items) => `Gap: ${pct(r.list[items[0].dataIndex].gap)} above the median`,
    } } });
  o.scales.x.ticks.callback = axisUsd;
  o.scales.x.ticks.maxTicksLimit = isNarrow() ? 5 : 12;
  o.scales.x.grace = isNarrow() ? "34%" : "40%";
  make("q2-chart", r.list.length * 44 + 100, { type: "bar", data: {
    labels: r.list.map((c) => c.name),
    datasets: [
      { label: "Mean", data: r.list.map((c) => c.mean), borderRadius: 3,
        backgroundColor: r.list.map((c) => (win.has(c.name) ? P.accent : P.primary)),
        // Wide screens: dollar amount and gap on the bar; phones: gap only (full numbers are in the tooltip)
        datalabels: endLabel((v, ctx) => (isNarrow() ? "" : usd(v) + "  ") + "+" + pct(r.list[ctx.dataIndex].gap), { font: { weight: 700, size: 11 } }) },
      { label: "Median", data: r.list.map((c) => c.median), backgroundColor: P.quiet, borderRadius: 3,
        datalabels: endLabel((v) => usd(v), { display: !isNarrow(), color: P.muted }) },
    ],
  }, options: o }, `Grouped bar chart of mean and median sale price per city using all rows. ${t.name} has the largest gap, ${pct(t.gap)}.`);
}

// ---------- Q3: slope chart, rank with all rows vs valid prices ----------
function drawQ3(r) {
  const moved = new Set(r.movers.map((m) => m.name));
  const dir = (m) => (m.move > 0 ? "up" : "down");
  const unit = (m) => (Math.abs(m.move) === 1 ? "position" : "positions");
  $("q3-answer").innerHTML = r.movers.length
    ? `<strong>${r.movers.length === 1 ? "One city changes" : `${["Zero", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"][r.movers.length] || r.movers.length} cities change`} rank</strong> once the price rule is applied: ` +
      joinList(r.movers.map((m) => `<strong>${h(m.name)}</strong> moves ${dir(m)} ${Math.abs(m.move)} ${unit(m)} (rank ${m.rankAll} to ${m.rankValid})`)) +
      `. The other ${r.list.length - r.movers.length} cities keep the same rank. ` +
      (() => {
        const down = r.movers.find((m) => m.move < 0 && m.outN > 0);    // explain a city that drops
        return down ? `${h(down.name)} drops because the price rule removes ${down.outN === 1 ? "1 sale" : int(down.outN) + " sales"} from it, the largest at ${usd(down.outMax)}, which lowers its mean from ${usd(down.meanAll)} to ${usd(down.meanValid)}.` : "";
      })()
    : "No city changes rank.";
  $("q3-note").textContent = "Rank 1 = highest mean sale price. Left: all rows. Right: only sales from $10,000 to $5,000,000, inclusive.";
  legend("q3-legend", [{ color: P.accent, label: "City changes rank" }, { color: P.quiet, label: "Same rank" }]);
  const narrow = isNarrow();
  const side = narrow ? 112 : 150;
  const label = (c, rank) => (narrow ? c.name.split(",")[0] : c.name) + "  " + rank;
  const o = base({ title: "Rank by mean sale price: all rows vs valid prices", xTitle: "", yTitle: "", horizontal: false,
    layout: { padding: { left: side, right: side, top: 4, bottom: 4 } },
    tooltip: { callbacks: {
      title: (items) => items[0].dataset.label,
      label: (c) => `${c.label}: rank ${c.parsed.y}`,
      afterBody: (items) => { const c = r.list.find((x) => x.name === items[0].dataset.label); return `Mean: ${usd(items[0].dataIndex ? c.meanValid : c.meanAll)}`; },
    } } });
  o.scales.x = { offset: false, position: "top", grid: { display: false }, ticks: { color: P.text, font: { weight: 700 }, padding: 6 }, border: { display: false },
    title: { display: false } };
  o.scales.y = { reverse: true, min: 0.5, max: r.list.length + 0.5, display: false };
  make("q3-chart", r.list.length * 30 + 110, { type: "line", data: {
    labels: ["All rows", "Valid prices only"],
    datasets: r.list.map((c) => {
      const hot = moved.has(c.name);
      return { label: c.name, data: [c.rankAll, c.rankValid],
        borderColor: hot ? P.accent : P.quiet, backgroundColor: hot ? P.accent : P.quiet,
        borderWidth: hot ? 4 : 2, pointRadius: hot ? 5 : 3, order: hot ? 0 : 1,
        datalabels: { display: true, clip: false, color: hot ? P.text : P.muted, font: { size: narrow ? 10 : 11, weight: hot ? 700 : 400 },
          align: (ctx) => (ctx.dataIndex === 0 ? "left" : "right"), anchor: "center", offset: 8,
          formatter: (v, ctx) => (ctx.dataIndex === 0 ? label(c, v) : v + "  " + (narrow ? c.name.split(",")[0] : c.name)) } };
    }),
  }, options: o }, `Slope chart of each city's rank by mean price with all rows and with valid prices only. ${r.movers.map((m) => `${m.name} moves from ${m.rankAll} to ${m.rankValid}`).join("; ")}.`);
}

// ---------- Q4: diverging bars, percent change per campus area ----------
function drawQ4(r) {
  const big = new Set(r.largest.map((c) => c.name));
  const dec = r.decreases;
  $("q4-answer").innerHTML =
    `<strong>${joinList(r.largest.map((c) => h(shortCampus(c.name))))}</strong> had the largest increase: <strong>${pct(r.largest[0].change, { signed: true })}</strong>, ` +
    `from a median of ${usd(r.largest[0].p24)} in 2024 to ${usd(r.largest[0].p25)} in 2025. ` +
    (dec.length ? `${dec.length === 1 ? "One campus area" : (dec.length === 2 ? "Two campus areas" : dec.length + " campus areas")} had a decrease: ` +
      joinList(dec.slice().reverse().map((c) => `<strong>${h(shortCampus(c.name))}</strong> (${pct(c.change)})`)) + "."
      : "No campus area had a decrease.");
  $("q4-note").textContent = "Sales with a sale price from $10,000 to $5,000,000, grouped by sale year. Change = (2025 median − 2024 median) ÷ 2024 median.";
  legend("q4-legend", [{ color: P.accent, label: "Largest increase" }, { color: P.aquaLight, label: "Other increases" }, { color: P.primary, label: "Decrease" }]);
  const o = base({ title: "Change in median sale price, 2024 to 2025", xTitle: "Change in median sale price (%)", xTitleShort: "Change in median price (%)", yTitle: "Campus area",
    tooltip: { callbacks: {
      title: (items) => r.list[items[0].dataIndex].name,
      label: (c) => `Change: ${pct(c.parsed.x, { signed: true })}`,
      afterLabel: (c) => `2024: ${usd(r.list[c.dataIndex].p24)}  |  2025: ${usd(r.list[c.dataIndex].p25)}`,
    } } });
  o.scales.x.ticks.callback = (v) => (v > 0 ? "+" : v < 0 ? MINUS : "") + Math.abs(v) + "%";
  o.scales.x.grace = isNarrow() ? "20%" : "14%";
  o.scales.y.ticks.callback = function (v) { return wrap(shortCampus(this.getLabelForValue(v))); };
  o.plugins.datalabels = endLabel((v) => pct(v, { signed: true }));
  make("q4-chart", r.list.length * 34 + 100, { type: "bar", data: {
    labels: r.list.map((c) => c.name),
    datasets: [{ data: r.list.map((c) => c.change), borderRadius: 3,
      backgroundColor: r.list.map((c) => (c.change < 0 ? P.primary : big.has(c.name) ? P.accent : P.aquaLight)) }],
  }, options: o }, `Bar chart of the percent change in median sale price from 2024 to 2025 for each campus area. ${shortCampus(r.largest[0].name)} rose most, ${pct(r.largest[0].change, { signed: true })}.`);
}

// ---------- Q5: bars, median days on market ----------
function drawQ5(r) {
  const slow = new Set(r.slowest.map((c) => c.name)), fast = new Set(r.fastest.map((c) => c.name));
  const tie = r.fastest.length > 1;
  $("q5-answer").innerHTML =
    `<strong>${joinList(r.slowest.map((c) => h(shortCampus(c.name))))}</strong> is the slowest, with a median of <strong>${days(r.slowest[0].median)} days</strong> on market. ` +
    (tie ? `The fastest is a <strong>${["", "", "two-way", "three-way", "four-way", "five-way"][r.fastest.length] || r.fastest.length + "-way"} tie</strong> at <strong>${days(r.fastest[0].median)} days</strong>: ` : `The fastest is `) +
    joinList(r.fastest.map((c) => `<strong>${h(shortCampus(c.name))}</strong>`)) + (tie ? "." : ` at <strong>${days(r.fastest[0].median)} days</strong>.`);
  $("q5-note").textContent = "Days on market = contract date minus list date. Only sales with a price from $10,000 to $5,000,000 and both dates are used; a blank date is never counted as zero.";
  legend("q5-legend", [{ color: P.accent, label: "Slowest" }, { color: P.accent2, label: tie ? "Fastest (tied)" : "Fastest" }, { color: P.quiet, label: "Other campus areas" }]);
  const o = base({ title: "Median days on market by campus area", xTitle: "Median days on market (listing to contract)", xTitleShort: "Median days on market", yTitle: "Campus area",
    tooltip: { callbacks: {
      title: (items) => r.list[items[0].dataIndex].name,
      label: (c) => `Median: ${days(c.parsed.x)} days`,
      afterLabel: (c) => `${int(r.list[c.dataIndex].n)} sales used`,
    } } });
  o.scales.x.grace = isNarrow() ? "20%" : "12%";
  o.scales.x.beginAtZero = true;
  o.scales.y.ticks.callback = function (v) { return wrap(shortCampus(this.getLabelForValue(v))); };
  o.plugins.datalabels = endLabel((v) => days(v));
  make("q5-chart", r.list.length * 34 + 100, { type: "bar", data: {
    labels: r.list.map((c) => c.name),
    datasets: [{ data: r.list.map((c) => c.median), borderRadius: 3,
      backgroundColor: r.list.map((c) => (slow.has(c.name) ? P.accent : fast.has(c.name) ? P.accent2 : P.quiet)) }],
  }, options: o }, `Bar chart of median days on market for each campus area. Slowest: ${r.slowest.map((c) => shortCampus(c.name)).join(", ")} at ${days(r.slowest[0].median)}. Fastest: ${r.fastest.map((c) => shortCampus(c.name)).join(", ")} at ${days(r.fastest[0].median)}.`);
}

// ---------- Q6: lollipop chart, tax as a percent of price ----------
const lollipop = {            // draws a dot at the end of each thin bar
  id: "lollipop",
  afterDatasetsDraw(chart) {
    const { ctx } = chart, ds = chart.data.datasets[0], meta = chart.getDatasetMeta(0);
    ctx.save();
    meta.data.forEach((bar, i) => {
      ctx.beginPath();
      ctx.arc(bar.x, bar.y, 7, 0, Math.PI * 2);
      ctx.fillStyle = ds.backgroundColor[i];
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = P.surface;
      ctx.stroke();
    });
    ctx.restore();
  },
};
function drawQ6(r) {
  const hi = new Set(r.highest.map((c) => c.name)), lo = new Set(r.lowest.map((c) => c.name));
  const f = (x) => pct(x, { digits: 2 });
  $("q6-answer").innerHTML =
    `<strong>${joinList(r.highest.map((c) => h(shortCampus(c.name))))}</strong> has the highest tax burden at <strong>${f(r.highest[0].rate)}</strong> of the total sale price, ` +
    `and <strong>${joinList(r.lowest.map((c) => h(shortCampus(c.name))))}</strong> has the lowest at <strong>${f(r.lowest[0].rate)}</strong>.`;
  $("q6-note").textContent = "Rate = total tax_annual_amount ÷ total sale_price for each campus area. Uses sales with a valid price and a tax amount above $0 and below 10% of the sale price, so obvious errors (one tax bill is $1,000,000,000) are left out.";
  legend("q6-legend", [{ color: P.accent, label: "Highest" }, { color: P.accent2, label: "Lowest" }, { color: P.quiet, label: "Other campus areas" }]);
  const o = base({ title: "Annual property tax as a percent of sale price", xTitle: "Total annual tax ÷ total sale price (%)", xTitleShort: "Tax ÷ sale price (%)", yTitle: "Campus area",
    tooltip: { callbacks: {
      title: (items) => r.list[items[0].dataIndex].name,
      label: (c) => `Tax rate: ${f(c.parsed.x)}`,
      afterLabel: (c) => `${usd(r.list[c.dataIndex].tax)} tax on ${usd(r.list[c.dataIndex].price)} of sales (${int(r.list[c.dataIndex].n)} sales)`,
    } } });
  o.scales.x.beginAtZero = true;
  o.scales.x.grace = "14%";
  o.scales.x.ticks.callback = (v) => v.toFixed(1) + "%";
  o.scales.y.ticks.callback = function (v) { return wrap(shortCampus(this.getLabelForValue(v))); };
  o.plugins.datalabels = endLabel((v) => f(v), { offset: 10 });
  make("q6-chart", r.list.length * 34 + 100, { type: "bar", plugins: [lollipop], data: {
    labels: r.list.map((c) => c.name),
    datasets: [{ data: r.list.map((c) => c.rate), barThickness: 3,
      backgroundColor: r.list.map((c) => (hi.has(c.name) ? P.accent : lo.has(c.name) ? P.accent2 : P.quiet)) }],
  }, options: o }, `Dot chart of annual property tax as a percent of sale price for each campus area. Highest: ${shortCampus(r.highest[0].name)}, ${f(r.highest[0].rate)}. Lowest: ${shortCampus(r.lowest[0].name)}, ${f(r.lowest[0].rate)}.`);
}

export function drawAll(results) {
  readPalette();
  drawQ1(results.q1); drawQ2(results.q2); drawQ3(results.q3);
  drawQ4(results.q4); drawQ5(results.q5); drawQ6(results.q6);
}
