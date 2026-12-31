# experimentbrief

Experiment brief builder in TypeScript. Turn a rough test idea into a
brief a reviewer can sign: hypothesis with mechanism, primary metric,
guardrails checked for detectability, power and sample size, duration in
whole weeks, randomization unit, segment readability, named risks, and
decision rules written before launch.

Live demo: https://mekala27-45.github.io/experimentbrief/

## Why

Most experiment briefs fail in predictable places. The MDE is a hope
instead of the smallest effect worth shipping. The guardrail tolerance is
smaller than anything the test could detect, so harm hides inside noise.
The duration cap quietly cuts power in half. A segment claim rests on
seven percent of traffic. experimentbrief computes each of those numbers
and refuses to call the brief ready until they hold together.

## What it does

- Strict JSON spec validation that lists every problem at once: unknown
  fields, proportions outside range, MDE leaving the valid range,
  continuous metrics without a standard deviation, guardrails duplicating
  the primary metric, duplicated segment names, cluster fields set
  without their pair. Segments may overlap, so shares need not sum to
  one.
- Sample size for proportion and continuous primary metrics, two sided
  alpha, unequal allocation, and multiple treatment arms with Bonferroni
  alpha split against the shared control.
- Cluster randomization through the design effect
  `1 + (clusterSize - 1) * intraclusterCorrelation`.
- Duration from daily eligible traffic and ramp fraction, rounded up to
  whole weeks with a one week floor, plus achieved power at the
  recommended duration.
- Duration cap honesty: when the cap binds, the brief reports power
  inside the cap and the effect size that is actually detectable there.
- Guardrail detectability: each tolerance is compared with the smallest
  worsening detectable at the planned size. Underpowered guardrails are
  named, not waved through.
- Segment readability with multiplicity corrected alpha: readable,
  directional, or too small, with the segment MDE as a multiple of the
  primary MDE.
- Risk register covering missing mechanism, missing guardrails, long or
  short runs, rare event metrics, oversized expected effects, leaking
  randomization units, unadjusted clustering, interim peek inflation,
  and assignment integrity.
- Decision rules for ship, iterate, and kill, written before launch,
  including the guardrail block and the single read commitment.
- Readiness score out of 100 with a fix list. Reports in Markdown, HTML
  with escaped content, and JSON.

## Run it

Node 22 or newer. No dependencies.

```bash
node src/cli.ts demo
node src/cli.ts eval
node src/cli.ts brief --input examples/checkout.json
node src/cli.ts brief --input examples/checkout.json --format json
node src/cli.ts brief --input examples/checkout.json --out out
node --test
```

Exit codes: 0 ready or ready with fixes, 1 not ready or evaluation
failure, 2 refused input with every problem listed.

## Spec shape

```json
{
  "name": "One page checkout",
  "owner": "growth",
  "hypothesis": {
    "change": "collapsing checkout into one page with inline validation",
    "audience": "signed in shoppers who start checkout",
    "mechanism": "fewer page transitions remove the drop off"
  },
  "primaryMetric": {
    "name": "checkout completion rate",
    "type": "proportion",
    "baseline": 0.42,
    "mde": 0.015,
    "direction": "increase"
  },
  "guardrails": [
    { "name": "payment error rate", "type": "proportion", "baseline": 0.021,
      "tolerance": 0.005, "harmDirection": "increase" }
  ],
  "dailyEligibleUsers": 18000,
  "rampFraction": 0.5,
  "maxDurationDays": 28,
  "randomizationUnit": "user",
  "segments": [{ "name": "mobile", "share": 0.62 }]
}
```

Optional fields: `secondaryMetrics`, `alpha` (default 0.05), `power`
(default 0.8), `treatmentArms`, `allocationRatio`, `clusterSize` with
`intraclusterCorrelation`, and `plannedPeeks`.

## Verification

Evaluation gates check hand worked values: 63 per arm for a continuous
effect of 0.5 at sigma 1, 14,751 per arm for 0.10 to 0.11, power and
detectable delta inverting the sizing, design effect and peek inflation
constants, plus labeled briefs where a strong checkout test reads ready
and a weak pricing test reads not ready with five named fixes.

## Limits

- Normal approximation sizing. Rare event metrics are flagged, but exact
  binomial sizing is not implemented.
- One primary metric. Composite and ratio metrics need their variance
  supplied as a continuous metric.
- Guardrail power uses the same alpha and power as the primary metric.
- No variance reduction modeling such as CUPED, and no sequential
  boundary computation beyond the peek inflation warning.

## Roadmap

- CUPED variance reduction factor in sizing.
- Alpha spending boundaries for planned interim looks.
- Ratio metric variance through the delta method.
- Prior experiment library so baselines come from measured history.
