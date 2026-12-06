// Q7 to Q10: questions whose answers depend on settings a visitor chooses.
// Every change recalculates the written answer and redraws the chart from the data.
import { usd, int, days, shortCampus, escapeHtml as h, joinList } from "./data.js";
import { q7, q8, q9, q10 } from "./questions.js";
import { readPalette, palette, make, base, endLabel, legend, axisUsd, isNarrow, charts } from "./charts.js";
import { updateUrl } from "./urlstate.js";
import { addBar, setBarText } from "./stickybar.js";

const $ = (id) => document.getElementById(id);
let ROWS = [];

const DEFAULTS = { q7: 3, q8min: 300000, q8max: 500000 };
Object.assign(DEFAULTS, { q9city: "Gainesville, FL", q9year: "2025", q10campus: "University of Michigan", q10max: 500000, q10beds: 3 });
const KEYS = ["q7", "q8min", "q8max", "q9city", "q9year", "q10campus", "q10max", "q10beds"];
const state = { q7: DEFAULTS.q7, q8min: DEFAULTS.q8min, q8max: DEFAULTS.q8max, q9city: DEFAULTS.q9city, q9year: DEFAULTS.q9year,
  q10campus: DEFAULTS.q10campus, q10max: DEFAULTS.q10max, q10beds: DEFAULTS.q10beds };
let CITIES = [], CAMPUSES = [], YEARS = [];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const plural = (n, word) => `${int(n)} ${word}${n === 1 ? "" : "s"}`;
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

// "$400,000", "400000" and "400,000.50" are all fine; blank means no limit
function parseAmount(text) {
  const t = text.replace(/[$,\s]/g, "");
  if (t === "") return { value: null };
  if (!/^\d+(\.\d+)?$/.test(t)) return { error: "Enter an amount in dollars, for example 400,000." };
  return { value: Number(t) };
}
const fmtInput = (v) => (v === null ? "" : v.toLocaleString("en-US"));

function hideFigure(id, hidden) {
  $(id + "-figure").hidden = hidden;
  if (hidden && charts[id + "-chart"]) { charts[id + "-chart"].destroy(); delete charts[id + "-chart"]; }
}
function setHint(id, text, isError = false) {
  const el = $(id + "-hint");
  el.textContent = text;
  el.classList.toggle("error", isError);
}

// ---------- Settings in the page address ----------
function readUrl() {
  const p = new URLSearchParams(location.search);
  if (CITIES.includes(p.get("q9city"))) state.q9city = p.get("q9city");
  if (YEARS.includes(p.get("q9year"))) state.q9year = p.get("q9year");
  if (CAMPUSES.includes(p.get("q10campus"))) state.q10campus = p.get("q10campus");
  if (p.has("q10max")) { const a = parseAmount(p.get("q10max")); if (!a.error) state.q10max = a.value; }
  if (/^\d+$/.test(p.get("q10beds") ?? "")) state.q10beds = Number(p.get("q10beds"));
  const beds = p.get("q7");
  if (beds !== null && /^\d+$/.test(beds)) state.q7 = Number(beds);
  for (const [key, field] of [["q8min", "q8min"], ["q8max", "q8max"]]) {
    if (!p.has(key)) continue;
    const parsed = parseAmount(p.get(key));
    if (!parsed.error) state[field] = parsed.value;
  }
}
function writeUrl() {
  const params = [];
  if (state.q7 !== DEFAULTS.q7) params.push(["q7", state.q7]);
  if (state.q8min !== DEFAULTS.q8min) params.push(["q8min", state.q8min === null ? "" : state.q8min]);
  if (state.q8max !== DEFAULTS.q8max) params.push(["q8max", state.q8max === null ? "" : state.q8max]);
  for (const k of ["q9city", "q9year", "q10campus", "q10beds"]) if (state[k] !== null && state[k] !== DEFAULTS[k]) params.push([k, state[k]]);
  if (state.q10max !== DEFAULTS.q10max) params.push(["q10max", state.q10max === null ? "" : state.q10max]);
  updateUrl(KEYS, params);
}

// ---------- Setup ----------
export function initInteractive(rows) {
  ROWS = rows;
  CITIES = [...new Set(rows.map((r) => r.cityState))].sort();
  CAMPUSES = [...new Set(rows.map((r) => r.campus))].sort();
  YEARS = [...new Set(rows.filter((r) => r.year !== null).map((r) => String(r.year)))].sort();
  readUrl();
  const fill = (id, list, label) => { $(id).innerHTML = list.map((v) => `<option value="${h(v)}">${h(label ? label(v) : v)}</option>`).join(""); };
  fill("q9-city", CITIES); fill("q9-year", YEARS); fill("q10-campus", CAMPUSES);
  $("q9-city").value = state.q9city; $("q9-year").value = state.q9year; $("q10-campus").value = state.q10campus;
  $("q10-max").value = fmtInput(state.q10max); $("q10-beds").value = state.q10beds;
  for (const [id, key] of [["q9-city", "q9city"], ["q9-year", "q9year"], ["q10-campus", "q10campus"]]) {
    $(id).addEventListener("change", () => { state[key] = $(id).value; writeUrl(); key.startsWith("q9") ? draw9() : draw10(); });
  }
  const setQ10 = (commit) => {
    const a = parseAmount($("q10-max").value), raw = $("q10-beds").value.trim(), n = Number(raw);
    if (a.error) { state.q10max = undefined; draw10(a.error); return; }
    if (raw === "" || !Number.isInteger(n) || n < 0) { state.q10max = a.value; state.q10beds = null; draw10("Enter a whole number of bedrooms, such as 3."); return; }
    state.q10max = a.value; state.q10beds = n;
    if (commit) $("q10-max").value = fmtInput(a.value);
    writeUrl(); draw10();
  };
  for (const id of ["q10-max", "q10-beds"]) {
    $(id).addEventListener("input", debounce(() => setQ10(false), 300));
    $(id).addEventListener("change", () => setQ10(true));
    $(id).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); setQ10(true); } });
  }
  $("q7-beds").value = state.q7;
  $("q8-min").value = fmtInput(state.q8min);
  $("q8-max").value = fmtInput(state.q8max);

  // Q7: the number box and the quick buttons
  const setBeds = () => {
    const raw = $("q7-beds").value.trim();
    const n = Number(raw);
    if (raw === "" || !Number.isInteger(n) || n < 0) { state.q7 = null; draw7(); return; }
    state.q7 = n; writeUrl(); draw7();
  };
  $("q7-beds").addEventListener("input", debounce(setBeds, 250));
  $("q7-beds").addEventListener("change", setBeds);
  document.querySelectorAll("[data-q7]").forEach((b) => b.addEventListener("click", () => { $("q7-beds").value = b.dataset.q7; setBeds(); }));

  // Q8: the two price boxes
  const setRange = (commit) => {
    const lo = parseAmount($("q8-min").value), hi = parseAmount($("q8-max").value);
    if (lo.error || hi.error) { state.q8min = state.q8max = undefined; draw8(lo.error || hi.error); return; }
    state.q8min = lo.value; state.q8max = hi.value;
    if (commit) { $("q8-min").value = fmtInput(lo.value); $("q8-max").value = fmtInput(hi.value); }
    writeUrl(); draw8();
  };
  for (const id of ["q8-min", "q8-max"]) {
    $(id).addEventListener("input", debounce(() => setRange(false), 300));
    $(id).addEventListener("change", () => setRange(true));
    $(id).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); setRange(true); } });
  }
  for (const q of ["q7", "q8", "q9", "q10"]) addBar(q, $(q + "-controls"), $(q));
  drawInteractive();
}

export function drawInteractive() {
  if (!ROWS.length) return;
  readPalette();
  draw7();
  draw8();
  draw9();
  draw10();
}

// ---------- Q7 ----------
function draw7() {
  const P = palette();
  setBarText("q7", state.q7 === null ? "Check the bedrooms" : plural(state.q7, "bedroom"));
  document.querySelectorAll("[data-q7]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.q7) === state.q7)));
  if (state.q7 === null) {
    setHint("q7", "Enter a whole number of bedrooms, such as 3.", true);
    $("q7-answer").textContent = "Enter a whole number of bedrooms to see the answer.";
    hideFigure("q7", true);
    return;
  }
  setHint("q7", "");
  const r = q7(ROWS, state.q7);
  const bedsText = plural(state.q7, "bedroom");
  if (!r.list.length) {
    $("q7-answer").textContent = `No sales with exactly ${bedsText} fall in the $10,000 to $5,000,000 price range, so no city can be named.`;
    hideFigure("q7", true);
    return;
  }
  hideFigure("q7", false);
  const low = r.lowest, win = new Set(low.map((c) => c.name));
  const names = joinList(low.map((c) => `<strong>${h(c.name)}</strong>`));
  const small = low.every((c) => c.n < 10);
  $("q7-answer").innerHTML =
    (low.length === 1
      ? `With exactly <strong>${bedsText}</strong>, ${names} has the lowest median sale price: <strong>${usd(low[0].median)}</strong>, based on ${plural(low[0].n, "sale")}. `
      : `With exactly <strong>${bedsText}</strong>, ${names} tie for the lowest median sale price: <strong>${usd(low[0].median)}</strong>. `) +
    (r.list.length > 1 ? `The highest is ${joinList(r.highest.map((c) => h(c.name)))} at ${usd(r.highest[0].median)}. ` : "") +
    (small ? `This median uses only ${plural(Math.max(...low.map((c) => c.n)), "sale")}, so it can change a lot with one sale. ` : "") +
    (r.without.length ? `No sales with exactly ${bedsText} in: ${joinList(r.without.map(h))}.` : "");
  $("q7-note").textContent = `${int(r.nRows)} sales with exactly ${bedsText} and a sale price from $10,000 to $5,000,000, in ${plural(r.list.length, "city").replace("citys", "cities")}. Each bar is the median for one city; the label also gives the number of sales.`;
  legend("q7-legend", [{ color: P.accent, label: "Lowest median" }, { color: P.quiet, label: "Other cities" }]);
  const narrow = isNarrow();
  const o = base({ title: `Median sale price by city, homes with exactly ${bedsText}`, xTitle: "Median sale price (US dollars)", xTitleShort: "Median sale price", yTitle: "City",
    tooltip: { callbacks: {
      label: (c) => `Median: ${usd(c.parsed.x)}`,
      afterLabel: (c) => `${plural(r.list[c.dataIndex].n, "sale")}`,
    } } });
  o.scales.x.ticks.callback = axisUsd;
  o.scales.x.ticks.maxTicksLimit = narrow ? 4 : 10;
  o.scales.x.grace = narrow ? "75%" : "38%";
  o.plugins.datalabels = endLabel((v, ctx) => `${usd(v)} · ${narrow ? int(r.list[ctx.dataIndex].n) : plural(r.list[ctx.dataIndex].n, "sale")}`);
  make("q7-chart", r.list.length * 27 + 100, { type: "bar", data: {
    labels: r.list.map((c) => c.name),
    datasets: [{ data: r.list.map((c) => c.median), borderRadius: 3, backgroundColor: r.list.map((c) => (win.has(c.name) ? P.accent : P.quiet)) }],
  }, options: o }, `Bar chart of the median sale price of each city for homes with exactly ${bedsText}. Lowest: ${low.map((c) => c.name).join(", ")} at ${usd(low[0].median)}.`);
}

// ---------- Q8 ----------
function rangePhrase(lo, hi) {
  if (lo !== null && hi !== null) return `priced from ${usd(lo)} to ${usd(hi)} (both amounts included)`;
  if (lo !== null) return `priced at ${usd(lo)} or more`;
  if (hi !== null) return `priced at ${usd(hi)} or less`;
  return "at any price";
}

function draw8(error) {
  const P = palette();
  const { q8min: lo, q8max: hi } = state;
  setBarText("q8", error || lo === undefined ? "Check the price range" : lo === null && hi === null ? "Any price" : lo === null ? `Up to ${usd(hi)}` : hi === null ? `${usd(lo)} or more` : `${usd(lo)} to ${usd(hi)}`);
  if (error) {
    setHint("q8", error, true);
    $("q8-answer").textContent = "Enter the price range as amounts in dollars to see the answer.";
    hideFigure("q8", true);
    return;
  }
  if (lo !== null && hi !== null && lo > hi) {
    setHint("q8", "The minimum price is higher than the maximum, so no sales can match.", true);
    $("q8-answer").textContent = "Change the price range above to see the answer.";
    hideFigure("q8", true);
    return;
  }
  const outside = (lo !== null && lo < 10000) || (hi !== null && hi > 5000000);
  setHint("q8", outside ? "Only sales from $10,000 to $5,000,000 are counted, whatever amount you type." : "Both amounts are included. Leave a box empty for no limit.");
  const r = q8(ROWS, lo, hi);
  if (!r.list.length) {
    $("q8-answer").textContent = `No sales ${rangePhrase(lo, hi)} have both a list date and a contract date, so no city can be named.`;
    hideFigure("q8", true);
    return;
  }
  hideFigure("q8", false);
  const fast = r.fastest, win = new Set(fast.map((c) => c.name));
  const names = joinList(fast.map((c) => `<strong>${h(c.name)}</strong>`));
  const used = (cs) => joinList(cs.map((c) => int(c.n)));
  $("q8-answer").innerHTML =
    `For homes ${rangePhrase(lo, hi)}, ` +
    (fast.length === 1
      ? `${names} has the shortest median days on market: <strong>${days(fast[0].median)} days</strong> (${plural(fast[0].n, "sale")}). `
      : `${names} tie for the shortest median days on market: <strong>${days(fast[0].median)} days</strong> (${used(fast)} sales). `) +
    (r.list.length > 1 ? `The longest is ${joinList(r.slowest.map((c) => h(c.name)))} at ${days(r.slowest[0].median)} days. ` : "") +
    `${plural(r.nRows, "sale")} in ${r.list.length} ${r.list.length === 1 ? "city" : "cities"} were used.`;
  $("q8-note").textContent = "Days on market = contract date minus list date. Only sales with both dates, a price from $10,000 to $5,000,000 and a price in your range are used. The label on each bar is the median days and the number of sales used.";
  legend("q8-legend", [{ color: P.accent, label: fast.length > 1 ? "Shortest median (tied)" : "Shortest median" }, { color: P.quiet, label: "Other cities" }]);
  const narrow = isNarrow();
  const o = base({ title: "Median days on market by city, for the chosen price range", xTitle: "Median days on market (listing to contract)", xTitleShort: "Median days on market", yTitle: "City",
    tooltip: { callbacks: {
      label: (c) => `Median: ${days(c.parsed.x)} days`,
      afterLabel: (c) => `${plural(r.list[c.dataIndex].n, "sale")} used`,
    } } });
  o.scales.x.beginAtZero = true;
  o.scales.x.grace = narrow ? "70%" : "38%";
  o.plugins.datalabels = endLabel((v, ctx) => `${days(v)} ${narrow ? "·" : "days ·"} ${narrow ? int(r.list[ctx.dataIndex].n) : plural(r.list[ctx.dataIndex].n, "sale")}`);
  make("q8-chart", r.list.length * 27 + 100, { type: "bar", data: {
    labels: r.list.map((c) => c.name),
    datasets: [{ data: r.list.map((c) => c.median), borderRadius: 3, backgroundColor: r.list.map((c) => (win.has(c.name) ? P.accent : P.quiet)) }],
  }, options: o }, `Bar chart of median days on market for each city for homes ${rangePhrase(lo, hi)}. Shortest: ${fast.map((c) => c.name).join(", ")} at ${days(fast[0].median)} days.`);
}

// ---------- Q9: line chart, sales per month ----------
// Months outside the dates the data covers are shaded and labeled "No data" instead of being drawn as 0
const noDataBand = { id: "noData", beforeDatasetsDraw(chart, _a, opt) {
  if (!opt || !opt.mask || !opt.mask.some(Boolean)) return;
  const { ctx, chartArea: a, scales: { x } } = chart;
  const px = (i) => x.getPixelForValue(i), n = opt.mask.length;
  let i = 0;
  while (i < n) {
    if (!opt.mask[i]) { i++; continue; }
    let j = i; while (j + 1 < n && opt.mask[j + 1]) j++;
    const left = i === 0 ? a.left : (px(i - 1) + px(i)) / 2, right = j === n - 1 ? a.right : (px(j) + px(j + 1)) / 2;
    ctx.save();
    ctx.fillStyle = opt.color; ctx.globalAlpha = 0.7; ctx.fillRect(left, a.top, right - left, a.bottom - a.top);
    ctx.globalAlpha = 1; ctx.strokeStyle = opt.line; ctx.lineWidth = 1; ctx.setLineDash([5, 4]);
    ctx.strokeRect(left + 0.5, a.top + 0.5, right - left - 1, a.bottom - a.top - 1);
    ctx.setLineDash([]); ctx.fillStyle = opt.line; ctx.font = "600 12px Inter, system-ui, sans-serif"; ctx.textAlign = "center";
    ctx.fillText(right - left > 70 ? "No data" : "No", (left + right) / 2, (a.top + a.bottom) / 2);
    if (right - left <= 70) ctx.fillText("data", (left + right) / 2, (a.top + a.bottom) / 2 + 15);
    ctx.restore();
    i = j + 1;
  }
} };
function draw9() {
  const P = palette();
  const { q9city: city, q9year: yearText } = state, year = Number(yearText);
  const r = q9(ROWS, city, year);
  setBarText("q9", `${city}, ${year}`);
  // months the whole dataset covers, so a partly covered year is explained rather than shown as a slump
  const seen = ROWS.filter((x) => x.year !== null).map((x) => x.year * 12 + x.month - 1);
  const first = Math.min(...seen), last = Math.max(...seen);
  const outside = r.counts.map((_, i) => year * 12 + i < first || year * 12 + i > last);
  const nOut = outside.filter(Boolean).length;
  if (!r.total) {
    $("q9-answer").textContent = `No sales with a sale date in ${year} were recorded for ${city}, so no month can be named.`;
    hideFigure("q9", true);
    return;
  }
  hideFigure("q9", false);
  const peakNames = r.peaks.map((m) => MONTH_NAMES[m - 1]);
  $("q9-answer").innerHTML =
    `<strong>${h(city)}</strong> recorded <strong>${int(r.total)} sales</strong> in ${year}. ` +
    (r.peaks.length === 1
      ? `<strong>${peakNames[0]}</strong> had the most, with <strong>${int(r.top)}</strong> sales.`
      : `<strong>${joinList(peakNames)}</strong> tie for the most, with <strong>${int(r.top)}</strong> sales each.`) +
    (nOut ? ` The data only covers ${MONTH_NAMES[first % 12]} ${Math.floor(first / 12)} to ${MONTH_NAMES[last % 12]} ${Math.floor(last / 12)}, so ${nOut} ${nOut === 1 ? "month" : "months"} of ${year} ${nOut === 1 ? "is" : "are"} shown as no data, not as 0.` : "");
  const dates = ROWS.map((x) => x.saleDate).filter(Boolean).sort();
  const nice = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  const partial = [];
  if (Math.floor(first / 12) === year) partial.push(`the data starts on ${nice(dates[0])}, so ${MONTH_NAMES[first % 12]} ${year} is a partial month`);
  if (Math.floor(last / 12) === year) partial.push(`the data ends on ${nice(dates.at(-1))}, so ${MONTH_NAMES[last % 12]} ${year} is a partial month`);
  $("q9-note").textContent = `Counts every row with a sale date in ${year} for ${city}, whatever its price. The ${int(r.total)} sales are the 12 monthly counts added together; a month with data but no sales shows 0.` +
    (nOut ? ` Shaded months fall outside the dates the data covers.` : "") + (partial.length ? ` Note that ${partial.join(", and ")}.` : "");
  legend("q9-legend", [{ color: P.accent, label: r.peaks.length > 1 ? "Busiest months (tied)" : "Busiest month" }, { color: P.primary, label: "Other months" }].concat(nOut ? [{ color: P.grid, label: "No data collected" }] : []));
  const narrow = isNarrow(), pk = new Set(r.peaks.map((m) => m - 1));
  const o = base({ title: `Sales per month in ${city}, ${year}`, xTitle: "Month of sale", yTitle: narrow ? "Sales" : "Number of sales", horizontal: false,
    tooltip: { callbacks: { title: (items) => `${MONTH_NAMES[items[0].dataIndex]} ${year}`, label: (c) => `${int(c.parsed.y)} ${c.parsed.y === 1 ? "sale" : "sales"}` } } });
  o.scales.x = { title: o.scales.x.title, grid: { display: false }, ticks: { color: P.muted, autoSkip: false, maxRotation: 0, font: { size: narrow ? 10 : 12 } } };
  o.scales.y = { title: o.scales.y.title, beginAtZero: true, grace: "12%", grid: { color: P.grid }, ticks: { color: P.muted, precision: 0, callback: (v) => int(v) } };
  o.plugins.datalabels = endLabel((v) => int(v), { align: "top", anchor: "end", offset: 2, font: { weight: 600, size: narrow ? 9 : 11 },
    display: (ctx) => ctx.raw !== null && (!narrow || pk.has(ctx.dataIndex)) });
  make("q9-chart", narrow ? 320 : 380, { type: "line", data: {
    labels: MONTHS,
    datasets: [{ data: r.counts.map((c, i) => (outside[i] ? null : c)), spanGaps: false, borderColor: P.primary, backgroundColor: P.primary, borderWidth: 2.5, tension: 0, pointRadius: r.counts.map((_, i) => (pk.has(i) ? 7 : 4)),
      pointBackgroundColor: r.counts.map((_, i) => (pk.has(i) ? P.accent : P.primary)), pointBorderColor: r.counts.map((_, i) => (pk.has(i) ? P.accent : P.primary)) }],
  }, options: Object.assign(o, { plugins: Object.assign(o.plugins, { noData: { mask: outside, color: P.grid, line: P.muted } }) }), plugins: [noDataBand] }, `Line chart of sales per month in ${city} in ${year}. Busiest: ${peakNames.join(", ")} with ${r.top} sales. Total ${r.total}.`);
}

// ---------- Q10: histogram of distance to campus ----------
const medianLine = { id: "medianLine", afterDatasetsDraw(chart, _a, opt) {
  if (!opt || opt.step === undefined) return;
  const { ctx, chartArea: a, scales: { x } } = chart;
  const stepPx = chart.data.labels.length > 1 ? x.getPixelForValue(1) - x.getPixelForValue(0) : a.right - a.left;
  const px = x.getPixelForValue(0) + (opt.value / opt.step - 0.5) * stepPx;
  ctx.save();
  ctx.strokeStyle = opt.color; ctx.lineWidth = 2.5; ctx.setLineDash([6, 4]);
  ctx.beginPath(); ctx.moveTo(px, a.top); ctx.lineTo(px, a.bottom); ctx.stroke();
  ctx.setLineDash([]); ctx.fillStyle = opt.color; ctx.font = "700 12px Inter, system-ui, sans-serif";
  const text = opt.label, w = ctx.measureText(text).width;
  const tx = px + 6 + w > a.right ? px - 6 - w : px + 6;
  ctx.fillText(text, tx, a.top + 12);
  ctx.restore();
} };

function draw10(error) {
  const P = palette();
  const { q10campus: campus, q10max: budget, q10beds: beds } = state;
  const short = (b) => (b >= 1e6 && b % 1e5 === 0 ? `$${b / 1e6}M` : b >= 1000 && b % 1000 === 0 ? `$${b / 1000}K` : usd(b));
  setBarText("q10", error ? "Check the settings" : `${shortCampus(campus)}, ${budget === null ? "no max" : short(budget) + " max"}, ${beds}+ beds`);
  if (error) {
    setHint("q10", error, true);
    $("q10-answer").textContent = "Change the settings above to see the answer.";
    hideFigure("q10", true);
    return;
  }
  const over = budget !== null && budget > 5000000;
  setHint("q10", over ? "Only sales up to $5,000,000 are counted, whatever amount you type." : "A sale counts when its price is at or below the budget and it has at least this many bedrooms. Leave the budget empty for no limit.");
  const r = q10(ROWS, campus, budget === null ? Infinity : budget, beds);
  const where = `${h(shortCampus(campus))}`;
  const cond = `priced at ${budget === null ? "any amount up to $5,000,000" : usd(Math.min(budget, 5000000)) + " or less"} with ${plural(beds, "bedroom")} or more`;
  if (!r.n) {
    $("q10-answer").innerHTML = `No sales near ${where} are ${cond}, so there is no median distance. Try a higher budget or fewer bedrooms.`;
    hideFigure("q10", true);
    return;
  }
  hideFigure("q10", false);
  $("q10-answer").innerHTML = `Near <strong>${where}</strong>, the median distance to campus is <strong>${days(r.median)} miles</strong>, from <strong>${plural(r.n, "sale")}</strong> ${cond}. ` +
    `They range from ${days(r.min)} to ${days(r.max)} miles.` + (r.n < 10 ? ` With only ${plural(r.n, "sale")}, this median can change a lot with one sale.` : "");
  $("q10-note").textContent = `Each bar counts the matching sales whose distance falls in that band (a band includes its lower end). The dashed line is the median, ${days(r.median)} miles. Only sales priced from $10,000 to $5,000,000 are used.`;
  legend("q10-legend", [{ color: P.accent, label: "Sales in each distance band" }, { color: P.primary, label: "Median distance" }]);
  const span = r.max;
  const step = [0.1, 0.25, 0.5, 1, 2, 5].find((s) => span / s <= 14) || 10;
  const nBins = Math.floor(r.max / step) + 1, counts = Array(nBins).fill(0);
  for (const m of r.miles) counts[Math.floor(m / step)]++;
  const dec = step < 0.25 ? 1 : step < 1 ? 2 : 0, f = (v) => v.toFixed(step === 0.25 ? 2 : dec);
  const labels = counts.map((_, i) => `${f(i * step)}\u2013${f((i + 1) * step)}`);
  const narrow = isNarrow();
  const o = base({ title: `Distance to campus, ${shortCampus(campus)} homes that match`, xTitle: "Miles to campus", yTitle: narrow ? "Sales" : "Number of sales", horizontal: false,
    tooltip: { callbacks: { title: (items) => `${labels[items[0].dataIndex]} miles`, label: (c) => `${int(c.parsed.y)} ${c.parsed.y === 1 ? "sale" : "sales"}` } } });
  o.animation = false;
  o.scales.x = { title: o.scales.x.title, grid: { display: false }, ticks: { color: P.muted, autoSkip: true, maxRotation: 50, minRotation: narrow ? 50 : 0, font: { size: narrow ? 10 : 11 } } };
  o.scales.y = { title: o.scales.y.title, beginAtZero: true, grace: "8%", grid: { color: P.grid }, ticks: { color: P.muted, precision: 0, callback: (v) => int(v) } };
  o.plugins.medianLine = { step, value: r.median, color: P.primary, label: `Median ${days(r.median)} mi` };
  const cfg = { type: "bar", data: { labels, datasets: [{ data: counts, backgroundColor: P.accent, borderRadius: 2, categoryPercentage: 1, barPercentage: 0.96 }] }, options: o, plugins: [medianLine] };
  make("q10-chart", narrow ? 330 : 380, cfg, `Histogram of the distance to campus for ${r.n} matching sales near ${shortCampus(campus)}. Median ${days(r.median)} miles.`);
}
