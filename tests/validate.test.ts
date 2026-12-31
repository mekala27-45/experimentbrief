import assert from "node:assert/strict";
import test from "node:test";
import { checkoutSpec } from "../src/sample.ts";
import { Refusal, validateSpec } from "../src/validate.ts";

test("valid spec passes through", () => {
  const spec = validateSpec(JSON.parse(JSON.stringify(checkoutSpec)));
  assert.equal(spec.name, "One page checkout");
});

test("continuous metric without stdDev is refused", () => {
  assert.throws(
    () =>
      validateSpec({
        ...checkoutSpec,
        primaryMetric: { name: "latency", type: "continuous", baseline: 100, mde: 5, direction: "decrease" },
      }),
    (err: unknown) => err instanceof Refusal && err.problems.some((p) => p.includes("stdDev")),
  );
});

test("mde leaving the proportion range is refused", () => {
  assert.throws(
    () =>
      validateSpec({
        ...checkoutSpec,
        primaryMetric: { name: "rate", type: "proportion", baseline: 0.98, mde: 0.05, direction: "increase" },
      }),
    Refusal,
  );
});

test("overlapping segments are allowed, duplicates are refused", () => {
  // Mobile and new shoppers overlap, so shares need not sum to one.
  assert.ok(validateSpec(checkoutSpec));
  assert.throws(
    () => validateSpec({ ...checkoutSpec, segments: [{ name: "a", share: 0.7 }, { name: "a", share: 0.6 }] }),
    (err: unknown) => err instanceof Refusal && err.problems.some((p) => p.includes("duplicated")),
  );
});

test("cluster fields must come as a pair", () => {
  assert.throws(() => validateSpec({ ...checkoutSpec, clusterSize: 10 }), Refusal);
});
