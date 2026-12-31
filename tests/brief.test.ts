import assert from "node:assert/strict";
import test from "node:test";
import { buildBrief } from "../src/brief.ts";
import { checkoutSpec, pricingSpec } from "../src/sample.ts";

test("hypothesis statement carries audience, change, target, mechanism", () => {
  const b = buildBrief(checkoutSpec);
  assert.match(b.hypothesisStatement, /signed in shoppers/);
  assert.match(b.hypothesisStatement, /0\.435/);
  assert.match(b.hypothesisStatement, /because/);
});

test("duration rounds up to whole weeks with a one week floor", () => {
  const b = buildBrief(checkoutSpec);
  assert.equal(b.sizing.durationDays, 4);
  assert.equal(b.sizing.recommendedDays, 7);
  assert.ok(b.sizing.achievedPower > b.power);
});

test("decision rules mention guardrails and single read", () => {
  const b = buildBrief(checkoutSpec);
  const text = b.decisionRules.join(" ");
  assert.match(text, /payment error rate/);
  assert.match(text, /Early stopping/);
  assert.match(text, /sample ratio/i);
});

test("weak brief scores low with named fixes", () => {
  const b = buildBrief(pricingSpec);
  assert.equal(b.verdict, "not ready");
  assert.ok(b.fixes.length >= 5);
  assert.ok(b.risks.some((r) => r.level === "high"));
});

test("ramp fraction stretches duration", () => {
  const full = buildBrief({ ...checkoutSpec, rampFraction: 1 });
  const half = buildBrief(checkoutSpec);
  assert.ok(half.sizing.durationDays >= full.sizing.durationDays * 2 - 1);
});
