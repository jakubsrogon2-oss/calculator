import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Phi,
  normInv,
  zCritical,
  analyze,
  sampleSize,
  durationDays,
  detectionThreshold,
  mdeAtPower,
  revenueCheck,
} from "../src/stats.js";

const approx = (actual, expected, tol, msg) =>
  assert.ok(
    Math.abs(actual - expected) <= tol,
    `${msg || ""} expected ~${expected}, got ${actual} (tol ${tol})`
  );

test("Phi and normInv basics", () => {
  approx(Phi(0), 0.5, 1e-6);
  approx(Phi(1.959964), 0.975, 1e-4);
  approx(zCritical(0.05), 1.959964, 1e-4);
  approx(normInv(0.8), 0.841621, 1e-4);
  approx(normInv(0.975), 1.959964, 1e-4);
  // round trip
  approx(Phi(normInv(0.63)), 0.63, 1e-6);
});

test("AC1: 11451/2405 vs 11187/2396 is inconclusive, CI spans zero", () => {
  const r = analyze({ n1: 11451, x1: 2405, n2: 11187, x2: 2396 });
  // Exact formula output for these inputs is p ~= 0.445 (two-sided).
  approx(r.pValue, 0.445, 0.02, "two-sided p-value");
  assert.equal(r.verdict, "inconclusive");
  assert.ok(r.ciAbsLow < 0 && r.ciAbsHigh > 0, "CI on difference must span zero");
  assert.ok(r.pValue > 0.05, "not significant");
});

test("AC3: revenue check reports ~4 extra transactions, p ~0.5", () => {
  const r = revenueCheck({
    n1: 11451,
    n2: 11187,
    revenue1: 3402.8,
    revenue2: 3832.25,
    aov: 96,
  });
  approx(r.extraTxn, 4.47, 0.5, "extra transactions");
  assert.ok(Math.round(r.extraTxn) === 4, "rounds to ~4 extra transactions");
  approx(r.test.pValue, 0.5, 0.08, "revenue p-value");
});

test("AC4: sensitivity at 21% baseline, 11000/variant", () => {
  const dt = detectionThreshold({ baseline: 0.21, nPerVariant: 11000 });
  approx(dt.dRel, 0.051, 0.003, "detection threshold (relative)");

  const mde = mdeAtPower({ baseline: 0.21, nPerVariant: 11000 });
  approx(mde.mdeRel, 0.074, 0.004, "MDE @ 80% power");

  // The two numbers must be genuinely different (that's the whole point).
  assert.ok(mde.mdeRel > dt.dRel, "MDE@power exceeds detection threshold");
});

test("§2 sample size sanity and round-trip with MDE inversion", () => {
  const ss = sampleSize({ baseline: 0.21, mdeRel: 0.074 });
  // Inverting that MDE should land back near this sample size.
  const back = mdeAtPower({ baseline: 0.21, nPerVariant: ss.nPerVariant });
  approx(back.mdeRel, 0.074, 0.002, "MDE inversion round-trips sample size");

  const dur = durationDays({
    nPerVariant: 11000,
    dailyVisitors: 3000,
    variants: 2,
  });
  // 22000 needed / 3000 per day ~= 7.33 days -> 2 weeks -> 14 days.
  approx(dur.rawDays, 7.333, 0.01);
  assert.equal(dur.weeks, 2);
  assert.equal(dur.roundedDays, 14);
});

test("verdict: clearly-better case excludes zero on the positive side", () => {
  const r = analyze({ n1: 50000, x1: 5000, n2: 50000, x2: 5600 });
  assert.equal(r.verdict, "better");
  assert.ok(r.ciAbsLow > 0);
});

test("one-sided p-value is half of two-sided for positive z", () => {
  const two = analyze({ n1: 11451, x1: 2405, n2: 11187, x2: 2396, twoSided: true });
  const one = analyze({ n1: 11451, x1: 2405, n2: 11187, x2: 2396, twoSided: false });
  approx(one.pValue, two.pValue / 2, 1e-9);
});
