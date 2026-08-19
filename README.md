# A/B Test Reality Check

A single-page, static A/B test calculator with a **plain-language
interpretation layer**. The math is a commodity — the point of this tool is to
stop people misreading their own tests.

> **Design principle above all others:** this tool never declares a winner with
> a trophy. It reports intervals, states what can and cannot be concluded, and
> warns loudly when the inputs don't support a conclusion.

## What's inside

Four calculators, all client-side:

1. **Analyze a finished test** — conversion rates with CIs, absolute
   difference, approximate relative-lift CI, a two-sided p-value, and a **95% CI
   on the difference shown at least as prominently as the p-value**. The verdict
   is phrased as _"measurably better / measurably worse / no measurable
   difference"_ — never "winner".
2. **Sensitivity / MDE** — the most important screen. Side by side, and clearly
   distinguished: the **detection threshold** (the observed lift you must see to
   hit significance) and the **MDE @ 80% power** (the true lift needed for a
   good chance of clearing it), with a reality-check line and an inline-SVG
   MDE-vs-sample-size curve.
3. **Sample size & duration** — sizes a test before launch, rounds duration up
   to whole weeks, and warns past six weeks.
4. **Revenue / RPV sanity check** — converts a revenue difference into the
   number of extra transactions it represents, tests the transaction _count_
   (the generous version), and says so loudly.

Cross-cutting: validity guardrails, a "How to explain this" panel with
copy-to-clipboard stakeholder language, learn-mode tooltips on every term, and
full URL state so a result can be pasted into Slack and reopened unchanged.

## Running it

It's static — open `index.html` through any web server (ES modules need
`http(s)://`, not `file://`):

```bash
npm run serve      # python3 -m http.server 8080
# then open http://localhost:8080
```

Everything runs in the browser and works offline after first load. No backend,
no database, no accounts, no analytics beyond a basic page-view counter.

## Tests

```bash
npm test           # node --test, dependency-free — pins the statistics module
```

`test/stats.test.js` verifies the core math against the acceptance-criteria
numbers. `scripts/smoke.mjs` is an optional end-to-end browser check (needs
`npm i -D playwright`; see the header of that file).

## Deliberately out of scope (v1)

No WINNER badge, confetti, or celebratory state — ever. No Bayesian mode, no
sequential / always-valid p-values, no multi-variant support, no accounts or
saved history. These are v2 candidates or anti-requirements on purpose: done
badly they invite the exact mistakes this tool exists to prevent.

## Localisation

UI copy is English. Formatting goes through `src/format.js` (single locale
constant) and all display strings are centralised, so a Slovak translation can
be added without refactoring the logic.
