// Each part of the page keeps its own settings in the page address. This helper changes only that
// part's keys, so the Explore filters and the Q7 to Q10 settings do not erase each other.
export function updateUrl(managedKeys, params) {
  const p = new URLSearchParams(location.search);
  for (const k of managedKeys) p.delete(k);
  for (const [k, v] of params) p.append(k, v);
  const q = p.toString();
  history.replaceState(null, "", location.pathname + (q ? "?" + q : "") + location.hash);
}
