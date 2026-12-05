// The Explore section: shared filters, key numbers and two charts that follow the filters.
import { addBar, setBarText } from "./stickybar.js";
import { inScope, median, groupBy, usd, int, escapeHtml as h, shortCampus } from "./data.js";
import { defaultState, applyFilters, toQuery, fromQuery, EXPLORE_KEYS } from "./filters.js";
import { updateUrl } from "./urlstate.js";
import { readPalette, palette, make, base, endLabel, legend, wrap, isNarrow } from "./charts.js";
import { mapAvailable, initMap, setTheme, updateMarkers, resizeMap } from "./mapview.js";

const $ = (id) => document.getElementById(id);
let ALL = [];            // every row
let SCOPE = [];          // rows inside the $10,000 to $5,000,000 price scope
let BOUNDS = { min: 0, max: 16 };
let LISTS = { campuses: [], cities: [] };
let state = null;
let slider = null;
let POS = { campus: new Map(), city: new Map() };   // median latitude and longitude of each area
let DEFAULT_PAIR = ["", ""];                        // the two campus areas with the most sales
let mapOn = false;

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
  computePositions();
  fillAreaSelect();
  fillCompareSelects();
  buildSlider();
  if (mapAvailable()) {
    initMap($("map"), pickFromMap);
    mapOn = true;
  } else {
    $("map").innerHTML = '<p class="map-fallback">The map could not be loaded. You can still choose a campus area or city in the Filters menu.</p>';
  }
  state = fromQuery(location.search, LISTS, BOUNDS);
  syncControls();
  bindControls();
  buildTableHead();
  refresh(true);                           // keep the page number from a shared link
}

function fillAreaSelect() {
  const opt = (value, label) => `<option value="${h(value)}">${h(label)}</option>`;
  $("f-area").innerHTML =
    '<option value="">All campus areas and cities</option>' +
    `<optgroup label="Campus areas">${LISTS.campuses.map((c) => opt("campus|" + c, shortCampus(c))).join("")}</optgroup>` +
    `<optgroup label="Cities">${LISTS.cities.map((c) => opt("city|" + c, c)).join("")}</optgroup>`;
}

// The dataset has no campus coordinates, so each area is placed at the median latitude and longitude of its sales
function computePositions() {
  for (const [type, key] of [["campus", (r) => r.campus], ["city", (r) => r.cityState]]) {
    for (const [name, rs] of groupBy(SCOPE, key)) POS[type].set(name, [median(rs.map((r) => r.lat)), median(rs.map((r) => r.lon))]);
  }
  const counts = [...groupBy(SCOPE, (r) => r.campus)].map(([n, rs]) => [n, rs.length]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  DEFAULT_PAIR = [counts[0][0], counts[1][0]];
}

function areaOptions(selected) {
  const opt = (v, label) => `<option value="${h(v)}"${v === selected ? " selected" : ""}>${h(label)}</option>`;
  return `<optgroup label="Campus areas">${LISTS.campuses.map((c) => opt(c, shortCampus(c))).join("")}</optgroup>` +
         `<optgroup label="Cities">${LISTS.cities.map((c) => opt(c, c)).join("")}</optgroup>`;
}
function fillCompareSelects() {
  $("cmp-a").innerHTML = areaOptions(DEFAULT_PAIR[0]);
  $("cmp-b").innerHTML = areaOptions(DEFAULT_PAIR[1]);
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
  $("cmp-a").value = state.cmpA || DEFAULT_PAIR[0];
  $("cmp-b").value = state.cmpB || DEFAULT_PAIR[1];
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
  for (const [id, key, def] of [["cmp-a", "cmpA", 0], ["cmp-b", "cmpB", 1]]) {
    $(id).addEventListener("change", (e) => { state[key] = e.target.value === DEFAULT_PAIR[def] ? "" : e.target.value; refresh(true); });
  }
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
      r.addEventListener("change", () => { state[name] = r.value; refresh(name === "level"); }));
  }

  const reset = () => { state = defaultState(BOUNDS); syncControls(); refresh(); };
  $("f-reset").addEventListener("click", reset);
  $("f-reset-empty").addEventListener("click", reset);
  $("f-copy").addEventListener("click", copyLink);

  // On wide screens the filter panel is always open; on small screens it can be folded away
  const panel = $("filters-panel"), mq = matchMedia("(max-width: 900px)");
  const place = () => { panel.open = !mq.matches; panel.classList.toggle("collapsible", mq.matches); };
  mq.addEventListener("change", place);
  window.addEventListener("pageshow", place);     // a browser can restore an old open state when coming back to the page
  place();
  addBar("explore", panel, document.querySelector(".explore-inner"), { onJump: () => { panel.open = true; } });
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
  updateUrl(EXPLORE_KEYS, toQuery(state, BOUNDS));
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
export function refresh(keepPage = false) {
  if (!keepPage) state.page = 1;          // any filter change goes back to the first page of the table
  writeUrl();
  priceHint();
  current = applyFilters(SCOPE, state);
  updateCards();
  const empty = current.length === 0;
  $("explore-empty").hidden = !empty;
  $("explore-cards").classList.toggle("is-empty", empty);
  updateMapView();
  renderCompare();
  renderTable();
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
  setBarText("explore", `${int(n)} sales match`);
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
  if (mapOn) setTheme();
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

// Bands are [from, to): a sale at exactly "to" belongs to the next band. The last band holds the
// highest prices, from where the regular bands stop up to the highest price in the group (max).
function histogramBins(prices) {
  const v = prices.slice().sort((a, b) => a - b);
  const p95 = v[Math.floor(0.95 * (v.length - 1))];
  const step = STEPS.find((s) => s >= p95 / 15) || 1e6;
  const lo = Math.floor(v[0] / step) * step;
  let hi = Math.ceil(p95 / step) * step;
  if (hi <= lo) hi = lo + step;
  const nBins = Math.round((hi - lo) / step);
  const bins = Array.from({ length: nBins + 1 }, (_, i) => ({
    from: lo + i * step, to: i < nBins ? lo + (i + 1) * step : null, count: 0, max: null,
  }));
  for (const x of v) {
    const b = bins[x >= hi ? nBins : Math.floor((x - lo) / step)];
    b.count++;
    if (b.max === null || x > b.max) b.max = x;
  }
  if (bins.at(-1).count === 0) bins.pop();           // no sales above the regular bands
  return bins;
}
// "$300K\u2013$350K". The last bar always ends at the highest price actually in it.
const bandEnd = (b, isLast) => (isLast || b.to === null ? b.max : b.to);
// Axis labels: the band's start and end on two short horizontal lines, so nothing has to be rotated
const bandTick = (b, isLast) => {
  const end = bandEnd(b, isLast);
  return b.from === end ? [compact(b.from)] : [compact(b.from), "to " + compact(end)];
};
const bandRange = (b, isLast) => {                   // exact dollars, both ends included
  const end = isLast || b.to === null ? b.max : b.to - 1;
  return b.from === end ? usd(b.from) : `${usd(b.from)} to ${usd(end)}`;
};

function drawHistogram(P, emptyAll) {
  if (emptyAll) {
    const c = window.Chart && Chart.getChart("hist-chart"); if (c) c.destroy();
    $("hist-chart").parentElement.hidden = true;
    const fig = $("hist-chart").closest("figure");
    if (!fig.querySelector(".chart-title")) { const t = document.createElement("h3"); t.className = "chart-title"; t.textContent = "How many sales at each price"; fig.prepend(t); }
    $("hist-note").textContent = "No sales match the current filters, so there are no prices to count. Loosen a filter or use Reset.";
    $("hist-legend").innerHTML = "";
    return;
  }
  $("hist-chart").parentElement.hidden = false;
  const bins = histogramBins(current.map((r) => r.price));
  const last = bins.at(-1);
  legend("hist-legend", [{ color: P.primary, label: "Sales in each price band" }]);
  $("hist-note").textContent = `Each bar counts the matching sales in one price band, from its lower price up to just below the next one. ` +
    `The last bar ${last.from === last.max ? `is the highest price, ${usd(last.max)}` : `covers ${usd(last.from)} to ${usd(last.max)}, the highest price among these sales`}.`;
  const o = base({ title: "How many sales at each price", xTitle: "Sale price band (US dollars)", xTitleShort: "Sale price band", yTitle: "Number of sales", horizontal: false,
    tooltip: { callbacks: {
      title: (items) => bandRange(bins[items[0].dataIndex], items[0].dataIndex === bins.length - 1),
      label: (c) => `${int(c.parsed.y)} sales`,
    } } });
  o.animation = false;
  o.scales.x = { title: o.scales.x.title, grid: { display: false },
    ticks: { color: P.muted, autoSkip: true, maxRotation: 0, minRotation: 0, font: { size: isNarrow() ? 10 : 11 } } };
  o.scales.y = { title: o.scales.y.title, beginAtZero: true, grid: { color: P.grid }, ticks: { color: P.muted, precision: 0, callback: (v) => int(v) } };
  make("hist-chart", isNarrow() ? 330 : 380, { type: "bar", data: {
    labels: bins.map((b, i) => bandTick(b, i === bins.length - 1)),
    datasets: [{ data: bins.map((b) => b.count), backgroundColor: P.primary, borderRadius: 2, categoryPercentage: 1, barPercentage: 0.96 }],
  }, options: o }, `Histogram of sale prices for the ${int(current.length)} sales that match the filters, in price bands.`);
}

// ---------- Map ----------
function pickFromMap(item) {        // clicking a marker sets the Area filter; clicking it again clears it
  const same = state.areaType === state.level && state.areaName === item.name;
  state.areaType = same ? "" : state.level;
  state.areaName = same ? "" : item.name;
  syncControls();
  refresh();
}

let lastView = null;
function viewBounds() {              // the selected area's sales, or every area
  const pts = state.areaType
    ? SCOPE.filter((r) => (state.areaType === "campus" ? r.campus : r.cityState) === state.areaName).map((r) => [r.lat, r.lon])
    : [...POS[state.level].values()];
  const lats = pts.map((p) => p[0]), lons = pts.map((p) => p[1]);
  return [[Math.min(...lats), Math.min(...lons)], [Math.max(...lats), Math.max(...lons)]];
}

function updateMapView() {
  if (!mapOn) return;
  const byCampus = state.level === "campus";
  const rows = applyFilters(SCOPE, state, { skipArea: true });   // markers show every area, so the other areas stay visible
  const groups = groupBy(rows, byCampus ? (r) => r.campus : (r) => r.cityState);
  const items = (byCampus ? LISTS.campuses : LISTS.cities).map((name) => {
    const rs = groups.get(name) || [];
    return { name, label: byCampus ? shortCampus(name) : name, count: rs.length,
      median: rs.length ? median(rs.map((r) => r.price)) : null,
      lat: POS[state.level].get(name)[0], lon: POS[state.level].get(name)[1],
      selected: state.areaType === state.level && state.areaName === name };
  });
  const view = state.areaType + "|" + state.areaName + "|" + state.level;
  updateMarkers(items, { bounds: view !== lastView ? viewBounds() : null, fmtMoney: usd, fmtInt: int });
  lastView = view;
  $("map-note").textContent = `Marker size is the number of sales that match the other filters. Click a marker to filter by that ${byCampus ? "campus area" : "city"}; click it again to clear. ` +
    "Markers are placed at the median location of each area's sales. Zoom with the + and \u2212 buttons to separate markers that sit close together.";
}

// ---------- Side-by-side comparison ----------
function renderCompare() {
  const a = state.cmpA || DEFAULT_PAIR[0], b = state.cmpB || DEFAULT_PAIR[1];
  const rows = applyFilters(SCOPE, state, { skipArea: true });
  const stats = (name) => {
    const rs = rows.filter((r) => r.campus === name || r.cityState === name);
    const doms = rs.filter((r) => r.dom !== null).map((r) => r.dom);
    return { n: rs.length, price: rs.length ? median(rs.map((r) => r.price)) : null,
      dom: doms.length ? median(doms) : null, domN: doms.length, miles: rs.length ? median(rs.map((r) => r.miles)) : null };
  };
  const label = (name) => (LISTS.campuses.includes(name) ? shortCampus(name) : name);
  const A = stats(a), B = stats(b), dash = "\u2014";
  // tag: which value gets the small label. Neutral words: a higher price or a longer distance is not "better"
  const metrics = [
    { name: "Median sale price", get: (x) => x.price, fmt: (v) => usd(v), tag: "Higher", wins: (v, o) => v > o },
    { name: "Number of sales", get: (x) => x.n, fmt: (v) => int(v), tag: "More", wins: (v, o) => v > o },
    { name: "Median days on market", get: (x) => x.dom, fmt: (v) => v.toFixed(1) + " days", sub: (x) => `${int(x.domN)} sales with both dates`, tag: "Faster", wins: (v, o) => v < o },
    { name: "Median miles to campus", get: (x) => x.miles, fmt: (v) => v.toFixed(1) + " mi", tag: "Farther", wins: (v, o) => v > o },
  ];
  const cell = (m, x, other, cls) => {
    const v = m.get(x), o = m.get(other);
    if (v === null) return `<td><span class="cmp-value">${dash}</span></td>`;
    const top = Math.max(v, o ?? 0);
    const tag = o !== null && m.wins(v, o) ? `<span class="tag">${m.tag}</span>` : "";
    return `<td><span class="cmp-value">${m.fmt(v)}</span>${tag}${m.sub ? `<span class="cmp-sub">${m.sub(x)}</span>` : ""}` +
           `<span class="cmp-bar"><span class="${cls}" style="width:${top ? (v / top) * 100 : 0}%"></span></span></td>`;
  };
  $("cmp-table").innerHTML =
    `<thead><tr><th scope="col"><span class="visually-hidden">Measure</span></th>` +
    `<th scope="col"><span class="dot dot-a"></span>${h(label(a))}</th><th scope="col"><span class="dot dot-b"></span>${h(label(b))}</th></tr></thead><tbody>` +
    metrics.map((m) => `<tr><th scope="row">${m.name}</th>${cell(m, A, B, "bar-a")}${cell(m, B, A, "bar-b")}</tr>`).join("") + "</tbody>";
  const none = A.n === 0 || B.n === 0;
  $("cmp-note").textContent = (a === b ? "Choose two different areas to compare. " : "") +
    (none ? "One of the areas has no sales that match the filters. " : "") +
    `Uses the sales that match every filter except Campus area or city (${int(rows.length)} sales).`;
}

// ---------- Sortable table ----------
const PAGE_SIZE = 25;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDate = (iso) => `${MONTHS[Number(iso.slice(5, 7)) - 1]} ${Number(iso.slice(8, 10))}, ${iso.slice(0, 4)}`;
// type: how a column sorts and how its direction is described. hide: columns dropped on small screens
const COLS = [
  { key: "city", label: "City", get: (r) => r.cityState, type: "text" },
  { key: "campus", label: "Campus area", get: (r) => r.campus, show: (r) => shortCampus(r.campus), type: "text", hide: "hide-sm", wrap: true },
  { key: "date", label: "Sale date", get: (r) => r.saleDate, fmt: fmtDate, type: "date" },
  { key: "price", label: "Sale price", get: (r) => r.price, fmt: usd, type: "num" },
  { key: "beds", label: "Beds", get: (r) => r.beds, fmt: int, type: "num", hide: "hide-xxs" },
  { key: "baths", label: "Baths", get: (r) => r.baths, fmt: String, type: "num", hide: "hide-sm" },
  { key: "miles", label: "Miles to campus", get: (r) => r.miles, fmt: (v) => v.toFixed(1), type: "num", hide: "hide-xs" },
  { key: "year", label: "Year built", get: (r) => r.yearBuilt, fmt: String, type: "num", hide: "hide-sm" },
  { key: "dom", label: "Days on market", get: (r) => r.dom, fmt: int, type: "num", hide: "hide-xs" },
];
const colOf = (key) => COLS.find((c) => c.key === key);
const cellClass = (c) => [c.type === "num" ? "num" : "", c.hide || "", c.wrap ? "wrap" : ""].join(" ").trim();

function buildTableHead() {
  $("sales-table").tHead.innerHTML = "<tr>" + COLS.map((c) =>
    `<th scope="col" class="${cellClass(c)}" data-key="${c.key}" aria-sort="none">` +
    `<button type="button" class="sort-btn" data-key="${c.key}">${c.label}` +
    `<svg class="sort-icon" viewBox="0 0 24 24" aria-hidden="true"><path class="up" d="m8 9 4-4 4 4"/><path class="down" d="m8 15 4 4 4-4"/></svg></button></th>`).join("") + "</tr>";
  $("sales-table").tHead.addEventListener("click", (e) => {
    const btn = e.target.closest(".sort-btn");
    if (!btn) return;
    const key = btn.dataset.key;
    if (state.sortKey === key) state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
    else { state.sortKey = key; state.sortDir = colOf(key).type === "text" ? "asc" : "desc"; }   // text A to Z first; numbers and dates, biggest first
    state.page = 1;
    writeUrl();
    renderTable();
    const c = colOf(key), asc = state.sortDir === "asc";
    $("sort-status").textContent = `Sorted by ${c.label}, ${c.type === "text" ? (asc ? "A to Z" : "Z to A") : c.type === "date" ? (asc ? "oldest first" : "newest first") : (asc ? "lowest first" : "highest first")}.`;
  });
  $("pg-prev").addEventListener("click", () => { state.page--; writeUrl(); renderTable(); });
  $("pg-next").addEventListener("click", () => { state.page++; writeUrl(); renderTable(); });
}

function renderTable() {
  const card = $("table-card");
  card.hidden = current.length === 0;
  if (current.length === 0) return;
  const col = colOf(state.sortKey), dir = state.sortDir === "asc" ? 1 : -1;
  // Missing values always sort last, whichever way the column is sorted
  const sorted = current.slice().sort((a, b) => {
    const x = col.get(a), y = col.get(b);
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return dir * (typeof x === "string" ? x.localeCompare(y) : x - y);
  });
  const pages = Math.ceil(sorted.length / PAGE_SIZE);
  state.page = Math.min(Math.max(1, state.page), pages);
  const start = (state.page - 1) * PAGE_SIZE;
  $("sales-table").tBodies[0].innerHTML = sorted.slice(start, start + PAGE_SIZE).map((r) =>
    "<tr>" + COLS.map((c) => {
      const v = c.get(r);
      const text = v === null ? '<span class="missing" title="Not recorded">\u2014</span>' : h(c.show ? c.show(r) : c.fmt ? c.fmt(v) : v);
      return `<td class="${cellClass(c)}">${text}</td>`;
    }).join("") + "</tr>").join("");
  for (const th of $("sales-table").tHead.rows[0].cells) {
    th.setAttribute("aria-sort", th.dataset.key === state.sortKey ? (state.sortDir === "asc" ? "ascending" : "descending") : "none");
  }
  $("pager-info").textContent = `Showing ${int(start + 1)}\u2013${int(Math.min(start + PAGE_SIZE, sorted.length))} of ${int(sorted.length)} sales (page ${int(state.page)} of ${int(pages)})`;
  $("pg-prev").disabled = state.page <= 1;
  $("pg-next").disabled = state.page >= pages;
  writeUrl();      // the page number may have been corrected
}
