import type { ExperimentSpec } from "./types.ts";

export class Refusal extends Error {
  problems: string[];
  constructor(problems: string[]) {
    super(problems.join("; "));
    this.problems = problems;
  }
}

const TOP_KEYS = new Set([
  "name", "owner", "hypothesis", "primaryMetric", "guardrails",
  "secondaryMetrics", "alpha", "power", "treatmentArms", "allocationRatio",
  "dailyEligibleUsers", "rampFraction", "maxDurationDays",
  "randomizationUnit", "clusterSize", "intraclusterCorrelation",
  "segments", "plannedPeeks",
]);
const UNITS = new Set(["user", "account", "session", "device", "geo"]);

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}
function isText(v: unknown): v is string {
  return typeof v === "string" && v.trim().length > 0;
}

function checkMetric(
  raw: unknown,
  label: string,
  effectKey: "mde" | "tolerance",
  problems: string[],
): void {
  if (!isObject(raw)) {
    problems.push(`${label} must be an object`);
    return;
  }
  if (!isText(raw.name)) problems.push(`${label}.name is required`);
  if (raw.type !== "proportion" && raw.type !== "continuous") {
    problems.push(`${label}.type must be proportion or continuous`);
    return;
  }
  if (!isNum(raw.baseline)) {
    problems.push(`${label}.baseline must be a number`);
  } else if (raw.type === "proportion" && (raw.baseline <= 0 || raw.baseline >= 1)) {
    problems.push(`${label}.baseline for a proportion must be inside (0, 1), got ${raw.baseline}`);
  }
  if (!isNum(raw[effectKey]) || (raw[effectKey] as number) <= 0) {
    problems.push(`${label}.${effectKey} must be a positive number`);
  }
  if (raw.type === "continuous") {
    if (!isNum(raw.stdDev) || raw.stdDev <= 0) {
      problems.push(`${label}.stdDev must be a positive number for a continuous metric`);
    }
  }
  const dirKey = effectKey === "mde" ? "direction" : "harmDirection";
  if (raw[dirKey] !== "increase" && raw[dirKey] !== "decrease") {
    problems.push(`${label}.${dirKey} must be increase or decrease`);
  }
  if (
    raw.type === "proportion" && isNum(raw.baseline) && isNum(raw[effectKey]) &&
    (raw[dirKey] === "increase" || raw[dirKey] === "decrease")
  ) {
    const target = raw.baseline + (raw[dirKey] === "increase" ? 1 : -1) * (raw[effectKey] as number);
    if (target <= 0 || target >= 1) {
      problems.push(
        `${label} baseline ${raw.baseline} plus ${effectKey} ${raw[effectKey]} leaves the valid proportion range`,
      );
    }
  }
}

/** Validate a raw spec. Returns the typed spec or throws Refusal listing
 *  every problem found, never just the first. */
export function validateSpec(raw: unknown): ExperimentSpec {
  const problems: string[] = [];
  if (!isObject(raw)) throw new Refusal(["experiment spec must be a JSON object"]);
  for (const key of Object.keys(raw)) {
    if (!TOP_KEYS.has(key)) problems.push(`unknown field ${key}`);
  }
  if (!isText(raw.name)) problems.push("name is required");
  if (raw.owner !== undefined && !isText(raw.owner)) problems.push("owner must be text when present");

  if (!isObject(raw.hypothesis)) {
    problems.push("hypothesis must be an object with change and audience");
  } else {
    if (!isText(raw.hypothesis.change)) problems.push("hypothesis.change is required");
    if (!isText(raw.hypothesis.audience)) problems.push("hypothesis.audience is required");
    if (raw.hypothesis.mechanism !== undefined && !isText(raw.hypothesis.mechanism)) {
      problems.push("hypothesis.mechanism must be text when present");
    }
  }

  checkMetric(raw.primaryMetric, "primaryMetric", "mde", problems);

  const primaryName = isObject(raw.primaryMetric) && isText(raw.primaryMetric.name)
    ? raw.primaryMetric.name.trim().toLowerCase()
    : null;
  if (raw.guardrails !== undefined) {
    if (!Array.isArray(raw.guardrails)) {
      problems.push("guardrails must be a list");
    } else {
      const seen = new Set<string>();
      raw.guardrails.forEach((g, i) => {
        checkMetric(g, `guardrails[${i}]`, "tolerance", problems);
        if (isObject(g) && isText(g.name)) {
          const key = g.name.trim().toLowerCase();
          if (seen.has(key)) problems.push(`guardrail name ${g.name} is duplicated`);
          seen.add(key);
          if (primaryName && key === primaryName) {
            problems.push(`guardrail ${g.name} duplicates the primary metric`);
          }
        }
      });
    }
  }
  if (raw.secondaryMetrics !== undefined) {
    if (!Array.isArray(raw.secondaryMetrics) || raw.secondaryMetrics.some((s) => !isText(s))) {
      problems.push("secondaryMetrics must be a list of names");
    }
  }
  if (raw.alpha !== undefined && (!isNum(raw.alpha) || raw.alpha <= 0 || raw.alpha >= 0.5)) {
    problems.push("alpha must be inside (0, 0.5)");
  }
  if (raw.power !== undefined && (!isNum(raw.power) || raw.power <= 0.5 || raw.power >= 1)) {
    problems.push("power must be inside (0.5, 1)");
  }
  if (
    raw.treatmentArms !== undefined &&
    (!Number.isInteger(raw.treatmentArms) || (raw.treatmentArms as number) < 1 || (raw.treatmentArms as number) > 5)
  ) {
    problems.push("treatmentArms must be a whole number from 1 to 5");
  }
  if (raw.allocationRatio !== undefined && (!isNum(raw.allocationRatio) || raw.allocationRatio <= 0 || raw.allocationRatio > 10)) {
    problems.push("allocationRatio must be inside (0, 10]");
  }
  if (!isNum(raw.dailyEligibleUsers) || raw.dailyEligibleUsers <= 0) {
    problems.push("dailyEligibleUsers must be a positive number");
  }
  if (raw.rampFraction !== undefined && (!isNum(raw.rampFraction) || raw.rampFraction <= 0 || raw.rampFraction > 1)) {
    problems.push("rampFraction must be inside (0, 1]");
  }
  if (raw.maxDurationDays !== undefined && (!isNum(raw.maxDurationDays) || raw.maxDurationDays < 1)) {
    problems.push("maxDurationDays must be at least 1");
  }
  if (raw.randomizationUnit !== undefined && !UNITS.has(raw.randomizationUnit as string)) {
    problems.push("randomizationUnit must be user, account, session, device, or geo");
  }
  if (raw.clusterSize !== undefined && (!isNum(raw.clusterSize) || raw.clusterSize < 1)) {
    problems.push("clusterSize must be at least 1");
  }
  if (
    raw.intraclusterCorrelation !== undefined &&
    (!isNum(raw.intraclusterCorrelation) || raw.intraclusterCorrelation < 0 || raw.intraclusterCorrelation > 1)
  ) {
    problems.push("intraclusterCorrelation must be inside [0, 1]");
  }
  if ((raw.clusterSize === undefined) !== (raw.intraclusterCorrelation === undefined)) {
    problems.push("clusterSize and intraclusterCorrelation must be set together");
  }
  if (raw.segments !== undefined) {
    if (!Array.isArray(raw.segments)) {
      problems.push("segments must be a list");
    } else {
      // Segments may overlap, for example mobile and new shoppers, so
      // shares are not required to sum to one.
      const seen = new Set<string>();
      raw.segments.forEach((s, i) => {
        if (!isObject(s) || !isText(s.name)) {
          problems.push(`segments[${i}].name is required`);
          return;
        }
        const key = s.name.trim().toLowerCase();
        if (seen.has(key)) problems.push(`segment name ${s.name} is duplicated`);
        seen.add(key);
        if (!isNum(s.share) || s.share <= 0 || s.share > 1) {
          problems.push(`segments[${i}].share must be inside (0, 1]`);
        }
      });
    }
  }
  if (raw.plannedPeeks !== undefined && (!Number.isInteger(raw.plannedPeeks) || (raw.plannedPeeks as number) < 0)) {
    problems.push("plannedPeeks must be a whole number of 0 or more");
  }
  if (problems.length > 0) throw new Refusal(problems);
  return raw as unknown as ExperimentSpec;
}
