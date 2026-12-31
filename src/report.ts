import type { Brief } from "./types.ts";

function esc(s: string): string {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
function num(n: number): string {
  return n.toLocaleString("en-US");
}
function pct(n: number, digits = 1): string {
  return `${(n * 100).toFixed(digits)} percent`;
}

export function briefMarkdown(b: Brief): string {
  const s = b.sizing;
  const lines: string[] = [
    `# Experiment brief: ${b.name}`,
    "",
    `Owner: ${b.owner}. Readiness ${b.readinessScore} of 100, ${b.verdict}.`,
    "",
    "## Hypothesis",
    "",
    b.hypothesisStatement,
    "",
    "## Primary metric",
    "",
    `- ${b.primaryMetric.name}: baseline ${b.primaryMetric.baseline}, target ${b.targetValue}, ` +
      `MDE ${b.primaryMetric.mde} (${pct(b.relativeMde)} relative), direction ${b.primaryMetric.direction}.`,
    `- Alpha ${b.alpha} (per comparison ${s.alphaUsed}), power ${b.power}, ` +
      `${b.treatmentArms} treatment arm${b.treatmentArms === 1 ? "" : "s"}, allocation ratio ${b.allocationRatio}.`,
    "",
    "## Sizing and duration",
    "",
    `- Control ${num(s.controlPerArm)}, each treatment ${num(s.treatmentPerArm)}, total ${num(s.totalSample)} ${b.randomizationUnit}s.`,
    `- Design effect ${s.designEffect.toFixed(3)}. Enrolling ${num(Math.round(s.dailyEnrolled))} per day.`,
    `- Raw duration ${s.durationDays} days. Recommended ${s.recommendedDays} days (${s.weeks} whole week${s.weeks === 1 ? "" : "s"}), achieved power ${pct(s.achievedPower)}.`,
  ];
  if (s.powerAtMaxDuration !== undefined) {
    lines.push(
      `- Inside the duration cap, power is ${pct(s.powerAtMaxDuration)} and the detectable effect is ${s.mdeAtMaxDuration?.toFixed(4)}.`,
    );
  }
  lines.push("", "## Guardrails", "");
  if (b.guardrails.length === 0) lines.push("- None set. This blocks a ready verdict.");
  for (const g of b.guardrails) {
    lines.push(
      `- ${g.name}: tolerance ${g.tolerance}, detectable ${g.detectable.toFixed(4)}, ${g.powered ? "powered" : "underpowered"}. ${g.note}`,
    );
  }
  if (b.secondaryMetrics.length > 0) {
    lines.push("", "## Secondary metrics", "", ...b.secondaryMetrics.map((m) => `- ${m}`));
  }
  if (b.segments.length > 0) {
    lines.push("", `## Segments (alpha ${b.segmentAlpha.toFixed(4)} after correction)`, "");
    for (const seg of b.segments) {
      lines.push(
        `- ${seg.name}: ${pct(seg.share, 0)} of traffic, about ${num(seg.expectedPerArm)} per arm, ` +
          `segment MDE ${seg.segmentMde.toFixed(4)} (${seg.ratioToPrimaryMde.toFixed(1)}x primary), ${seg.verdict}.`,
      );
    }
  }
  lines.push("", "## Risks", "");
  for (const r of b.risks) {
    lines.push(`- [${r.level}] ${r.title}. ${r.detail} Mitigation: ${r.mitigation}`);
  }
  lines.push("", "## Decision rules", "", ...b.decisionRules.map((d, i) => `${i + 1}. ${d}`));
  if (b.fixes.length > 0) {
    lines.push("", "## Fixes before launch", "", ...b.fixes.map((f) => `- ${f}`));
  }
  lines.push("");
  return lines.join("\n");
}

export function briefHtml(b: Brief): string {
  const md = briefMarkdown(b);
  const body = md
    .split("\n")
    .map((line) => {
      if (line.startsWith("# ")) return `<h1>${esc(line.slice(2))}</h1>`;
      if (line.startsWith("## ")) return `<h2>${esc(line.slice(3))}</h2>`;
      if (line.startsWith("- ")) return `<p class="item">${esc(line.slice(2))}</p>`;
      if (/^\d+\. /.test(line)) return `<p class="item">${esc(line)}</p>`;
      if (line.trim() === "") return "";
      return `<p>${esc(line)}</p>`;
    })
    .join("\n");
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Experiment brief: ${esc(b.name)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;line-height:1.55;color:#17202b}h1{font-size:1.6rem}h2{font-size:1.15rem;margin-top:1.6rem}.item{margin:.35rem 0 .35rem 1rem}</style>
</head>
<body>
${body}
</body>
</html>
`;
}

export function briefJson(b: Brief): string {
  return JSON.stringify(b, null, 2) + "\n";
}
