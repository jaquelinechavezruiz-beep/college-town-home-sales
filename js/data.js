// Loads data/site_data.json and provides the shared rules and helpers.
// Every number on the site is computed from these rows.

export const PRICE_MIN = 10000;      // price scope, inclusive
export const PRICE_MAX = 5000000;

const DAY_MS = 86400000;

function toDay(text) {               // "2025-04-24" -> days since 1970
  if (!text) return null;
  const [y, m, d] = text.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / DAY_MS;
}

export async function loadData() {
  const res = await fetch("data/site_data.json?v=1");
  if (!res.ok) throw new Error("Could not load data/site_data.json (" + res.status + ")");
  const json = await res.json();
  const ix = Object.fromEntries(json.columns.map((c, i) => [c, i]));
  return json.rows.map((r) => {
    const listDay = toDay(r[ix.list_date]);
    const contractDay = toDay(r[ix.contract_date]);
    const saleDate = r[ix.sale_date];
    return {
      id: r[ix.listing_id],
      city: r[ix.city],
      state: r[ix.state],
      cityState: r[ix.city] + ", " + r[ix.state],
      campus: r[ix.university],
      lat: r[ix.latitude],
      lon: r[ix.longitude],
      miles: r[ix.miles_to_campus],
      saleDate,
      year: saleDate ? Number(saleDate.slice(0, 4)) : null,
      month: saleDate ? Number(saleDate.slice(5, 7)) : null,
      price: r[ix.sale_price],
      beds: r[ix.beds],
      baths: r[ix.baths],
      yearBuilt: r[ix.year_built],
      basement: r[ix.has_basement],   // 1, 0 or null (unknown)
      garage: r[ix.has_garage],
      fireplace: r[ix.has_fireplace],
      tax: r[ix.tax_annual_amount],
      // Days on market = contract date minus list date; blank if either date is missing
      dom: listDay !== null && contractDay !== null ? contractDay - listDay : null,
    };
  });
}

export const inScope = (r) => r.price >= PRICE_MIN && r.price <= PRICE_MAX;

export function median(values) {
  const v = values.slice().sort((a, b) => a - b);
  const n = v.length;
  if (!n) return null;
  return n % 2 ? v[(n - 1) / 2] : (v[n / 2 - 1] + v[n / 2]) / 2;
}
export const sum = (values) => values.reduce((a, b) => a + b, 0);
export const mean = (values) => (values.length ? sum(values) / values.length : null);

export function groupBy(rows, keyFn) {
  const map = new Map();
  for (const r of rows) {
    const k = keyFn(r);
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(r);
  }
  return map;
}

// ---- Formatting: numbers are rounded once, at display time, from unrounded values ----
export const usd = (n) => "$" + Math.round(n).toLocaleString("en-US");
export const int = (n) => Math.round(n).toLocaleString("en-US");
export const MINUS = "−";
export function pct(x, { digits = 1, signed = false } = {}) {
  const s = Math.abs(x).toFixed(digits) + "%";
  if (x < 0 && Number(Math.abs(x).toFixed(digits)) !== 0) return MINUS + s;
  return (signed && x > 0 ? "+" : "") + s;
}
export const days = (n) => n.toFixed(1);

const SHORT = {
  "Purdue University": "Purdue",
  "The Pennsylvania State University": "Penn State",
  "The University of Iowa": "Iowa",
  "The University of North Carolina at Chapel Hill": "UNC Chapel Hill",
  "University of California, Davis": "UC Davis",
  "University of Florida": "Florida",
  "University of Georgia": "Georgia",
  "University of Illinois Urbana-Champaign": "Illinois Urbana-Champaign",
  "University of Michigan": "Michigan",
  "University of Virginia": "Virginia",
  "University of Wisconsin-Madison": "Wisconsin-Madison",
};
export const shortCampus = (name) => SHORT[name] || name;

export function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
export function joinList(items) {   // "a", "a and b", "a, b and c"
  if (items.length <= 1) return items.join("");
  return items.slice(0, -1).join(", ") + " and " + items[items.length - 1];
}
