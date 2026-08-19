// Core statistics module for the A/B Test Calculator.
//
// Everything here is pure, dependency-free, and runs identically in the
// browser (as an ES module) and in Node (for the unit tests). The formulas
// are implemented exactly as specified in the project brief. Do not
// substitute "better" formulas — the point of this tool is to be predictable
// and auditable, and the tests below pin the numbers.

// --- Normal distribution primitives ---------------------------------------

// erf via Abramowitz & Stegun 7.1.26 (max abs error ~1.5e-7).
export function erf(x) {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const p = 0.3275911;
  const t = 1 / (1 + p * ax);
  const y =
    1 -
    ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-ax * ax);
  return sign * y;
}

// Standard normal CDF.
export function Phi(z) {
  return 0.5 * (1 + erf(z / Math.SQRT2));
}

// Inverse standard normal CDF (probit) via Acklam's algorithm.
// Accurate to ~1.1e-9 across the central region, refined by one Halley step.
export function normInv(p) {
  if (p <= 0) return -Infinity;
  if (p >= 1) return Infinity;

  const a = [
    -3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2,
    1.38357751867269e2, -3.066479806614716e1, 2.506628277459239,
  ];
  const b = [
    -5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2,
    6.680131188771972e1, -1.328068155288572e1,
  ];
  const c = [
    -7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838,
    -2.549732539343734, 4.374664141464968, 2.938163982698783,
  ];
  const d = [
    7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996,
    3.754408661907416,
  ];

  const pLow = 0.02425;
  const pHigh = 1 - pLow;
  let x;

  if (p < pLow) {
    const q = Math.sqrt(-2 * Math.log(p));
    x =
      (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= pHigh) {
    const q = p - 0.5;
    const r = q * q;
    x =
      ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) *
        q) /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x =
      -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }

  // One Halley refinement step to tighten accuracy.
  const e = Phi(x) - p;
  const u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2);
  x = x - u / (1 + (x * u) / 2);
  return x;
}

// Two-sided critical z for a given alpha (e.g. alpha=0.05 -> ~1.95996).
export function zCritical(alpha) {
  return normInv(1 - alpha / 2);
}

// --- §1 Analyze a finished test -------------------------------------------

// n1,x1: control visitors/conversions. n2,x2: variant visitors/conversions.
// alpha: significance level. twoSided: boolean.
export function analyze({ n1, x1, n2, x2, alpha = 0.05, twoSided = true }) {
  const p1 = x1 / n1;
  const p2 = x2 / n2;

  // Significance test — pooled SE.
  const pPool = (x1 + x2) / (n1 + n2);
  const sePool = Math.sqrt(pPool * (1 - pPool) * (1 / n1 + 1 / n2));
  const z = sePool === 0 ? 0 : (p2 - p1) / sePool;

  const pValue = twoSided
    ? 2 * (1 - Phi(Math.abs(z)))
    : 1 - Phi(z); // one-sided assumes variant >= control direction

  // Confidence interval on the difference — unpooled SE.
  const seUnpooled = Math.sqrt(
    (p1 * (1 - p1)) / n1 + (p2 * (1 - p2)) / n2
  );
  // The CI always uses the two-sided critical value for the stated confidence.
  const zc = zCritical(alpha);
  const diff = p2 - p1;
  const ciAbsLow = diff - zc * seUnpooled;
  const ciAbsHigh = diff + zc * seUnpooled;

  // Per-arm rate CIs (Wald).
  const se1 = Math.sqrt((p1 * (1 - p1)) / n1);
  const se2 = Math.sqrt((p2 * (1 - p2)) / n2);
  const arm1 = { rate: p1, ciLow: p1 - zc * se1, ciHigh: p1 + zc * se1 };
  const arm2 = { rate: p2, ciLow: p2 - zc * se2, ciHigh: p2 + zc * se2 };

  // Relative lift CI — delta-method approximation (divide absolute CI by p1).
  const relLift = p1 === 0 ? NaN : diff / p1;
  const ciRelLow = p1 === 0 ? NaN : ciAbsLow / p1;
  const ciRelHigh = p1 === 0 ? NaN : ciAbsHigh / p1;

  // Verdict classification. Based on the CI on the difference excluding zero.
  let verdict;
  if (ciAbsLow > 0) verdict = "better";
  else if (ciAbsHigh < 0) verdict = "worse";
  else verdict = "inconclusive";

  return {
    p1,
    p2,
    arm1,
    arm2,
    diffAbs: diff, // proportion difference (variant - control)
    ciAbsLow,
    ciAbsHigh,
    relLift,
    ciRelLow,
    ciRelHigh,
    z,
    pValue,
    pPool,
    sePool,
    seUnpooled,
    zc,
    alpha,
    twoSided,
    verdict,
  };
}

// --- §2 Sample size and duration ------------------------------------------

// Sample size per variant for a two-proportion test.
// baseline: p1. mdeRel: relative MDE (e.g. 0.10). alpha, power.
export function sampleSize({ baseline, mdeRel, alpha = 0.05, power = 0.8 }) {
  const p1 = baseline;
  const p2 = p1 * (1 + mdeRel);
  const zAlpha = zCritical(alpha); // two-sided
  const zBeta = normInv(power);
  const nPerVariant =
    ((zAlpha + zBeta) ** 2 * (p1 * (1 - p1) + p2 * (1 - p2))) /
    (p2 - p1) ** 2;
  return { p1, p2, zAlpha, zBeta, nPerVariant: Math.ceil(nPerVariant) };
}

// Days needed given per-variant sample, daily visitors, variants, allocation.
// allocation is fraction of total traffic entering the experiment (0..1).
export function durationDays({
  nPerVariant,
  dailyVisitors,
  variants = 2,
  allocation = 1,
}) {
  const totalNeeded = nPerVariant * variants;
  const dailyIntoTest = dailyVisitors * allocation;
  const rawDays = totalNeeded / dailyIntoTest;
  const weeks = Math.ceil(rawDays / 7);
  const roundedDays = weeks * 7;
  return { totalNeeded, rawDays, weeks, roundedDays };
}

// --- §3 Sensitivity / MDE --------------------------------------------------

// Detection threshold: the *observed* relative lift required to hit
// significance at alpha, given per-variant n and baseline p.
export function detectionThreshold({ baseline, nPerVariant, alpha = 0.05 }) {
  const p = baseline;
  const zc = zCritical(alpha);
  const dAbs = zc * Math.sqrt((2 * p * (1 - p)) / nPerVariant);
  return { dAbs, dRel: dAbs / p };
}

// MDE @ given power: invert the sample-size formula numerically via bisection.
// Returns the relative lift whose required sample equals the available n.
export function mdeAtPower({
  baseline,
  nPerVariant,
  alpha = 0.05,
  power = 0.8,
}) {
  const target = nPerVariant;
  const f = (mdeRel) =>
    sampleSize({ baseline, mdeRel, alpha, power }).nPerVariant - target;

  // Required sample decreases as MDE grows, so f is monotonically decreasing.
  let lo = 1e-6; // essentially zero lift -> enormous sample
  let hi = 10; // 1000% lift -> tiny sample
  // Guard: ensure sign change.
  if (f(lo) < 0) return { mdeRel: lo }; // even a hair of lift already fits
  if (f(hi) > 0) return { mdeRel: hi }; // even huge lift needs more than we have

  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    const val = f(mid);
    if (Math.abs(val) < 0.5 || hi - lo < 1e-9) {
      lo = mid;
      hi = mid;
      break;
    }
    if (val > 0) lo = mid; // need smaller sample -> larger MDE
    else hi = mid;
  }
  return { mdeRel: (lo + hi) / 2 };
}

// --- §4 Revenue / RPV sanity check ----------------------------------------

// Given per-arm visitors, revenue, and either AOV or transaction counts,
// derive implied transactions and run the §1 two-proportion test on counts.
export function revenueCheck({
  n1,
  n2,
  revenue1,
  revenue2,
  aov, // optional; used when txn counts not supplied
  txn1, // optional explicit transaction counts
  txn2,
  alpha = 0.05,
  twoSided = true,
}) {
  const t1 = txn1 != null ? txn1 : aov ? revenue1 / aov : NaN;
  const t2 = txn2 != null ? txn2 : aov ? revenue2 / aov : NaN;

  const rpv1 = revenue1 / n1;
  const rpv2 = revenue2 / n2;

  const test = analyze({ n1, x1: t1, n2, x2: t2, alpha, twoSided });

  return {
    txn1: t1,
    txn2: t2,
    extraTxn: t2 - t1,
    revenueDiff: revenue2 - revenue1,
    rpv1,
    rpv2,
    rpvDiff: rpv2 - rpv1,
    test,
  };
}
