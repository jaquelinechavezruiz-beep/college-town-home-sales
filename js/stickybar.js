// Phones: a slim bar that stays under the top bar while a chart is on screen, shows the current
// settings and jumps back to the controls. On wide screens the controls themselves stay pinned
// (see the .q-sticky and .filters-panel rules in site.css), so these bars are hidden there.
const bars = {}, pending = {};
const topbar = () => document.querySelector(".topbar");

export function syncTopbarHeight() {
  const set = () => document.documentElement.style.setProperty("--topbar-h", topbar().offsetHeight + "px");
  set();
  window.addEventListener("resize", set);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
}

// controls: the element to jump to. place(slot): puts the slot in the page, inside the area the bar should follow.
export function addBar(key, controls, place, { onJump } = {}) {
  const slot = document.createElement("div");
  slot.className = "bar-slot";
  slot.innerHTML = `<button type="button" class="bar-btn" hidden><span class="bar-text"></span><span class="bar-change">Change</span></button>`;
  place(slot);
  const btn = slot.querySelector("button");
  bars[key] = btn.querySelector(".bar-text");
  if (pending[key]) setBarText(key, pending[key]);
  btn.setAttribute("aria-label", "Change the settings");
  const h = () => topbar().offsetHeight;
  // Show the bar once the controls have scrolled up under the top bar. A scroll listener is used because an
  // IntersectionObserver misses jumps that skip past the controls (menu links, anchors).
  let queued = false;
  const update = () => { queued = false; btn.hidden = controls.getBoundingClientRect().bottom > h(); };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  update();
  btn.addEventListener("click", () => {
    if (onJump) onJump();
    controls.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    const target = controls.matches("details") ? controls.querySelector("summary") : controls;
    target.focus({ preventScroll: true });
  });
}

export function setBarText(key, text) {
  pending[key] = text;
  if (bars[key]) { bars[key].textContent = text; bars[key].closest("button").setAttribute("aria-label", "Change the settings: " + text); }
}
