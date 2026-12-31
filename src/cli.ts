import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildBrief } from "./brief.ts";
import { runEval } from "./eval.ts";
import { briefHtml, briefJson, briefMarkdown } from "./report.ts";
import { samples } from "./sample.ts";
import { Refusal, validateSpec } from "./validate.ts";

function flag(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}

function summaryLine(index: number): string {
  const b = buildBrief(samples[index]);
  const s = b.sizing;
  return (
    `${b.name}: readiness ${b.readinessScore} (${b.verdict}), total ${s.totalSample.toLocaleString("en-US")} ` +
    `${b.randomizationUnit}s, ${s.durationDays} days raw, ${s.recommendedDays} recommended, ` +
    `guardrails ${b.guardrails.filter((g) => g.powered).length} of ${b.guardrails.length} powered, ` +
    `risks ${b.risks.length}`
  );
}

function main(argv: string[]): number {
  const [command, ...args] = argv;
  try {
    if (command === "demo") {
      for (let i = 0; i < samples.length; i++) console.log(summaryLine(i));
      console.log("");
      console.log(briefMarkdown(buildBrief(samples[0])));
      return 0;
    }
    if (command === "eval") {
      const gates = runEval();
      for (const g of gates) console.log(`${g.pass ? "PASS" : "FAIL"} ${g.name}: ${g.detail}`);
      const passed = gates.filter((g) => g.pass).length;
      console.log(`eval ${passed} of ${gates.length} gates passed`);
      return passed === gates.length ? 0 : 1;
    }
    if (command === "brief") {
      const input = flag(args, "--input");
      if (!input) {
        console.error("brief needs --input spec.json");
        return 2;
      }
      const spec = validateSpec(JSON.parse(readFileSync(input, "utf8")));
      const brief = buildBrief(spec);
      const format = flag(args, "--format") ?? "md";
      const out = flag(args, "--out");
      if (out) {
        mkdirSync(out, { recursive: true });
        writeFileSync(join(out, "brief.md"), briefMarkdown(brief));
        writeFileSync(join(out, "brief.html"), briefHtml(brief));
        writeFileSync(join(out, "brief.json"), briefJson(brief));
        console.log(`wrote brief.md, brief.html, brief.json to ${out}`);
        console.log(summaryLineFor(brief));
      } else if (format === "json") {
        console.log(briefJson(brief));
      } else if (format === "html") {
        console.log(briefHtml(brief));
      } else if (format === "md") {
        console.log(briefMarkdown(brief));
      } else {
        console.error(`unknown format ${format}, use md, html, or json`);
        return 2;
      }
      return brief.verdict === "not ready" ? 1 : 0;
    }
    console.error("usage: experimentbrief <demo|eval|brief --input spec.json [--format md|html|json] [--out dir]>");
    return 2;
  } catch (err) {
    if (err instanceof Refusal) {
      console.error("refused, fix every problem:");
      for (const p of err.problems) console.error(`- ${p}`);
      return 2;
    }
    if (err instanceof SyntaxError) {
      console.error(`refused, input is not valid JSON: ${err.message}`);
      return 2;
    }
    throw err;
  }
}

function summaryLineFor(b: ReturnType<typeof buildBrief>): string {
  return `${b.name}: readiness ${b.readinessScore} (${b.verdict}), total ${b.sizing.totalSample.toLocaleString("en-US")}, ${b.sizing.recommendedDays} days recommended`;
}

process.exitCode = main(process.argv.slice(2));
