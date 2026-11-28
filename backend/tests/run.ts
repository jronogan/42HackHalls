/**
 * Runs every case in tests/cases.json and prints the pass rate.
 *
 *   npm run test:grading                  # calls the grader directly (needs ANTHROPIC_API_KEY in .env)
 *   BASE_URL=https://x.vercel.app npm run test:grading   # tests a deployed endpoint instead
 *   npm run test:grading -- ja            # only cases whose id starts with "ja"
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { GradeRequest } from "../lib/schema";
import type { GradeResult } from "../lib/schema";
import { grade } from "../lib/grader";

type Case = {
  id: string;
  lang: string;
  level?: string;
  situation: string;
  referenceAnswer?: string;
  answer: string;
  inputMode?: "text" | "voice";
  expected: string[];
  why?: string;
};

async function runOne(c: Case): Promise<GradeResult> {
  const req = GradeRequest.parse({ ...c, installId: "test-runner" });
  const base = process.env.BASE_URL;
  if (!base) return grade(req);

  const res = await fetch(`${base.replace(/\/$/, "")}/api/grade`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(req),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  return (await res.json()) as GradeResult;
}

async function main() {
  const filter = process.argv[2];
  const all: Case[] = JSON.parse(readFileSync(join(__dirname, "cases.json"), "utf8"));
  const cases = filter ? all.filter((c) => c.id.startsWith(filter)) : all;

  console.log(`Running ${cases.length} cases${process.env.BASE_URL ? ` against ${process.env.BASE_URL}` : " locally"}...\n`);

  let passed = 0;
  let fallbacks = 0;
  const latencies: number[] = [];
  const failures: string[] = [];

  for (const c of cases) {
    try {
      const r = await runOne(c);
      if (r.source === "fallback") fallbacks++;
      if (r.source === "claude" && c.answer.trim() !== "") latencies.push(r.latencyMs);
      const ok = c.expected.includes(r.verdict);
      if (ok) passed++;
      const mark = ok ? "PASS" : "FAIL";
      console.log(`${mark}  ${c.id.padEnd(28)} got=${r.verdict.padEnd(9)} expected=${c.expected.join("|").padEnd(16)} ${r.latencyMs}ms ${r.source}`);
      if (!ok) {
        failures.push(
          `- ${c.id} (${c.why ?? ""})\n    answer: ${c.answer}\n    got: ${r.verdict}, notes: ${JSON.stringify(r.notes)}`,
        );
      }
    } catch (err) {
      console.log(`ERROR ${c.id}: ${String(err)}`);
      failures.push(`- ${c.id}: ERROR ${String(err)}`);
    }
  }

  const pct = cases.length ? Math.round((passed / cases.length) * 100) : 0;
  const sorted = [...latencies].sort((a, b) => a - b);
  const median = sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
  const max = sorted.length ? sorted[sorted.length - 1] : 0;

  console.log(`\nPassed ${passed}/${cases.length} (${pct}%)`);
  console.log(`Latency (Claude calls): median ${median}ms, max ${max}ms`);
  if (fallbacks) console.log(`WARNING: ${fallbacks} case(s) used the fallback grader; check your API key, model name and logs.`);
  if (failures.length) console.log(`\nFailures:\n${failures.join("\n")}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
