/**
 * Request and response formats for POST /api/grade, defined once with zod.
 *
 * The backend validates with these schemas and the extension imports the
 * inferred types (`import type`), so the two sides cannot drift apart.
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
export type Level = (typeof LEVELS)[number];
export type Verdict = (typeof VERDICTS)[number];
export const NOTE_TYPES = ["grammar", "vocab", "tone", "spelling", "meaning"] as const;
export type NoteType = (typeof NOTE_TYPES)[number];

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

/** Error bodies: 400 { error, issues[] }, 405 { error }, 429 { error } */
export const ApiError = z.object({
  error: z.string(),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});
export type ApiError = z.infer<typeof ApiError>;

