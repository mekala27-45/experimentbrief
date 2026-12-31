import type { ExperimentSpec } from "./types.ts";

export const checkoutSpec: ExperimentSpec = {
  name: "One page checkout",
  owner: "growth",
  hypothesis: {
    change: "collapsing checkout into one page with inline validation",
    audience: "signed in shoppers who start checkout",
    mechanism: "fewer page transitions remove the drop off between shipping and payment",
  },
  primaryMetric: {
    name: "checkout completion rate",
    type: "proportion",
    baseline: 0.42,
    mde: 0.015,
    direction: "increase",
  },
  guardrails: [
    {
      name: "payment error rate",
      type: "proportion",
      baseline: 0.021,
      tolerance: 0.005,
      harmDirection: "increase",
    },
    {
      name: "average order value",
      type: "continuous",
      baseline: 86,
      tolerance: 2.5,
      stdDev: 54,
      harmDirection: "decrease",
      unit: "dollars",
    },
  ],
  secondaryMetrics: ["time to complete checkout", "support contacts per order"],
  dailyEligibleUsers: 18000,
  rampFraction: 0.5,
  maxDurationDays: 28,
  randomizationUnit: "user",
  segments: [
    { name: "mobile", share: 0.62 },
    { name: "desktop", share: 0.38 },
    { name: "new shoppers", share: 0.18 },
  ],
};

export const latencySpec: ExperimentSpec = {
  name: "Search ranking latency budget",
  owner: "search",
  hypothesis: {
    change: "capping ranking features to the latency budget",
    audience: "searchers on the results page",
    mechanism: "faster results reduce abandonment before the first click",
  },
  primaryMetric: {
    name: "search result click rate",
    type: "proportion",
    baseline: 0.31,
    mde: 0.008,
    direction: "increase",
  },
  guardrails: [
    {
      name: "p95 result latency",
      type: "continuous",
      baseline: 640,
      tolerance: 40,
      stdDev: 310,
      harmDirection: "increase",
      unit: "milliseconds",
    },
  ],
  secondaryMetrics: ["zero result rate", "reformulation rate"],
  dailyEligibleUsers: 95000,
  rampFraction: 0.2,
  randomizationUnit: "user",
  plannedPeeks: 2,
  segments: [{ name: "mobile", share: 0.55 }],
};

export const pricingSpec: ExperimentSpec = {
  name: "Annual plan pricing page",
  hypothesis: {
    change: "leading with the annual plan and monthly equivalent price",
    audience: "trial accounts viewing pricing",
  },
  primaryMetric: {
    name: "paid conversion rate",
    type: "proportion",
    baseline: 0.045,
    mde: 0.006,
    direction: "increase",
  },
  dailyEligibleUsers: 900,
  maxDurationDays: 21,
  randomizationUnit: "account",
  segments: [{ name: "teams over 50 seats", share: 0.07 }],
};

export const samples: ExperimentSpec[] = [checkoutSpec, latencySpec, pricingSpec];
