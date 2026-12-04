// The Explore map: one marker per campus area or city. Clicking a marker filters the page.
// Uses Leaflet (loaded from a script tag in index.html).

// Standard OpenStreetMap tiles: free and no API key. The attribution below is required.
const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

let map = null, tiles = null, layer = null, onSelect = null, container = null;

const isDark = () => getComputedStyle(document.documentElement).colorScheme.includes("dark");

export function mapAvailable() { return typeof window.L !== "undefined"; }

export function initMap(el, handler) {
  onSelect = handler;
  container = el;
  map = L.map(el, {
    zoomControl: true, scrollWheelZoom: false, worldCopyJump: false, attributionControl: true,
    zoomSnap: 0.25, zoomDelta: 0.5,         // fractional zoom lets the first view use all the space
    dragging: !L.Browser.mobile,            // on phones one finger scrolls the page; two fingers move the map
  }).setView([39, -92], 4);
  tiles = L.tileLayer(TILE_URL, { attribution: ATTRIBUTION, maxZoom: 19 }).addTo(map);
  layer = L.layerGroup().addTo(map);
  setTheme();
  return map;
}

// Dark mode: the same tiles, darkened with a CSS filter (see .map-dark in site.css), so no second tile source is needed
export function setTheme() {
  if (!map) return;
  container.classList.toggle("map-dark", isDark());
  if (!map.hasLayer(tiles)) tiles.addTo(map);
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
    // Small pins: the campuses are spread across the country, so most of them sit close together in the east
    const k = window.matchMedia("(max-width: 600px)").matches ? 0.75 : 1;      // even smaller on phones
    const size = Math.round(k * ((small ? 9 : 12) + (small ? 12 : 14) * Math.sqrt(it.count / max)));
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
  if (bounds) map.fitBounds(bounds, { padding: [28, 28], maxZoom: 11, animate: false });
}

export function resizeMap() { if (map) map.invalidateSize(); }
