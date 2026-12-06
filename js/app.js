import { loadData, inScope, usd, int, escapeHtml } from "./data.js";
import { q1, q2, q3, q4, q5, q6 } from "./questions.js";
import { drawAll } from "./charts.js";
import { initExplore, drawCharts as drawExplore } from "./explore.js";
import { syncTopbarHeight } from "./stickybar.js";
import { initInsights } from "./insights.js";
import { initInteractive, drawInteractive } from "./interactive.js";

const $ = (id) => document.getElementById(id);
let results = null;
const redraw = () => { drawAll(results); drawExplore(); drawInteractive(); };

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

// ---------- Section menu on narrow screens ----------
const menuButton = $("menu-button"), nav = $("site-nav");
function setMenu(open, { returnFocus = false } = {}) {
  nav.classList.toggle("is-open", open);
  menuButton.setAttribute("aria-expanded", String(open));
  menuButton.setAttribute("aria-label", open ? "Close the section menu" : "Open the section menu");
  if (!open && returnFocus) menuButton.focus();
}
menuButton.addEventListener("click", () => setMenu(menuButton.getAttribute("aria-expanded") !== "true"));
nav.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && nav.classList.contains("is-open")) setMenu(false, { returnFocus: true }); });
document.addEventListener("click", (e) => {      // a tap outside the menu closes it
  if (nav.classList.contains("is-open") && !e.target.closest("#site-nav, #menu-button")) setMenu(false);
});
matchMedia("(min-width: 1361px)").addEventListener("change", (e) => { if (e.matches) setMenu(false); });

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
    initInteractive(rows);
    initInsights(rows, results.q3);
    $("loading").hidden = true;
    document.body.classList.add("loaded");
    // Charts draw text on a canvas, so redraw once the web font has loaded
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => redraw());
  } catch (err) {
    console.error(err);
    $("loading").hidden = false;
    $("loading").classList.add("error");
    $("loading").innerHTML = "Sorry, the sales data could not be loaded. Please reload the page. <small>" + escapeHtml(err.message) + "</small>";
  }
}
syncTopbarHeight();

// Back to top: a small button that appears after scrolling down
const toTop = $("to-top");
const phone = matchMedia("(max-width: 700px)");
let lastY = window.scrollY, hideTimer = 0;
const showTop = () => {
  const y = window.scrollY;
  if (y < 800) { toTop.hidden = true; lastY = y; return; }
  if (!phone.matches) { toTop.hidden = false; lastY = y; return; }
  // On phones: only while scrolling up, and it hides again when scrolling stops, so it stays off the text
  if (y < lastY - 8) {
    toTop.hidden = false;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => { toTop.hidden = true; }, 2500);
  } else if (y > lastY + 8) { toTop.hidden = true; }
  lastY = y;
};
window.addEventListener("scroll", showTop, { passive: true });
showTop();
toTop.addEventListener("click", (e) => {
  e.preventDefault();      // keep the address free of #top so shared links stay as they are
  window.scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  document.querySelector(".brand").focus({ preventScroll: true });
});
main();
