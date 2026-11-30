import Anthropic from "@anthropic-ai/sdk";
import { GradeResponse, GRADE_JSON_SCHEMA, normalizeGrade } from "./schema";
import type { GradeRequest, GradeResult } from "./schema";
import { SYSTEM_PROMPT, buildUserMessage } from "./prompt";
import { emptyAnswerGrade, fallbackGrade, mockGrade } from "./fallback";
import { env, isMockMode } from "./env";

/** Check docs.claude.com for current model names; override with CLAUDE_MODEL. */
const MODEL = env("CLAUDE_MODEL") || "claude-haiku-5-5";

let client: Anthropic | null = null;
function getClient(): Anthropic {
  // Reads ANTHROPIC_API_KEY from the environment.
  if (!client) client = new Anthropic({ timeout: 9_000, maxRetries: 0 });
  return client;
}

class BadModelOutput extends Error {}

/** One call to Claude. Throws BadModelOutput if the reply can't be used. */
export async function gradeWithClaude(req: GradeRequest): Promise<GradeResponse> {
  // Low effort keeps replies fast enough for a live demo. Override with CLAUDE_EFFORT.
  const effort = (env("CLAUDE_EFFORT") || "low") as "low" | "medium" | "high";

  const msg = await getClient().messages.create({
    model: MODEL,
    // Haiku 5.5 thinks by default and thinking counts toward max_tokens, so leave
    // room beyond the ~500-token JSON reply or it gets cut off (-> retry -> fallback).
    max_tokens: 4000,
    system: SYSTEM_PROMPT,
    messages: [{ role: "user", content: buildUserMessage(req) }],
    output_config: {
      // Structured output: Claude's reply is guaranteed to be JSON matching this schema.
      format: { type: "json_schema", schema: GRADE_JSON_SCHEMA as unknown as Record<string, unknown> },
      effort,
    },
  });

  if (msg.stop_reason === "max_tokens" || msg.stop_reason === "refusal") {
    throw new BadModelOutput(`stop_reason=${msg.stop_reason}`);
  }

  const text = msg.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BadModelOutput(`not JSON: ${text.slice(0, 200)}`);
  }

  const parsed = GradeResponse.safeParse(normalizeGrade(raw));
  if (!parsed.success) {
    throw new BadModelOutput(`schema mismatch: ${parsed.error.message.slice(0, 300)}`);
  }
  return parsed.data;
}

/**
 * Main entry point used by /api/grade and the test runner.
 * Never throws: on failure it returns a fallback grade with source "fallback".
 */
export async function grade(req: GradeRequest): Promise<GradeResult> {
  const start = Date.now();
  const done = (r: GradeResponse, source: GradeResult["source"]): GradeResult => ({
    ...r,
    source,
    latencyMs: Date.now() - start,
  });

  if (isMockMode()) return done(mockGrade(req), "mock");
  if (req.answer.trim() === "") return done(emptyAnswerGrade(req), "claude");

  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("[grade] ANTHROPIC_API_KEY is not set; returning fallback");
    return done(fallbackGrade(req), "fallback");
  }

  for (let attempt = 1; attempt <= 2; attempt++) {
    // Stay inside the extension's 20 s timeout: no retry once more than 9 s has passed.
    if (attempt > 1 && Date.now() - start > 9_000) break;
    try {
      const result = await gradeWithClaude(req);
      console.log(`[grade] ok lang=${req.lang} verdict=${result.verdict} attempt=${attempt} ms=${Date.now() - start}`);
      return done(result, "claude");
    } catch (err) {
      if (err instanceof BadModelOutput) {
        console.warn(`[grade] attempt ${attempt} unusable output: ${err.message}`);
        continue; // one retry for bad output
      }
      // API errors (auth, bad request, timeouts after the SDK's own retry): don't retry again.
      const detail = err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : String(err);
      console.error(`[grade] API error: ${detail}`);
      break;
    }
  }
  return done(fallbackGrade(req), "fallback");
}
