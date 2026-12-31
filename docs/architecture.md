# Architecture

## Modules

- `src/stats.ts` normal CDF and quantile, proportion and continuous
  sample size, achieved power, detectable delta by bisection, design
  effect, peek inflation. Closed form, no dependencies.
- `src/validate.ts` strict spec validation. Every problem is collected
  and reported together through a `Refusal`, so a broken brief is fixed
  in one pass instead of one error at a time.
- `src/brief.ts` brief assembly: sizing, duration, guardrail
  detectability, segment readability, risk register, decision rules,
  readiness score.
- `src/report.ts` Markdown, escaped HTML, and JSON from the same brief
  object, so formats cannot drift apart.
- `src/sample.ts` three labeled specs: a ready checkout test, a ready
  search test with planned peeks, and a pricing test that fails on
  duration, clustering, guardrails, and segment size at once.
- `src/eval.ts` labeled gates anchored on hand worked values.
- `src/cli.ts` demo, eval, and brief commands with exit codes separating
  ready, not ready, and refused.

## Decisions

- Two sided alpha throughout. One sided tests hide harm in the other
  tail, and the guardrail system exists to see that tail.
- Duration rounds up to whole weeks. A test that fills its sample in
  four days still reads better after every weekday appears equally.
- Guardrails are checked for detectability, not just listed. A tolerance
  below the detectable worsening is a blind spot, and the brief says so.
- Segment alpha is Bonferroni corrected across declared segments. The
  correction is conservative, which is the right direction for claims
  made after seeing data.
- Readiness deductions are named and fixed. The score is a checklist
  with weights, not a model, so a reviewer can argue with a specific
  deduction instead of a black box.
- Refusal beats guessing. An MDE that leaves the proportion range or a
  continuous metric without variance is refused with every other problem
  in the same list.

## Tradeoffs

- Normal approximation keeps sizing closed form and auditable. Rare
  events are flagged in the risk register rather than silently sized.
- The peek inflation number uses the independent look bound. Correlated
  looks inflate less, so the planning number errs toward caution.
- Bonferroni across arms and segments is simple and conservative.
  Dunnett or Holm would buy back some sample at the cost of a harder
  explanation in the brief.
