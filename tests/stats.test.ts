import assert from "node:assert/strict";
import test from "node:test";
import {
  continuousPower,
  continuousSampleSize,
  detectableDelta,
  normalCdf,
  normalQuantile,
  proportionPower,
  proportionSampleSize,
} from "../src/stats.ts";

test("normal quantile and cdf round trip", () => {
  for (const p of [0.01, 0.1, 0.5, 0.8, 0.975, 0.999]) {
    assert.ok(Math.abs(normalCdf(normalQuantile(p)) - p) < 1e-6, `p=${p}`);
  }
});

test("smaller MDE needs larger sample", () => {
  const big = proportionSampleSize(0.2, 0.02, 0.05, 0.8).control;
  const small = proportionSampleSize(0.2, 0.01, 0.05, 0.8).control;
  assert.ok(small > big * 3.5 && small < big * 4.5);
});

test("higher power needs larger sample", () => {
  const p80 = continuousSampleSize(1, 4, 0.05, 0.8).control;
  const p90 = continuousSampleSize(1, 4, 0.05, 0.9).control;
  assert.ok(p90 > p80);
  assert.ok(Math.abs(continuousPower(1, 4, 0.05, p90, p90) - 0.9) < 0.01);
});

test("detectable delta shrinks as sample grows", () => {
  const small = detectableDelta("continuous", 0, 10, 0.05, 0.8, 100, 100, 1);
  const large = detectableDelta("continuous", 0, 10, 0.05, 0.8, 10000, 10000, 1);
  assert.ok(large < small / 8);
});

test("decrease direction sizes like increase at mirrored baseline", () => {
  const up = proportionSampleSize(0.1, 0.01, 0.05, 0.8).control;
  const down = proportionSampleSize(0.11, -0.01, 0.05, 0.8).control;
  assert.equal(up, down);
  assert.ok(proportionPower(0.11, -0.01, 0.05, down, down) > 0.79);
});
