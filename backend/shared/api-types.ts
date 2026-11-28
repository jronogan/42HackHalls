/**
 * Plain TypeScript types for the extension team (no zod needed).
 * Copy this file into the extension. Keep it in sync with lib/schema.ts.
 */

export type Level = "beginner" | "intermediate" | "advanced";
export type Verdict = "correct" | "almost" | "incorrect";
export type NoteType = "grammar" | "vocab" | "tone" | "spelling" | "meaning";

export type ErrorTag =
  | "formality"
  | "verb_tense"
  | "verb_form"
  | "particle"
  | "measure_word"
  | "word_order"
  | "gender_agreement"
  | "number_agreement"
  | "article"
  | "preposition"
  | "vocab_choice"
  | "missing_word"
  | "spelling"
  | "meaning"
  | "wrong_language";

/** Body for POST /api/grade */
export interface GradeRequest {
  installId?: string; // random UUID created once per install
  lang: string; // "ja", "zh", "es", ...
  level?: Level; // default "beginner"
  promptId?: string;
  situation: string; // English situation shown to the learner
  referenceAnswer?: string; // example answer from the prompt bank
  targetTag?: string;
  answer: string; // max 300 characters
  inputMode?: "text" | "voice"; // default "text"
}

export interface Note {
  type: NoteType;
  issue: string;
  fix: string;
  why: string;
}

/** Response from POST /api/grade (status 200) */
export interface GradeResult {
  verdict: Verdict;
  modelAnswer: string;
  romanization: string; // "" for Latin-script languages
  notes: Note[]; // 0-2
  errorTags: ErrorTag[]; // 0-3, count these for "weak spots"
  detailed: string; // blur this as the Pro preview
  encouragement: string;
  source: "claude" | "fallback" | "mock"; // show a "tutor unavailable" banner if "fallback"
  latencyMs: number;
}

/** Error bodies: 400 { error, issues[] }, 405 { error }, 429 { error } */
export interface ApiError {
  error: string;
  issues?: { path: string; message: string }[];
}

/** Example call from the extension */
export async function gradeAnswer(baseUrl: string, body: GradeRequest): Promise<GradeResult> {
  const res = await fetch(`${baseUrl}/api/grade`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as ApiError;
    throw new Error(err.error);
  }
  return (await res.json()) as GradeResult;
}
