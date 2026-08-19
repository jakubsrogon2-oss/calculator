// §5c Learn-mode tooltip text. Written for a marketer, not a statistician —
// but honest, never simplified into a falsehood. Referenced by key from the
// UI, which renders a "?" affordance next to each term.
//
// Keep these keys stable: they are part of the (implicit) contract with app.js.

export const TOOLTIPS = {
  conversionRate:
    "The share of visitors who did the thing you care about (bought, signed up, clicked). Conversions divided by visitors.",

  confidenceInterval:
    "The range of true values that are consistent with your data. A 95% CI means: if you re-ran this test many times, about 95% of such intervals would contain the real effect. Wide interval = you don't know much yet.",

  absoluteDifference:
    "Variant rate minus control rate, in percentage points. Going from 20% to 22% is +2 percentage points (not +2%).",

  relativeLift:
    "The difference expressed as a percentage of the control rate. Going from 20% to 22% is a +10% relative lift. Marketers usually mean this when they say 'lift'.",

  pValue:
    "If there were genuinely no difference between the versions, how often would you see a gap at least this big, just from random noise? Low means the gap is hard to explain as noise. It is NOT the probability that the result is due to chance, and NOT the probability the variant is better.",

  ciOnDifference:
    "The plausible range for the true difference between variant and control. If this range includes zero, you cannot say either version is better — full stop.",

  alpha:
    "Your tolerance for false alarms. α = 0.05 means you accept a 5% chance of declaring a difference that isn't real. Lower α = stricter, needs more evidence.",

  oneVsTwoSided:
    "Two-sided asks 'is there a difference, up or down?'. One-sided asks only 'is the variant better?' and assumes it cannot be worse. That assumption is almost never safe, so two-sided is the honest default.",

  power:
    "If a real effect of a given size exists, the chance your test actually detects it. 80% power means a 1-in-5 chance of missing a real effect that size.",

  mde:
    "Minimum Detectable Effect: the smallest TRUE lift your test has a good (e.g. 80%) chance of catching. It is about what you could find, decided before you run — not what you observed.",

  mdeRelative:
    "The MDE expressed relative to your baseline rate. An MDE of 10% at a 4% baseline means you can reliably detect a true move to about 4.4%.",

  detectionThreshold:
    "The OBSERVED lift you must actually see on screen to cross the significance line. A hard cutoff. If your measured lift is below this, the result is not significant, no matter how promising it looks.",

  mdeAtPower:
    "The TRUE lift you'd need for a good chance (here 80%) of clearing the detection threshold. Always larger than the threshold, because you need a comfortable margin to reliably beat a noisy cutoff.",

  sampleSize:
    "How many visitors per variant you need before the test can reliably detect the effect size you specified.",

  duration:
    "How long the test must run to reach the required sample, given your daily traffic. Always round up to whole weeks so each weekday is represented equally in both arms.",

  baseline:
    "Your current conversion rate — the rate you expect the control to have. Everything downstream depends on getting this roughly right.",

  transactions:
    "The count of orders/purchases. Testing this count is more robust than testing revenue directly, because it ignores the wild swings a few big orders can cause.",

  rpv:
    "Revenue per visitor: total revenue divided by visitors. Convenient, but heavy-tailed and easy to fool yourself with — a couple of large orders can move it a lot.",

  aov:
    "Average order value: revenue divided by number of orders. Used here to convert a revenue figure back into an implied transaction count.",

  extraTransactions:
    "The revenue difference, translated into how many additional orders it represents. Often a startlingly small number — which is exactly the point.",

  sampleRatioMismatch:
    "When the two arms received noticeably different visitor counts even though the split should be even. Usually a sign of a bucketing or tracking bug that can invalidate the whole test.",

  wholeWeeks:
    "Running for a whole number of weeks means Mondays, Saturdays, etc. are equally represented in both arms. Stopping mid-week over-weights whichever days you happened to end on.",
};
