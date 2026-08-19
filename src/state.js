// §5 URL state. All inputs round-trip through the query string so a result
// can be pasted into Slack and reopened with the same numbers.
//
// Encoding is deliberately flat and human-readable: ?tab=analyze&n1=11451&...
// Values are coerced back to numbers/booleans on read using the field spec.

// Field spec: name -> type. Everything not listed is ignored on read.
const FIELDS = {
  tab: "str",
  // analyze
  n1: "num",
  x1: "num",
  n2: "num",
  x2: "num",
  alpha: "num",
  twoSided: "bool",
  startDate: "str",
  endDate: "str",
  // sample size
  ss_baseline: "num",
  ss_mde: "num",
  ss_alpha: "num",
  ss_power: "num",
  ss_daily: "num",
  ss_variants: "num",
  ss_alloc: "num",
  // sensitivity
  se_baseline: "num",
  se_mode: "str", // "n" or "traffic"
  se_n: "num",
  se_daily: "num",
  se_days: "num",
  se_alpha: "num",
  // revenue
  rv_n1: "num",
  rv_n2: "num",
  rv_rev1: "num",
  rv_rev2: "num",
  rv_mode: "str", // "aov" or "txn"
  rv_aov: "num",
  rv_txn1: "num",
  rv_txn2: "num",
  rv_currency: "str",
};

export function readState() {
  const params = new URLSearchParams(window.location.search);
  const out = {};
  for (const [key, type] of Object.entries(FIELDS)) {
    if (!params.has(key)) continue;
    const raw = params.get(key);
    if (raw === "" || raw == null) continue;
    if (type === "num") {
      const v = Number(raw);
      if (isFinite(v)) out[key] = v;
    } else if (type === "bool") {
      out[key] = raw === "1" || raw === "true";
    } else {
      out[key] = raw;
    }
  }
  return out;
}

// Write a plain object of values into the URL without adding history entries.
export function writeState(state) {
  const params = new URLSearchParams();
  for (const [key, type] of Object.entries(FIELDS)) {
    const v = state[key];
    if (v == null || v === "" || (type === "num" && !isFinite(v))) continue;
    if (type === "bool") params.set(key, v ? "1" : "0");
    else params.set(key, String(v));
  }
  const qs = params.toString();
  const url = qs ? `${location.pathname}?${qs}` : location.pathname;
  history.replaceState(null, "", url);
}

export function shareUrl(state) {
  const params = new URLSearchParams();
  for (const [key, type] of Object.entries(FIELDS)) {
    const v = state[key];
    if (v == null || v === "" || (type === "num" && !isFinite(v))) continue;
    if (type === "bool") params.set(key, v ? "1" : "0");
    else params.set(key, String(v));
  }
  return `${location.origin}${location.pathname}?${params.toString()}`;
}
