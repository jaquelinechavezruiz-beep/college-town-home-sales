// Phones and tablets: one slim bar fixed under the top bar. While a question's chart (or the Explore results)
// is on screen and its controls have scrolled out of view, the bar shows the current settings and jumps back
// to the controls. On wide screens the controls themselves stay pinned (see .q-sticky and .filters-panel in
// site.css), so the bar is hidden there.
//
// The bar uses position: fixed on purpose. An earlier version used a zero-height sticky element inside each
// section, which did not show on iOS Safari.
const entries = [];            // { key, controls, area, text, onJump }
let bar, text, btn, current = null, queued = false;
const topbar = () => document.querySelector(".topbar");

export function syncTopbarHeight() {
  const set = () => { document.documentElement.style.setProperty("--topbar-h", topbar().offsetHeight + "px"); queue(); };
  set();
  window.addEventListener("resize", set);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
}

function build() {
  bar = document.createElement("div");
  bar.className = "settings-bar";
  bar.hidden = true;
  bar.innerHTML = `<button type="button" class="bar-btn"><span class="bar-text"></span><span class="bar-change">Change</span></button>`;
  document.body.appendChild(bar);
  btn = bar.querySelector("button");
  text = bar.querySelector(".bar-text");
  btn.addEventListener("click", () => {
    const e = current;
    if (!e) return;
    if (e.onJump) e.onJump();
    e.controls.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    (e.controls.matches("details") ? e.controls.querySelector("summary") : e.controls).focus({ preventScroll: true });
  });
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("touchmove", queue, { passive: true });
  window.addEventListener("resize", queue);
}

function update() {
  queued = false;
  const h = topbar().offsetHeight;
  // the first question whose controls are above the top bar while its area still reaches below it
  current = entries.find((e) => e.controls.getBoundingClientRect().bottom <= h && e.area.getBoundingClientRect().bottom > h + 48) || null;
  bar.hidden = !current;
  if (current) {
    text.textContent = current.text || "";
    btn.setAttribute("aria-label", "Change the settings: " + (current.text || ""));
  }
}
function queue() { if (bar && !queued) { queued = true; requestAnimationFrame(update); } }

// controls: where to jump to. area: the part of the page the bar should follow (the whole question, or the Explore results).
export function addBar(key, controls, area, { onJump } = {}) {
  if (!bar) build();
  entries.push({ key, controls, area, text: "", onJump });
  entries.sort((a, b) => (a.controls.compareDocumentPosition(b.controls) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
  setBarText(key, pending[key] || "");
  queue();
}

const pending = {};
export function setBarText(key, value) {
  pending[key] = value;
  const e = entries.find((x) => x.key === key);
  if (e) { e.text = value; if (current === e) text.textContent = value; }
}
