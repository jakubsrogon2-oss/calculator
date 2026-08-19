// UI wiring for all four calculators. Pure DOM, no framework.
import {
  analyze,
  sampleSize,
  durationDays,
  detectionThreshold,
  mdeAtPower,
  revenueCheck,
} from "./stats.js";
import {
  pct,
  pp,
  signedPct,
  num,
  money,
  signedMoney,
  pval,
} from "./format.js";
import { TOOLTIPS } from "./tooltips.js";
import { analyzeGuardrails, daysBetween } from "./guardrails.js";
import { explain, explainToText } from "./explain.js";
import { readState, writeState, shareUrl } from "./state.js";

const $ = (id) => document.getElementById(id);
const el = (tag, cls, html) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (html != null) n.innerHTML = html;
  return n;
};

// ---------------------------------------------------------------------------
// Tooltips: populate the "?" chips and wire a shared popover.
// ---------------------------------------------------------------------------
const popover = $("tipPopover");
function initTooltips() {
  document.querySelectorAll(".tip[data-tip]").forEach((chip) => {
    const key = chip.dataset.tip;
    const text = TOOLTIPS[key];
    if (!text) return;
    chip.setAttribute("tabindex", "0");
    chip.setAttribute("role", "button");
    chip.setAttribute("aria-label", "Explain: " + key);
    const show = () => showTip(chip, text);
    chip.addEventListener("mouseenter", show);
    chip.addEventListener("focus", show);
    chip.addEventListener("mouseleave", hideTip);
    chip.addEventListener("blur", hideTip);
    chip.addEventListener("click", (e) => {
      e.stopPropagation();
      if (popover.classList.contains("hidden")) show();
      else hideTip();
    });
  });
  document.addEventListener("click", hideTip);
  window.addEventListener("scroll", hideTip, true);
}
function showTip(anchor, text) {
  popover.textContent = text;
  popover.classList.remove("hidden");
  const r = anchor.getBoundingClientRect();
  const pr = popover.getBoundingClientRect();
  let left = window.scrollX + r.left + r.width / 2 - pr.width / 2;
  left = Math.max(8, Math.min(left, window.scrollX + window.innerWidth - pr.width - 8));
  let top = window.scrollY + r.bottom + 8;
  popover.style.left = left + "px";
  popover.style.top = top + "px";
}
function hideTip() {
  popover.classList.add("hidden");
}

// A "?" chip usable inside dynamically-rendered results.
function tipChip(key) {
  const text = TOOLTIPS[key];
  if (!text) return "";
  return `<span class="tip" data-tip="${key}" tabindex="0" role="button" aria-label="Explain ${key}"></span>`;
}
// After injecting result HTML, re-bind any tip chips it contains.
function bindTipsWithin(container) {
  container.querySelectorAll(".tip[data-tip]").forEach((chip) => {
    if (chip.dataset.bound) return;
    chip.dataset.bound = "1";
    const text = TOOLTIPS[chip.dataset.tip];
    if (!text) return;
    const show = () => showTip(chip, text);
    chip.addEventListener("mouseenter", show);
    chip.addEventListener("focus", show);
    chip.addEventListener("mouseleave", hideTip);
    chip.addEventListener("blur", hideTip);
    chip.addEventListener("click", (e) => {
      e.stopPropagation();
      if (popover.classList.contains("hidden")) show();
      else hideTip();
    });
  });
}

// ---------------------------------------------------------------------------
// Tabs
// ---------------------------------------------------------------------------
function initTabs() {
  const tabs = document.querySelectorAll(".tab");
  tabs.forEach((t) => {
    t.addEventListener("click", () => switchTab(t.dataset.tab));
  });
}
function switchTab(name) {
  document.querySelectorAll(".tab").forEach((t) => {
    t.setAttribute("aria-selected", t.dataset.tab === name ? "true" : "false");
  });
  document.querySelectorAll(".panel").forEach((p) => {
    p.classList.toggle("hidden", p.id !== "tab-" + name);
  });
  currentTab = name;
  syncUrl();
}
let currentTab = "analyze";

// ---------------------------------------------------------------------------
// Value helpers
// ---------------------------------------------------------------------------
const valNum = (id) => {
  const v = parseFloat($(id).value);
  return isFinite(v) ? v : NaN;
};
const valStr = (id) => $(id).value || "";

// ---------------------------------------------------------------------------
// Render helper for the "How to explain this" panel
// ---------------------------------------------------------------------------
function renderExplanation(result, metric, title) {
  const ex = explain(result, { metric });
  const wrap = el("details", "explanation");
  wrap.open = false;
  const canList = ex.canSay.map((s) => `<li>${s}</li>`).join("");
  const cannotList = ex.cannotSay.map((s) => `<li>${s}</li>`).join("");
  wrap.innerHTML = `
    <summary>How to explain this to a stakeholder</summary>
    <div class="exp-body">
      <p class="exp-summary">${ex.summary}</p>
      <div class="exp-cols">
        <div>
          <h4>✅ What you can say</h4>
          <ul>${canList}</ul>
        </div>
        <div>
          <h4>🚫 What you cannot say</h4>
          <ul>${cannotList}</ul>
        </div>
      </div>
      <p class="exp-banned">${ex.bannedNote}</p>
      <div class="copy-row">
        <button class="btn-primary copy-btn" type="button">📋 Copy to clipboard</button>
        <span class="copy-ok" hidden>Copied ✓</span>
      </div>
    </div>`;
  const btn = wrap.querySelector(".copy-btn");
  const ok = wrap.querySelector(".copy-ok");
  btn.addEventListener("click", async () => {
    const text = explainToText(ex, title);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for insecure contexts / older browsers.
      const ta = el("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand("copy"); } catch {}
      ta.remove();
    }
    ok.hidden = false;
    setTimeout(() => (ok.hidden = true), 2000);
  });
  return wrap;
}

function warningsHtml(warnings) {
  if (!warnings.length) return "";
  return warnings
    .map((w) => `<div class="warn-item ${w.level}">${w.text}</div>`)
    .join("");
}

// ---------------------------------------------------------------------------
// §1 ANALYZE
// ---------------------------------------------------------------------------
function computeAnalyze() {
  const n1 = valNum("an_n1"),
    x1 = valNum("an_x1"),
    n2 = valNum("an_n2"),
    x2 = valNum("an_x2");
  const alpha = valNum("an_alpha") || 0.05;
  const twoSided = $("an_sided").value === "two";
  const start = valStr("an_start"),
    end = valStr("an_end");

  const warnBox = $("an_warnings");
  const resBox = $("an_results");

  const valid =
    [n1, x1, n2, x2].every((v) => isFinite(v)) &&
    n1 > 0 && n2 > 0 && x1 >= 0 && x2 >= 0 && x1 <= n1 && x2 <= n2;

  const guards = analyzeGuardrails({
    n1, n2, convCounts: [x1, x2], startDate: start, endDate: end, twoSided,
  });
  warnBox.innerHTML = warningsHtml(guards);
  bindTipsWithin(warnBox);

  if (!valid) {
    resBox.innerHTML =
      '<p class="empty-hint">Enter visitors and conversions for both arms (conversions ≤ visitors) to see the analysis.</p>';
    return;
  }

  const r = analyze({ n1, x1, n2, x2, alpha, twoSided });
  const conf = Math.round((1 - alpha) * 100);

  let verdictText, verdictLabel;
  const A = signedPct(r.ciRelLow), B = signedPct(r.ciRelHigh);
  if (r.verdict === "better") {
    verdictLabel = "Measurably better";
    verdictText = `Variant is measurably better. Best estimate ${signedPct(
      r.relLift
    )} relative, plausible range ${A} to ${B}.`;
  } else if (r.verdict === "worse") {
    verdictLabel = "Measurably worse";
    verdictText = `Variant is measurably worse. Plausible range ${A} to ${B}.`;
  } else {
    verdictLabel = "No measurable difference";
    verdictText = `No measurable difference. The true effect is somewhere between ${A} and ${B}. You can rule out anything larger than that range; you cannot conclude either version is better.`;
  }

  resBox.innerHTML = `
    <div class="verdict ${r.verdict}">
      <span class="verdict-label">Verdict</span>
      ${verdictText}
    </div>
    <div class="metrics">
      <div class="metric">
        <div class="m-label">Control rate ${tipChip("conversionRate")}</div>
        <div class="m-value">${pct(r.arm1.rate)}</div>
        <div class="m-sub">${conf}% CI ${pct(r.arm1.ciLow)} – ${pct(r.arm1.ciHigh)}</div>
      </div>
      <div class="metric">
        <div class="m-label">Variant rate ${tipChip("conversionRate")}</div>
        <div class="m-value">${pct(r.arm2.rate)}</div>
        <div class="m-sub">${conf}% CI ${pct(r.arm2.ciLow)} – ${pct(r.arm2.ciHigh)}</div>
      </div>
      <div class="metric">
        <div class="m-label">Absolute difference ${tipChip("absoluteDifference")}</div>
        <div class="m-value">${pp(r.diffAbs)}</div>
      </div>
      <div class="metric">
        <div class="m-label">Relative lift (approx.) ${tipChip("relativeLift")}</div>
        <div class="m-value">${signedPct(r.relLift)}</div>
        <div class="m-sub">${conf}% CI ${A} to ${B} · delta-method approximation</div>
      </div>
      <div class="metric emphasis wide">
        <div class="m-label">${conf}% CI on the difference ${tipChip("ciOnDifference")}</div>
        <div class="m-value">${pp(r.ciAbsLow)} to ${pp(r.ciAbsHigh)}</div>
        <div class="m-sub">Relative: ${A} to ${B}. ${
    r.verdict === "inconclusive"
      ? "This range includes zero."
      : "This range excludes zero."
  }</div>
      </div>
      <div class="metric">
        <div class="m-label">p-value (${twoSided ? "two" : "one"}-sided) ${tipChip("pValue")}</div>
        <div class="m-value">${pval(r.pValue)}</div>
        <div class="m-sub">${
    r.pValue < alpha ? "Below α" : "Above α — not significant"
  }</div>
      </div>
    </div>`;

  resBox.appendChild(
    renderExplanation(r, "conversion rate", "A/B test — conversion analysis")
  );
  bindTipsWithin(resBox);
}

// ---------------------------------------------------------------------------
// §3 SENSITIVITY
// ---------------------------------------------------------------------------
function computeSensitivity() {
  const baselinePct = valNum("se_baseline");
  const baseline = baselinePct / 100;
  const alpha = valNum("se_alpha") || 0.05;
  const mode =
    document.querySelector('input[name="se_mode"]:checked')?.value || "n";

  $("se_mode_n").classList.toggle("hidden", mode !== "n");
  $("se_mode_traffic").classList.toggle("hidden", mode !== "traffic");

  let nPerVariant = NaN;
  if (mode === "n") {
    nPerVariant = valNum("se_n");
  } else {
    const daily = valNum("se_daily");
    const days = valNum("se_days");
    if (isFinite(daily) && isFinite(days)) {
      // Split total daily traffic across two arms.
      nPerVariant = (daily * days) / 2;
    }
  }

  const resBox = $("se_results");
  const valid =
    isFinite(baseline) && baseline > 0 && baseline < 1 &&
    isFinite(nPerVariant) && nPerVariant > 0;

  if (!valid) {
    resBox.innerHTML =
      '<p class="empty-hint">Enter a baseline rate and your available sample to see what the test can detect.</p>';
    return;
  }

  const dt = detectionThreshold({ baseline, nPerVariant, alpha });
  const mde = mdeAtPower({ baseline, nPerVariant, alpha, power: 0.8 });

  resBox.innerHTML = `
    <div class="side-by-side">
      <div class="sbs-card">
        <h4>Detection threshold ${tipChip("detectionThreshold")}</h4>
        <div class="big">${signedPct(dt.dRel).replace("+", "")}</div>
        <div class="desc">The <strong>observed</strong> relative lift you must
        actually see on screen to reach significance. A hard cutoff — anything
        smaller reads as "not significant", however promising it looks.</div>
      </div>
      <div class="sbs-card">
        <h4>MDE @ 80% power ${tipChip("mdeAtPower")}</h4>
        <div class="big">${signedPct(mde.mdeRel).replace("+", "")}</div>
        <div class="desc">The <strong>true</strong> lift needed for an 80%
        chance of clearing that threshold. Larger than the threshold, because
        beating a noisy cutoff reliably needs headroom.</div>
      </div>
    </div>

    <div class="callout info">
      <p><strong>These are two different things.</strong> MDE of
      ${signedPct(mde.mdeRel).replace("+", "")} does not mean smaller effects
      are impossible to detect. It means: if the true effect were that size,
      you'd catch it 4 times out of 5. If the true effect is much smaller, you
      will usually miss it — and on the occasions you don't, the lift you
      observe will be badly inflated, because you'd have had to observe at
      least ${signedPct(dt.dRel).replace("+", "")} to trigger significance at
      all. Underpowered tests don't just find less. They report wrong numbers
      when they do find something.</p>
    </div>

    <div class="reality-check">
      <strong>Reality check:</strong> your test can detect
      ${signedPct(mde.mdeRel).replace("+", "")} or larger. Do you actually
      expect this change to move the metric by that much? If not, don't run it —
      pick a higher-traffic page or a bigger change.
    </div>

    <div class="metric">
      <div class="m-label">Sample assumed</div>
      <div class="m-value">${num(Math.round(nPerVariant))} / variant</div>
      <div class="m-sub">Baseline ${pct(baseline, 2)} · α ${alpha}</div>
    </div>`;

  // §5d chart
  const chart = buildMdeChart(baseline, nPerVariant, alpha);
  if (chart) resBox.appendChild(chart);

  bindTipsWithin(resBox);
}

// §5d MDE vs sample-size curve as inline SVG.
function buildMdeChart(baseline, currentN, alpha) {
  const W = 640, H = 300, padL = 56, padR = 16, padT = 16, padB = 44;
  const plotW = W - padL - padR, plotH = H - padT - padB;

  // x-axis: sample per variant, from a small floor up to ~3x current.
  const xMin = Math.max(500, Math.round(currentN / 8));
  const xMax = Math.round(currentN * 3);
  const points = [];
  const N = 60;
  for (let i = 0; i <= N; i++) {
    const n = xMin + ((xMax - xMin) * i) / N;
    const m = mdeAtPower({ baseline, nPerVariant: n, alpha, power: 0.8 }).mdeRel;
    points.push([n, m]);
  }
  const yVals = points.map((p) => p[1]);
  const yMax = Math.min(Math.max(...yVals) * 1.05, 2);
  const yMin = 0;

  const xToPx = (n) => padL + ((n - xMin) / (xMax - xMin)) * plotW;
  const yToPx = (m) => padT + (1 - (m - yMin) / (yMax - yMin)) * plotH;

  const path = points
    .map((p, i) => `${i === 0 ? "M" : "L"}${xToPx(p[0]).toFixed(1)},${yToPx(p[1]).toFixed(1)}`)
    .join(" ");

  const curM = mdeAtPower({ baseline, nPerVariant: currentN, alpha, power: 0.8 }).mdeRel;
  const cx = xToPx(currentN), cy = yToPx(curM);

  // gridlines / ticks
  const yTicks = 4, xTicks = 4;
  let grid = "";
  for (let i = 0; i <= yTicks; i++) {
    const m = yMin + ((yMax - yMin) * i) / yTicks;
    const y = yToPx(m);
    grid += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" class="grid"/>`;
    grid += `<text x="${padL - 8}" y="${y + 4}" class="ylab">${(m * 100).toFixed(0)}%</text>`;
  }
  for (let i = 0; i <= xTicks; i++) {
    const n = xMin + ((xMax - xMin) * i) / xTicks;
    const x = xToPx(n);
    grid += `<text x="${x}" y="${H - padB + 20}" class="xlab">${num(Math.round(n / 1000))}k</text>`;
  }

  const wrap = el("div", "chart-wrap");
  wrap.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Minimum detectable effect versus sample size per variant">
      <style>
        .grid { stroke: var(--border); stroke-width: 1; }
        .curve { fill: none; stroke: var(--accent); stroke-width: 2.5; }
        .ylab, .xlab { fill: var(--text-dim); font-size: 11px; font-family: var(--sans); }
        .ylab { text-anchor: end; }
        .xlab { text-anchor: middle; }
        .marker { fill: var(--danger); }
        .mlabel { fill: var(--text); font-size: 11px; font-family: var(--sans); font-weight: 600; }
        .axis-title { fill: var(--text-dim); font-size: 11px; font-family: var(--sans); }
      </style>
      ${grid}
      <path d="${path}" class="curve" />
      <line x1="${cx}" y1="${padT}" x2="${cx}" y2="${padT + plotH}" class="grid" stroke-dasharray="4 3"/>
      <circle cx="${cx}" cy="${cy}" r="5" class="marker" />
      <text x="${Math.min(cx + 8, W - padR - 90)}" y="${Math.max(cy - 8, padT + 12)}" class="mlabel">you: ${(curM * 100).toFixed(1)}%</text>
      <text x="${padL + plotW / 2}" y="${H - 6}" class="axis-title" text-anchor="middle">visitors per variant</text>
      <text x="14" y="${padT + plotH / 2}" class="axis-title" transform="rotate(-90 14 ${padT + plotH / 2})" text-anchor="middle">MDE @ 80% power</text>
    </svg>
    <p class="chart-caption">More traffic buys smaller detectable effects — but with sharply diminishing returns (the curve flattens). Doubling traffic does not halve your MDE.</p>`;
  return wrap;
}

// ---------------------------------------------------------------------------
// §2 SAMPLE SIZE
// ---------------------------------------------------------------------------
function computeSampleSize() {
  const baseline = valNum("ss_baseline") / 100;
  const mde = valNum("ss_mde") / 100;
  const power = valNum("ss_power") / 100;
  const alpha = valNum("ss_alpha") || 0.05;
  const daily = valNum("ss_daily");
  const variants = valNum("ss_variants") || 2;
  const alloc = (valNum("ss_alloc") || 100) / 100;

  const warnBox = $("ss_warnings");
  const resBox = $("ss_results");

  const valid =
    isFinite(baseline) && baseline > 0 && baseline < 1 &&
    isFinite(mde) && mde > 0 &&
    isFinite(power) && power > 0.5 && power < 1;

  if (!valid) {
    warnBox.innerHTML = "";
    resBox.innerHTML =
      '<p class="empty-hint">Enter a baseline rate and MDE to size the test.</p>';
    return;
  }

  const ss = sampleSize({ baseline, mdeRel: mde, alpha, power });
  let durHtml = "";
  const warns = [
    {
      level: "warn",
      text: "Run whole weeks. Stopping mid-week bakes in day-of-week bias.",
    },
  ];

  if (isFinite(daily) && daily > 0) {
    const dur = durationDays({
      nPerVariant: ss.nPerVariant,
      dailyVisitors: daily,
      variants,
      allocation: alloc,
    });
    if (dur.weeks > 6) {
      warns.unshift({
        level: "danger",
        text: "Longer than 6 weeks risks cookie churn and seasonal drift. Consider testing a bigger change, a higher-traffic page, or accepting a larger MDE.",
      });
    }
    durHtml = `
      <div class="metric">
        <div class="m-label">Raw days needed</div>
        <div class="m-value">${dur.rawDays.toFixed(1)} days</div>
      </div>
      <div class="metric emphasis">
        <div class="m-label">Duration (rounded up to whole weeks) ${tipChip("duration")}</div>
        <div class="m-value">${dur.weeks} week${dur.weeks === 1 ? "" : "s"} = ${dur.roundedDays} days</div>
      </div>`;
  }

  warnBox.innerHTML = warningsHtml(warns);

  resBox.innerHTML = `
    <div class="metrics">
      <div class="metric">
        <div class="m-label">Sample per variant ${tipChip("sampleSize")}</div>
        <div class="m-value">${num(ss.nPerVariant)}</div>
        <div class="m-sub">to detect a ${signedPct(mde).replace("+", "")} relative lift</div>
      </div>
      <div class="metric">
        <div class="m-label">Total sample</div>
        <div class="m-value">${num(ss.nPerVariant * variants)}</div>
        <div class="m-sub">${variants} arms</div>
      </div>
      ${durHtml}
    </div>`;
  bindTipsWithin(resBox);
}

// ---------------------------------------------------------------------------
// §4 REVENUE
// ---------------------------------------------------------------------------
function computeRevenue() {
  const mode =
    document.querySelector('input[name="rv_mode"]:checked')?.value || "aov";
  $("rv_aov_row").classList.toggle("hidden", mode !== "aov");
  document
    .querySelectorAll(".txn-only")
    .forEach((n) => n.classList.toggle("hidden", mode !== "txn"));

  const n1 = valNum("rv_n1"), n2 = valNum("rv_n2");
  const rev1 = valNum("rv_rev1"), rev2 = valNum("rv_rev2");
  const currency = $("rv_currency").value;
  const aov = valNum("rv_aov");
  const txn1 = valNum("rv_txn1"), txn2 = valNum("rv_txn2");

  const warnBox = $("rv_warnings");
  const resBox = $("rv_results");

  const haveCounts =
    mode === "txn"
      ? isFinite(txn1) && isFinite(txn2)
      : isFinite(aov) && aov > 0;
  const valid =
    [n1, n2, rev1, rev2].every((v) => isFinite(v)) &&
    n1 > 0 && n2 > 0 && haveCounts;

  if (!valid) {
    warnBox.innerHTML = "";
    resBox.innerHTML =
      '<p class="empty-hint">Enter visitors and revenue for both arms, plus AOV or transaction counts.</p>';
    return;
  }

  const rc = revenueCheck({
    n1, n2, revenue1: rev1, revenue2: rev2,
    aov: mode === "aov" ? aov : undefined,
    txn1: mode === "txn" ? txn1 : undefined,
    txn2: mode === "txn" ? txn2 : undefined,
  });

  const guards = analyzeGuardrails({
    n1, n2,
    convCounts: [rc.txn1, rc.txn2],
    twoSided: true,
  });
  warnBox.innerHTML = warningsHtml(guards);

  const extraRounded = Math.round(rc.extraTxn);
  const r = rc.test;

  resBox.innerHTML = `
    <div class="metric headline">
      <div class="m-label" style="justify-content:center">Your revenue difference, in customers ${tipChip("extraTransactions")}</div>
      <div class="m-value">Your ${signedMoney(rc.revenueDiff, currency).replace("+", "")} revenue difference is approximately ${num(Math.abs(extraRounded))} extra transaction${Math.abs(extraRounded) === 1 ? "" : "s"}.</div>
    </div>
    <div class="metrics">
      <div class="metric">
        <div class="m-label">Implied transactions — Control ${tipChip("transactions")}</div>
        <div class="m-value">${num(rc.txn1, 1)}</div>
        <div class="m-sub">RPV ${money(rc.rpv1, currency, 3)}</div>
      </div>
      <div class="metric">
        <div class="m-label">Implied transactions — Variant ${tipChip("transactions")}</div>
        <div class="m-value">${num(rc.txn2, 1)}</div>
        <div class="m-sub">RPV ${money(rc.rpv2, currency, 3)}</div>
      </div>
      <div class="metric">
        <div class="m-label">Extra transactions</div>
        <div class="m-value">${rc.extraTxn >= 0 ? "+" : "−"}${num(Math.abs(rc.extraTxn), 1)}</div>
      </div>
      <div class="metric emphasis">
        <div class="m-label">p-value on transaction count ${tipChip("pValue")}</div>
        <div class="m-value">${pval(r.pValue)}</div>
        <div class="m-sub">${r.pValue < 0.05 ? "Below 0.05" : "Above 0.05 — not significant"} · and this is the <em>generous</em> version</div>
      </div>
    </div>
    <div class="callout danger">
      Remember: this p-value ignores order-value variance, so the real RPV
      p-value is <strong>worse</strong> than ${pval(r.pValue)}. Treat this as a
      best-case sanity check, not a verdict.
    </div>`;

  resBox.appendChild(
    renderExplanation(r, "transaction rate", "Revenue sanity check")
  );
  bindTipsWithin(resBox);
}

// ---------------------------------------------------------------------------
// URL STATE
// ---------------------------------------------------------------------------
function collectState() {
  return {
    tab: currentTab,
    n1: valNum("an_n1"), x1: valNum("an_x1"),
    n2: valNum("an_n2"), x2: valNum("an_x2"),
    alpha: valNum("an_alpha"),
    twoSided: $("an_sided").value === "two",
    startDate: valStr("an_start"), endDate: valStr("an_end"),

    ss_baseline: valNum("ss_baseline"), ss_mde: valNum("ss_mde"),
    ss_alpha: valNum("ss_alpha"), ss_power: valNum("ss_power"),
    ss_daily: valNum("ss_daily"), ss_variants: valNum("ss_variants"),
    ss_alloc: valNum("ss_alloc"),

    se_baseline: valNum("se_baseline"),
    se_mode: document.querySelector('input[name="se_mode"]:checked')?.value,
    se_n: valNum("se_n"), se_daily: valNum("se_daily"),
    se_days: valNum("se_days"), se_alpha: valNum("se_alpha"),

    rv_n1: valNum("rv_n1"), rv_n2: valNum("rv_n2"),
    rv_rev1: valNum("rv_rev1"), rv_rev2: valNum("rv_rev2"),
    rv_mode: document.querySelector('input[name="rv_mode"]:checked')?.value,
    rv_aov: valNum("rv_aov"),
    rv_txn1: valNum("rv_txn1"), rv_txn2: valNum("rv_txn2"),
    rv_currency: $("rv_currency").value,
  };
}
function syncUrl() {
  writeState(collectState());
}

function applyState(s) {
  const set = (id, v) => {
    if (v != null && $(id)) $(id).value = v;
  };
  if (s.tab) currentTab = s.tab;
  set("an_n1", s.n1); set("an_x1", s.x1);
  set("an_n2", s.n2); set("an_x2", s.x2);
  set("an_alpha", s.alpha);
  if (s.twoSided != null) $("an_sided").value = s.twoSided ? "two" : "one";
  set("an_start", s.startDate); set("an_end", s.endDate);

  set("ss_baseline", s.ss_baseline); set("ss_mde", s.ss_mde);
  set("ss_alpha", s.ss_alpha); set("ss_power", s.ss_power);
  set("ss_daily", s.ss_daily); set("ss_variants", s.ss_variants);
  set("ss_alloc", s.ss_alloc);

  set("se_baseline", s.se_baseline);
  if (s.se_mode) {
    const radio = document.querySelector(`input[name="se_mode"][value="${s.se_mode}"]`);
    if (radio) radio.checked = true;
  }
  set("se_n", s.se_n); set("se_daily", s.se_daily);
  set("se_days", s.se_days); set("se_alpha", s.se_alpha);

  set("rv_n1", s.rv_n1); set("rv_n2", s.rv_n2);
  set("rv_rev1", s.rv_rev1); set("rv_rev2", s.rv_rev2);
  if (s.rv_mode) {
    const radio = document.querySelector(`input[name="rv_mode"][value="${s.rv_mode}"]`);
    if (radio) radio.checked = true;
  }
  set("rv_aov", s.rv_aov);
  set("rv_txn1", s.rv_txn1); set("rv_txn2", s.rv_txn2);
  if (s.rv_currency) $("rv_currency").value = s.rv_currency;
}

// ---------------------------------------------------------------------------
// Recompute everything (cheap enough to just do all tabs)
// ---------------------------------------------------------------------------
function recomputeAll() {
  computeAnalyze();
  computeSensitivity();
  computeSampleSize();
  computeRevenue();
  syncUrl();
}

// ---------------------------------------------------------------------------
// Share button
// ---------------------------------------------------------------------------
function initShare() {
  $("shareBtn").addEventListener("click", async () => {
    const url = shareUrl(collectState());
    const msg = $("shareMsg");
    try {
      await navigator.clipboard.writeText(url);
      msg.textContent = "Link copied — paste it anywhere.";
    } catch {
      msg.textContent = url;
    }
    setTimeout(() => (msg.textContent = ""), 3500);
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function boot() {
  initTooltips();
  initTabs();
  initShare();

  const state = readState();
  if (Object.keys(state).length) applyState(state);

  // Wire every input/select/radio to recompute.
  document
    .querySelectorAll("main input, main select")
    .forEach((n) => n.addEventListener("input", recomputeAll));
  document
    .querySelectorAll("main input, main select")
    .forEach((n) => n.addEventListener("change", recomputeAll));

  switchTab(currentTab);
  recomputeAll();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot);
} else {
  boot();
}
