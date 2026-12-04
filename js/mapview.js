// The Explore map: one marker per campus area or city. Clicking a marker filters the page.
// Uses Leaflet (loaded from a script tag in index.html).

const TILES = {
  light: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
  dark: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
};
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>';

let map = null, tiles = null, layer = null, onSelect = null, tileMode = null;

const isDark = () => getComputedStyle(document.documentElement).colorScheme.includes("dark");

export function mapAvailable() { return typeof window.L !== "undefined"; }

export function initMap(el, handler) {
  onSelect = handler;
  map = L.map(el, {
    zoomControl: true, scrollWheelZoom: false, worldCopyJump: false, attributionControl: true,
    dragging: !L.Browser.mobile,            // on phones one finger scrolls the page; two fingers move the map
  }).setView([39, -92], 4);
  layer = L.layerGroup().addTo(map);
  setTheme();
  return map;
}

// Light or dark map tiles to match the page theme
export function setTheme() {
  if (!map) return;
  const mode = isDark() ? "dark" : "light";
  if (mode === tileMode) return;
  tileMode = mode;
  if (tiles) map.removeLayer(tiles);
  tiles = L.tileLayer(TILES[mode], { attribution: ATTRIBUTION, subdomains: "abcd", maxZoom: 18 }).addTo(map);
}

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// items: [{ name, label, count, median, lat, lon, selected }]
// bounds: [[south, west], [north, east]] to fit, or null to keep the current view
export function updateMarkers(items, { bounds, fmtMoney, fmtInt }) {
  // Markers are rebuilt on every update, so remember which one has keyboard focus and give it back
  const active = document.activeElement;
  const focusedName = active && active.classList && active.classList.contains("map-pin") ? active.dataset.name : null;
  layer.clearLayers();
  const max = Math.max(1, ...items.map((i) => i.count));
  const small = items.length > 12;                      // cities: smaller pins, since they sit closer together
  for (const it of items) {
    const size = Math.round((small ? 14 : 18) + (small ? 22 : 34) * Math.sqrt(it.count / max));
    const cls = "map-pin" + (it.selected ? " is-selected" : "") + (it.count === 0 ? " is-empty" : "");
    const marker = L.marker([it.lat, it.lon], {
      icon: L.divIcon({ className: cls, html: "<span></span>", iconSize: [size, size] }),
      keyboard: true, riseOnHover: true, zIndexOffset: it.selected ? 1000 : 0,
    });
    marker.bindTooltip(
      `<strong>${esc(it.label)}</strong><br>${fmtInt(it.count)} sales` + (it.count ? `<br>Median ${fmtMoney(it.median)}` : "") +
      `<br><em>${it.selected ? "Click to clear the filter" : "Click to filter"}</em>`,
      { direction: "top", offset: [0, -size / 2], className: "map-tip", opacity: 1 });
    marker.on("click", () => onSelect(it));
    marker.addTo(layer);
    const el = marker.getElement();
    if (el) {
      el.dataset.name = it.name;
      el.setAttribute("role", "button");
      el.addEventListener("keydown", (e) => {           // Enter or Space does what a click does
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(it); }
      });
      if (it.name === focusedName) el.focus({ preventScroll: true });
      el.setAttribute("aria-pressed", String(it.selected));
      el.setAttribute("aria-label", `${it.label}: ${fmtInt(it.count)} sales. ${it.selected ? "Selected. Press Enter to clear the filter." : "Press Enter to filter by this area."}`);
    }
  }
  if (bounds) map.fitBounds(bounds, { padding: [34, 34], maxZoom: 11, animate: false });
}

export function resizeMap() { if (map) map.invalidateSize(); }
