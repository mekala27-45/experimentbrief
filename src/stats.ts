// Normal distribution helpers and two sample sizing formulas.
// Everything here is closed form and deterministic. No dependencies.

/** Standard normal CDF through the error function approximation of
 *  Abramowitz and Stegun 7.1.26, accurate to about 1e-7. */
export function normalCdf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t +
      0.254829592) *
      t *
      Math.exp(-ax * ax);
  return 0.5 * (1 + sign * y);
}

/** Inverse standard normal CDF, Acklam rational approximation refined
 *  with one Halley step. Accurate to about 1e-9 in the central range. */
export function normalQuantile(p: number): number {
  if (p <= 0 || p >= 1) throw new Error("quantile probability must be inside (0, 1)");
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.383577518672690e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const plow = 0.02425;
  const phigh = 1 - plow;
  let x: number;
  if (p < plow) {
    const q = Math.sqrt(-2 * Math.log(p));
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  } else if (p <= phigh) {
    const q = p - 0.5;
    const r = q * q;
    x = (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q /
      (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
  } else {
    const q = Math.sqrt(-2 * Math.log(1 - p));
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
      ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  }
  // One Halley refinement step.
  const e = normalCdf(x) - p;
  const u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2);
  return x - u / (1 + (x * u) / 2);
}

export function zForAlpha(alpha: number): number {
  return normalQuantile(1 - alpha / 2);
}

export function zForPower(power: number): number {
  return normalQuantile(power);
}

export interface ProportionSizing {
  control: number;
  treatment: number;
}

/** Per arm sample size for a two proportion test, two sided alpha.
 *  ratio is treatment size divided by control size. */
export function proportionSampleSize(
  baseline: number,
  delta: number,
  alpha: number,
  power: number,
  ratio = 1,
): ProportionSizing {
  const p1 = baseline;
  const p2 = baseline + delta;
  const pbar = (p1 + ratio * p2) / (1 + ratio);
  const za = zForAlpha(alpha);
  const zb = zForPower(power);
  const termA = za * Math.sqrt(pbar * (1 - pbar) * (1 + 1 / ratio));
  const termB = zb * Math.sqrt(p1 * (1 - p1) + (p2 * (1 - p2)) / ratio);
  const control = Math.ceil(((termA + termB) ** 2) / (delta * delta));
  return { control, treatment: Math.ceil(control * ratio) };
}

/** Per arm sample size for a two mean test with known common stdDev. */
export function continuousSampleSize(
  delta: number,
  stdDev: number,
  alpha: number,
  power: number,
  ratio = 1,
): ProportionSizing {
  const za = zForAlpha(alpha);
  const zb = zForPower(power);
  const control = Math.ceil(
    (((za + zb) ** 2) * stdDev * stdDev * (1 + 1 / ratio)) / (delta * delta),
  );
  return { control, treatment: Math.ceil(control * ratio) };
}

/** Achieved power for a proportion test at fixed per arm sizes. */
export function proportionPower(
  baseline: number,
  delta: number,
  alpha: number,
  control: number,
  treatment: number,
): number {
  const p1 = baseline;
  const p2 = baseline + delta;
  const ratio = treatment / control;
  const pbar = (p1 + ratio * p2) / (1 + ratio);
  const za = zForAlpha(alpha);
  const seNull = Math.sqrt(pbar * (1 - pbar) * (1 / control + 1 / treatment));
  const seAlt = Math.sqrt((p1 * (1 - p1)) / control + (p2 * (1 - p2)) / treatment);
  return normalCdf((Math.abs(delta) - za * seNull) / seAlt);
}

/** Achieved power for a continuous test at fixed per arm sizes. */
export function continuousPower(
  delta: number,
  stdDev: number,
  alpha: number,
  control: number,
  treatment: number,
): number {
  const za = zForAlpha(alpha);
  const se = stdDev * Math.sqrt(1 / control + 1 / treatment);
  return normalCdf(Math.abs(delta) / se - za);
}

/** Smallest absolute delta detectable at target power and fixed sizes,
 *  solved by bisection on the power function. sign gives direction. */
export function detectableDelta(
  kind: "proportion" | "continuous",
  baseline: number,
  stdDev: number,
  alpha: number,
  power: number,
  control: number,
  treatment: number,
  sign: 1 | -1,
): number {
  const powerAt = (delta: number) =>
    kind === "proportion"
      ? proportionPower(baseline, sign * delta, alpha, control, treatment)
      : continuousPower(delta, stdDev, alpha, control, treatment);
  let lo = 0;
  let hi = kind === "proportion" ? Math.min(sign > 0 ? 1 - baseline : baseline, 0.999) : stdDev * 4;
  if (powerAt(hi) < power) return hi;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (powerAt(mid) < power) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Cluster design effect: variance inflation from correlated units. */
export function designEffect(clusterSize: number, icc: number): number {
  return 1 + (clusterSize - 1) * icc;
}

/** Family wise false positive rate after k unplanned peeks at level alpha,
 *  using the standard repeated significance approximation bound. The value
 *  returned is the simple independent look bound 1 - (1 - alpha)^k, which
 *  overstates correlated looks but is the honest planning number. */
export function peekInflation(alpha: number, peeks: number): number {
  return 1 - Math.pow(1 - alpha, peeks + 1);
}
