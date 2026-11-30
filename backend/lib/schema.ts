/**
 * Backend-only helpers. The request and response schemas live in
 * shared/schema.ts so the extension can use the same types.
 */
import { ERROR_TAGS, NOTE_TYPES, VERDICTS } from "../shared/schema";

export * from "../shared/schema";

/**
 * JSON Schema handed to Claude's structured output. Kept deliberately simple
 * (no length limits); limits are enforced by `normalizeGrade` + zod afterwards.
 */
export const GRADE_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["verdict", "modelAnswer", "romanization", "notes", "errorTags", "detailed", "encouragement"],
  properties: {
    verdict: { type: "string", enum: [...VERDICTS] },
    modelAnswer: { type: "string" },
    romanization: { type: "string" },
    notes: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["type", "issue", "fix", "why"],
        properties: {
          type: { type: "string", enum: [...NOTE_TYPES] },
          issue: { type: "string" },
          fix: { type: "string" },
          why: { type: "string" },
        },
      },
    },
    errorTags: { type: "array", items: { type: "string", enum: [...ERROR_TAGS] } },
    detailed: { type: "string" },
    encouragement: { type: "string" },
  },
} as const;

/**
 * Tidy a raw model response before validation: trims notes/tags to their
 * limits and drops unknown tags instead of failing the whole response.
 */
export function normalizeGrade(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const r = { ...(raw as Record<string, unknown>) };
  if (Array.isArray(r.notes)) r.notes = r.notes.slice(0, 2);
  if (Array.isArray(r.errorTags)) {
    const known = new Set<string>(ERROR_TAGS);
    r.errorTags = [...new Set(r.errorTags.filter((t): t is string => typeof t === "string" && known.has(t)))].slice(0, 3);
  }
  if (typeof r.romanization !== "string") r.romanization = "";
  if (r.verdict === "correct") {
    // A correct answer shouldn't carry error tags (notes may still hold an optional tip).
    r.errorTags = [];
  }
  return r;
}
