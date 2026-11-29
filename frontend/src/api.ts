/** Talks to POST /api/grade. A build with no backend URL runs in demo mode. */
import type { ApiError, GradeRequest, GradeResult } from "../../backend/shared/api-types";
import { PROMPTS } from "./prompts";

const TIMEOUT_MS = 20_000;

/** An error whose message is safe and useful to show to the learner. */
export class TutorError extends Error {}

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, "").replace(/\/api(\/grade)?$/, "");
}

const simplify = (text: string) => text.toLowerCase().normalize("NFKC").replace(/[\s\p{P}\p{S}]/gu, "");

/** Pronunciation for each example answer, taken from the bundled prompts (demo mode has no tutor). */
const DEMO_ROMANIZATIONS = new Map<string, string>();
for (const prompts of Object.values(PROMPTS)) {
  for (const prompt of prompts) {
    if (prompt.romanization) DEMO_ROMANIZATIONS.set(simplify(prompt.referenceAnswer), prompt.romanization);
  }
}

/** Offline stand-in: it can only tell whether the answer matches the example. */
export function demoGrade(req: GradeRequest): GradeResult {
  const matches = simplify(req.answer) === simplify(req.referenceAnswer ?? "");
  return {
    verdict: matches ? "correct" : "almost",
    modelAnswer: req.referenceAnswer ?? "",
    romanization: DEMO_ROMANIZATIONS.get(simplify(req.referenceAnswer ?? "")) ?? "",
    notes: [],
    errorTags: [],
    detailed: "Full explanations come from the AI tutor, which isn't connected in demo mode.",
    encouragement: matches ? "That matches the example exactly." : "Compare your answer with the example.",
    source: "mock",
    latencyMs: 0,
  };
}

export async function grade(baseUrl: string, body: GradeRequest): Promise<GradeResult> {
  const base = normalizeBaseUrl(baseUrl);
  if (!base) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    return demoGrade(body);
  }

  let res: Response;
  try {
    res = await fetch(`${base}/api/grade`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      throw new TutorError("The tutor took too long to reply. Please try again.");
    }
    throw new TutorError("Couldn't reach the tutor. Check your connection and try again.");
  }

  if (res.status === 429) throw new TutorError("You're going fast! Take a short break, then try again.");
  if (!res.ok) {
    const err = (await res.json().catch(() => null)) as ApiError | null;
    throw new TutorError(`The tutor couldn't grade that (${err?.error ?? `HTTP ${res.status}`}).`);
  }

  const data = (await res.json().catch(() => null)) as GradeResult | null;
  if (!data || !["correct", "almost", "incorrect"].includes(data.verdict) || !Array.isArray(data.notes) || !Array.isArray(data.errorTags)) {
    throw new TutorError("The tutor sent an unexpected reply. Please try again later.");
  }
  return data;
}
