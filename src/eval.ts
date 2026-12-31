import { buildBrief } from "./brief.ts";
import { checkoutSpec, latencySpec, pricingSpec } from "./sample.ts";
import {
  continuousSampleSize,
  designEffect,
  detectableDelta,
  normalQuantile,
  peekInflation,
  proportionPower,
  proportionSampleSize,
} from "./stats.ts";
import { Refusal, validateSpec } from "./validate.ts";

export interface Gate {
  name: string;
  pass: boolean;
  detail: string;
}

function near(a: number, b: number, tol: number): boolean {
  return Math.abs(a - b) <= tol;
}

export function runEval(): Gate[] {
  const gates: Gate[] = [];
  const gate = (name: string, pass: boolean, detail: string) => gates.push({ name, pass, detail });

  gate("z for alpha 0.05", near(normalQuantile(0.975), 1.959964, 2e-6), `z=${normalQuantile(0.975).toFixed(6)}`);
  gate("z for power 0.8", near(normalQuantile(0.8), 0.841621, 2e-6), `z=${normalQuantile(0.8).toFixed(6)}`);

  const cont = continuousSampleSize(0.5, 1, 0.05, 0.8);
  gate("continuous hand worked size", cont.control === 63 && cont.treatment === 63,
    `delta 0.5 sigma 1 gives ${cont.control} per arm, hand value 63`);

  const prop = proportionSampleSize(0.1, 0.01, 0.05, 0.8);
  gate("proportion hand worked size", prop.control === 14751,
    `0.10 to 0.11 gives ${prop.control} per arm, hand value 14751`);

  const achieved = proportionPower(0.1, 0.01, 0.05, prop.control, prop.treatment);
  gate("power inverts sizing", near(achieved, 0.8, 0.001), `achieved power ${achieved.toFixed(4)}`);

  const detectable = detectableDelta("proportion", 0.1, 1, 0.05, 0.8, prop.control, prop.treatment, 1);
  gate("detectable delta inverts sizing", near(detectable, 0.01, 0.0001),
    `detectable ${detectable.toFixed(5)} against planned 0.01`);

  const unequal = proportionSampleSize(0.1, 0.01, 0.05, 0.8, 2);
  gate("unequal allocation", unequal.treatment === unequal.control * 2 && unequal.control < prop.control,
    `ratio 2 gives control ${unequal.control}, treatment ${unequal.treatment}`);

  gate("design effect", near(designEffect(20, 0.05), 1.95, 1e-9), `cluster 20 icc 0.05 gives ${designEffect(20, 0.05)}`);
  gate("peek inflation", near(peekInflation(0.05, 2), 0.142625, 1e-9),
    `2 peeks at 0.05 gives ${peekInflation(0.05, 2).toFixed(6)}`);

  const checkout = buildBrief(checkoutSpec);
  gate("checkout guardrails powered", checkout.guardrails.every((g) => g.powered),
    checkout.guardrails.map((g) => `${g.name} detectable ${g.detectable.toFixed(4)}`).join(", "));
  gate("checkout duration whole weeks", checkout.sizing.recommendedDays % 7 === 0 &&
    checkout.sizing.recommendedDays >= checkout.sizing.durationDays,
    `raw ${checkout.sizing.durationDays} days, recommended ${checkout.sizing.recommendedDays}`);
  gate("checkout verdict ready", checkout.verdict === "ready" && checkout.readinessScore >= 85,
    `score ${checkout.readinessScore}, ${checkout.verdict}`);
  gate("checkout segments readable or directional",
    checkout.segments.every((s) => s.verdict !== "too small"),
    checkout.segments.map((s) => `${s.name} ${s.ratioToPrimaryMde.toFixed(2)}x`).join(", "));

  const latency = buildBrief(latencySpec);
  gate("latency peek risk named", latency.risks.some((r) => r.title.includes("peek")),
    latency.risks.map((r) => r.title).join("; "));

  const pricing = buildBrief(pricingSpec);
  gate("pricing verdict not ready", pricing.verdict === "not ready",
    `score ${pricing.readinessScore}, fixes ${pricing.fixes.length}`);
  gate("pricing duration cap breach named",
    pricing.risks.some((r) => r.title.includes("duration cap")) &&
      (pricing.sizing.powerAtMaxDuration ?? 1) < 0.8,
    `needs ${pricing.sizing.durationDays} days, cap power ${((pricing.sizing.powerAtMaxDuration ?? 0) * 100).toFixed(1)} percent`);
  gate("pricing cluster risk named", pricing.risks.some((r) => r.title.includes("Clustered")),
    pricing.risks.map((r) => r.title).join("; "));
  gate("pricing segment too small", pricing.segments[0]?.verdict === "too small",
    `segment MDE ratio ${pricing.segments[0]?.ratioToPrimaryMde.toFixed(1)}x`);

  const multiArm = buildBrief({ ...checkoutSpec, treatmentArms: 3 });
  gate("multi arm alpha split", near(multiArm.sizing.alphaUsed, 0.05 / 3, 1e-12) &&
    multiArm.sizing.totalSample > checkout.sizing.totalSample,
    `alpha per comparison ${multiArm.sizing.alphaUsed.toFixed(4)}, total ${multiArm.sizing.totalSample}`);

  const clustered = buildBrief({
    ...checkoutSpec,
    randomizationUnit: "account",
    clusterSize: 20,
    intraclusterCorrelation: 0.05,
  });
  gate("cluster sizing inflates", near(clustered.sizing.designEffect, 1.95, 1e-9) &&
    clustered.sizing.controlPerArm > checkout.sizing.controlPerArm * 1.9,
    `control ${checkout.sizing.controlPerArm} to ${clustered.sizing.controlPerArm}`);

  let refusalProblems = 0;
  try {
    validateSpec({
      name: "Broken",
      hypothesis: { change: "x" },
      primaryMetric: { name: "rate", type: "proportion", baseline: 1.4, mde: -0.1, direction: "up" },
      dailyEligibleUsers: 0,
      alpha: 0.9,
      segments: [{ name: "a", share: 0.8 }, { name: "a", share: 0.5 }],
      surprise: true,
    });
  } catch (err) {
    if (err instanceof Refusal) refusalProblems = err.problems.length;
  }
  gate("invalid spec refused with every problem", refusalProblems >= 8,
    `${refusalProblems} problems listed at once`);

  let guardrailDup = false;
  try {
    validateSpec({
      ...checkoutSpec,
      guardrails: [{
        name: "checkout completion rate", type: "proportion", baseline: 0.4,
        tolerance: 0.01, harmDirection: "decrease",
      }],
    });
  } catch (err) {
    guardrailDup = err instanceof Refusal && err.problems.some((p) => p.includes("duplicates the primary"));
  }
  gate("guardrail duplicating primary refused", guardrailDup, "same name as primary metric");

  return gates;
}
