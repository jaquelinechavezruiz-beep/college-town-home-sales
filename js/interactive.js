// Q7 to Q10: questions whose answers depend on settings a visitor chooses.
// Every change recalculates the written answer and redraws the chart from the data.
import { usd, int, days, escapeHtml as h, joinList } from "./data.js";
import { q7, q8 } from "./questions.js";
import { readPalette, palette, make, base, endLabel, legend, axisUsd, isNarrow, charts } from "./charts.js";
import { updateUrl } from "./urlstate.js";

const $ = (id) => document.getElementById(id);
let ROWS = [];

const DEFAULTS = { q7: 3, q8min: 300000, q8max: 500000 };
const KEYS = ["q7", "q8min", "q8max"];
const state = { q7: DEFAULTS.q7, q8min: DEFAULTS.q8min, q8max: DEFAULTS.q8max };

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
  updateUrl(KEYS, params);
}

// ---------- Setup ----------
export function initInteractive(rows) {
  ROWS = rows;
  readUrl();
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
  drawInteractive();
}

export function drawInteractive() {
  if (!ROWS.length) return;
  readPalette();
  draw7();
  draw8();
}

// ---------- Q7 ----------
function draw7() {
  const P = palette();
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
  if (error) {
    setHint("q8", error, true);
    $("q8-answer").textContent = "Enter the price range as amounts in dollars to see the answer.";
    hideFigure("q8", true);
    return;
  }
  if (lo !== null && hi !== null && lo > hi) {
    setHint("q8", "The minimum price is higher than the maximum, so no sales can match.", true);
    $("q8-answer").textContent = "The minimum price is higher than the maximum, so no sales can match.";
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
