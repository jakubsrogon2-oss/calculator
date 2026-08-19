// §5b "How to explain this" — turns the actual numbers into copy-paste
// stakeholder language. Returns a structured object the UI renders and can
// serialise to a single clipboard string.

import { signedPct, pp, pval } from "./format.js";

export const BANNED_PHRASES = [
  "trending positive",
  "almost significant",
  "directionally better",
  "slightly ahead",
];

// result: the object returned by stats.analyze().
// opts.metric: human label for the metric ("conversion rate", "transactions").
export function explain(result, opts = {}) {
  const metric = opts.metric || "conversion rate";
  const {
    verdict,
    relLift,
    ciRelLow,
    ciRelHigh,
    ciAbsLow,
    ciAbsHigh,
    pValue,
  } = result;

  const lo = signedPct(ciRelLow);
  const hi = signedPct(ciRelHigh);
  const best = signedPct(relLift);

  let summary;
  const canSay = [];
  const cannotSay = [];

  if (verdict === "better") {
    summary = `The variant measurably improved ${metric}. Best estimate ${best} relative lift, with a plausible range of ${lo} to ${hi} (95% confidence).`;
    canSay.push(
      `The variant beat the control on ${metric} (p = ${pval(pValue)}).`
    );
    canSay.push(
      `The real improvement is plausibly between ${lo} and ${hi}; the single best guess is ${best}.`
    );
    cannotSay.push(
      `That the improvement is exactly ${best} — treat it as a range, not a point.`
    );
    cannotSay.push("That the effect will be identical on other pages or seasons.");
  } else if (verdict === "worse") {
    summary = `The variant measurably hurt ${metric}. The plausible range of the effect is ${lo} to ${hi} (95% confidence) — a real decline.`;
    canSay.push(`The variant lost to the control on ${metric} (p = ${pval(pValue)}).`);
    canSay.push(`The real damage is plausibly between ${lo} and ${hi}.`);
    cannotSay.push("That the variant is neutral — the data points to a genuine drop.");
    cannotSay.push(`That the decline is exactly ${best} — treat it as a range.`);
  } else {
    summary = `No measurable difference in ${metric}. The true effect is somewhere between ${lo} and ${hi}. We can rule out anything larger than that range, but we cannot conclude either version is better.`;
    canSay.push(
      `We did not detect a difference (p = ${pval(pValue)}); the effect could be anywhere from ${lo} to ${hi}.`
    );
    canSay.push(
      `We can rule out effects larger than about ${hi} in either direction${
        Math.abs(ciRelLow) > Math.abs(ciRelHigh) ? "" : ""
      }.`
    );
    cannotSay.push(
      "That the variant is better, or 'trending' better — a non-significant result has no direction."
    );
    cannotSay.push(
      "That the versions are proven equal — 'no difference detected' is not 'no difference exists'; the test may simply lack the power to see it."
    );
  }

  return {
    summary,
    canSay,
    cannotSay,
    bannedNote:
      'Avoid: "trending positive", "almost significant", "directionally better", "slightly ahead". A non-significant result has no direction — these phrases invent one.',
    banned: BANNED_PHRASES,
    absRange: `${pp(ciAbsLow)} to ${pp(ciAbsHigh)}`,
  };
}

// Assemble the full clipboard payload as plain text.
export function explainToText(ex, title = "A/B test result") {
  const lines = [];
  lines.push(title);
  lines.push("=".repeat(title.length));
  lines.push("");
  lines.push(ex.summary);
  lines.push("");
  lines.push("What you CAN say:");
  ex.canSay.forEach((s) => lines.push("  • " + s));
  lines.push("");
  lines.push("What you CANNOT say:");
  ex.cannotSay.forEach((s) => lines.push("  • " + s));
  lines.push("");
  lines.push("Reminder: " + ex.bannedNote);
  return lines.join("\n");
}
