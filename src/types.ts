export type MetricType = "proportion" | "continuous";
export type Direction = "increase" | "decrease";
export type RandomizationUnit = "user" | "account" | "session" | "device" | "geo";

export interface MetricSpec {
  name: string;
  type: MetricType;
  baseline: number;
  /** Absolute minimum detectable effect, in metric units. */
  mde: number;
  stdDev?: number;
  direction: Direction;
  unit?: string;
}

export interface GuardrailSpec {
  name: string;
  type: MetricType;
  baseline: number;
  /** Largest worsening that is still acceptable, absolute, metric units. */
  tolerance: number;
  stdDev?: number;
  /** Direction that counts as harm for this guardrail. */
  harmDirection: Direction;
  unit?: string;
}

export interface SegmentSpec {
  name: string;
  /** Share of eligible traffic, 0 to 1. */
  share: number;
}

export interface ExperimentSpec {
  name: string;
  owner?: string;
  hypothesis: {
    change: string;
    audience: string;
    mechanism?: string;
  };
  primaryMetric: MetricSpec;
  guardrails?: GuardrailSpec[];
  secondaryMetrics?: string[];
  alpha?: number;
  power?: number;
  /** Treatment arms besides control. Default 1. */
  treatmentArms?: number;
  /** Share of traffic assigned to each treatment arm relative to control size.
   *  Expressed as treatment to control ratio. Default 1 (equal). */
  allocationRatio?: number;
  dailyEligibleUsers: number;
  /** Fraction of eligible traffic enrolled. Default 1. */
  rampFraction?: number;
  maxDurationDays?: number;
  randomizationUnit?: RandomizationUnit;
  /** Average cluster size when randomizing by account or geo. */
  clusterSize?: number;
  /** Intracluster correlation, 0 to 1. */
  intraclusterCorrelation?: number;
  segments?: SegmentSpec[];
  /** Planned interim looks before the final read. Default 0. */
  plannedPeeks?: number;
}

export interface Sizing {
  alphaUsed: number;
  controlPerArm: number;
  treatmentPerArm: number;
  totalSample: number;
  designEffect: number;
  dailyEnrolled: number;
  durationDays: number;
  /** Duration rounded up to whole weeks, minimum one week. */
  recommendedDays: number;
  weeks: number;
  /** Power actually achieved at the recommended duration. */
  achievedPower: number;
  /** MDE detectable inside maxDurationDays, when a cap is set. */
  mdeAtMaxDuration?: number;
  powerAtMaxDuration?: number;
}

export interface GuardrailCheck {
  name: string;
  tolerance: number;
  detectable: number;
  powered: boolean;
  note: string;
}

export interface SegmentCheck {
  name: string;
  share: number;
  expectedPerArm: number;
  segmentMde: number;
  ratioToPrimaryMde: number;
  verdict: "readable" | "directional" | "too small";
}

export interface Risk {
  level: "high" | "medium" | "low";
  title: string;
  detail: string;
  mitigation: string;
}

export interface Brief {
  name: string;
  owner: string;
  hypothesisStatement: string;
  primaryMetric: MetricSpec;
  targetValue: number;
  relativeMde: number;
  alpha: number;
  power: number;
  treatmentArms: number;
  allocationRatio: number;
  randomizationUnit: RandomizationUnit;
  sizing: Sizing;
  guardrails: GuardrailCheck[];
  secondaryMetrics: string[];
  segments: SegmentCheck[];
  segmentAlpha: number;
  risks: Risk[];
  decisionRules: string[];
  readinessScore: number;
  verdict: "ready" | "ready with fixes" | "not ready";
  fixes: string[];
}
