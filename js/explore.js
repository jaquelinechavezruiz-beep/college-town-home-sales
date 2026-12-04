// The Explore section: shared filters, key numbers and two charts that follow the filters.
import { inScope, median, groupBy, usd, int, escapeHtml as h, shortCampus } from "./data.js";
import { defaultState, applyFilters, toQuery, fromQuery } from "./filters.js";
import { readPalette, palette, make, base, endLabel, legend, wrap, isNarrow } from "./charts.js";

const $ = (id) => document.getElementById(id);
let ALL = [];            // every row
let SCOPE = [];          // rows inside the $10,000 to $5,000,000 price scope
let BOUNDS = { min: 0, max: 16 };
let LISTS = { campuses: [], cities: [] };
let state = null;
let slider = null;

// ---------- Setup ----------
export function initExplore(rows) {
  ALL = rows;
  SCOPE = rows.filter(inScope);
  const miles = rows.map((r) => r.miles);
  BOUNDS = { min: Math.floor(Math.min(...miles) * 10) / 10, max: Math.ceil(Math.max(...miles) * 10) / 10 };
  LISTS = {
    campuses: [...new Set(rows.map((r) => r.campus))].sort(),
    cities: [...new Set(rows.map((r) => r.cityState))].sort(),
  };
  fillAreaSelect();
  buildSlider();
  state = fromQuery(location.search, LISTS, BOUNDS);
  syncControls();
  bindControls();
  refresh();
}

function fillAreaSelect() {
  const opt = (value, label) => `<option value="${h(value)}">${h(label)}</option>`;
  $("f-area").innerHTML =
    '<option value="">All campus areas and cities</option>' +
    `<optgroup label="Campus areas">${LISTS.campuses.map((c) => opt("campus|" + c, shortCampus(c))).join("")}</optgroup>` +
    `<optgroup label="Cities">${LISTS.cities.map((c) => opt("city|" + c, c)).join("")}</optgroup>`;
}

function buildSlider() {
  const el = $("f-dslider");
  slider = noUiSlider.create(el, {
    start: [BOUNDS.min, BOUNDS.max], connect: true, step: 0.1, behaviour: "tap-drag",
    range: { min: BOUNDS.min, max: BOUNDS.max },
    format: { to: (v) => Number(v).toFixed(1), from: (v) => Number(v) },
  });
  const handles = el.querySelectorAll(".noUi-handle");
  handles[0].setAttribute("aria-label", "Minimum distance to campus in miles");
  handles[1].setAttribute("aria-label", "Maximum distance to campus in miles");
}

// ---------- State <-> controls ----------
function syncControls() {
  $("f-area").value = state.areaType ? state.areaType + "|" + state.areaName : "";
  $("f-year").value = state.year;
  $("f-beds").value = state.beds;
  $("f-pmin").value = state.pmin === null ? "" : state.pmin.toLocaleString("en-US");
  $("f-pmax").value = state.pmax === null ? "" : state.pmax.toLocaleString("en-US");
  $("f-dmin").value = state.dmin.toFixed(1);
  $("f-dmax").value = state.dmax.toFixed(1);
  slider.set([state.dmin, state.dmax]);
  for (const name of ["basement", "fireplace", "level"]) {
    const radio = document.querySelector(`input[name="${name}"][value="${state[name]}"]`);
    if (radio) radio.checked = true;
  }
}

const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const parseMoney = (text) => {          // "$400,000" -> 400000; blank -> null
  const digits = text.replace(/[^0-9]/g, "");
  return digits === "" ? null : Number(digits);
};

function bindControls() {
  $("f-area").addEventListener("change", (e) => {
    const [type, ...name] = e.target.value.split("|");
    state.areaType = e.target.value ? type : "";
    state.areaName = e.target.value ? name.join("|") : "";
    refresh();
  });
  $("f-year").addEventListener("change", (e) => { state.year = e.target.value; refresh(); });
  $("f-beds").addEventListener("change", (e) => { state.beds = e.target.value; refresh(); });

  for (const [id, key] of [["f-pmin", "pmin"], ["f-pmax", "pmax"]]) {
    const input = $(id);
    const commit = () => {
      state[key] = parseMoney(input.value);
      input.value = state[key] === null ? "" : state[key].toLocaleString("en-US");
      refresh();
    };
    input.addEventListener("input", debounce(() => { state[key] = parseMoney(input.value); refresh(); }, 350));
    input.addEventListener("change", commit);
    input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } });
  }

  // Distance: the slider and the two number inputs stay in sync
  const applySlider = debounce(refresh, 120);
  slider.on("slide", (values) => {
    state.dmin = Number(values[0]); state.dmax = Number(values[1]);
    $("f-dmin").value = state.dmin.toFixed(1); $("f-dmax").value = state.dmax.toFixed(1);
    applySlider();
  });
  slider.on("change", (values) => {
    state.dmin = Number(values[0]); state.dmax = Number(values[1]);
    $("f-dmin").value = state.dmin.toFixed(1); $("f-dmax").value = state.dmax.toFixed(1);
    refresh();
  });
  const commitDistance = (changed) => {
    let lo = parseFloat($("f-dmin").value), hi = parseFloat($("f-dmax").value);
    if (!Number.isFinite(lo)) lo = BOUNDS.min;
    if (!Number.isFinite(hi)) hi = BOUNDS.max;
    const clamp = (x) => Math.min(BOUNDS.max, Math.max(BOUNDS.min, Math.round(x * 10) / 10));
    lo = clamp(lo); hi = clamp(hi);
    if (lo > hi) { if (changed === "min") lo = hi; else hi = lo; }   // never let min pass max
    state.dmin = lo; state.dmax = hi;
    $("f-dmin").value = lo.toFixed(1); $("f-dmax").value = hi.toFixed(1);
    slider.set([lo, hi]);
    refresh();
  };
  $("f-dmin").addEventListener("change", () => commitDistance("min"));
  $("f-dmax").addEventListener("change", () => commitDistance("max"));

  for (const name of ["basement", "fireplace", "level"]) {
    document.querySelectorAll(`input[name="${name}"]`).forEach((r) =>
      r.addEventListener("change", () => { state[name] = r.value; refresh(); }));
  }

  const reset = () => { state = defaultState(BOUNDS); syncControls(); refresh(); };
  $("f-reset").addEventListener("click", reset);
  $("f-reset-empty").addEventListener("click", reset);
  $("f-copy").addEventListener("click", copyLink);

  // On wide screens the filter panel is always open; on small screens it can be folded away
  const panel = $("filters-panel"), mq = matchMedia("(max-width: 900px)");
  const place = () => { panel.open = !mq.matches; panel.classList.toggle("collapsible", mq.matches); };
  mq.addEventListener("change", place);
  place();
}

async function copyLink() {
  const status = $("f-copy-status");
  try {
    await navigator.clipboard.writeText(location.href);
    status.textContent = "Link copied. Anyone who opens it sees these filters.";
  } catch (e) {
    status.textContent = "Copy this page's address from the browser to share these filters.";
  }
}

// ---------- Update everything ----------
function writeUrl() {
  const q = toQuery(state, BOUNDS).toString();
  history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
}

function priceHint() {
  const { pmin, pmax } = state;
  let msg = "Both ends are included.";
  if (pmin !== null && pmax !== null && pmin > pmax) msg = "The minimum is above the maximum, so no sales can match.";
  else if ((pmax !== null && pmax < 10000) || (pmin !== null && pmin > 5000000)) msg = "Only sales from $10,000 to $5,000,000 are counted, so none can match.";
  else if ((pmax !== null && pmax > 5000000) || (pmin !== null && pmin < 10000)) msg = "Only sales from $10,000 to $5,000,000 are counted.";
  $("f-price-hint").textContent = msg;
}

let current = [];
export function refresh() {
  writeUrl();
  priceHint();
  current = applyFilters(SCOPE, state);
  updateCards();
  const empty = current.length === 0;
  $("explore-empty").hidden = !empty;
  $("explore-cards").classList.toggle("is-empty", empty);
  drawCharts();
}

function describeArea() {
  if (!state.areaType) return "";
  return state.areaType === "campus" ? shortCampus(state.areaName) : state.areaName;
}

function updateCards() {
  const n = current.length;
  const dash = "—";
  $("explore-summary").textContent = n === 0
    ? `0 of ${int(SCOPE.length)} sales match your filters.`
    : `${int(n)} of ${int(SCOPE.length)} sales match your filters${state.areaType ? " in " + describeArea() : ""}.`;
  $("c-count").textContent = int(n);
  $("c-count-sub").textContent = n === SCOPE.length ? "All sales in scope" : `${((n / SCOPE.length) * 100).toFixed(1)}% of all sales in scope`;
  if (n === 0) {
    for (const id of ["c-median", "c-dom", "c-miles"]) $(id).textContent = dash;
    $("c-median-sub").innerHTML = "&nbsp;"; $("c-dom-sub").innerHTML = "&nbsp;";
    return;
  }
  $("c-median").textContent = usd(median(current.map((r) => r.price)));
  $("c-median-sub").textContent = "Half sold for more, half for less";
  const doms = current.filter((r) => r.dom !== null).map((r) => r.dom);
  $("c-dom").textContent = doms.length ? median(doms).toFixed(1) + " days" : dash;
  $("c-dom-sub").textContent = doms.length ? `${int(doms.length)} sales with both dates` : "No sales with both dates";
  $("c-miles").textContent = median(current.map((r) => r.miles)).toFixed(1) + " mi";
}

// ---------- Charts ----------
export function drawCharts() {
  readPalette();
  const P = palette();
  const emptyAll = current.length === 0;
  $("explore-charts").hidden = emptyAll && applyFilters(SCOPE, state, { skipArea: true }).length === 0;
  if (!$("explore-charts").hidden) { drawAreaChart(P); drawHistogram(P, emptyAll); }
}

// Bar chart: median price per campus area or city, for the sales matching every filter except Area
function drawAreaChart(P) {
  const rows = applyFilters(SCOPE, state, { skipArea: true });
  const byCampus = state.level === "campus";
  const list = [...groupBy(rows, (r) => (byCampus ? r.campus : r.cityState))]
    .map(([name, rs]) => ({ name, n: rs.length, median: median(rs.map((r) => r.price)) }))
    .sort((a, b) => b.median - a.median || a.name.localeCompare(b.name));
  const selected = state.areaType === state.level ? state.areaName : null;
  const label = (name) => (byCampus ? shortCampus(name) : name);
  legend("area-legend", selected
    ? [{ color: P.accent, label: "Selected area" }, { color: P.quiet, label: "Other areas" }]
    : [{ color: P.quiet, label: byCampus ? "Campus areas" : "Cities" }]);
  $("area-note").textContent = `Median sale price of the ${int(rows.length)} sales that match the filters, for each ${byCampus ? "campus area" : "city"}. Areas with no matching sales are left out.`;
  if (!list.length) { if (window.Chart && Chart.getChart("area-chart")) Chart.getChart("area-chart").destroy(); return; }
  const o = base({ title: `Median sale price by ${byCampus ? "campus area" : "city"}`, xTitle: "Median sale price (US dollars)", xTitleShort: "Median sale price", yTitle: byCampus ? "Campus area" : "City",
    tooltip: { callbacks: {
      title: (items) => list[items[0].dataIndex].name,
      label: (c) => `Median: ${usd(c.parsed.x)}`,
      afterLabel: (c) => `${int(list[c.dataIndex].n)} sales`,
    } } });
  o.animation = false;
  o.scales.x.ticks.callback = (v) => compact(v);
  o.scales.x.ticks.maxRotation = 0;
  o.scales.x.ticks.maxTicksLimit = isNarrow() ? 5 : 9;
  o.scales.x.grace = isNarrow() ? "34%" : "14%";
  o.scales.y.ticks.callback = function (v) { const t = label(this.getLabelForValue(v)); return byCampus ? wrap(t) : t; };
  o.plugins.datalabels = endLabel((v) => usd(v));
  make("area-chart", list.length * (byCampus ? 34 : 27) + 100, { type: "bar", data: {
    labels: list.map((c) => c.name),
    datasets: [{ data: list.map((c) => c.median), borderRadius: 3,
      backgroundColor: list.map((c) => (c.name === selected ? P.accent : P.quiet)) }],
  }, options: o }, `Bar chart of the median sale price for each ${byCampus ? "campus area" : "city"} among the sales that match the filters.`);
}

// Histogram: how many matching sales fall in each price band
const STEPS = [5e3, 1e4, 2e4, 2.5e4, 5e4, 1e5, 2e5, 2.5e5, 5e5, 1e6];
const compact = (v) => (v >= 1e6 ? "$" + +(v / 1e6).toFixed(2) + "M" : "$" + +(v / 1e3).toFixed(0) + "K");

function histogramBins(prices) {
  const v = prices.slice().sort((a, b) => a - b);
  const p95 = v[Math.floor(0.95 * (v.length - 1))];              // the last bin collects everything above this
  const step = STEPS.find((s) => s >= p95 / 15) || 1e6;
  const lo = Math.floor(v[0] / step) * step;
  let hi = Math.ceil(p95 / step) * step;
  if (hi <= lo) hi = lo + step;
  const nBins = Math.round((hi - lo) / step);
  const bins = Array.from({ length: nBins + 1 }, (_, i) => ({
    from: lo + i * step, to: i < nBins ? lo + (i + 1) * step : null, count: 0,
  }));
  for (const x of v) bins[x >= hi ? nBins : Math.floor((x - lo) / step)].count++;
  return bins;
}

function drawHistogram(P, emptyAll) {
  if (emptyAll) {
    const c = window.Chart && Chart.getChart("hist-chart"); if (c) c.destroy();
    $("hist-note").textContent = "";
    $("hist-legend").innerHTML = "";
    return;
  }
  const bins = histogramBins(current.map((r) => r.price));
  const rangeText = (b) => (b.to === null ? `${usd(b.from)} or more` : `${usd(b.from)} to ${usd(b.to - 1)}`);
  legend("hist-legend", [{ color: P.primary, label: "Sales in each price band" }]);
  $("hist-note").textContent = `Each bar counts the matching sales in one price band. The last bar collects every sale at or above ${usd(bins.at(-1).from)}.`;
  const o = base({ title: "How many sales at each price", xTitle: "Sale price (US dollars)", xTitleShort: "Sale price", yTitle: "Number of sales", horizontal: false,
    tooltip: { callbacks: {
      title: (items) => rangeText(bins[items[0].dataIndex]),
      label: (c) => `${int(c.parsed.y)} sales`,
    } } });
  o.animation = false;
  o.scales.x = { title: o.scales.x.title, grid: { display: false },
    ticks: { color: P.muted, maxRotation: 0, autoSkip: true, maxTicksLimit: isNarrow() ? 5 : 10,
      callback: function (v) { const b = bins[v]; return b.to === null ? compact(b.from) + "+" : compact(b.from); } } };
  o.scales.y = { title: o.scales.y.title, beginAtZero: true, grid: { color: P.grid }, ticks: { color: P.muted, precision: 0, callback: (v) => int(v) } };
  make("hist-chart", isNarrow() ? 300 : 340, { type: "bar", data: {
    labels: bins.map((b) => compact(b.from)),
    datasets: [{ data: bins.map((b) => b.count), backgroundColor: P.primary, borderRadius: 2, categoryPercentage: 1, barPercentage: 0.96 }],
  }, options: o }, `Histogram of sale prices for the ${int(current.length)} sales that match the filters.`);
}
