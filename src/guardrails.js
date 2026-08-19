// §5a Validity guardrails. Each function returns an array of warning objects
// { level, text } that the UI renders as inline, non-blocking notices.
// level is "warn" (amber) or "danger" (red) purely for styling emphasis.

const MS_PER_DAY = 86400000;

// Whole-day difference between two YYYY-MM-DD strings, or null if unparseable.
export function daysBetween(startStr, endStr) {
  if (!startStr || !endStr) return null;
  const a = Date.parse(startStr);
  const b = Date.parse(endStr);
  if (isNaN(a) || isNaN(b)) return null;
  return Math.round((b - a) / MS_PER_DAY);
}

// Guardrails for the Analyze / Revenue screens.
// convCounts: array of per-arm conversion (or transaction) counts.
export function analyzeGuardrails({
  n1,
  n2,
  convCounts = [],
  startDate,
  endDate,
  twoSided = true,
}) {
  const warnings = [];

  for (const c of convCounts) {
    if (isFinite(c) && c < 30) {
      warnings.push({
        level: "danger",
        text: "Normal approximation is unreliable below ~30 conversions per arm. Treat this as directional only.",
      });
      break;
    }
  }

  const days = daysBetween(startDate, endDate);
  if (days != null) {
    if (days < 7) {
      warnings.push({
        level: "danger",
        text: "Under one week. No full business cycle — weekday and weekend traffic behave differently.",
      });
    }
    if (days % 7 !== 0) {
      warnings.push({
        level: "warn",
        text: "Not a whole number of weeks. Day-of-week composition differs between arms.",
      });
    }
  }

  if (isFinite(n1) && isFinite(n2) && n1 > 0 && n2 > 0) {
    const ratio = Math.abs(n1 - n2) / Math.max(n1, n2);
    if (ratio > 0.05) {
      warnings.push({
        level: "danger",
        text: "Sample ratio mismatch. Check your bucketing — uneven splits often indicate a tracking or randomisation bug that invalidates the test.",
      });
    }
  }

  if (!twoSided) {
    warnings.push({
      level: "warn",
      text: "One-sided testing assumes the variant cannot be worse. It nearly always can be. Two-sided is the honest default.",
    });
  }

  return warnings;
}
