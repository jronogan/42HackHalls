/**
 * Request and response formats for POST /api/grade.
 *
 * Share this file with the extension team: both sides should use these exact
 * field names. (They can copy it, or import the types if you use a monorepo.)
 */
import { z } from "zod";

/** Fixed list of error tags. The extension counts these for the "weak spots" feature. */
export const ERROR_TAGS = [
  "formality", // wrong politeness level / register
  "verb_tense",
  "verb_form", // conjugation
  "particle", // Japanese/Korean particles
  "measure_word", // Chinese classifiers
  "word_order",
  "gender_agreement",
  "number_agreement",
  "article",
  "preposition",
  "vocab_choice",
  "missing_word",
  "spelling", // includes wrong characters / tones in pinyin
  "meaning", // answer says something different from the situation
  "wrong_language",
] as const;
export type ErrorTag = (typeof ERROR_TAGS)[number];

export const LEVELS = ["beginner", "intermediate", "advanced"] as const;
export const VERDICTS = ["correct", "almost", "incorrect"] as const;
export const NOTE_TYPES = ["grammar", "vocab", "tone", "spelling", "meaning"] as const;

export const MAX_ANSWER_CHARS = 300;

export const GradeRequest = z.object({
  /** Random UUID the extension creates once per install (used for rate limiting). */
  installId: z.string().max(100).optional(),
  /** Language code of the language being learned, e.g. "ja", "zh", "es". */
  lang: z.string().min(2).max(10),
  level: z.enum(LEVELS).default("beginner"),
  promptId: z.string().max(100).optional(),
  /** The situation shown to the learner, in English. */
  situation: z.string().min(1).max(500),
  /** A good answer from the prompt bank. A guide for the grader, not the only right answer. */
  referenceAnswer: z.string().max(500).default(""),
  /** Grammar point the prompt targets, e.g. "polite_request" (optional). */
  targetTag: z.string().max(60).optional(),
  /** What the learner typed or said. */
  answer: z.string().max(MAX_ANSWER_CHARS),
  inputMode: z.enum(["text", "voice"]).default("text"),
});
export type GradeRequest = z.infer<typeof GradeRequest>;
/** What the extension sends (fields with defaults are optional). */
export type GradeRequestInput = z.input<typeof GradeRequest>;

export const Note = z.object({
  type: z.enum(NOTE_TYPES),
  issue: z.string(),
  fix: z.string(),
  why: z.string(),
});
export type Note = z.infer<typeof Note>;

export const GradeResponse = z.object({
  verdict: z.enum(VERDICTS),
  /** A natural answer in the target language (may differ from the reference). */
  modelAnswer: z.string(),
  /** Romanization of modelAnswer for non-Latin scripts (romaji, pinyin...), else "". */
  romanization: z.string(),
  /** At most 2 short notes. Empty when the answer is fully correct. */
  notes: z.array(Note).max(2),
  /** Up to 3 tags from ERROR_TAGS. Empty when correct. */
  errorTags: z.array(z.enum(ERROR_TAGS)).max(3),
  /** Longer explanation, shown blurred as the "Pro" preview. */
  detailed: z.string(),
  /** One short, friendly line. */
  encouragement: z.string(),
});
export type GradeResponse = z.infer<typeof GradeResponse>;

/** What the API actually returns: the grade plus where it came from. */
export type GradeResult = GradeResponse & {
  /** "claude" = real grading, "fallback" = Claude unavailable, "mock" = GRADER_MODE=mock. */
  source: "claude" | "fallback" | "mock";
  latencyMs: number;
};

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
