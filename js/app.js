import { loadData, inScope, usd, int, escapeHtml } from "./data.js";
import { q1, q2, q3, q4, q5, q6 } from "./questions.js";
import { drawAll } from "./charts.js";
import { initExplore, drawCharts as drawExplore } from "./explore.js";

const $ = (id) => document.getElementById(id);
let results = null;
const redraw = () => { drawAll(results); drawExplore(); };

// ---------- Light and dark mode ----------
const root = document.documentElement;
function storedTheme() { try { return localStorage.getItem("theme"); } catch (e) { return null; } }
function currentTheme() {
  return root.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}
function syncToggle() {
  const dark = currentTheme() === "dark";
  const btn = $("theme-toggle");
  btn.setAttribute("aria-pressed", String(dark));
  btn.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  btn.title = btn.getAttribute("aria-label");
}
$("theme-toggle").addEventListener("click", () => {
  const next = currentTheme() === "dark" ? "light" : "dark";
  root.dataset.theme = next;
  try { localStorage.setItem("theme", next); } catch (e) { /* the choice just is not remembered */ }
  syncToggle();
  if (results) redraw();
});
matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if (!storedTheme()) { syncToggle(); if (results) redraw(); }
});
syncToggle();

// Redraw when the screen crosses the phone width, because the slope chart changes its labels
let wasNarrow = matchMedia("(max-width: 600px)").matches;
matchMedia("(max-width: 600px)").addEventListener("change", (e) => {
  if (e.matches !== wasNarrow) { wasNarrow = e.matches; if (results) redraw(); }
});

// ---------- Load the data and draw ----------
function fillIntro(rows) {
  const valid = rows.filter(inScope);
  const dates = rows.map((r) => r.saleDate).filter(Boolean).sort();
  const fmt = (iso) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
  $("stat-rows").textContent = int(rows.length);
  $("stat-valid").textContent = int(valid.length);
  $("stat-cities").textContent = new Set(rows.map((r) => r.cityState)).size;
  $("stat-campus").textContent = new Set(rows.map((r) => r.campus)).size;
  $("stat-dates").textContent = fmt(dates[0]) + " to " + fmt(dates.at(-1));
}

async function main() {
  try {
    const rows = await loadData();
    results = { q1: q1(rows), q2: q2(rows), q3: q3(rows), q4: q4(rows), q5: q5(rows), q6: q6(rows) };
    fillIntro(rows);
    drawAll(results);
    initExplore(rows);
    $("loading").hidden = true;
    document.body.classList.add("loaded");
  } catch (err) {
    console.error(err);
    $("loading").hidden = false;
    $("loading").classList.add("error");
    $("loading").innerHTML = "Sorry, the sales data could not be loaded. Please reload the page. <small>" + escapeHtml(err.message) + "</small>";
  }
}
main();
