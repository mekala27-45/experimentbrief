import {
  continuousPower,
  continuousSampleSize,
  designEffect,
  detectableDelta,
  peekInflation,
  proportionPower,
  proportionSampleSize,
} from "./stats.ts";
import type {
  Brief,
  ExperimentSpec,
  GuardrailCheck,
  Risk,
  SegmentCheck,
  Sizing,
} from "./types.ts";

function fmt(n: number, digits = 4): string {
  return Number(n.toFixed(digits)).toString();
}

export function buildBrief(spec: ExperimentSpec): Brief {
  const alpha = spec.alpha ?? 0.05;
  const power = spec.power ?? 0.8;
  const arms = spec.treatmentArms ?? 1;
  const ratio = spec.allocationRatio ?? 1;
  const ramp = spec.rampFraction ?? 1;
  const unit = spec.randomizationUnit ?? "user";
  const primary = spec.primaryMetric;
  const sign = primary.direction === "increase" ? 1 : -1;
  const signedDelta = sign * primary.mde;
  const targetValue = primary.baseline + signedDelta;
  const relativeMde = primary.baseline !== 0 ? primary.mde / Math.abs(primary.baseline) : 0;

  // Bonferroni across treatment arms against the shared control.
  const alphaUsed = alpha / arms;
  const de =
    spec.clusterSize !== undefined && spec.intraclusterCorrelation !== undefined
      ? designEffect(spec.clusterSize, spec.intraclusterCorrelation)
      : 1;

  const raw =
    primary.type === "proportion"
      ? proportionSampleSize(primary.baseline, signedDelta, alphaUsed, power, ratio)
      : continuousSampleSize(primary.mde, primary.stdDev ?? 1, alphaUsed, power, ratio);
  const controlPerArm = Math.ceil(raw.control * de);
  const treatmentPerArm = Math.ceil(raw.treatment * de);
  const totalSample = controlPerArm + arms * treatmentPerArm;
  const dailyEnrolled = spec.dailyEligibleUsers * ramp;
  const durationDays = Math.ceil(totalSample / dailyEnrolled);
  const recommendedDays = Math.max(7, Math.ceil(durationDays / 7) * 7);

  const powerAt = (control: number, treatment: number) =>
    primary.type === "proportion"
      ? proportionPower(primary.baseline, signedDelta, alphaUsed, control / de, treatment / de)
      : continuousPower(primary.mde, primary.stdDev ?? 1, alphaUsed, control / de, treatment / de);

  // Scale arm sizes to what the recommended duration actually enrolls.
  const scale = (recommendedDays * dailyEnrolled) / totalSample;
  const achievedPower = powerAt(controlPerArm * scale, treatmentPerArm * scale);

  const sizing: Sizing = {
    alphaUsed,
    controlPerArm,
    treatmentPerArm,
    totalSample,
    designEffect: de,
    dailyEnrolled,
    durationDays,
    recommendedDays,
    weeks: recommendedDays / 7,
    achievedPower,
  };
  if (spec.maxDurationDays !== undefined) {
    const capTotal = spec.maxDurationDays * dailyEnrolled;
    const capScale = capTotal / totalSample;
    const capControl = (controlPerArm * capScale) / de;
    const capTreatment = (treatmentPerArm * capScale) / de;
    sizing.powerAtMaxDuration = powerAt(controlPerArm * capScale, treatmentPerArm * capScale);
    sizing.mdeAtMaxDuration = detectableDelta(
      primary.type,
      primary.baseline,
      primary.stdDev ?? 1,
      alphaUsed,
      power,
      capControl,
      capTreatment,
      sign as 1 | -1,
    );
  }

  const guardrails: GuardrailCheck[] = (spec.guardrails ?? []).map((g) => {
    const gSign = g.harmDirection === "increase" ? 1 : -1;
    const detectable = detectableDelta(
      g.type,
      g.baseline,
      g.stdDev ?? 1,
      alpha,
      power,
      controlPerArm / de,
      treatmentPerArm / de,
      gSign as 1 | -1,
    );
    const powered = detectable <= g.tolerance;
    return {
      name: g.name,
      tolerance: g.tolerance,
      detectable,
      powered,
      note: powered
        ? `A worsening of ${fmt(g.tolerance)} is detectable at the planned size.`
        : `Only a worsening of ${fmt(detectable)} or larger is detectable, above the ${fmt(g.tolerance)} tolerance. The guardrail can pass while real harm hides inside the noise.`,
    };
  });

  const segments = spec.segments ?? [];
  const segmentAlpha = segments.length > 0 ? alpha / segments.length : alpha;
  const segmentChecks: SegmentCheck[] = segments.map((s) => {
    const expectedPerArm = Math.floor(Math.min(controlPerArm, treatmentPerArm) * s.share);
    const segMde =
      expectedPerArm > 0
        ? detectableDelta(
            primary.type,
            primary.baseline,
            primary.stdDev ?? 1,
            segmentAlpha,
            power,
            (controlPerArm * s.share) / de,
            (treatmentPerArm * s.share) / de,
            sign as 1 | -1,
          )
        : Number.POSITIVE_INFINITY;
    const ratioToPrimary = segMde / primary.mde;
    return {
      name: s.name,
      share: s.share,
      expectedPerArm,
      segmentMde: segMde,
      ratioToPrimaryMde: ratioToPrimary,
      verdict: ratioToPrimary <= 1.5 ? "readable" : ratioToPrimary <= 3 ? "directional" : "too small",
    };
  });

  const risks: Risk[] = [];
  const fixes: string[] = [];
  let score = 100;
  const deduct = (points: number, fix: string) => {
    score -= points;
    fixes.push(fix);
  };

  if (!spec.hypothesis.mechanism) {
    risks.push({
      level: "medium",
      title: "No mechanism stated",
      detail: "The brief says what changes but not why it should move the metric, so a null result teaches little.",
      mitigation: "Add the causal mechanism and the intermediate signal that should move first.",
    });
    deduct(8, "State the mechanism behind the hypothesis.");
  }
  if (guardrails.length === 0) {
    risks.push({
      level: "high",
      title: "No guardrail metrics",
      detail: "Nothing bounds the harm side. A primary win can ship alongside a revenue, latency, or trust regression nobody measured.",
      mitigation: "Add at least one guardrail with an explicit tolerance before launch.",
    });
    deduct(20, "Add at least one guardrail metric with a tolerance.");
  }
  for (const g of guardrails) {
    if (!g.powered) {
      risks.push({
        level: "high",
        title: `Guardrail ${g.name} is underpowered`,
        detail: g.note,
        mitigation: "Widen the tolerance to a level the test can see, extend the run, or accept and record the blind spot.",
      });
      deduct(12, `Fix the underpowered guardrail ${g.name}.`);
    }
  }
  if (spec.maxDurationDays !== undefined && durationDays > spec.maxDurationDays) {
    risks.push({
      level: "high",
      title: "Planned size does not fit the duration cap",
      detail: `The test needs ${durationDays} days at the current ramp but the cap is ${spec.maxDurationDays} days. Inside the cap, power is ${fmt((sizing.powerAtMaxDuration ?? 0) * 100, 1)} percent and the detectable effect grows to ${fmt(sizing.mdeAtMaxDuration ?? 0)}.`,
      mitigation: "Raise the ramp, accept a larger MDE, or move the cap. Do not silently run short and read noise.",
    });
    deduct(18, "Reconcile sample size with the duration cap.");
  }
  if (durationDays > 56) {
    risks.push({
      level: "medium",
      title: "Long run time",
      detail: `${durationDays} days exposes the test to seasonality, releases, and novelty decay, and blocks the surface for other tests.`,
      mitigation: "Consider a larger MDE, a higher ramp, variance reduction, or splitting the question.",
    });
    deduct(8, "Shorten the run or record why a long run is acceptable.");
  }
  if (durationDays < 7) {
    risks.push({
      level: "medium",
      title: "Shorter than one weekly cycle",
      detail: "The sample fills in under a week, but weekday and weekend behavior differ on most surfaces.",
      mitigation: `Run the recommended ${recommendedDays} days so every weekday appears the same number of times.`,
    });
  }
  if (primary.type === "proportion" && primary.baseline < 0.01) {
    risks.push({
      level: "medium",
      title: "Rare event primary metric",
      detail: `Baseline ${fmt(primary.baseline)} means few events per arm. Normal approximations get shaky and a handful of users can swing the read.`,
      mitigation: "Check expected events per arm, consider a more frequent proxy metric, and pre-register an exact or sequential method.",
    });
    deduct(6, "Address the rare event primary metric.");
  }
  if (relativeMde > 0.5) {
    risks.push({
      level: "medium",
      title: "Very large expected effect",
      detail: `The MDE is ${fmt(relativeMde * 100, 1)} percent of baseline. Effects that large are rare outside of bug fixes, so the test is sized for a hope.`,
      mitigation: "Size for the smallest effect worth shipping, not the effect the team hopes for.",
    });
    deduct(8, "Revisit the MDE against the smallest effect worth shipping.");
  }
  if (unit === "session" || unit === "device") {
    risks.push({
      level: "medium",
      title: `${unit} randomization leaks across arms`,
      detail: `The same person can land in both arms across ${unit}s, diluting the effect and breaking independence.`,
      mitigation: "Randomize by user or account when identity is available, or record the dilution and inflate the sample.",
    });
    deduct(8, `Reconsider ${unit} randomization.`);
  }
  if ((unit === "account" || unit === "geo") && de === 1) {
    risks.push({
      level: "high",
      title: "Clustered units sized as independent",
      detail: `Randomizing by ${unit} groups correlated users together. Without a design effect the sample is understated.`,
      mitigation: "Set clusterSize and intraclusterCorrelation so the sizing inflates by the design effect.",
    });
    deduct(14, "Add cluster size and intracluster correlation.");
  }
  if (de > 1) {
    risks.push({
      level: "low",
      title: "Design effect applied",
      detail: `Clustering inflates the required sample by a factor of ${fmt(de, 3)}. Effective sample is smaller than enrolled sample.`,
      mitigation: "Keep cluster assignment stable for the whole run and report effective sample in the read.",
    });
  }
  const peeks = spec.plannedPeeks ?? 0;
  if (peeks > 0) {
    risks.push({
      level: "medium",
      title: "Interim peeks inflate false positives",
      detail: `${peeks} interim look${peeks === 1 ? "" : "s"} at alpha ${alpha} push the family wise false positive rate toward ${fmt(peekInflation(alpha, peeks) * 100, 1)} percent under the independent look bound.`,
      mitigation: "Use an alpha spending boundary for interim reads, or commit to a single final read.",
    });
    deduct(6, "Pre-register an alpha spending rule for interim looks.");
  }
  if (arms > 1) {
    risks.push({
      level: "low",
      title: "Multiple treatment arms",
      detail: `${arms} treatment arms share one control. Alpha is Bonferroni split to ${fmt(alphaUsed)} per comparison, which is already reflected in the sizing.`,
      mitigation: "Pre-register which arm comparison is primary if arms will be ranked against each other.",
    });
  }
  for (const s of segmentChecks) {
    if (s.verdict === "too small") {
      risks.push({
        level: "medium",
        title: `Segment ${s.name} is too small to read`,
        detail: `At ${fmt(s.share * 100, 1)} percent of traffic the segment MDE is ${fmt(s.ratioToPrimaryMde, 1)} times the primary MDE after multiplicity correction.`,
        mitigation: "Treat the segment as exploratory, oversample it, or drop the claim from the brief.",
      });
      deduct(5, `Downgrade or oversample segment ${s.name}.`);
    }
  }
  if ((spec.secondaryMetrics ?? []).length > 5) {
    risks.push({
      level: "low",
      title: "Many secondary metrics",
      detail: `${(spec.secondaryMetrics ?? []).length} secondary metrics invite cherry picking the one that moved.`,
      mitigation: "Rank secondaries in advance and report all of them, moved or not.",
    });
    deduct(4, "Rank secondary metrics in advance.");
  }
  risks.push({
    level: "low",
    title: "Assignment integrity",
    detail: "Sample ratio mismatch, instrumentation gaps, and eligibility drift are the most common silent failures.",
    mitigation: "Check the enrolled split against the planned ratio daily, and validate event logging on both arms before launch.",
  });

  const directionWord = primary.direction === "increase" ? "raise" : "lower";
  const hypothesisStatement =
    `For ${spec.hypothesis.audience}, ${spec.hypothesis.change} will ${directionWord} ` +
    `${primary.name} from ${fmt(primary.baseline)} to at least ${fmt(targetValue)}` +
    (spec.hypothesis.mechanism ? `, because ${spec.hypothesis.mechanism}.` : ".");

  const decisionRules = [
    `Ship when the primary metric moves in the ${primary.direction} direction, the two sided p value at alpha ${fmt(alphaUsed)} clears significance, and the confidence interval excludes effects smaller than half the MDE (${fmt(primary.mde / 2)}).`,
    guardrails.length > 0
      ? `Ship only when every guardrail stays inside its tolerance: ${guardrails.map((g) => `${g.name} within ${fmt(g.tolerance)}`).join(", ")}. A guardrail breach blocks shipping even on a primary win.`
      : "No guardrail rule exists yet. Add one before launch; a primary win alone is not a ship rule.",
    `Iterate when the point estimate is positive but the interval still covers the MDE, or when a segment read contradicts the overall read.`,
    `Kill when the interval excludes the MDE on the wrong side, or a guardrail breaches with a powered read.`,
    `Read once at ${recommendedDays} days (${sizing.weeks} whole week${sizing.weeks === 1 ? "" : "s"}) with ${totalSample.toLocaleString("en-US")} enrolled ${unit}s. Early stopping for significance is not allowed${peeks > 0 ? " outside the pre-registered spending boundary" : ""}.`,
    `If the sample ratio deviates from plan beyond chance, stop and fix assignment before reading any metric.`,
  ];

  score = Math.max(0, Math.min(100, score));
  const verdict = score >= 85 ? "ready" : score >= 60 ? "ready with fixes" : "not ready";

  return {
    name: spec.name,
    owner: spec.owner ?? "unassigned",
    hypothesisStatement,
    primaryMetric: primary,
    targetValue,
    relativeMde,
    alpha,
    power,
    treatmentArms: arms,
    allocationRatio: ratio,
    randomizationUnit: unit,
    sizing,
    guardrails,
    secondaryMetrics: spec.secondaryMetrics ?? [],
    segments: segmentChecks,
    segmentAlpha,
    risks,
    decisionRules,
    readinessScore: score,
    verdict,
    fixes,
  };
}
