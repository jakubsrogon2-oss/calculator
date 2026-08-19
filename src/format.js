// Small formatting helpers. Kept separate so a Slovak locale can be dropped
// in later (swap the locale constant and the currency symbol source).

const LOCALE = "en-GB";

export function pct(x, digits = 2) {
  if (!isFinite(x)) return "—";
  return (x * 100).toFixed(digits) + "%";
}

// Percentage points, signed (for absolute differences).
export function pp(x, digits = 2) {
  if (!isFinite(x)) return "—";
  const v = x * 100;
  const s = v >= 0 ? "+" : "";
  return s + v.toFixed(digits) + " pp";
}

// Signed relative value as a percentage (for lifts).
export function signedPct(x, digits = 1) {
  if (!isFinite(x)) return "—";
  const v = x * 100;
  const s = v >= 0 ? "+" : "";
  return s + v.toFixed(digits) + "%";
}

export function num(x, digits = 0) {
  if (!isFinite(x)) return "—";
  return x.toLocaleString(LOCALE, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function money(x, currency = "EUR", digits = 2) {
  if (!isFinite(x)) return "—";
  return x.toLocaleString(LOCALE, {
    style: "currency",
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function signedMoney(x, currency = "EUR", digits = 2) {
  const s = x >= 0 ? "+" : "−";
  return s + money(Math.abs(x), currency, digits);
}

// p-value rendering: keep small ones honest rather than showing 0.
export function pval(p) {
  if (!isFinite(p)) return "—";
  if (p < 0.0001) return "< 0.0001";
  return p.toFixed(4);
}
