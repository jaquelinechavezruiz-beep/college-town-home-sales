// The shared Explore filters: the state, the rules for applying them, and the page address.
import { inScope } from "./data.js";

export const YEARS = ["2023", "2024", "2025", "2026"];
export const BEDS = ["1", "2", "3", "4", "5+"];
export const SORT_KEYS = ["city", "campus", "date", "price", "beds", "baths", "miles", "year", "dom"];
export const EXPLORE_KEYS = ["campus", "city", "level", "year", "beds", "pmin", "pmax", "dmin", "dmax", "basement", "fireplace", "a", "b", "sort", "dir", "page"];
export const FEATURES = ["any", "yes", "no", "unknown"];   // blank in the data = unknown, never "no"

export function defaultState(bounds) {
  return { areaType: "", areaName: "", level: "campus", year: "", beds: "",
           pmin: null, pmax: null, dmin: bounds.min, dmax: bounds.max,
           basement: "any", fireplace: "any", cmpA: "", cmpB: "", sortKey: "date", sortDir: "desc", page: 1 };
}

// Distances are stored with one decimal, so compare in tenths of a mile to avoid float noise
const tenth = (x) => Math.round(x * 10);

function featureOk(value, choice) {
  if (choice === "yes") return value === 1;
  if (choice === "no") return value === 0;
  if (choice === "unknown") return value === null;
  return true;
}

// skipArea: used by the map, the area chart and the comparison, which show every area
export function passes(r, f, { skipArea = false } = {}) {
  if (!inScope(r)) return false;                       // price scope always applies
  if (!skipArea) {
    if (f.areaType === "campus" && r.campus !== f.areaName) return false;
    if (f.areaType === "city" && r.cityState !== f.areaName) return false;
  }
  if (f.year && r.year !== Number(f.year)) return false;     // rows with no sale date drop out
  if (f.beds === "5+" ? r.beds < 5 : f.beds && r.beds !== Number(f.beds)) return false;
  if (f.pmin !== null && r.price < f.pmin) return false;     // inclusive
  if (f.pmax !== null && r.price > f.pmax) return false;     // inclusive
  if (tenth(r.miles) < tenth(f.dmin) || tenth(r.miles) > tenth(f.dmax)) return false;
  return featureOk(r.basement, f.basement) && featureOk(r.fireplace, f.fireplace);
}

export const applyFilters = (rows, f, opts) => rows.filter((r) => passes(r, f, opts));

// ---- Page address: only settings that differ from the defaults are written ----
export function toQuery(f, bounds) {
  const p = new URLSearchParams();
  if (f.areaType) p.set(f.areaType, f.areaName);
  if (f.level !== "campus") p.set("level", f.level);
  if (f.year) p.set("year", f.year);
  if (f.beds) p.set("beds", f.beds);
  if (f.pmin !== null) p.set("pmin", f.pmin);
  if (f.pmax !== null) p.set("pmax", f.pmax);
  if (f.dmin !== bounds.min) p.set("dmin", f.dmin);
  if (f.dmax !== bounds.max) p.set("dmax", f.dmax);
  if (f.basement !== "any") p.set("basement", f.basement);
  if (f.fireplace !== "any") p.set("fireplace", f.fireplace);
  if (f.cmpA) p.set("a", f.cmpA);                      // the two areas being compared
  if (f.cmpB) p.set("b", f.cmpB);
  if (f.sortKey !== "date" || f.sortDir !== "desc") { p.set("sort", f.sortKey); p.set("dir", f.sortDir); }   // table order
  if (f.page > 1) p.set("page", f.page);
  return p;
}

// Unknown or invalid values in a pasted link are ignored
export function fromQuery(search, lists, bounds) {
  const p = new URLSearchParams(search);
  const f = defaultState(bounds);
  const num = (key) => { const v = p.get(key); return v !== null && v.trim() !== "" && Number.isFinite(Number(v)) ? Number(v) : null; };
  if (lists.campuses.includes(p.get("campus"))) { f.areaType = "campus"; f.areaName = p.get("campus"); }
  else if (lists.cities.includes(p.get("city"))) { f.areaType = "city"; f.areaName = p.get("city"); }
  if (p.get("level") === "city") f.level = "city";
  if (YEARS.includes(p.get("year"))) f.year = p.get("year");
  if (BEDS.includes(p.get("beds"))) f.beds = p.get("beds");
  const pmin = num("pmin"), pmax = num("pmax");
  if (pmin !== null && pmin >= 0) f.pmin = Math.round(pmin);
  if (pmax !== null && pmax >= 0) f.pmax = Math.round(pmax);
  const clampD = (x) => Math.min(bounds.max, Math.max(bounds.min, x));
  const dmin = num("dmin"), dmax = num("dmax");
  if (dmin !== null) f.dmin = clampD(Math.round(dmin * 10) / 10);
  if (dmax !== null) f.dmax = clampD(Math.round(dmax * 10) / 10);
  if (f.dmin > f.dmax) [f.dmin, f.dmax] = [f.dmax, f.dmin];
  const known = [...lists.campuses, ...lists.cities];
  if (known.includes(p.get("a"))) f.cmpA = p.get("a");
  if (known.includes(p.get("b"))) f.cmpB = p.get("b");
  if (SORT_KEYS.includes(p.get("sort"))) f.sortKey = p.get("sort");
  if (p.get("dir") === "asc" || p.get("dir") === "desc") f.sortDir = p.get("dir");
  const page = num("page");
  if (page !== null && page >= 1) f.page = Math.floor(page);
  for (const key of ["basement", "fireplace"]) if (FEATURES.includes(p.get(key))) f[key] = p.get(key);
  return f;
}
